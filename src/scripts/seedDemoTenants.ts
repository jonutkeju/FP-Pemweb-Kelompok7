import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import prisma from "../prisma.js";

async function ensureCategory(name: string) {
  const existing = await prisma.category.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
  });
  if (existing) return existing;
  return prisma.category.create({ data: { name } });
}

async function main(): Promise<void> {
  const demoPassword =
    process.env.DEMO_TENANT_PASSWORD?.trim() ||
    `Demo#${randomBytes(6).toString("hex")}`;
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  const catFood = await ensureCategory("Makanan Berat");
  const catDrink = await ensureCategory("Minuman");
  const catSnack = await ensureCategory("Camilan");

  const demoTenants = [
    {
      tenantId: "GC-001",
      prefix: "GC",
      name: "Gold Chick",
      email: "goldchick.demo@lunchmate.local",
      description: "Spesialis ayam geprek, katsu, dan minuman segar kantin.",
      menus: [
        {
          name: "Ayam Geprek Crispy",
          description: "Ayam fillet crispy dengan sambal bawang segar + nasi hangat.",
          price: 18000,
          categoryId: catFood.id,
          addonGroups: [
            {
              category: "Level Pedas",
              options: [
                { name: "Tidak Pedas", extraPrice: 0 },
                { name: "Sedang", extraPrice: 0 },
                { name: "Ekstra Pedas", extraPrice: 2000 },
              ],
            },
            {
              category: "Topping",
              options: [
                { name: "Telur Ceplok", extraPrice: 4000 },
                { name: "Keju Mozzarella", extraPrice: 5000 },
              ],
            },
          ],
        },
        {
          name: "Chicken Katsu Bowl",
          description: "Rice bowl ayam katsu renyah dengan saus teriyaki.",
          price: 22000,
          categoryId: catFood.id,
          addonGroups: [],
        },
        {
          name: "Es Teh Manis",
          description: "Teh melati dingin ukuran jumbo.",
          price: 5000,
          categoryId: catDrink.id,
          addonGroups: [
            {
              category: "Gula",
              options: [
                { name: "Less", extraPrice: 0 },
                { name: "Normal", extraPrice: 0 },
                { name: "More", extraPrice: 0 },
              ],
            },
          ],
        },
      ],
    },
    {
      tenantId: "KK-001",
      prefix: "KK",
      name: "Kedai Kopi Kampus",
      email: "kedaikopi.demo@lunchmate.local",
      description: "Kopi susu gula aren, matcha, dan roti bakar hangat.",
      menus: [
        {
          name: "Es Kopi Susu Gula Aren",
          description: "Espresso house blend dengan susu segar dan gula aren.",
          price: 16000,
          categoryId: catDrink.id,
          addonGroups: [
            {
              category: "Level Gula",
              options: [
                { name: "Less Sugar", extraPrice: 0 },
                { name: "Normal", extraPrice: 0 },
              ],
            },
            {
              category: "Tambahan",
              options: [
                { name: "Extra Espresso Shot", extraPrice: 4000 },
                { name: "Oat Milk", extraPrice: 5000 },
              ],
            },
          ],
        },
        {
          name: "Roti Bakar Coklat Keju",
          description: "Roti panggang isi coklat lumer dan parutan keju.",
          price: 14000,
          categoryId: catSnack.id,
          addonGroups: [],
        },
      ],
    },
  ];

  const createdAccounts: Array<{
    name: string;
    tenantId: string;
    email: string;
    passwordNote: string;
  }> = [];

  for (const spec of demoTenants) {
    const existingTenant = await prisma.tenant.findFirst({
      where: {
        OR: [{ tenantId: spec.tenantId }, { prefix: spec.prefix }],
      },
      include: { user: true },
    });

    if (existingTenant) {
      await prisma.tenant.update({
        where: { id: existingTenant.id },
        data: { isOpen: true },
      });
      if (process.env.DEMO_TENANT_PASSWORD?.trim()) {
        await prisma.user.update({
          where: { id: existingTenant.userId },
          data: { passwordHash },
        });
      }
      createdAccounts.push({
        name: existingTenant.name,
        tenantId: existingTenant.tenantId,
        email: existingTenant.user.email,
        passwordNote: process.env.DEMO_TENANT_PASSWORD?.trim()
          ? demoPassword
          : "(sudah ada sebelumnya; jalankan dengan DEMO_TENANT_PASSWORD=... untuk reset)",
      });
      continue;
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: spec.email },
    });
    if (existingUser) {
      continue;
    }

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: spec.name,
          email: spec.email,
          passwordHash,
          role: "TENANT",
          status: "ACTIVE",
        },
      });

      const application = await tx.tenantApplication.create({
        data: {
          applicantName: spec.name,
          email: spec.email,
          status: "APPROVED",
          reviewedAt: new Date(),
        },
      });

      const tenant = await tx.tenant.create({
        data: {
          tenantId: spec.tenantId,
          prefix: spec.prefix,
          name: spec.name,
          description: spec.description,
          isOpen: true,
          userId: user.id,
          applicationId: application.id,
        },
      });

      for (const menuSpec of spec.menus) {
        await tx.menu.create({
          data: {
            tenantId: tenant.id,
            name: menuSpec.name,
            description: menuSpec.description,
            price: menuSpec.price,
            isAvailable: true,
            categories: {
              create: [{ categoryId: menuSpec.categoryId }],
            },
            addonGroups: {
              create: menuSpec.addonGroups.map((grp) => ({
                category: grp.category,
                isAvailable: true,
                options: {
                  create: grp.options.map((opt) => ({
                    name: opt.name,
                    extraPrice: opt.extraPrice,
                    isAvailable: true,
                  })),
                },
              })),
            },
          },
        });
      }

      return tenant;
    });

    createdAccounts.push({
      name: created.name,
      tenantId: created.tenantId,
      email: spec.email,
      passwordNote: demoPassword,
    });
  }

  console.info("Fixture Tenant demo siap:");
  for (const acc of createdAccounts) {
    console.info(
      `- ${acc.name} | Tenant ID: ${acc.tenantId} | E-mail: ${acc.email} | Password: ${acc.passwordNote}`,
    );
  }
}

main()
  .catch((error: unknown) => {
    console.error("Gagal membuat fixture tenant demo:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
