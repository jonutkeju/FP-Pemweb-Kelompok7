import { randomInt } from "node:crypto";
import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import prisma from "../prisma.js";
import {
  assertAdminOtpDeliveryConfigured,
  sendAdminOtpEmail,
  EmailConfigurationError,
} from "../services/emailService.js";
import { hashOtp, verifyOtp } from "../services/otpService.js";
import type { SessionUser } from "../types/auth.js";
import { HttpError } from "../utils/httpError.js";
import {
  clearSessionCookie,
  getSessionUser,
  setSessionCookie,
} from "../utils/session.js";

const INVALID_CREDENTIALS = "Password atau E-mail salah";
const INVALID_OTP = "Kode OTP salah atau kedaluwarsa. Silakan mulai ulang login.";
const OTP_LIFETIME_MS = 60 * 1000;
const OTP_RESEND_WINDOW_MS = 15 * 60 * 1000;
const OTP_RESEND_LIMIT = 3;

function publicUser(user: SessionUser): SessionUser {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function establishSession(res: Response, user: SessionUser): void {
  setSessionCookie(res, user);
  res.status(200).json({ user: publicUser(user) });
}

export async function registerCustomer(req: Request, res: Response): Promise<void> {
  const { name, email, password } = req.body as {
    name: string;
    email: string;
    password: string;
  };
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const user = await prisma.user.create({
      data: { name, email, passwordHash, role: "USER" },
      select: { id: true, name: true, email: true, role: true },
    });
    establishSession(res, user);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      res.status(409).json({ message: "E-mail ini sudah terpakai atau invalid" });
      return;
    }
    throw error;
  }
}

export async function loginCustomer(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body as { email: string; password: string };
  const user = await prisma.user.findUnique({ where: { email } });

  if (
    !user ||
    user.role !== "USER" ||
    user.status !== "ACTIVE" ||
    !(await bcrypt.compare(password, user.passwordHash))
  ) {
    throw new HttpError(401, INVALID_CREDENTIALS);
  }

  establishSession(res, {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  });
}

export async function applyAsTenant(req: Request, res: Response): Promise<void> {
  const { name, email } = req.body as { name: string; email: string };
  const existingTenant = await prisma.tenant.findFirst({
    where: { user: { email } },
    select: { id: true },
  });
  if (existingTenant) {
    throw new HttpError(409, "Tenant dengan e-mail ini sudah terdaftar.");
  }

  const pendingApplication = await prisma.tenantApplication.findFirst({
    where: { email, status: "PENDING" },
    select: { id: true },
  });
  if (pendingApplication) {
    throw new HttpError(409, "Pengajuan dengan e-mail ini sedang menunggu persetujuan.");
  }

  await prisma.tenantApplication.create({
    data: { applicantName: name, email },
  });
  res.status(201).json({
    message: "Pengajuan tenant berhasil dikirim dan menunggu persetujuan Admin.",
  });
}

export async function loginTenant(req: Request, res: Response): Promise<void> {
  const { tenantId, email, password } = req.body as {
    tenantId: string;
    email: string;
    password: string;
  };
  const tenant = await prisma.tenant.findUnique({
    where: { tenantId },
    include: { user: true },
  });

  if (
    !tenant ||
    tenant.user.email !== email ||
    tenant.user.role !== "TENANT" ||
    tenant.user.status !== "ACTIVE" ||
    !(await bcrypt.compare(password, tenant.user.passwordHash))
  ) {
    throw new HttpError(401, INVALID_CREDENTIALS);
  }

  establishSession(res, {
    id: tenant.user.id,
    name: tenant.user.name,
    email: tenant.user.email,
    role: tenant.user.role,
  });
}

