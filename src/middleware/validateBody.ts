import type { RequestHandler } from "express";
import type { z } from "zod";

export function validateBody(schema: z.ZodType): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        message: result.error.issues[0]?.message ?? "Permintaan tidak valid.",
      });
      return;
    }

    req.body = result.data;
    next();
  };
}
