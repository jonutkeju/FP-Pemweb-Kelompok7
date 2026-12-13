import { z } from "zod";

export const completePasswordActionSchema = z.object({
  token: z.string().min(40).max(128),
  password: z
    .string()
    .min(8, { message: "Password minimal 8 karakter." })
    .max(72)
    .refine((value) => Buffer.byteLength(value, "utf8") <= 72, {
      message: "Password terlalu panjang.",
    }),
}).strict();
