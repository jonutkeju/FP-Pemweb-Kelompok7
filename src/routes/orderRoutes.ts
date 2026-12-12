import { Router } from "express";
import {
  cancelPendingOrder,
  createOrder,
  getActiveQrisOrder,
  getCustomerOrderDetail,
  listCustomerOrders,
  payOrder,
} from "../controllers/orderController.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { requireRole } from "../middleware/authMiddleware.js";
import { validateBody } from "../middleware/validateBody.js";
import { createOrderSchema } from "../schemas/customerOrderSchemas.js";

const router = Router();

router.use(requireRole("USER"));

router.get("/", asyncHandler(listCustomerOrders));
router.get("/active-qris", asyncHandler(getActiveQrisOrder));
router.post("/", validateBody(createOrderSchema), asyncHandler(createOrder));
router.get("/:id", asyncHandler(getCustomerOrderDetail));
router.post("/:id/pay", asyncHandler(payOrder));
router.post("/:id/cancel", asyncHandler(cancelPendingOrder));

export default router;
