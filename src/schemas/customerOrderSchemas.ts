import { z } from "zod";

export const updateCustomerProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, { message: "Nama customer wajib diisi." })
      .max(100, { message: "Nama customer maksimal 100 karakter." }),
  })
  .strict();

export const createOrderItemSchema = z
  .object({
    menuId: z.number().int().positive({ message: "ID menu tidak valid." }),
    quantity: z
      .number()
      .int({ message: "Jumlah item harus berupa bilangan bulat." })
      .min(1, { message: "Jumlah item minimal 1." })
      .max(99, { message: "Jumlah item maksimal 99 per baris." }),
    notes: z
      .string()
      .trim()
      .max(500, { message: "Catatan pesanan maksimal 500 karakter." })
      .optional()
      .nullable(),
    selectedOptionIds: z
      .array(z.number().int().positive({ message: "ID opsi add-on tidak valid." }))
      .default([]),
  })
  .strict();

export const createOrderSchema = z
  .object({
    tenantId: z.number().int().positive({ message: "Tenant wajib dipilih." }),
    items: z
      .array(createOrderItemSchema)
      .min(1, { message: "Keranjang pesanan tidak boleh kosong." })
      .max(100, { message: "Jumlah baris pesanan melebihi batas." }),
  })
  .strict();
