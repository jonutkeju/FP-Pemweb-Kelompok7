import { randomBytes, randomInt } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import prisma from "../prisma.js";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import {
  EmailConfigurationError,
  assertEmailDeliveryConfigured,
  assertTransactionalEmailConfigured,
  sendPasswordActionEmail,
  sendTenantApplicationResultEmail,
} from "../services/emailService.js";
import {
  createPasswordActionToken,
  PASSWORD_ACTION_LIFETIME_MS,
} from "../services/passwordActionService.js";
import { getJakartaDayBounds } from "../services/canteenTimeService.js";
import { HttpError } from "../utils/httpError.js";

const APPLICATION_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
const ACCOUNT_STATUSES = ["ACTIVE", "SUSPENDED"] as const;
const ACCOUNT_ROLES = ["USER", "TENANT"] as const;
const TENANT_PREFIX_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

function getActor(req: Request): AuthenticatedRequest["user"] {
  return (req as AuthenticatedRequest).user;
}

function parseId(raw: unknown, label: string): number {
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new HttpError(400, `${label} tidak valid.`);
  }
  return value;
}

function parsePagination(query: Request["query"]): { page: number; limit: number; skip: number } {
  const parse = (raw: unknown, fallback: number, max: number, label: string): number => {
    if (raw === undefined) return fallback;
    if (typeof raw !== "string" || !/^\d+$/.test(raw)) {
      throw new HttpError(400, `${label} tidak valid.`);
    }
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < 1 || value > max) {
      throw new HttpError(400, `${label} tidak valid.`);
    }
    return value;
  };
  const page = parse(query.page, 1, 1_000_000, "Halaman");
  const limit = parse(query.limit, 20, 100, "Batas data");
  return { page, limit, skip: (page - 1) * limit };
}

function queryString(query: Request["query"], key: string): string {
  const value = query[key];
  if (value === undefined) return "";
  if (typeof value !== "string") throw new HttpError(400, `Parameter ${key} tidak valid.`);
  return value.trim();
}

function parseOrder(query: Request["query"], defaultOrder: "asc" | "desc"): "asc" | "desc" {
  const value = queryString(query, "order");
  if (!value) return defaultOrder;
  if (value !== "asc" && value !== "desc") {
    throw new HttpError(400, "Urutan data tidak valid.");
  }
  return value;
}

