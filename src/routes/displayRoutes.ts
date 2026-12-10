import { Router } from "express";
import { getDisplayOrders } from "../controllers/displayController.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const router = Router();

router.get("/orders", asyncHandler(getDisplayOrders));

export default router;