export async function createAdminChallenge(req: Request, res: Response): Promise<void> {
  try {
    assertAdminOtpDeliveryConfigured();
  } catch (error) {
    if (error instanceof EmailConfigurationError) {
      throw new HttpError(503, "Layanan email belum dikonfigurasi untuk mengirim OTP.");
    }
    throw error;
  }

  const { email, password } = req.body as { email: string; password: string };
  const admin = await prisma.user.findUnique({ where: { email } });
  if (
    !admin ||
    admin.role !== "ADMIN" ||
    admin.status !== "ACTIVE" ||
    !(await bcrypt.compare(password, admin.passwordHash))
  ) {
    throw new HttpError(401, INVALID_CREDENTIALS);
  }

  const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
  if (adminCount !== 1) {
    throw new HttpError(503, "Konfigurasi akun Admin tidak valid.");
  }

  const now = new Date();
  const resendWindowStart = new Date(now.getTime() - OTP_RESEND_WINDOW_MS);
  const code = String(randomInt(100000, 1000000));
  const codeHash = await hashOtp(code);
  const challenge = await prisma.$transaction(async (transaction) => {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(721945031, ${admin.id})`;
    const recentChallenges = await transaction.adminOtp.count({
      where: { adminId: admin.id, createdAt: { gte: resendWindowStart } },
    });
    if (recentChallenges >= OTP_RESEND_LIMIT) {
      throw new HttpError(429, "Batas pengiriman OTP tercapai. Coba lagi dalam 15 menit.");
    }

    await transaction.adminOtp.updateMany({
      where: { adminId: admin.id, usedAt: null, invalidatedAt: null },
      data: { invalidatedAt: now },
    });
    return transaction.adminOtp.create({
      data: {
        adminId: admin.id,
        codeHash,
        expiresAt: new Date(now.getTime() + OTP_LIFETIME_MS),
      },
      select: { id: true, expiresAt: true },
    });
  });

  try {
    await sendAdminOtpEmail(admin.email, code);
  } catch (error) {
    await prisma.adminOtp.updateMany({
      where: { id: challenge.id, usedAt: null, invalidatedAt: null },
      data: { invalidatedAt: new Date() },
    });
    if (error instanceof EmailConfigurationError) {
      throw new HttpError(503, "Layanan email belum dikonfigurasi untuk mengirim OTP.");
    }
    throw new HttpError(502, "OTP gagal dikirim. Silakan coba kembali nanti.");
  }

  res.status(200).json({
    challengeId: challenge.id,
    expiresAt: challenge.expiresAt,
    message: "Kode OTP telah dikirim ke e-mail Admin terdaftar.",
  });
}

export async function verifyAdminChallenge(req: Request, res: Response): Promise<void> {
  const { challengeId, code } = req.body as { challengeId: string; code: string };
  const challenge = await prisma.adminOtp.findUnique({
    where: { id: challengeId },
    include: { admin: true },
  });
  const now = new Date();

  if (
    !challenge ||
    challenge.usedAt ||
    challenge.invalidatedAt ||
    challenge.expiresAt <= now ||
    challenge.admin.status !== "ACTIVE" ||
    challenge.admin.role !== "ADMIN"
  ) {
    if (challenge && !challenge.usedAt && !challenge.invalidatedAt) {
      await prisma.adminOtp.updateMany({
        where: { id: challengeId, usedAt: null, invalidatedAt: null },
        data: { invalidatedAt: now },
      });
    }
    throw new HttpError(401, INVALID_OTP);
  }

  if (!(await verifyOtp(code, challenge.codeHash))) {
    await prisma.adminOtp.updateMany({
      where: { id: challengeId, usedAt: null, invalidatedAt: null },
      data: { attempts: { increment: 1 }, invalidatedAt: now },
    });
    throw new HttpError(401, INVALID_OTP);
  }

  const activeAdmin = await prisma.$transaction(async (transaction) => {
    const claimed = await transaction.adminOtp.updateMany({
      where: {
        id: challengeId,
        adminId: challenge.adminId,
        usedAt: null,
        invalidatedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now, attempts: { increment: 1 } },
    });
    if (claimed.count !== 1) {
      return null;
    }

    return transaction.user.findFirst({
      where: { id: challenge.adminId, role: "ADMIN", status: "ACTIVE" },
      select: { id: true, name: true, email: true, role: true },
    });
  });

  if (!activeAdmin) {
    throw new HttpError(401, INVALID_OTP);
  }

  establishSession(res, activeAdmin);
}

export async function cancelAdminChallenge(req: Request, res: Response): Promise<void> {
  const { challengeId } = req.body as { challengeId: string };
  await prisma.adminOtp.updateMany({
    where: { id: challengeId, usedAt: null, invalidatedAt: null },
    data: { invalidatedAt: new Date() },
  });
  res.status(204).end();
}

export async function getCurrentSession(req: Request, res: Response): Promise<void> {
  const user = await getSessionUser(req);
  if (!user) {
    clearSessionCookie(res);
    throw new HttpError(401, "Sesi berakhir. Silakan masuk kembali.");
  }
  res.status(200).json({ user });
}

export function logout(_req: Request, res: Response): void {
  clearSessionCookie(res);
  res.status(204).end();
}