function parseDate(raw: string, label: string): string | undefined {
  if (!raw) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new HttpError(400, `${label} harus menggunakan format YYYY-MM-DD.`);
  }
  const date = new Date(`${raw}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== raw) {
    throw new HttpError(400, `${label} tidak valid.`);
  }
  return raw;
}

function getDateRange(from: string | undefined, to: string | undefined) {
  const start = from ? getJakartaDayBounds(from).start : undefined;
  const end = to ? getJakartaDayBounds(to).end : undefined;
  if (start && end && start > end) {
    throw new HttpError(400, "Tanggal awal tidak boleh melewati tanggal akhir.");
  }
  return start || end ? { gte: start, lte: end } : undefined;
}

function parseStatus<T extends readonly string[]>(
  value: string,
  values: T,
  label: string,
): T[number] | undefined {
  if (!value) return undefined;
  if (!values.includes(value)) {
    throw new HttpError(400, `Filter ${label} tidak valid.`);
  }
  return value as T[number];
}

function createTenantPrefixStart(): number {
  return randomInt(TENANT_PREFIX_ALPHABET.length ** 2);
}

async function findAvailablePrefix(transaction: Prisma.TransactionClient): Promise<string> {
  const prefixCount = TENANT_PREFIX_ALPHABET.length ** 2;
  const start = createTenantPrefixStart();
  for (let offset = 0; offset < prefixCount; offset += 1) {
    const index = (start + offset) % prefixCount;
    const candidate =
      TENANT_PREFIX_ALPHABET[Math.floor(index / 26)] +
      TENANT_PREFIX_ALPHABET[index % 26];
    const existing = await transaction.tenant.findUnique({
      where: { prefix: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new HttpError(409, "Tidak tersedia prefix Tenant baru.");
}

async function createUniqueTenantId(transaction: Prisma.TransactionClient): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `LM-${randomBytes(6).toString("hex").toUpperCase()}`;
    const existing = await transaction.tenant.findUnique({
      where: { tenantId: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new HttpError(503, "Gagal membuat Tenant ID unik. Silakan coba kembali.");
}

function applicationEmailError(error: unknown): never {
  if (error instanceof EmailConfigurationError) {
    throw new HttpError(503, "Layanan email belum dikonfigurasi untuk mengirim notifikasi.");
  }
  throw new HttpError(502, "Email gagal dikirim. Coba kirim ulang notifikasi.");
}

async function issuePasswordAction(
  options: {
    userId: number;
    email: string;
    purpose: "INITIAL_SETUP" | "PASSWORD_RESET";
    tenantId?: string;
    adminId: number;
    objectType: string;
    objectId: string;
  },
): Promise<void> {
  try {
    assertTransactionalEmailConfigured();
  } catch (error) {
    if (error instanceof EmailConfigurationError) {
      throw new HttpError(503, "Layanan email atau FRONTEND_URL belum dikonfigurasi.");
    }
    throw error;
  }

  const { token, tokenHash } = createPasswordActionToken();
  const expiresAt = new Date(Date.now() + PASSWORD_ACTION_LIFETIME_MS);
  const record = await prisma.$transaction(async (transaction) => {
    await transaction.passwordActionToken.updateMany({
      where: {
        userId: options.userId,
        usedAt: null,
        invalidatedAt: null,
      },
      data: { invalidatedAt: new Date() },
    });

    const action = await transaction.passwordActionToken.create({
      data: {
        userId: options.userId,
        purpose: options.purpose,
        tokenHash,
        expiresAt,
      },
      select: { id: true },
    });
    await transaction.adminAuditLog.create({
      data: {
        adminId: options.adminId,
        action: options.purpose === "INITIAL_SETUP" ? "ISSUE_TENANT_SETUP_LINK" : "REQUEST_PASSWORD_RESET",
        objectType: options.objectType,
        objectId: options.objectId,
        details: { userId: options.userId, email: options.email },
      },
    });
    return action;
  });

  try {
    await sendPasswordActionEmail(options.email, token, options.purpose, options.tenantId);
  } catch (error) {
    await prisma.$transaction(async (transaction) => {
      await transaction.passwordActionToken.updateMany({
        where: { id: record.id, usedAt: null, invalidatedAt: null },
        data: { invalidatedAt: new Date() },
      });
      await transaction.adminAuditLog.create({
        data: {
          adminId: options.adminId,
          action: "PASSWORD_ACTION_EMAIL_FAILED",
          objectType: options.objectType,
          objectId: options.objectId,
          details: { purpose: options.purpose, userId: options.userId },
        },
      });
    });
    applicationEmailError(error);
  }
}

export async function listTenantApplications(req: Request, res: Response): Promise<void> {
  const { page, limit, skip } = parsePagination(req.query);
  const search = queryString(req.query, "search");
  const status = parseStatus(
    queryString(req.query, "status"),
    APPLICATION_STATUSES,
    "status",
  ) as ApplicationStatus | undefined;
  const sortBy = queryString(req.query, "sortBy");
  if (sortBy && sortBy !== "submittedAt") {
    throw new HttpError(400, "Kolom pengurutan pengajuan tidak valid.");
  }
  const order = parseOrder(req.query, "desc");
  const where: Prisma.TenantApplicationWhereInput = {
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { applicantName: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, applications] = await Promise.all([
    prisma.tenantApplication.count({ where }),
    prisma.tenantApplication.findMany({
      where,
      orderBy: { submittedAt: order },
      skip,
      take: limit,
      include: {
        reviewedBy: { select: { id: true, name: true, email: true } },
        tenant: { select: { id: true, tenantId: true, prefix: true } },
      },
    }),
  ]);
  res.status(200).json({
    data: applications,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function approveTenantApplication(req: Request, res: Response): Promise<void> {
  const applicationId = parseId(req.params.id, "ID Pengajuan");
  const actor = getActor(req);
  try {
    assertTransactionalEmailConfigured();
  } catch (error) {
    if (error instanceof EmailConfigurationError) {
      throw new HttpError(503, "Layanan email atau FRONTEND_URL belum dikonfigurasi.");
    }
    throw error;
  }

  const { token, tokenHash } = createPasswordActionToken();
  const placeholderPasswordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 12);
  const approved = await prisma.$transaction(async (transaction) => {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(721945031, 8801)`;
    const claimed = await transaction.tenantApplication.updateMany({
      where: { id: applicationId, status: "PENDING" },
      data: { status: "APPROVED", reviewedAt: new Date(), reviewedById: actor.id },
    });
    if (claimed.count !== 1) {
      const exists = await transaction.tenantApplication.findUnique({
        where: { id: applicationId },
        select: { id: true },
      });
      if (!exists) throw new HttpError(404, "Pengajuan Tenant tidak ditemukan.");
      throw new HttpError(409, "Pengajuan ini sudah pernah diputuskan.");
    }

    const application = await transaction.tenantApplication.findUniqueOrThrow({
      where: { id: applicationId },
    });
    const existingUser = await transaction.user.findUnique({
      where: { email: application.email },
      select: { id: true },
    });
    if (existingUser) {
      throw new HttpError(409, "E-mail ini sudah terhubung ke akun lain.");
    }

    const prefix = await findAvailablePrefix(transaction);
    const tenantId = await createUniqueTenantId(transaction);
    const user = await transaction.user.create({
      data: {
        name: application.applicantName,
        email: application.email,
        passwordHash: placeholderPasswordHash,
        role: "TENANT",
        status: "ACTIVE",
      },
      select: { id: true, email: true },
    });
    const tenant = await transaction.tenant.create({
      data: {
        tenantId,
        prefix,
        name: application.applicantName,
        userId: user.id,
        applicationId: application.id,
      },
      select: { id: true, tenantId: true, prefix: true, name: true },
    });
    const action = await transaction.passwordActionToken.create({
      data: {
        userId: user.id,
        purpose: "INITIAL_SETUP",
        tokenHash,
        expiresAt: new Date(Date.now() + PASSWORD_ACTION_LIFETIME_MS),
      },
      select: { id: true },
    });
    await transaction.adminAuditLog.create({
      data: {
        adminId: actor.id,
        action: "APPROVE_TENANT_APPLICATION",
        objectType: "TenantApplication",
        objectId: String(application.id),
        details: { tenantId: tenant.tenantId, prefix: tenant.prefix, email: user.email },
      },
    });
    return { user, tenant, tokenActionId: action.id };
  });

  try {
    await sendPasswordActionEmail(
      approved.user.email,
      token,
      "INITIAL_SETUP",
      approved.tenant.tenantId,
    );
  } catch (error) {
    await prisma.$transaction(async (transaction) => {
      await transaction.passwordActionToken.updateMany({
        where: { id: approved.tokenActionId, usedAt: null, invalidatedAt: null },
        data: { invalidatedAt: new Date() },
      });
      await transaction.adminAuditLog.create({
        data: {
          adminId: actor.id,
          action: "TENANT_SETUP_EMAIL_FAILED",
          objectType: "TenantApplication",
          objectId: String(applicationId),
          details: { tenantId: approved.tenant.tenantId },
        },
      });
    });
    applicationEmailError(error);
  }

  res.status(200).json({
    message: "Pengajuan disetujui. Tenant ID dan tautan pengaturan password telah dikirim.",
    tenant: approved.tenant,
  });
}

