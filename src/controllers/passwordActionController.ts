import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import prisma from "../prisma.js";
import { hashPasswordActionToken } from "../services/passwordActionService.js";
import { HttpError } from "../utils/httpError.js";

const INVALID_TOKEN = "Tautan tidak valid atau sudah kedaluwarsa. Minta tautan baru kepada Admin.";

export async function completePasswordAction(req: Request, res: Response): Promise<void> {
  const { token, password } = req.body as { token: string; password: string };
  const tokenHash = hashPasswordActionToken(token);
  const now = new Date();
  const action = await prisma.passwordActionToken.findUnique({
    where: { tokenHash },
    include: { user: { select: { id: true, role: true, status: true } } },
  });

  if (
    !action ||
    action.usedAt ||
    action.invalidatedAt ||
    action.expiresAt <= now ||
    action.user.role === "ADMIN" ||
    (action.purpose === "INITIAL_SETUP" &&
      (action.user.status !== "ACTIVE" || action.user.role !== "TENANT"))
  ) {
    throw new HttpError(400, INVALID_TOKEN);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction(async (transaction) => {
    const claimed = await transaction.passwordActionToken.updateMany({
      where: {
        id: action.id,
        tokenHash,
        usedAt: null,
        invalidatedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) {
      throw new HttpError(400, INVALID_TOKEN);
    }

    const updatedUser = await transaction.user.updateMany({
      where: {
        id: action.userId,
        status: action.user.status,
        role: { in: ["USER", "TENANT"] },
      },
      data: { passwordHash },
    });
    if (updatedUser.count !== 1) {
      throw new HttpError(400, INVALID_TOKEN);
    }

    await transaction.passwordActionToken.updateMany({
      where: {
        userId: action.userId,
        id: { not: action.id },
        usedAt: null,
        invalidatedAt: null,
      },
      data: { invalidatedAt: now },
    });
  });

  res.status(200).json({ message: "Password berhasil diperbarui. Silakan masuk kembali." });
}
