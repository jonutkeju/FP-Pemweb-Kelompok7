import { Router } from "express";
import {
  createCategory,
  deleteCategory,
  getAdminDashboard,
  listCategories,
  updateCategory,
} from "../controllers/adminBController.js";
import {
  getAdminOrderDetail,
  getAdminOrderFilters,
  listAdminOrders,
} from "../controllers/adminOrderController.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { requireRole } from "../middleware/authMiddleware.js";
import { validateBody } from "../middleware/validateBody.js";
import {
  createCategorySchema,
  updateCategorySchema,
} from "../schemas/adminCategorySchemas.js";

const router = Router();

// All admin routes require an active ADMIN session
router.use(requireRole("ADMIN"));

// Rekan B: Dashboard & Global Categories
router.get("/dashboard", asyncHandler(getAdminDashboard));
router.get("/categories", asyncHandler(listCategories));
router.post("/categories", validateBody(createCategorySchema), asyncHandler(createCategory));
router.patch("/categories/:id", validateBody(updateCategorySchema), asyncHandler(updateCategory));
router.delete("/categories/:id", asyncHandler(deleteCategory));

// Rekan A: Read-only Order & Transaction Monitoring
router.get("/orders/filters", asyncHandler(getAdminOrderFilters));
router.get("/orders", asyncHandler(listAdminOrders));
router.get("/orders/:id", asyncHandler(getAdminOrderDetail));

// Rekan C: Tenant Applications, Tenant Management, Account Management, Financial Summary, & Audit Logs can be mounted here

export default router;