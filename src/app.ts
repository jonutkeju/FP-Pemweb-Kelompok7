import "dotenv/config";
import cookieParser from "cookie-parser";
import express from "express";
import { errorHandler } from "./middleware/errorHandler.js";
import { requestLogger } from "./middleware/requestLogger.js";
import adminRoutes from "./routes/adminRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import customerRoutes from "./routes/customerRoutes.js";
import displayRoutes from "./routes/displayRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import tenantRoutes from "./routes/tenantRoutes.js";
import { HttpError } from "./utils/httpError.js";

const app = express();

app.disable("x-powered-by");
app.use(requestLogger);
app.use(express.json({ limit: "50kb" }));
app.use(cookieParser());
app.get("/api/health", (_req, res) => res.status(200).json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/customer", customerRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/display", displayRoutes);
app.use("/api/tenant", tenantRoutes);
app.use("/api/admin", adminRoutes);
app.use((_req, _res, next) => next(new HttpError(404, "Halaman API tidak ditemukan.")));
app.use(errorHandler);

export default app;