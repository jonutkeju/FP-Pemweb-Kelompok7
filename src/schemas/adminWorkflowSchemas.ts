import { z } from "zod";

const accountStatus = z.enum(["ACTIVE", "SUSPENDED"]);

export const rejectApplicationSchema = z.object({
  reason: z.string().trim().min(1, { message: "Alasan penolakan wajib diisi." }).max(1000),
}).strict();

export const updateTenantProfileSchema = z.object({
  name: z.string().trim().min(1, { message: "Nama Tenant wajib diisi." }).max(100).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  tenantId: z
    .string()
    .trim()
    .min(3, { message: "Tenant ID minimal 3 karakter." })
    .max(30, { message: "Tenant ID maksimal 30 karakter." })
    .regex(/^[A-Za-z0-9-]+$/, { message: "Tenant ID hanya boleh berisi huruf, angka, dan tanda hubung." })
    .transform((value) => value.toUpperCase())
    .optional(),
}).strict().refine(
  (value) => value.name !== undefined || value.description !== undefined || value.tenantId !== undefined,
  {
  message: "Isi minimal satu perubahan profil.",
  },
);

export const updateAccountStatusSchema = z.object({
  status: accountStatus,
}).strict();

export const updateCanteenOperatingModeSchema = z.object({
  mode: z.enum(["SCHEDULED", "FORCE_OPEN", "FORCE_CLOSED"]),
}).strict();