export async function rejectTenantApplication(req: Request, res: Response): Promise<void> {
  const applicationId = parseId(req.params.id, "ID Pengajuan");
  const actor = getActor(req);
  const { reason } = req.body as { reason: string };
  try {
    assertEmailDeliveryConfigured();
  } catch (error) {
    if (error instanceof EmailConfigurationError) {
      throw new HttpError(503, "Layanan email belum dikonfigurasi untuk mengirim notifikasi.");
    }
    throw error;
  }

  const application = await prisma.$transaction(async (transaction) => {
    const claimed = await transaction.tenantApplication.updateMany({
      where: { id: applicationId, status: "PENDING" },
      data: {
        status: "REJECTED",
        rejectionReason: reason,
        reviewedAt: new Date(),
        reviewedById: actor.id,
      },
    });
    if (claimed.count !== 1) {
      const existing = await transaction.tenantApplication.findUnique({
        where: { id: applicationId },
        select: { id: true },
      });
      if (!existing) throw new HttpError(404, "Pengajuan Tenant tidak ditemukan.");
      throw new HttpError(409, "Pengajuan ini sudah pernah diputuskan.");
    }
    const updated = await transaction.tenantApplication.findUniqueOrThrow({
      where: { id: applicationId },
    });
    await transaction.adminAuditLog.create({
      data: {
        adminId: actor.id,
        action: "REJECT_TENANT_APPLICATION",
        objectType: "TenantApplication",
        objectId: String(applicationId),
        details: { email: updated.email, reason },
      },
    });
    return updated;
  });

  try {
    await sendTenantApplicationResultEmail(application.email, reason);
  } catch (error) {
    applicationEmailError(error);
  }

  res.status(200).json({ message: "Pengajuan ditolak dan alasan telah dikirim melalui email." });
}

