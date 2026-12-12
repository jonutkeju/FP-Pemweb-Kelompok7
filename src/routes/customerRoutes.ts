import { Router } from "express";
import {
  getCustomerProfile,
  getCustomerTenantMenus,
  listCustomerCategories,
  listCustomerTenants,
  updateCustomerProfile,
} from "../controllers/customerController.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { requireRole } from "../middleware/authMiddleware.js";
import { validateBody } from "../middleware/validateBody.js";
import { updateCustomerProfileSchema } from "../schemas/customerOrderSchemas.js";

const router = Router();

router.use(requireRole("USER"));

router.get("/profile", asyncHandler(getCustomerProfile));
router.patch(
  "/profile",
  validateBody(updateCustomerProfileSchema),
  asyncHandler(updateCustomerProfile),
);
router.get("/categories", asyncHandler(listCustomerCategories));
router.get("/tenants", asyncHandler(listCustomerTenants));
router.get("/tenants/:id/menus", asyncHandler(getCustomerTenantMenus));

export default router;
