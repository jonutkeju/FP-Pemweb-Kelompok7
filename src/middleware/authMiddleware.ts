import type { Request, RequestHandler } from "express";
import type { SessionUser } from "../types/auth.js";
import { HttpError } from "../utils/httpError.js";
import { clearSessionCookie, getSessionUser } from "../utils/session.js";

export interface AuthenticatedRequest extends Request {
  user: SessionUser;
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  try {
    const user = await getSessionUser(req);
    if (!user) {
      clearSessionCookie(res);
      next(new HttpError(401, "Sesi berakhir atau tidak valid. Silakan masuk kembali."));
      return;
    }

    (req as AuthenticatedRequest).user = user;
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRole(...roles: Array<SessionUser["role"]>): RequestHandler {
  return (req, res, next) => {
    void (async () => {
      const user = await getSessionUser(req);
      if (!user) {
        clearSessionCookie(res);
        next(new HttpError(401, "Sesi berakhir atau tidak valid. Silakan masuk kembali."));
        return;
      }

      if (!roles.includes(user.role)) {
        next(new HttpError(403, "Anda tidak memiliki izin untuk mengakses fitur ini."));
        return;
      }

      (req as AuthenticatedRequest).user = user;
      next();
    })().catch(next);
  };
}