export async function resendApplicationNotification(req: Request, res: Response): Promise<void> {
  const applicationId = parseId(req.params.id, "ID Pengajuan");
  const actor = getActor(req);
  const application = await prisma.tenantApplication.findUnique({
    where: { id: applicationId },
    include: { tenant: { select: { id: true, tenantId: true, userId: true } } },
  });
  if (!application) throw new HttpError(404, "Pengajuan Tenant tidak ditemukan.");
  if (application.status === "PENDING") {
    throw new HttpError(409, "Pengajuan yang masih menunggu belum memiliki notifikasi keputusan.");
  }

  if (application.status === "APPROVED" && application.tenant) {
    const user = await prisma.user.findUnique({
      where: { id: application.tenant.userId },
      select: { email: true },
    });
    if (!user) throw new HttpError(409, "Akun Tenant tidak ditemukan.");
    await issuePasswordAction({
      userId: application.tenant.userId,
      email: user.email,
      purpose: "INITIAL_SETUP",
      tenantId: application.tenant.tenantId,
      adminId: actor.id,
      objectType: "TenantApplication",
      objectId: String(applicationId),
    });
  } else if (application.status === "REJECTED" && application.rejectionReason) {
    try {
      assertEmailDeliveryConfigured();
      await sendTenantApplicationResultEmail(application.email, application.rejectionReason);
    } catch (error) {
      applicationEmailError(error);
    }
    await prisma.adminAuditLog.create({
      data: {
        adminId: actor.id,
        action: "RESEND_APPLICATION_NOTIFICATION",
        objectType: "TenantApplication",
        objectId: String(applicationId),
        details: { status: application.status },
      },
    });
  } else {
    throw new HttpError(409, "Data keputusan pengajuan tidak lengkap.");
  }

  res.status(200).json({ message: "Notifikasi berhasil dikirim ulang." });
}

