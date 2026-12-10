import "dotenv/config";
import cookieParser from "cookie-parser";
import express from "express";
import { errorHandler } from "./middleware/errorHandler.js";
import { requestLogger } from "./middleware/requestLogger.js";
import authRoutes from "./routes/authRoutes.js";
import displayRoutes from "./routes/displayRoutes.js";
import { HttpError } from "./utils/httpError.js";

const app = express();

app.disable("x-powered-by");
app.use(requestLogger);
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.get("/api/health", (_req, res) => res.status(200).json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/display", displayRoutes);
app.use((_req, _res, next) => next(new HttpError(404, "Halaman API tidak ditemukan.")));
app.use(errorHandler);

export default app;
