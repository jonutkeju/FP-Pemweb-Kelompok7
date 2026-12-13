import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
  applyAsTenant,
  cancelAdminChallenge,
  createAdminChallenge,
  getCurrentSession,
  loginCustomer,
  loginTenant,
  logout,
  registerCustomer,
  verifyAdminChallenge,
} from "../controllers/authController.js";
import { completePasswordAction } from "../controllers/passwordActionController.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { validateBody } from "../middleware/validateBody.js";
import { completePasswordActionSchema } from "../schemas/passwordActionSchemas.js";
import {
  adminCancelSchema,
  adminChallengeSchema,
  adminVerifySchema,
  customerLoginSchema,
  customerRegistrationSchema,
  tenantApplicationSchema,
  tenantLoginSchema,
} from "../schemas/authSchemas.js";

const router = Router();

const adminChallengeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({ message: "Terlalu banyak percobaan. Coba lagi dalam 15 menit." });
  },
});

const adminVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({ message: "Terlalu banyak percobaan OTP. Coba lagi nanti." });
  },
});

const passwordActionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post("/register", validateBody(customerRegistrationSchema), asyncHandler(registerCustomer));
router.post("/login", validateBody(customerLoginSchema), asyncHandler(loginCustomer));
router.post("/tenant/apply", validateBody(tenantApplicationSchema), asyncHandler(applyAsTenant));
router.post("/tenant/login", validateBody(tenantLoginSchema), asyncHandler(loginTenant));
router.post(
  "/password-action",
  passwordActionLimiter,
  validateBody(completePasswordActionSchema),
  asyncHandler(completePasswordAction),
);
router.post(
  "/admin/challenge",
  adminChallengeLimiter,
  validateBody(adminChallengeSchema),
  asyncHandler(createAdminChallenge),
);
router.post(
  "/admin/verify",
  adminVerifyLimiter,
  validateBody(adminVerifySchema),
  asyncHandler(verifyAdminChallenge),
);
router.post(
  "/admin/cancel-challenge",
  validateBody(adminCancelSchema),
  asyncHandler(cancelAdminChallenge),
);
router.get("/me", asyncHandler(getCurrentSession));
router.post("/logout", logout);

export default router;
