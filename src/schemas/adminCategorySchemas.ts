import { z } from "zod";

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(1, { message: "Nama kategori wajib diisi." }).max(100),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1, { message: "Nama kategori wajib diisi." }).max(100),
  })
  .strict();