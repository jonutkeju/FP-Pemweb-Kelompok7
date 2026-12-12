import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import prisma from "../src/prisma.js";
import { isCanteenOpenNow } from "../src/services/canteenTimeService.js";
import { SESSION_COOKIE_NAME } from "../src/utils/session.js";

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
  let menuId = 0;
  let optionExtraId = 0;
  let adminUserId = 0;
  let createdTempAdmin = false;

  let cookieCustomerA = "";
  let cookieCustomerB = "";
  let cookieAdmin = "";
  const createdOrderIds: string[] = [];

  before(async () => {
    const passwordHash = await bcrypt.hash("TestPass123!", 10);

    const customerA = await prisma.user.create({
      data: {
        name: "Customer Test A",
        email: `${tag}-cust-a@example.com`,
        passwordHash,
        role: "USER",
        status: "ACTIVE",
      },
    });
    customerAId = customerA.id;

    const customerB = await prisma.user.create({
      data: {
        name: "Customer Test B",
        email: `${tag}-cust-b@example.com`,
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

    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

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

    const userIdsToDelete = [customerAId, customerBId, tenantUserId].filter((id) => id > 0);
    if (createdTempAdmin && adminUserId > 0) {
      userIdsToDelete.push(adminUserId);
    }
    if (userIdsToDelete.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIdsToDelete } } });
    }

    await prisma.$disconnect();
  });

  it("enforces canteen operational hours (07:00 - 19:00 WIB)", () => {
    assert.equal(isCanteenOpenNow(new Date("2026-12-12T06:59:59+07:00")), false);
    assert.equal(isCanteenOpenNow(new Date("2026-12-12T07:00:00+07:00")), true);
    assert.equal(isCanteenOpenNow(new Date("2026-12-12T14:00:00+07:00")), true);
    assert.equal(isCanteenOpenNow(new Date("2026-12-12T19:00:00+07:00")), false);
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
    if (!isCanteenOpenNow()) {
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
    if (!isCanteenOpenNow()) {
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
});
