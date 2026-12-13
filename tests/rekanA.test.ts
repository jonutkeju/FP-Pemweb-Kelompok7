import assert from "node:assert/strict";
import net, { type AddressInfo, type Server } from "node:net";
import { after, before, describe, it } from "node:test";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { CanteenOperatingMode } from "@prisma/client";
import app from "../src/app.js";
import prisma from "../src/prisma.js";
import { isCanteenOpenNow } from "../src/services/canteenTimeService.js";
import { hashPasswordActionToken } from "../src/services/passwordActionService.js";
import { SESSION_COOKIE_NAME } from "../src/utils/session.js";

type SmtpCapture = { server: Server; port: number; messages: string[] };

function startSmtpCaptureServer(): Promise<SmtpCapture> {
  const messages: string[] = [];
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    socket.write("220 lunchmate-test ESMTP\r\n");
    let buffer = "";
    let message = "";
    let inData = false;
    let awaitingAuth = false;
    let authLoginStage = 0;

    socket.on("data", (chunk: string) => {
      buffer += chunk;
      let lineEnd = buffer.indexOf("\r\n");
      while (lineEnd >= 0) {
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);
        lineEnd = buffer.indexOf("\r\n");

        if (inData) {
          if (line === ".") {
            messages.push(message);
            message = "";
            inData = false;
            socket.write("250 2.0.0 Message accepted\r\n");
          } else {
            message += `${line}\r\n`;
          }
          continue;
        }

        if (authLoginStage === 1) {
          authLoginStage = 2;
          socket.write("334 UGFzc3dvcmQ6\r\n");
        } else if (authLoginStage === 2) {
          authLoginStage = 0;
          socket.write("235 2.7.0 Authentication successful\r\n");
        } else if (awaitingAuth) {
          awaitingAuth = false;
          socket.write("235 2.7.0 Authentication successful\r\n");
        } else if (/^(EHLO|HELO)\b/i.test(line)) {
          socket.write("250-lunchmate-test\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n");
        } else if (/^AUTH PLAIN(?:\s|$)/i.test(line)) {
          if (line.trim().split(/\s+/).length > 2) {
            socket.write("235 2.7.0 Authentication successful\r\n");
          } else {
            awaitingAuth = true;
            socket.write("334 \r\n");
          }
        } else if (/^AUTH LOGIN/i.test(line)) {
          authLoginStage = 1;
          socket.write("334 VXNlcm5hbWU6\r\n");
        } else if (/^(MAIL FROM|RCPT TO|RSET|NOOP)\b/i.test(line)) {
          socket.write("250 2.0.0 OK\r\n");
        } else if (/^DATA$/i.test(line)) {
          inData = true;
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
        } else if (/^QUIT$/i.test(line)) {
          socket.write("221 2.0.0 Bye\r\n");
          socket.end();
        } else {
          socket.write("250 2.0.0 OK\r\n");
        }
      }
    });
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.removeListener("error", reject);
      const address = server.address() as AddressInfo;
      resolve({ server, port: address.port, messages });
    });
  });
}

async function getEmailActionToken(message: string, tokenHash: string): Promise<string> {
  const decoded = message.replace(/=\r?\n/g, "");
  const match = decoded.match(/https:\/\/example\.test\/password\/setup\?token=([A-Za-z0-9_-]+)/);
  assert.ok(match, "email should contain a password setup link");
  const candidates = [
    match[1],
    match[1].slice(0, 43),
    match[1].slice(-43),
  ];
  for (const candidate of candidates) {
    if (await hashPasswordActionToken(candidate) === tokenHash) return candidate;
  }
  assert.fail("password setup link must contain the stored one-time token");
}

function makeSessionCookie(userId: number, role: "USER" | "TENANT" | "ADMIN"): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET must be configured for tests.");
  }
  const token = jwt.sign({ role }, secret, {
    algorithm: "HS256",
    audience: "lunchmate-web",
    expiresIn: "60m",
    issuer: "lunchmate",
    subject: String(userId),
  });
  return `${SESSION_COOKIE_NAME}=${token}`;
}

