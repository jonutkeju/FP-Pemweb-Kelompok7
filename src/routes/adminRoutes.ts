import { Router } from "express";
import {
  createCategory,
  deleteCategory,
  getAdminDashboard,
  listCategories,
  updateCanteenOperatingMode,
  updateCategory,
} from "../controllers/adminBController.js";
import {
  getAdminOrderDetail,
  getAdminOrderFilters,
  listAdminOrders,
} from "../controllers/adminOrderController.js";
import {
  approveTenantApplication,
  getAdminFinanceSummary,
  getAdminAuditLogFilters,
  listAdminAccounts,
  listAdminAuditLogs,
  listAdminTenants,
  listTenantApplications,
  rejectTenantApplication,
  requestAccountPasswordReset,
  resendApplicationNotification,
  updateAccountStatus,
  updateAdminTenant,
  updateTenantAccountStatus,
} from "../controllers/adminWorkflowController.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { requireRole } from "../middleware/authMiddleware.js";
import { validateBody } from "../middleware/validateBody.js";
import {
  createCategorySchema,
  updateCategorySchema,
} from "../schemas/adminCategorySchemas.js";
import {
  rejectApplicationSchema,
  updateCanteenOperatingModeSchema,
  updateAccountStatusSchema,
  updateTenantProfileSchema,
} from "../schemas/adminWorkflowSchemas.js";

const router = Router();

// All admin routes require an active ADMIN session
router.use(requireRole("ADMIN"));

// Rekan B: Dashboard & Global Categories
router.get("/dashboard", asyncHandler(getAdminDashboard));
router.patch(
  "/canteen-mode",
  validateBody(updateCanteenOperatingModeSchema),
  asyncHandler(updateCanteenOperatingMode),
);
router.get("/categories", asyncHandler(listCategories));
router.post("/categories", validateBody(createCategorySchema), asyncHandler(createCategory));
router.patch("/categories/:id", validateBody(updateCategorySchema), asyncHandler(updateCategory));
router.delete("/categories/:id", asyncHandler(deleteCategory));

// Rekan A: Read-only Order & Transaction Monitoring
router.get("/orders/filters", asyncHandler(getAdminOrderFilters));
router.get("/orders", asyncHandler(listAdminOrders));
router.get("/orders/:id", asyncHandler(getAdminOrderDetail));

router.get("/applications", asyncHandler(listTenantApplications));
router.post("/applications/:id/approve", asyncHandler(approveTenantApplication));
router.post(
  "/applications/:id/reject",
  validateBody(rejectApplicationSchema),
  asyncHandler(rejectTenantApplication),
);
router.post("/applications/:id/resend", asyncHandler(resendApplicationNotification));

router.get("/tenants", asyncHandler(listAdminTenants));
router.patch(
  "/tenants/:id",
  validateBody(updateTenantProfileSchema),
  asyncHandler(updateAdminTenant),
);
router.patch(
  "/tenants/:id/status",
  validateBody(updateAccountStatusSchema),
  asyncHandler(updateTenantAccountStatus),
);

router.get("/accounts", asyncHandler(listAdminAccounts));
router.patch(
  "/accounts/:id/status",
  validateBody(updateAccountStatusSchema),
  asyncHandler(updateAccountStatus),
);
router.post("/accounts/:id/password-reset", asyncHandler(requestAccountPasswordReset));

router.get("/finance", asyncHandler(getAdminFinanceSummary));
router.get("/audit-logs/filters", asyncHandler(getAdminAuditLogFilters));
router.get("/audit-logs", asyncHandler(listAdminAuditLogs));

export default router;