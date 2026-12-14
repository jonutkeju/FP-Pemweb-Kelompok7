import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import bcrypt from "bcryptjs";
import prisma from "../prisma.js";
import { assertInteractiveTerminal, readHiddenInput } from "./terminalInput.js";

async function main(): Promise<void> {
  assertInteractiveTerminal();

  const terminal = createInterface({ input: stdin, output: stdout });
  let email: string;
  try {
    email = (await terminal.question("E-mail Admin: ")).trim().toLowerCase();
  } finally {
    terminal.close();
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Format e-mail tidak valid.");
  }

  const password = await readHiddenInput("Password Admin baru (minimal 8 karakter): ");
  const confirmation = await readHiddenInput("Ulangi password Admin baru: ");
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Password harus memiliki 8-72 byte.");
  }
  if (password !== confirmation) {
    throw new Error("Konfirmasi password tidak cocok.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction(async (transaction) => {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(771204911)`;

    const admins = await transaction.user.findMany({
      where: { role: "ADMIN" },
      select: { id: true, email: true },
      take: 2,
    });
    if (admins.length !== 1) {
      throw new Error("Reset hanya bisa dilakukan jika tepat satu akun Admin terdaftar.");
    }

    const [admin] = admins;
    if (admin.email !== email) {
      throw new Error("E-mail tidak cocok dengan akun Admin.");
    }

    const updated = await transaction.user.updateMany({
      where: { id: admin.id, role: "ADMIN" },
      data: { passwordHash },
    });
    if (updated.count !== 1) {
      throw new Error("Akun Admin berubah selama proses reset. Coba kembali.");
    }

    await transaction.adminOtp.updateMany({
      where: { adminId: admin.id, usedAt: null, invalidatedAt: null },
      data: { invalidatedAt: new Date() },
    });
  });

  console.info("Password Admin berhasil diperbarui.");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Reset password Admin gagal.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
