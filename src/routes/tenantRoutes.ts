import { Router } from "express";
import {
  createTenantMenu,
  deleteTenantMenu,
  getGlobalCategories,
  getTenantFinancialSummary,
  getTenantOrderDetail,
  getTenantProfile,
  listTenantMenus,
  listTenantOrders,
  toggleAddOnGroupAvailability,
  toggleAddOnOptionAvailability,
  toggleMenuAvailability,
  updateTenantMenu,
  updateTenantOrderStatus,
  updateTenantStatus,
} from "../controllers/tenantController.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { requireRole } from "../middleware/authMiddleware.js";
import { validateBody } from "../middleware/validateBody.js";
import {
  createMenuSchema,
  toggleAvailabilitySchema,
  updateMenuSchema,
  updateOrderStatusSchema,
  updateTenantStatusSchema,
} from "../schemas/tenantSchemas.js";

const router = Router();

// All tenant routes require an active TENANT session
router.use(requireRole("TENANT"));

// Profile & Open/Close status
router.get("/me", asyncHandler(getTenantProfile));
router.patch("/status", validateBody(updateTenantStatusSchema), asyncHandler(updateTenantStatus));

// Global categories dropdown for menu creation/editing
router.get("/categories", asyncHandler(getGlobalCategories));

// Menus & Add-ons CRUD
router.get("/menus", asyncHandler(listTenantMenus));
router.post("/menus", validateBody(createMenuSchema), asyncHandler(createTenantMenu));
router.patch("/menus/:id", validateBody(updateMenuSchema), asyncHandler(updateTenantMenu));
router.patch(
  "/menus/:id/availability",
  validateBody(toggleAvailabilitySchema),
  asyncHandler(toggleMenuAvailability),
);
router.patch(
  "/addon-groups/:groupId/availability",
  validateBody(toggleAvailabilitySchema),
  asyncHandler(toggleAddOnGroupAvailability),
);
router.patch(
  "/addon-options/:optionId/availability",
  validateBody(toggleAvailabilitySchema),
  asyncHandler(toggleAddOnOptionAvailability),
);
router.delete("/menus/:id", asyncHandler(deleteTenantMenu));

// Orders & Queue transitions
router.get("/orders", asyncHandler(listTenantOrders));
router.get("/orders/:id", asyncHandler(getTenantOrderDetail));
router.patch(
  "/orders/:id/status",
  validateBody(updateOrderStatusSchema),
  asyncHandler(updateTenantOrderStatus),
);

// Financial summary
router.get("/finance", asyncHandler(getTenantFinancialSummary));

export default router;