export async function listAdminTenants(req: Request, res: Response): Promise<void> {
  const { page, limit, skip } = parsePagination(req.query);
  const search = queryString(req.query, "search");
  const status = parseStatus(queryString(req.query, "status"), ACCOUNT_STATUSES, "status") as
    | AccountStatus
    | undefined;
  const sortBy = queryString(req.query, "sortBy") || "name";
  const order = parseOrder(req.query, "asc");
  if (!["name", "tenantId", "createdAt"].includes(sortBy)) {
    throw new HttpError(400, "Kolom pengurutan Tenant tidak valid.");
  }

  const where: Prisma.TenantWhereInput = {
    ...(status ? { user: { status } } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { tenantId: { contains: search, mode: "insensitive" } },
            { user: { email: { contains: search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [total, tenants] = await Promise.all([
    prisma.tenant.count({ where }),
    prisma.tenant.findMany({
      where,
      orderBy: { [sortBy]: order },
      skip,
      take: limit,
      select: {
        id: true,
        tenantId: true,
        prefix: true,
        name: true,
        description: true,
        isOpen: true,
        createdAt: true,
        updatedAt: true,
        user: { select: { id: true, email: true, status: true } },
      },
    }),
  ]);
  res.status(200).json({
    data: tenants,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function updateAdminTenant(req: Request, res: Response): Promise<void> {
  const tenantId = parseId(req.params.id, "ID Tenant");
  const actor = getActor(req);
  const { name, description, tenantId: nextTenantId } = req.body as {
    name?: string;
    description?: string | null;
    tenantId?: string;
  };
  const existing = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { id: true, tenantId: true, name: true, description: true, userId: true },
  });
  if (!existing) throw new HttpError(404, "Tenant tidak ditemukan.");

  let updated: { id: number; tenantId: string; prefix: string; name: string; description: string | null };
  try {
    updated = await prisma.$transaction(async (transaction) => {
      const tenant = await transaction.tenant.update({
        where: { id: tenantId },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(nextTenantId !== undefined ? { tenantId: nextTenantId } : {}),
        },
        select: { id: true, tenantId: true, prefix: true, name: true, description: true },
      });
      if (name !== undefined) {
        await transaction.user.update({ where: { id: existing.userId }, data: { name } });
      }
      await transaction.adminAuditLog.create({
        data: {
          adminId: actor.id,
          action: "UPDATE_TENANT_PROFILE",
          objectType: "Tenant",
          objectId: String(tenant.id),
          details: {
            oldTenantId: existing.tenantId,
            newTenantId: tenant.tenantId,
            oldName: existing.name,
            newName: tenant.name,
            oldDescription: existing.description,
            newDescription: tenant.description,
          },
        },
      });
      return tenant;
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      throw new HttpError(409, "Tenant ID tersebut sudah digunakan.");
    }
    throw error;
  }
  res.status(200).json({ message: "Profil Tenant berhasil diperbarui.", tenant: updated });
}

export async function updateTenantAccountStatus(req: Request, res: Response): Promise<void> {
  const tenantId = parseId(req.params.id, "ID Tenant");
  const { status } = req.body as { status: AccountStatus };
  const actor = getActor(req);
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { id: true, name: true, userId: true, user: { select: { status: true } } },
  });
  if (!tenant) throw new HttpError(404, "Tenant tidak ditemukan.");
  if (tenant.user.status === status) {
    throw new HttpError(409, `Akun Tenant sudah berstatus ${status}.`);
  }

  await prisma.$transaction(async (transaction) => {
    const changed = await transaction.user.updateMany({
      where: { id: tenant.userId, role: "TENANT", status: tenant.user.status },
      data: { status },
    });
    if (changed.count !== 1) {
      throw new HttpError(409, "Status Tenant baru saja berubah. Muat ulang data.");
    }
    await transaction.adminAuditLog.create({
      data: {
        adminId: actor.id,
        action: status === "SUSPENDED" ? "SUSPEND_TENANT" : "REACTIVATE_TENANT",
        objectType: "Tenant",
        objectId: String(tenant.id),
        details: { name: tenant.name, from: tenant.user.status, to: status },
      },
    });
  });
  res.status(200).json({ message: `Tenant berhasil ${status === "SUSPENDED" ? "ditangguhkan" : "diaktifkan kembali"}.` });
}

export async function listAdminAccounts(req: Request, res: Response): Promise<void> {
  const { page, limit, skip } = parsePagination(req.query);
  const search = queryString(req.query, "search");
  const status = parseStatus(queryString(req.query, "status"), ACCOUNT_STATUSES, "status") as
    | AccountStatus
    | undefined;
  const role = parseStatus(queryString(req.query, "role"), ACCOUNT_ROLES, "role");
  const sortBy = queryString(req.query, "sortBy") || "createdAt";
  if (!["name", "email", "role", "createdAt"].includes(sortBy)) {
    throw new HttpError(400, "Kolom pengurutan akun tidak valid.");
  }
  const order = parseOrder(req.query, "desc");
  const where: Prisma.UserWhereInput = {
    role: role ?? { in: [...ACCOUNT_ROLES] },
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { tenant: { is: { tenantId: { contains: search, mode: "insensitive" } } } },
          ],
        }
      : {}),
  };
  const [total, accounts] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { [sortBy]: order },
      skip,
      take: limit,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        tenant: { select: { id: true, tenantId: true, prefix: true, name: true } },
      },
    }),
  ]);
  res.status(200).json({
    data: accounts,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function updateAccountStatus(req: Request, res: Response): Promise<void> {
  const accountId = parseId(req.params.id, "ID Akun");
  const { status } = req.body as { status: AccountStatus };
  const actor = getActor(req);
  const account = await prisma.user.findUnique({
    where: { id: accountId },
    select: { id: true, name: true, email: true, role: true, status: true },
  });
  if (!account || account.role === "ADMIN") {
    throw new HttpError(404, "Akun Customer atau Tenant tidak ditemukan.");
  }
  if (account.status === status) {
    throw new HttpError(409, `Akun sudah berstatus ${status}.`);
  }

  await prisma.$transaction(async (transaction) => {
    const changed = await transaction.user.updateMany({
      where: {
        id: accountId,
        role: { in: [...ACCOUNT_ROLES] },
        status: account.status,
      },
      data: { status },
    });
    if (changed.count !== 1) {
      throw new HttpError(409, "Status akun baru saja berubah. Muat ulang data.");
    }
    await transaction.adminAuditLog.create({
      data: {
        adminId: actor.id,
        action: status === "SUSPENDED" ? "SUSPEND_ACCOUNT" : "REACTIVATE_ACCOUNT",
        objectType: "User",
        objectId: String(account.id),
        details: { name: account.name, email: account.email, role: account.role, from: account.status, to: status },
      },
    });
  });
  res.status(200).json({ message: `Akun berhasil ${status === "SUSPENDED" ? "ditangguhkan" : "diaktifkan kembali"}.` });
}

export async function requestAccountPasswordReset(req: Request, res: Response): Promise<void> {
  const accountId = parseId(req.params.id, "ID Akun");
  const actor = getActor(req);
  const account = await prisma.user.findUnique({
    where: { id: accountId },
    select: { id: true, email: true, role: true, tenant: { select: { tenantId: true } } },
  });
  if (!account || account.role === "ADMIN") {
    throw new HttpError(404, "Akun Customer atau Tenant tidak ditemukan.");
  }

  await issuePasswordAction({
    userId: account.id,
    email: account.email,
    purpose: "PASSWORD_RESET",
    tenantId: account.tenant?.tenantId,
    adminId: actor.id,
    objectType: "User",
    objectId: String(account.id),
  });
  res.status(200).json({ message: "Tautan reset password telah dikirim ke email terdaftar." });
}

export async function getAdminFinanceSummary(req: Request, res: Response): Promise<void> {
  const date = parseDate(queryString(req.query, "date"), "Tanggal") ?? getJakartaDayBounds().dateLabel;
  const { start, end, dateLabel } = getJakartaDayBounds(date);
  const { page, limit, skip } = parsePagination(req.query);
  const search = queryString(req.query, "search");
  const tenantIdFilter = queryString(req.query, "tenantId");
  const tenantId = tenantIdFilter ? parseId(tenantIdFilter, "Filter tenantId") : undefined;
  const sortBy = queryString(req.query, "sortBy") || "name";
  if (!["name", "orderCount", "revenue"].includes(sortBy)) {
    throw new HttpError(400, "Kolom pengurutan laporan keuangan tidak valid.");
  }
  const order = parseOrder(req.query, "asc");
  const paidStatuses = ["Ordered", "Processed", "Ready"] as const;
  const [tenants, groupedOrders] = await Promise.all([
    prisma.tenant.findMany({
      where: {
        ...(tenantId ? { id: tenantId } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { tenantId: { contains: search, mode: "insensitive" } },
                { user: { email: { contains: search, mode: "insensitive" } } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        tenantId: true,
        prefix: true,
        name: true,
        user: { select: { status: true } },
      },
    }),
    prisma.order.groupBy({
      by: ["tenantId"],
      where: {
        createdAt: { gte: start, lte: end },
        status: { in: [...paidStatuses] },
      },
      _count: { _all: true },
      _sum: { totalPrice: true },
    }),
  ]);
  const summaries = new Map(
    groupedOrders.map((row) => [
      row.tenantId,
      { orderCount: row._count._all, revenue: row._sum.totalPrice ?? 0 },
    ]),
  );
  const allData = tenants.map((tenant) => {
    const summary = summaries.get(tenant.id) ?? { orderCount: 0, revenue: 0 };
    return { ...tenant, ...summary };
  });
  allData.sort((left, right) => {
    let comparison: number;
    if (sortBy === "orderCount") comparison = left.orderCount - right.orderCount;
    else if (sortBy === "revenue") comparison = left.revenue - right.revenue;
    else comparison = left.name.localeCompare(right.name);
    if (comparison === 0) comparison = left.name.localeCompare(right.name);
    return order === "desc" ? -comparison : comparison;
  });
  const data = allData.slice(skip, skip + limit);
  res.status(200).json({
    date: dateLabel,
    totals: {
      orderCount: allData.reduce((sum, tenant) => sum + tenant.orderCount, 0),
      revenue: allData.reduce((sum, tenant) => sum + tenant.revenue, 0),
    },
    data,
    pagination: {
      page,
      limit,
      total: allData.length,
      totalPages: Math.max(1, Math.ceil(allData.length / limit)),
    },
  });
}

export async function listAdminAuditLogs(req: Request, res: Response): Promise<void> {
  const { page, limit, skip } = parsePagination(req.query);
  const search = queryString(req.query, "search");
  const action = queryString(req.query, "action");
  const objectType = queryString(req.query, "objectType");
  const from = parseDate(queryString(req.query, "from"), "Tanggal awal");
  const to = parseDate(queryString(req.query, "to"), "Tanggal akhir");
  const sortBy = queryString(req.query, "sortBy");
  if (sortBy && sortBy !== "createdAt") {
    throw new HttpError(400, "Kolom pengurutan audit log tidak valid.");
  }
  const order = parseOrder(req.query, "desc");
  const createdAt = getDateRange(from, to);
  const where: Prisma.AdminAuditLogWhereInput = {
    ...(action ? { action: { equals: action, mode: "insensitive" } } : {}),
    ...(objectType ? { objectType: { equals: objectType, mode: "insensitive" } } : {}),
    ...(createdAt ? { createdAt } : {}),
    ...(search
      ? {
          OR: [
            { action: { contains: search, mode: "insensitive" } },
            { objectType: { contains: search, mode: "insensitive" } },
            { objectId: { contains: search, mode: "insensitive" } },
            {
              admin: {
                is: {
                  OR: [
                    { name: { contains: search, mode: "insensitive" } },
                    { email: { contains: search, mode: "insensitive" } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };
  const [total, logs] = await Promise.all([
    prisma.adminAuditLog.count({ where }),
    prisma.adminAuditLog.findMany({
      where,
      orderBy: { createdAt: order },
      skip,
      take: limit,
      include: { admin: { select: { id: true, name: true, email: true } } },
    }),
  ]);
  res.status(200).json({
    data: logs,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
}

export async function getAdminAuditLogFilters(_req: Request, res: Response): Promise<void> {
  const [actions, objectTypes] = await Promise.all([
    prisma.adminAuditLog.findMany({
      distinct: ["action"],
      orderBy: { action: "asc" },
      select: { action: true },
    }),
    prisma.adminAuditLog.findMany({
      distinct: ["objectType"],
      orderBy: { objectType: "asc" },
      select: { objectType: true },
    }),
  ]);
  res.status(200).json({
    actions: actions.map((entry) => entry.action),
    objectTypes: objectTypes.map((entry) => entry.objectType),
  });
}
