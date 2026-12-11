import type { Request, Response } from "express";
import prisma from "../prisma.js";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { getJakartaDayBounds } from "../services/canteenTimeService.js";
import { HttpError } from "../utils/httpError.js";

function parseCategoryId(raw: unknown): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) {
    throw new HttpError(400, "ID Kategori tidak valid.");
  }
  return id;
}

export async function getAdminDashboard(_req: Request, res: Response): Promise<void> {
  const { start, end, dateLabel } = getJakartaDayBounds();

  const [
    pendingApplications,
    activeTenants,
    openTenants,
    suspendedTenants,
    activeCustomers,
    totalCategories,
    todayOrderGroups,
    allTimeOrderGroups,
    recentAuditLogs,
  ] = await Promise.all([
    prisma.tenantApplication.count({ where: { status: "PENDING" } }),
    prisma.tenant.count({ where: { user: { status: "ACTIVE" } } }),
    prisma.tenant.count({ where: { isOpen: true, user: { status: "ACTIVE" } } }),
    prisma.tenant.count({ where: { user: { status: "SUSPENDED" } } }),
    prisma.user.count({ where: { role: "USER", status: "ACTIVE" } }),
    prisma.category.count(),
    prisma.order.groupBy({
      by: ["status"],
      where: { createdAt: { gte: start, lte: end } },
      _count: { _all: true },
      _sum: { totalPrice: true },
    }),
    prisma.order.groupBy({
      by: ["status"],
      _count: { _all: true },
      _sum: { totalPrice: true },
    }),
    prisma.adminAuditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        admin: { select: { id: true, name: true, email: true } },
      },
    }),
  ]);

  const statusCountsToday = {
    Pending: 0,
    Ordered: 0,
    Processed: 0,
    Ready: 0,
    Canceled: 0,
  };
  let todayValidTransactions = 0;
  let todayRevenue = 0;

  for (const row of todayOrderGroups) {
    statusCountsToday[row.status] = row._count._all;
    if (row.status === "Ordered" || row.status === "Processed" || row.status === "Ready") {
      todayValidTransactions += row._count._all;
      todayRevenue += row._sum.totalPrice ?? 0;
    }
  }

  let allTimeValidTransactions = 0;
  let allTimeRevenue = 0;
  for (const row of allTimeOrderGroups) {
    if (row.status === "Ordered" || row.status === "Processed" || row.status === "Ready") {
      allTimeValidTransactions += row._count._all;
      allTimeRevenue += row._sum.totalPrice ?? 0;
    }
  }

  res.status(200).json({
    date: dateLabel,
    metrics: {
      pendingApplications,
      activeTenants,
      openTenants,
      suspendedTenants,
      activeCustomers,
      totalCategories,
      today: {
        validTransactions: todayValidTransactions,
        revenue: todayRevenue,
        byStatus: statusCountsToday,
      },
      allTime: {
        validTransactions: allTimeValidTransactions,
        revenue: allTimeRevenue,
      },
    },
    recentAuditLogs,
  });
}

export async function listCategories(req: Request, res: Response): Promise<void> {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

  const categories = await prisma.category.findMany({
    where: search
      ? { name: { contains: search, mode: "insensitive" } }
      : undefined,
    orderBy: { name: "asc" },
    include: {
      _count: {
        select: { menus: true },
      },
    },
  });

  res.status(200).json({
    categories: categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      menuCount: cat._count.menus,
      createdAt: cat.createdAt,
      updatedAt: cat.updatedAt,
    })),
  });
}

export async function createCategory(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const { name } = req.body as { name: string };

  const duplicate = await prisma.category.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });
  if (duplicate) {
    throw new HttpError(409, "Kategori dengan nama tersebut sudah ada.");
  }

  const created = await prisma.$transaction(async (tx) => {
    const category = await tx.category.create({
      data: { name },
    });

    await tx.adminAuditLog.create({
      data: {
        adminId: user.id,
        action: "CREATE_CATEGORY",
        objectType: "Category",
        objectId: String(category.id),
        details: { name: category.name },
      },
    });

    return category;
  });

  res.status(201).json({
    message: "Kategori berhasil ditambahkan.",
    category: {
      id: created.id,
      name: created.name,
      menuCount: 0,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    },
  });
}

export async function updateCategory(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const categoryId = parseCategoryId(req.params.id);
  const { name } = req.body as { name: string };

  const existing = await prisma.category.findUnique({
    where: { id: categoryId },
    include: { _count: { select: { menus: true } } },
  });
  if (!existing) {
    throw new HttpError(404, "Kategori tidak ditemukan.");
  }

  const duplicate = await prisma.category.findFirst({
    where: {
      id: { not: categoryId },
      name: { equals: name, mode: "insensitive" },
    },
    select: { id: true },
  });
  if (duplicate) {
    throw new HttpError(409, "Kategori dengan nama tersebut sudah ada.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const category = await tx.category.update({
      where: { id: categoryId },
      data: { name },
    });

    await tx.adminAuditLog.create({
      data: {
        adminId: user.id,
        action: "UPDATE_CATEGORY",
        objectType: "Category",
        objectId: String(category.id),
        details: { oldName: existing.name, newName: category.name },
      },
    });

    return category;
  });

  res.status(200).json({
    message: "Kategori berhasil diperbarui.",
    category: {
      id: updated.id,
      name: updated.name,
      menuCount: existing._count.menus,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    },
  });
}

export async function deleteCategory(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const categoryId = parseCategoryId(req.params.id);

  const existing = await prisma.category.findUnique({
    where: { id: categoryId },
    include: { _count: { select: { menus: true } } },
  });
  if (!existing) {
    throw new HttpError(404, "Kategori tidak ditemukan.");
  }

  if (existing._count.menus > 0) {
    throw new HttpError(
      409,
      `Kategori "${existing.name}" masih digunakan oleh ${existing._count.menus} menu dan tidak dapat dihapus.`,
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.category.delete({ where: { id: categoryId } });

    await tx.adminAuditLog.create({
      data: {
        adminId: user.id,
        action: "DELETE_CATEGORY",
        objectType: "Category",
        objectId: String(categoryId),
        details: { name: existing.name },
      },
    });
  });

  res.status(200).json({ message: "Kategori berhasil dihapus." });
}