import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import bcrypt from "bcryptjs";
import prisma from "../prisma.js";

function readHiddenInput(prompt: string): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    return Promise.reject(new Error("Admin provisioning requires an interactive terminal."));
  }

  return new Promise((resolve, reject) => {
    let value = "";
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();

    const finish = (error?: Error) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off("data", onData);
      stdout.write("\n");
      if (error) {
        reject(error);
      } else {
        resolve(value);
      }
    };

    const onData = (chunk: Buffer) => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\u0003") {
          finish(new Error("Provisioning dibatalkan."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          return;
        }
        if (character === "\u0008" || character === "\u007f") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            stdout.write("\b \b");
          }
          continue;
        }
        if (character >= " ") {
          value += character;
          stdout.write("*");
        }
      }
    };

    stdin.on("data", onData);
  });
}

async function main(): Promise<void> {
  const terminal = createInterface({ input: stdin, output: stdout });
  const name = (await terminal.question("Nama Admin: ")).trim();
  const email = (await terminal.question("E-mail Admin: ")).trim().toLowerCase();
  terminal.close();

  if (!name || name.length > 100) {
    throw new Error("Nama Admin wajib diisi (maksimal 100 karakter).");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Format e-mail tidak valid.");
  }
  const password = await readHiddenInput("Password Admin (minimal 8 karakter): ");
  const confirmation = await readHiddenInput("Ulangi password Admin: ");
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Password harus memiliki 8-72 byte.");
  }
  if (password !== confirmation) {
    throw new Error("Konfirmasi password tidak cocok.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction(async (transaction) => {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(771204911)`;
    const adminCount = await transaction.user.count({ where: { role: "ADMIN" } });
    if (adminCount !== 0) {
      throw new Error("Admin sudah diprovisikan; proses dihentikan.");
    }

    if (await transaction.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new Error("E-mail sudah terdaftar pada akun lain.");
    }

    await transaction.user.create({
      data: { name, email, passwordHash, role: "ADMIN" },
    });
  });
  console.info("Akun Admin berhasil diprovisikan.");
}

main()
  .catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : "Admin provisioning gagal.",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
