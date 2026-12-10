import type { Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import prisma from "../prisma.js";
import type { SessionUser } from "../types/auth.js";

export const SESSION_COOKIE_NAME = "lunchmate_session";
const SESSION_DURATION_MS = 60 * 60 * 1000;

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters.");
  }
  return secret;
}

export function assertRuntimeConfig(): void {
  getJwtSecret();
}

export function setSessionCookie(res: Response, user: SessionUser): void {
  const token = jwt.sign(
    { role: user.role },
    getJwtSecret(),
    {
      algorithm: "HS256",
      audience: "lunchmate-web",
      expiresIn: "60m",
      issuer: "lunchmate",
      subject: String(user.id),
    },
  );

  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    maxAge: SESSION_DURATION_MS,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

export async function getSessionUser(req: Request): Promise<SessionUser | null> {
  const token: unknown = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof token !== "string") {
    return null;
  }

  let payload: string | JwtPayload;
  try {
    payload = jwt.verify(token, getJwtSecret(), {
      algorithms: ["HS256"],
      audience: "lunchmate-web",
      issuer: "lunchmate",
    });
  } catch {
    return null;
  }

  if (typeof payload === "string" || !payload.sub || !/^\d+$/.test(payload.sub)) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: Number(payload.sub) },
    select: { id: true, name: true, email: true, role: true, status: true },
  });
  if (!user || user.status !== "ACTIVE" || user.role !== payload.role) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}
