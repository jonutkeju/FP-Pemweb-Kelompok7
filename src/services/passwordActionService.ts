import { createHash, randomBytes } from "node:crypto";

export const PASSWORD_ACTION_LIFETIME_MS = 30 * 60 * 1000;

export function createPasswordActionToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashPasswordActionToken(token) };
}

export function hashPasswordActionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
