import type { RequestHandler } from "express";

export const requestLogger: RequestHandler = (req, res, next) => {
  const startedAt = Date.now();
  const requestPath = req.path;
  res.on("finish", () => {
    console.info(
      `[api] ${req.method} ${requestPath} ${res.statusCode} ${Date.now() - startedAt}ms`,
    );
  });
  next();
};
