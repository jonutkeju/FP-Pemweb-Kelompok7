import { z } from "zod";

const email = z
  .string()
  .trim()
  .email({ message: "E-mail ini sudah terpakai atau invalid" })
  .transform((value) => value.toLowerCase());

const loginPassword = z
  .string()
  .min(1, { message: "Password wajib diisi." })
  .max(72)
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, {
    message: "Password terlalu panjang.",
  });

export const customerRegistrationSchema = z.object({
  name: z.string().trim().min(1, { message: "Nama wajib diisi." }).max(100),
  email,
  password: z
    .string()
    .min(8, { message: "Password minimal 8 karakter." })
    .max(72)
    .refine((value) => Buffer.byteLength(value, "utf8") <= 72, {
      message: "Password terlalu panjang.",
    }),
}).strict();

export const customerLoginSchema = z.object({
  email,
  password: loginPassword,
}).strict();

export const tenantLoginSchema = z.object({
  tenantId: z.string().trim().min(1, { message: "Tenant ID wajib diisi." }).max(100),
  email,
  password: loginPassword,
}).strict();

export const tenantApplicationSchema = z.object({
  name: z.string().trim().min(1, { message: "Nama tenant wajib diisi." }).max(100),
  email,
}).strict();

export const adminChallengeSchema = z.object({
  email,
  password: loginPassword,
}).strict();

export const adminVerifySchema = z.object({
  challengeId: z.string().min(1).max(128),
  code: z.string().trim().min(1).max(64),
}).strict();

export const adminCancelSchema = z.object({
  challengeId: z.string().min(1).max(128),
}).strict();
