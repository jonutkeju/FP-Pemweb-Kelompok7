import { z } from "zod";

export const updateTenantStatusSchema = z
  .object({
    isOpen: z.boolean(),
  })
  .strict();

export const addOnOptionInputSchema = z
  .object({
    id: z.number().int().positive().optional(),
    name: z.string().trim().min(1, { message: "Nama opsi add-on wajib diisi." }).max(100),
    extraPrice: z
      .number()
      .int({ message: "Harga tambahan harus berupa bilangan bulat." })
      .min(0, { message: "Harga tambahan tidak boleh negatif." })
      .default(0),
    isAvailable: z.boolean().default(true),
  })
  .strict();

export const addOnGroupInputSchema = z
  .object({
    id: z.number().int().positive().optional(),
    category: z.string().trim().min(1, { message: "Nama kategori add-on wajib diisi." }).max(100),
    isAvailable: z.boolean().default(true),
    options: z
      .array(addOnOptionInputSchema)
      .min(1, { message: "Setiap grup add-on minimal memiliki 1 opsi." })
      .superRefine((options, ctx) => {
        const seen = new Set<string>();
        options.forEach((opt, idx) => {
          const key = opt.name.toLowerCase();
          if (seen.has(key)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Nama opsi add-on "${opt.name}" duplikat dalam satu grup.`,
              path: [idx, "name"],
            });
          }
          seen.add(key);
        });
      }),
  })
  .strict();

export const createMenuSchema = z
  .object({
    name: z.string().trim().min(1, { message: "Nama menu wajib diisi." }).max(120),
    description: z.string().trim().max(500).optional().nullable(),
    price: z
      .number()
      .int({ message: "Harga menu harus berupa bilangan bulat." })
      .min(0, { message: "Harga menu tidak boleh negatif." }),
    isAvailable: z.boolean().default(true),
    categoryIds: z.array(z.number().int().positive()).default([]),
    addonGroups: z.array(addOnGroupInputSchema).default([]),
  })
  .strict();

export const updateMenuSchema = z
  .object({
    name: z.string().trim().min(1, { message: "Nama menu wajib diisi." }).max(120).optional(),
    description: z.string().trim().max(500).optional().nullable(),
    price: z
      .number()
      .int({ message: "Harga menu harus berupa bilangan bulat." })
      .min(0, { message: "Harga menu tidak boleh negatif." })
      .optional(),
    isAvailable: z.boolean().optional(),
    categoryIds: z.array(z.number().int().positive()).optional(),
    addonGroups: z.array(addOnGroupInputSchema).optional(),
  })
  .strict();

export const toggleAvailabilitySchema = z
  .object({
    isAvailable: z.boolean(),
  })
  .strict();

export const updateOrderStatusSchema = z
  .object({
    status: z.enum(["Processed", "Ready", "Canceled"]),
    cancellationReason: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.status === "Canceled") {
      if (!data.cancellationReason || data.cancellationReason.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Alasan pembatalan wajib diisi.",
          path: ["cancellationReason"],
        });
      }
    }
  });