describe("Rekan A — Customer Ordering & Admin Read-Only Monitoring", () => {
  const tag = `rekanA-${Date.now()}`;
  let baseUrl = "";
  let server: ReturnType<typeof app.listen>;

  let customerAId = 0;
  let customerBId = 0;
  let tenantUserId = 0;
  let applicationId = 0;
  let tenantDbId = 0;
  let tenantPrefix = "";
  let menuId = 0;
  let optionExtraId = 0;
  let adminUserId = 0;
  let passwordActionUserId = 0;
  let createdTempAdmin = false;
  let originalCanteenMode: CanteenOperatingMode = "SCHEDULED";
  const canteenAuditBaselineIds: number[] = [];
  const workflowUserIds: number[] = [];
  const workflowTenantIds: number[] = [];
  const workflowApplicationIds: number[] = [];

  let cookieCustomerA = "";
  let cookieCustomerB = "";
  let cookieAdmin = "";
  const createdOrderIds: string[] = [];

  before(async () => {
    const passwordHash = await bcrypt.hash("TestPass123!", 10);

    const customerA = await prisma.user.create({
      data: {
        name: "Customer Test A",
        email: `${tag.toLowerCase()}-cust-a@example.com`,
        passwordHash,
        role: "USER",
        status: "ACTIVE",
      },
    });
    customerAId = customerA.id;

    const customerB = await prisma.user.create({
      data: {
        name: "Customer Test B",
        email: `${tag.toLowerCase()}-cust-b@example.com`,
        passwordHash,
        role: "USER",
        status: "ACTIVE",
      },
    });
    customerBId = customerB.id;

    const tenantUser = await prisma.user.create({
      data: {
        name: "Tenant Test A",
        email: `${tag}-tenant@example.com`,
        passwordHash,
        role: "TENANT",
        status: "ACTIVE",
      },
    });
    tenantUserId = tenantUser.id;

    const appRecord = await prisma.tenantApplication.create({
      data: {
        applicantName: `Kios ${tag}`,
        email: `${tag}-tenant@example.com`,
        status: "APPROVED",
      },
    });
    applicationId = appRecord.id;

    const uniqueSuffix = String(Date.now()).slice(-2);
    const prefixLetters =
      String.fromCharCode(65 + (Number(uniqueSuffix[0]) % 26)) +
      String.fromCharCode(65 + (Number(uniqueSuffix[1]) % 26));

    // Find an unused 2-letter prefix safely
    let chosenPrefix = prefixLetters;
    for (let i = 0; i < 26; i++) {
      const candidate = `T${String.fromCharCode(65 + i)}`;
      const exists = await prisma.tenant.findUnique({ where: { prefix: candidate } });
      if (!exists) {
        chosenPrefix = candidate;
        break;
      }
    }

    const tenant = await prisma.tenant.create({
      data: {
        tenantId: `TID-${tag}`,
        prefix: chosenPrefix,
        name: `Warung Uji ${tag}`,
        description: "Tenant uji otomatis Rekan A",
        isOpen: true,
        userId: tenantUserId,
        applicationId,
      },
    });
    tenantDbId = tenant.id;
    tenantPrefix = tenant.prefix;

    const menu = await prisma.menu.create({
      data: {
        tenantId: tenantDbId,
        name: "Ayam Geprek Uji",
        description: "Menu uji otomatis",
        price: 15000,
        isAvailable: true,
        addonGroups: {
          create: {
            category: "Level Pedas",
            isAvailable: true,
            options: {
              create: [
                { name: "Sedang", extraPrice: 0, isAvailable: true },
                { name: "Ekstra Keju", extraPrice: 4000, isAvailable: true },
              ],
            },
          },
        },
      },
      include: {
        addonGroups: {
          include: { options: true },
        },
      },
    });
    menuId = menu.id;
    const extraOpt = menu.addonGroups[0]?.options.find((o) => o.name === "Ekstra Keju");
    assert.ok(extraOpt, "Addon option should exist");
    optionExtraId = extraOpt.id;

    const existingAdmin = await prisma.user.findFirst({
      where: { role: "ADMIN", status: "ACTIVE" },
    });
    if (existingAdmin) {
      adminUserId = existingAdmin.id;
    } else {
      const tempAdmin = await prisma.user.create({
        data: {
          name: "Admin Test",
          email: `${tag}-admin@example.com`,
          passwordHash,
          role: "ADMIN",
          status: "ACTIVE",
        },
      });
      adminUserId = tempAdmin.id;
      createdTempAdmin = true;
    }

    cookieCustomerA = makeSessionCookie(customerAId, "USER");
    cookieCustomerB = makeSessionCookie(customerBId, "USER");
    cookieAdmin = makeSessionCookie(adminUserId, "ADMIN");

    const currentCanteenSettings = await prisma.canteenSettings.findUnique({
      where: { id: 1 },
      select: { mode: true },
    });
    originalCanteenMode = currentCanteenSettings?.mode ?? "SCHEDULED";
    const priorCanteenAudit = await prisma.adminAuditLog.findMany({
      where: {
        adminId: adminUserId,
        action: "UPDATE_CANTEEN_MODE",
        objectType: "CanteenSettings",
        objectId: "1",
      },
      select: { id: true },
    });
    canteenAuditBaselineIds.push(...priorCanteenAudit.map((entry) => entry.id));
    await prisma.canteenSettings.upsert({
      where: { id: 1 },
      create: { id: 1, mode: "FORCE_OPEN" },
      update: { mode: "FORCE_OPEN" },
    });

    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    await prisma.canteenSettings.upsert({
      where: { id: 1 },
      create: { id: 1, mode: originalCanteenMode },
      update: { mode: originalCanteenMode },
    });

    if (createdOrderIds.length > 0) {
      await prisma.orderStatusHistory.deleteMany({
        where: { orderId: { in: createdOrderIds } },
      });
      await prisma.orderItemAddon.deleteMany({
        where: { orderItem: { orderId: { in: createdOrderIds } } },
      });
      await prisma.orderItem.deleteMany({
        where: { orderId: { in: createdOrderIds } },
      });
      await prisma.order.deleteMany({
        where: { id: { in: createdOrderIds } },
      });
    }

    if (menuId) {
      await prisma.menu.deleteMany({ where: { id: menuId } });
    }
    if (tenantDbId) {
      await prisma.tenant.deleteMany({ where: { id: tenantDbId } });
    }
    if (applicationId) {
      await prisma.tenantApplication.deleteMany({ where: { id: applicationId } });
    }

    await prisma.adminAuditLog.deleteMany({
      where: {
        OR: [
          { objectType: "User", objectId: { in: [...workflowUserIds, customerBId].filter((id) => id > 0).map(String) } },
          { objectType: "Tenant", objectId: { in: [...workflowTenantIds, tenantDbId].filter((id) => id > 0).map(String) } },
          { objectType: "TenantApplication", objectId: { in: workflowApplicationIds.map(String) } },
        ],
      },
    });
    await prisma.adminAuditLog.deleteMany({
      where: {
        adminId: adminUserId,
        action: "UPDATE_CANTEEN_MODE",
        objectType: "CanteenSettings",
        objectId: "1",
        id: { notIn: canteenAuditBaselineIds },
      },
    });
    if (createdTempAdmin && adminUserId > 0) {
      await prisma.adminAuditLog.deleteMany({ where: { adminId: adminUserId } });
    }
    if (workflowTenantIds.length > 0) {
      await prisma.tenant.deleteMany({ where: { id: { in: workflowTenantIds } } });
    }
    if (workflowApplicationIds.length > 0) {
      await prisma.tenantApplication.deleteMany({ where: { id: { in: workflowApplicationIds } } });
    }

    const userIdsToDelete = [
      customerAId,
      customerBId,
      tenantUserId,
      passwordActionUserId,
      ...workflowUserIds,
    ].filter((id) => id > 0);
    if (createdTempAdmin && adminUserId > 0) {
      userIdsToDelete.push(adminUserId);
    }
    if (userIdsToDelete.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIdsToDelete } } });
    }

    await prisma.$disconnect();
  });

  it("applies scheduled hours and both global override modes", () => {
    assert.equal(isCanteenOpenNow("SCHEDULED", new Date("2026-12-12T06:59:59+07:00")), false);
    assert.equal(isCanteenOpenNow("SCHEDULED", new Date("2026-12-12T07:00:00+07:00")), true);
    assert.equal(isCanteenOpenNow("SCHEDULED", new Date("2026-12-12T14:00:00+07:00")), true);
    assert.equal(isCanteenOpenNow("SCHEDULED", new Date("2026-12-12T19:00:00+07:00")), false);
    assert.equal(isCanteenOpenNow("FORCE_OPEN", new Date("2026-12-12T23:00:00+07:00")), true);
    assert.equal(isCanteenOpenNow("FORCE_CLOSED", new Date("2026-12-12T10:00:00+07:00")), false);
  });

  it("lets Admin force every Tenant open or closed and protects order creation", async () => {
    const dashboardRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { Cookie: cookieAdmin },
    });
    assert.equal(dashboardRes.status, 200);
    const dashboard = (await dashboardRes.json()) as {
      canteen: { mode: CanteenOperatingMode };
    };
    assert.equal(dashboard.canteen.mode, "FORCE_OPEN");

    await prisma.tenant.update({
      where: { id: tenantDbId },
      data: { isOpen: false },
    });

    const closeRes = await fetch(`${baseUrl}/api/admin/canteen-mode`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
      body: JSON.stringify({ mode: "FORCE_CLOSED" }),
    });
    assert.equal(closeRes.status, 200);

    const customerProfileRes = await fetch(`${baseUrl}/api/customer/profile`, {
      headers: { Cookie: cookieCustomerA },
    });
    const customerProfile = (await customerProfileRes.json()) as {
      canteenOpen: boolean;
      canteenMode: CanteenOperatingMode;
    };
    assert.equal(customerProfile.canteenMode, "FORCE_CLOSED");
    assert.equal(customerProfile.canteenOpen, false);

    const tenantProfileRes = await fetch(`${baseUrl}/api/tenant/me`, {
      headers: { Cookie: makeSessionCookie(tenantUserId, "TENANT") },
    });
    const tenantProfile = (await tenantProfileRes.json()) as {
      tenant: { isOpen: boolean; configuredIsOpen: boolean; operatingMode: CanteenOperatingMode };
    };
    assert.equal(tenantProfile.tenant.isOpen, false);
    assert.equal(tenantProfile.tenant.configuredIsOpen, false);
    assert.equal(tenantProfile.tenant.operatingMode, "FORCE_CLOSED");

    const tenantToggleRes = await fetch(`${baseUrl}/api/tenant/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: makeSessionCookie(tenantUserId, "TENANT"),
      },
      body: JSON.stringify({ isOpen: true }),
    });
    assert.equal(tenantToggleRes.status, 409);

    const closedOrderRes = await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieCustomerA },
      body: JSON.stringify({
        tenantId: tenantDbId,
        items: [{ menuId, quantity: 1, selectedOptionIds: [] }],
      }),
    });
    assert.equal(closedOrderRes.status, 400);

    const openRes = await fetch(`${baseUrl}/api/admin/canteen-mode`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
      body: JSON.stringify({ mode: "FORCE_OPEN" }),
    });
    assert.equal(openRes.status, 200);

    const tenantListRes = await fetch(
      `${baseUrl}/api/customer/tenants?search=${encodeURIComponent(`Warung Uji ${tag}`)}`,
      { headers: { Cookie: cookieCustomerA } },
    );
    const tenantList = (await tenantListRes.json()) as {
      data: Array<{ id: number; isOpen: boolean; configuredIsOpen: boolean }>;
    };
    const forcedTenant = tenantList.data.find((entry) => entry.id === tenantDbId);
    assert.ok(forcedTenant);
    assert.equal(forcedTenant.isOpen, true);
    assert.equal(forcedTenant.configuredIsOpen, false);

    const forcedOrderRes = await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieCustomerA },
      body: JSON.stringify({
        tenantId: tenantDbId,
        items: [{ menuId, quantity: 1, selectedOptionIds: [] }],
      }),
    });
    assert.equal(forcedOrderRes.status, 201);
    const forcedOrder = (await forcedOrderRes.json()) as { order: { id: string } };
    createdOrderIds.push(forcedOrder.order.id);

    const cancelRes = await fetch(`${baseUrl}/api/orders/${forcedOrder.order.id}/cancel`, {
      method: "POST",
      headers: { Cookie: cookieCustomerA },
    });
    assert.equal(cancelRes.status, 200);

    const storedTenant = await prisma.tenant.findUnique({
      where: { id: tenantDbId },
      select: { isOpen: true },
    });
    assert.equal(storedTenant?.isOpen, false);

    const scheduledRes = await fetch(`${baseUrl}/api/admin/canteen-mode`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
      body: JSON.stringify({ mode: "SCHEDULED" }),
    });
    assert.equal(scheduledRes.status, 200);
    const restoredProfileRes = await fetch(`${baseUrl}/api/tenant/me`, {
      headers: { Cookie: makeSessionCookie(tenantUserId, "TENANT") },
    });
    const restoredProfile = (await restoredProfileRes.json()) as {
      tenant: { configuredIsOpen: boolean; operatingMode: CanteenOperatingMode };
    };
    assert.equal(restoredProfile.tenant.configuredIsOpen, false);
    assert.equal(restoredProfile.tenant.operatingMode, "SCHEDULED");

    await prisma.tenant.update({
      where: { id: tenantDbId },
      data: { isOpen: true },
    });
    await prisma.canteenSettings.update({
      where: { id: 1 },
      data: { mode: "FORCE_OPEN" },
    });
  });

  it("shows additional Processed and Ready tickets beyond the featured three", async () => {
    const serviceDate = new Date();
    const expectedProcessed: string[] = [];
    const expectedReady: string[] = [];

    for (let index = 0; index < 5; index += 1) {
      const processedNumber = 900 + index;
      const processedOrder = await prisma.order.create({
        data: {
          customerId: customerAId,
          tenantId: tenantDbId,
          status: "Processed",
          totalPrice: 0,
          queueNumber: processedNumber,
          queueDate: serviceDate,
          processedAt: new Date(Date.now() - index * 1000),
          statusHistory: {
            create: {
              fromStatus: "Ordered",
              toStatus: "Processed",
              actorId: tenantUserId,
            },
          },
        },
        select: { id: true },
      });
      createdOrderIds.push(processedOrder.id);
      expectedProcessed.push(`${tenantPrefix}${String(processedNumber).padStart(3, "0")}`);

      const readyNumber = 910 + index;
      const readyOrder = await prisma.order.create({
        data: {
          customerId: customerAId,
          tenantId: tenantDbId,
          status: "Ready",
          totalPrice: 0,
          queueNumber: readyNumber,
          queueDate: serviceDate,
          readyAt: new Date(Date.now() - index * 1000),
          statusHistory: {
            create: {
              fromStatus: "Processed",
              toStatus: "Ready",
              actorId: tenantUserId,
            },
          },
        },
        select: { id: true },
      });
      createdOrderIds.push(readyOrder.id);
      expectedReady.push(`${tenantPrefix}${String(readyNumber).padStart(3, "0")}`);
    }

    const response = await fetch(`${baseUrl}/api/display/orders`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      processed: Array<{ ticketId: string }>;
      ready: Array<{ ticketId: string }>;
    };

    for (const ticketId of expectedProcessed) {
      assert.ok(body.processed.some((ticket) => ticket.ticketId === ticketId));
    }
    for (const ticketId of expectedReady) {
      assert.ok(body.ready.some((ticket) => ticket.ticketId === ticketId));
    }
  });

  it("rejects empty cart orders with 400", async () => {
    const res = await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieCustomerA,
      },
      body: JSON.stringify({
        tenantId: tenantDbId,
        items: [],
      }),
    });

    assert.equal(res.status, 400);
    const body = (await res.json()) as { message: string };
    assert.match(body.message, /kosong/i);
  });

  it("creates Pending order with add-ons & notes, prevents duplicate payment, and enforces Customer isolation", async () => {
    if (!isCanteenOpenNow("FORCE_OPEN")) {
      // Outside 07:00-19:00 WIB, verify canteen closed guard triggers cleanly
      const closedRes = await fetch(`${baseUrl}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieCustomerA },
        body: JSON.stringify({
          tenantId: tenantDbId,
          items: [{ menuId, quantity: 1, selectedOptionIds: [optionExtraId], notes: "Pedas" }],
        }),
      });
      assert.equal(closedRes.status, 400);
      return;
    }

    // 1. Create order (Pending)
    const createRes = await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieCustomerA },
      body: JSON.stringify({
        tenantId: tenantDbId,
        items: [
          {
            menuId,
            quantity: 2,
            notes: "Sambal dipisah",
            selectedOptionIds: [optionExtraId],
          },
        ],
      }),
    });
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as {
      order: {
        id: string;
        status: string;
        queueId: string;
        totalPrice: number;
        items: Array<{ notes: string | null; selectedAddons: Array<{ optionName: string; extraPrice: number }> }>;
      };
    };
    const orderId = createdBody.order.id;
    createdOrderIds.push(orderId);

    assert.equal(createdBody.order.status, "Pending");
    assert.equal(createdBody.order.queueId, "-");
    assert.equal(createdBody.order.totalPrice, (15000 + 4000) * 2);
    assert.equal(createdBody.order.items[0]?.notes, "Sambal dipisah");
    assert.equal(createdBody.order.items[0]?.selectedAddons[0]?.optionName, "Ekstra Keju");

    // 2. Customer B cannot access, pay, or cancel Customer A's order (Customer isolation)
    const isolatedGet = await fetch(`${baseUrl}/api/orders/${orderId}`, {
      headers: { Cookie: cookieCustomerB },
    });
    assert.equal(isolatedGet.status, 404);

    const isolatedPay = await fetch(`${baseUrl}/api/orders/${orderId}/pay`, {
      method: "POST",
      headers: { Cookie: cookieCustomerB },
    });
    assert.equal(isolatedPay.status, 404);

    const isolatedCancel = await fetch(`${baseUrl}/api/orders/${orderId}/cancel`, {
      method: "POST",
      headers: { Cookie: cookieCustomerB },
    });
    assert.equal(isolatedCancel.status, 404);

    const listB = await fetch(`${baseUrl}/api/orders`, {
      headers: { Cookie: cookieCustomerB },
    });
    assert.equal(listB.status, 200);
    const listBBody = (await listB.json()) as { data: Array<{ id: string }> };
    assert.equal(listBBody.data.some((o) => o.id === orderId), false);

    // 3. Customer A simulates QRIS payment -> Ordered
    const payRes = await fetch(`${baseUrl}/api/orders/${orderId}/pay`, {
      method: "POST",
      headers: { Cookie: cookieCustomerA },
    });
    assert.equal(payRes.status, 200);
    const paidBody = (await payRes.json()) as {
      order: { status: string; queueId: string; paidAt: string | null };
    };
    assert.equal(paidBody.order.status, "Ordered");
    assert.equal(paidBody.order.queueId, "-");
    assert.ok(paidBody.order.paidAt);

    // 4. Duplicate payment MUST be rejected with 409
    const dupPayRes = await fetch(`${baseUrl}/api/orders/${orderId}/pay`, {
      method: "POST",
      headers: { Cookie: cookieCustomerA },
    });
    assert.equal(dupPayRes.status, 409);

    // 5. Customer cannot cancel after order is already Ordered (409)
    const cancelPaidRes = await fetch(`${baseUrl}/api/orders/${orderId}/cancel`, {
      method: "POST",
      headers: { Cookie: cookieCustomerA },
    });
    assert.equal(cancelPaidRes.status, 409);
  });

  it("allows Customer to cancel Pending order and blocks subsequent payment", async () => {
    if (!isCanteenOpenNow("FORCE_OPEN")) {
      return;
    }

    const createRes = await fetch(`${baseUrl}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieCustomerA },
      body: JSON.stringify({
        tenantId: tenantDbId,
        items: [{ menuId, quantity: 1, selectedOptionIds: [], notes: "Tanpa nasi" }],
      }),
    });
    assert.equal(createRes.status, 201);
    const { order } = (await createRes.json()) as { order: { id: string } };
    createdOrderIds.push(order.id);

    const cancelRes = await fetch(`${baseUrl}/api/orders/${order.id}/cancel`, {
      method: "POST",
      headers: { Cookie: cookieCustomerA },
    });
    assert.equal(cancelRes.status, 200);
    const canceledBody = (await cancelRes.json()) as {
      order: { status: string; queueId: string };
    };
    assert.equal(canceledBody.order.status, "Canceled");
    assert.equal(canceledBody.order.queueId, "-");

    // Paying a canceled order must fail with 409
    const payAfterCancel = await fetch(`${baseUrl}/api/orders/${order.id}/pay`, {
      method: "POST",
      headers: { Cookie: cookieCustomerA },
    });
    assert.equal(payAfterCancel.status, 409);
  });

  it("enforces ADMIN role and read-only behavior on /api/admin/orders", async () => {
    // Customer cannot access Admin monitoring
    const unauthRes = await fetch(`${baseUrl}/api/admin/orders`, {
      headers: { Cookie: cookieCustomerA },
    });
    assert.equal(unauthRes.status, 403);

    // Admin can list & filter orders
    const adminListRes = await fetch(
      `${baseUrl}/api/admin/orders?tenantId=${tenantDbId}`,
      { headers: { Cookie: cookieAdmin } },
    );
    assert.equal(adminListRes.status, 200);
    const listBody = (await adminListRes.json()) as {
      data: Array<{ id: string; statusHistory: unknown[] }>;
    };

    if (createdOrderIds.length > 0) {
      const targetId = createdOrderIds[0];
      assert.equal(listBody.data.some((o) => o.id === targetId), true);

      const detailRes = await fetch(`${baseUrl}/api/admin/orders/${targetId}`, {
        headers: { Cookie: cookieAdmin },
      });
      assert.equal(detailRes.status, 200);
      const detailBody = (await detailRes.json()) as {
        order: { id: string; statusHistory: unknown[] };
      };
      assert.equal(detailBody.order.id, targetId);
      assert.ok(detailBody.order.statusHistory.length >= 1);

      // Admin monitoring MUST NOT expose any mutation endpoints
      const patchRes = await fetch(`${baseUrl}/api/admin/orders/${targetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ status: "Ready" }),
      });
      assert.equal(patchRes.status, 404);
    }
  });

  it("protects new Admin workflow APIs and returns paginated Customer menus", async () => {
    const adminPaths = [
      "/api/admin/applications",
      "/api/admin/tenants",
      "/api/admin/accounts",
      "/api/admin/finance",
      "/api/admin/audit-logs",
      "/api/admin/audit-logs/filters",
    ];
    for (const path of adminPaths) {
      const response = await fetch(`${baseUrl}${path}`, {
        headers: { Cookie: cookieCustomerA },
      });
      assert.equal(response.status, 403, `${path} must require an Admin session`);
    }

    const applicationList = await fetch(`${baseUrl}/api/admin/applications?page=1&limit=2`, {
      headers: { Cookie: cookieAdmin },
    });
    assert.equal(applicationList.status, 200);
    const applicationsBody = (await applicationList.json()) as {
      data: unknown[];
      pagination: { page: number; limit: number; totalPages: number };
    };
    assert.equal(applicationsBody.pagination.page, 1);
    assert.equal(applicationsBody.pagination.limit, 2);
    assert.ok(applicationsBody.pagination.totalPages >= 1);

    const accountsResponse = await fetch(`${baseUrl}/api/admin/accounts?role=USER&page=1&limit=5`, {
      headers: { Cookie: cookieAdmin },
    });
    assert.equal(accountsResponse.status, 200);
    const accountsBody = (await accountsResponse.json()) as {
      data: Array<Record<string, unknown>>;
      pagination: { limit: number };
    };
    assert.equal(accountsBody.pagination.limit, 5);
    assert.ok(accountsBody.data.every((account) => !("passwordHash" in account)));

    const tenantsResponse = await fetch(`${baseUrl}/api/admin/tenants?page=1&limit=2`, {
      headers: { Cookie: cookieAdmin },
    });
    assert.equal(tenantsResponse.status, 200);
    const auditFiltersResponse = await fetch(`${baseUrl}/api/admin/audit-logs/filters`, {
      headers: { Cookie: cookieAdmin },
    });
    assert.equal(auditFiltersResponse.status, 200);
    const admin = await prisma.user.findUniqueOrThrow({
      where: { id: adminUserId },
      select: { email: true },
    });
    const auditSearchResponse = await fetch(
      `${baseUrl}/api/admin/audit-logs?search=${encodeURIComponent(admin.email)}&page=1&limit=5`,
      { headers: { Cookie: cookieAdmin } },
    );
    assert.equal(auditSearchResponse.status, 200);

    const menusResponse = await fetch(
      `${baseUrl}/api/customer/tenants/${tenantDbId}/menus?page=1&limit=1`,
      { headers: { Cookie: cookieCustomerA } },
    );
    assert.equal(menusResponse.status, 200);
    const menusBody = (await menusResponse.json()) as {
      menus: Array<{ id: number }>;
      pagination: { page: number; limit: number; total: number; totalPages: number };
    };
    assert.equal(menusBody.pagination.page, 1);
    assert.equal(menusBody.pagination.limit, 1);
    assert.equal(menusBody.pagination.total, 1);
    assert.equal(menusBody.menus.length, 1);
  });

  it("completes a one-use password action and rejects reuse", async () => {
    const user = await prisma.user.create({
      data: {
        name: "Password Action Test",
        email: `${tag}-password-action@example.com`,
        passwordHash: await bcrypt.hash("OldPass123!", 10),
        role: "USER",
        status: "ACTIVE",
      },
    });
    passwordActionUserId = user.id;
    const token = `test-password-action-${tag}-high-entropy-token`;
    const tokenRecord = await prisma.passwordActionToken.create({
      data: {
        userId: user.id,
        purpose: "PASSWORD_RESET",
        tokenHash: hashPasswordActionToken(token),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    assert.ok(tokenRecord.id);

    const firstUse = await fetch(`${baseUrl}/api/auth/password-action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password: "NewPass123!" }),
    });
    assert.equal(firstUse.status, 200);
    const updatedUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    assert.ok(await bcrypt.compare("NewPass123!", updatedUser.passwordHash));

    const secondUse = await fetch(`${baseUrl}/api/auth/password-action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password: "OtherPass123!" }),
    });
    assert.equal(secondUse.status, 400);

    const expiredToken = `expired-password-action-${tag}-high-entropy-token`;
    await prisma.passwordActionToken.create({
      data: {
        userId: user.id,
        purpose: "PASSWORD_RESET",
        tokenHash: hashPasswordActionToken(expiredToken),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    const expiredUse = await fetch(`${baseUrl}/api/auth/password-action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: expiredToken, password: "ExpiredPass123!" }),
    });
    assert.equal(expiredUse.status, 400);
  });

  it("excludes canceled orders from Admin revenue totals", async () => {
    const dateParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const dateValues = Object.fromEntries(dateParts.map((part) => [part.type, part.value]));
    const date = `${dateValues.year}-${dateValues.month}-${dateValues.day}`;
    const beforeResponse = await fetch(`${baseUrl}/api/admin/finance?date=${date}`, {
      headers: { Cookie: cookieAdmin },
    });
    assert.equal(beforeResponse.status, 200);
    const beforeBody = (await beforeResponse.json()) as {
      data: Array<{ id: number; orderCount: number; revenue: number }>;
    };
    const beforeTenant = beforeBody.data.find((entry) => entry.id === tenantDbId);
    assert.ok(beforeTenant);

    const paid = await prisma.order.create({
      data: {
        customerId: customerAId,
        tenantId: tenantDbId,
        status: "Ordered",
        totalPrice: 24500,
      },
      select: { id: true },
    });
    const canceled = await prisma.order.create({
      data: {
        customerId: customerAId,
        tenantId: tenantDbId,
        status: "Canceled",
        totalPrice: 99000,
      },
      select: { id: true },
    });
    createdOrderIds.push(paid.id, canceled.id);

    const afterResponse = await fetch(`${baseUrl}/api/admin/finance?date=${date}`, {
      headers: { Cookie: cookieAdmin },
    });
    assert.equal(afterResponse.status, 200);
    const afterBody = (await afterResponse.json()) as {
      data: Array<{ id: number; orderCount: number; revenue: number }>;
    };
    const afterTenant = afterBody.data.find((entry) => entry.id === tenantDbId);
    assert.ok(afterTenant);
    assert.equal(afterTenant.orderCount, beforeTenant.orderCount + 1);
    assert.equal(afterTenant.revenue, beforeTenant.revenue + 24500);
  });

  it("approves or rejects Tenant applications once and completes initial password setup", async () => {
    const smtp = await startSmtpCaptureServer();
    const previousEnv = {
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_PORT: process.env.SMTP_PORT,
      SMTP_SECURE: process.env.SMTP_SECURE,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASSWORD: process.env.SMTP_PASSWORD,
      MAIL_FROM: process.env.MAIL_FROM,
      FRONTEND_URL: process.env.FRONTEND_URL,
    };
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = String(smtp.port);
    process.env.SMTP_SECURE = "false";
    process.env.SMTP_USER = "lunchmate-test";
    process.env.SMTP_PASSWORD = "temporary-test-only";
    process.env.MAIL_FROM = "Lunchmate Test <noreply@example.test>";
    process.env.FRONTEND_URL = "https://example.test";

    try {
      const application = await prisma.tenantApplication.create({
        data: {
          applicantName: `Approval ${tag}`,
          email: `${tag.toLowerCase()}-approval@example.test`,
        },
        select: { id: true },
      });
      workflowApplicationIds.push(application.id);

      const approveResponse = await fetch(`${baseUrl}/api/admin/applications/${application.id}/approve`, {
        method: "POST",
        headers: { Cookie: cookieAdmin },
      });
      assert.equal(approveResponse.status, 200);
      const approveBody = (await approveResponse.json()) as {
        message: string;
        tenant: { id: number; tenantId: string; prefix: string; name: string };
      };
      workflowTenantIds.push(approveBody.tenant.id);
      assert.match(approveBody.tenant.prefix, /^[A-Z]{2}$/);
      assert.ok(approveBody.tenant.tenantId);
      assert.equal(smtp.messages.length, 1);
      assert.match(smtp.messages[0], new RegExp(approveBody.tenant.tenantId));

      const createdTenant = await prisma.tenant.findUniqueOrThrow({
        where: { id: approveBody.tenant.id },
        select: { userId: true, applicationId: true, user: { select: { email: true, passwordHash: true } } },
      });
      workflowUserIds.push(createdTenant.userId);
      assert.equal(createdTenant.applicationId, application.id);
      assert.equal(createdTenant.user.email, `${tag.toLowerCase()}-approval@example.test`);

      const setupAction = await prisma.passwordActionToken.findFirstOrThrow({
        where: { userId: createdTenant.userId, purpose: "INITIAL_SETUP" },
        orderBy: { createdAt: "desc" },
      });
      const setupToken = await getEmailActionToken(smtp.messages[0], setupAction.tokenHash);
      assert.notEqual(setupToken, setupAction.tokenHash);
      const setPasswordResponse = await fetch(`${baseUrl}/api/auth/password-action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: setupToken, password: "TenantSetup123!" }),
      });
      assert.equal(setPasswordResponse.status, 200, (await setPasswordResponse.clone().json()).message);

      const tenantLoginResponse = await fetch(`${baseUrl}/api/auth/tenant/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: approveBody.tenant.tenantId,
          email: `${tag.toLowerCase()}-approval@example.test`,
          password: "TenantSetup123!",
        }),
      });
      assert.equal(tenantLoginResponse.status, 200);

      const secondApproval = await fetch(`${baseUrl}/api/admin/applications/${application.id}/approve`, {
        method: "POST",
        headers: { Cookie: cookieAdmin },
      });
      assert.equal(secondApproval.status, 409);

      const rejection = await prisma.tenantApplication.create({
        data: { applicantName: `Rejected ${tag}`, email: `${tag.toLowerCase()}-rejected@example.test` },
        select: { id: true },
      });
      workflowApplicationIds.push(rejection.id);
      const reason = "Informasi usaha belum lengkap.";
      const rejectResponse = await fetch(`${baseUrl}/api/admin/applications/${rejection.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ reason }),
      });
      assert.equal(rejectResponse.status, 200);
      assert.match(smtp.messages[1], new RegExp(reason));
      const rejectedRecord = await prisma.tenantApplication.findUniqueOrThrow({
        where: { id: rejection.id },
        select: { status: true, rejectionReason: true, reviewedById: true },
      });
      assert.equal(rejectedRecord.status, "REJECTED");
      assert.equal(rejectedRecord.rejectionReason, reason);
      assert.equal(rejectedRecord.reviewedById, adminUserId);

      const secondRejection = await fetch(`${baseUrl}/api/admin/applications/${rejection.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ reason }),
      });
      assert.equal(secondRejection.status, 409);
    } finally {
      await new Promise<void>((resolve, reject) => {
        smtp.server.close((error) => error ? reject(error) : resolve());
      });
      for (const [key, value] of Object.entries(previousEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  it("manages Tenant and account status, unique IDs, and secure password reset", async () => {
    const smtp = await startSmtpCaptureServer();
    const previousEnv = {
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_PORT: process.env.SMTP_PORT,
      SMTP_SECURE: process.env.SMTP_SECURE,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASSWORD: process.env.SMTP_PASSWORD,
      MAIL_FROM: process.env.MAIL_FROM,
      FRONTEND_URL: process.env.FRONTEND_URL,
    };
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = String(smtp.port);
    process.env.SMTP_SECURE = "false";
    process.env.SMTP_USER = "lunchmate-test";
    process.env.SMTP_PASSWORD = "temporary-test-only";
    process.env.MAIL_FROM = "Lunchmate Test <noreply@example.test>";
    process.env.FRONTEND_URL = "https://example.test";

    try {
      const anotherTenant = await prisma.tenant.findFirst({
        where: { id: { not: tenantDbId } },
        select: { tenantId: true },
      });
      assert.ok(anotherTenant);

      const duplicateIdResponse = await fetch(`${baseUrl}/api/admin/tenants/${tenantDbId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ tenantId: anotherTenant.tenantId }),
      });
      assert.equal(duplicateIdResponse.status, 409);

      const updatedTenantId = `EDIT-${Date.now().toString().slice(-8)}`;
      const updateResponse = await fetch(`${baseUrl}/api/admin/tenants/${tenantDbId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({
          tenantId: updatedTenantId,
          name: `Edited ${tag}`,
          description: "Profil yang diperbarui melalui tes.",
        }),
      });
      assert.equal(updateResponse.status, 200);
      const updatedTenant = await prisma.tenant.findUniqueOrThrow({
        where: { id: tenantDbId },
        select: { tenantId: true, name: true, description: true },
      });
      assert.equal(updatedTenant.tenantId, updatedTenantId);
      assert.equal(updatedTenant.name, `Edited ${tag}`);

      const suspendTenant = await fetch(`${baseUrl}/api/admin/tenants/${tenantDbId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ status: "SUSPENDED" }),
      });
      assert.equal(suspendTenant.status, 200);
      const suspendedTenantSession = await fetch(`${baseUrl}/api/tenant/store`, {
        headers: { Cookie: makeSessionCookie(tenantUserId, "TENANT") },
      });
      assert.equal(suspendedTenantSession.status, 401);

      const activateTenant = await fetch(`${baseUrl}/api/admin/tenants/${tenantDbId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ status: "ACTIVE" }),
      });
      assert.equal(activateTenant.status, 200);

      const suspendCustomer = await fetch(`${baseUrl}/api/admin/accounts/${customerBId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ status: "SUSPENDED" }),
      });
      assert.equal(suspendCustomer.status, 200);
      const suspendedCustomerSession = await fetch(`${baseUrl}/api/customer/profile`, {
        headers: { Cookie: cookieCustomerB },
      });
      assert.equal(suspendedCustomerSession.status, 401);

      const resetResponse = await fetch(`${baseUrl}/api/admin/accounts/${customerBId}/password-reset`, {
        method: "POST",
        headers: { Cookie: cookieAdmin },
      });
      assert.equal(resetResponse.status, 200);
      assert.equal(smtp.messages.length, 1);
      assert.doesNotMatch(smtp.messages[0], /NewCustomerPass123!/);
      const resetAction = await prisma.passwordActionToken.findFirstOrThrow({
        where: { userId: customerBId, purpose: "PASSWORD_RESET" },
        orderBy: { createdAt: "desc" },
      });
      const resetToken = await getEmailActionToken(smtp.messages[0], resetAction.tokenHash);
      const completeReset = await fetch(`${baseUrl}/api/auth/password-action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resetToken, password: "NewCustomerPass123!" }),
      });
      assert.equal(completeReset.status, 200, (await completeReset.clone().json()).message);

      const loginWhileSuspended = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: `${tag.toLowerCase()}-cust-b@example.com`, password: "NewCustomerPass123!" }),
      });
      assert.equal(loginWhileSuspended.status, 401);

      const activateCustomer = await fetch(`${baseUrl}/api/admin/accounts/${customerBId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookieAdmin },
        body: JSON.stringify({ status: "ACTIVE" }),
      });
      assert.equal(activateCustomer.status, 200);

      const resetLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: `${tag.toLowerCase()}-cust-b@example.com`, password: "NewCustomerPass123!" }),
      });
      assert.equal(resetLogin.status, 200);
    } finally {
      await new Promise<void>((resolve, reject) => {
        smtp.server.close((error) => error ? reject(error) : resolve());
      });
      for (const [key, value] of Object.entries(previousEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
