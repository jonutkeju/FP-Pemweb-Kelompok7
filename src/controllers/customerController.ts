import type { Request, Response } from "express";
import type { Prisma } from "@prisma/client";
import prisma from "../prisma.js";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { isCanteenOpenNow } from "../services/canteenTimeService.js";
import { HttpError } from "../utils/httpError.js";

function parsePositiveInt(raw: unknown, fieldName: string): number {
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new HttpError(400, `${fieldName} tidak valid.`);
  }
  return parsed;
}

function parsePagination(query: Request["query"]) {
  const page = Math.max(1, Number.parseInt(String(query.page ?? "1"), 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(String(query.limit ?? "20"), 10) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

export async function getCustomerProfile(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const canteenOpen = isCanteenOpenNow();

  res.status(200).json({
    user,
    canteenOpen,
    operatingHours: "07:00 - 19:00 WIB",
  });
}

export async function updateCustomerProfile(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const { name } = req.body as { name: string };

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { name },
    select: { id: true, name: true, email: true, role: true },
  });

  res.status(200).json({
    message: "Nama customer berhasil diperbarui.",
    user: updated,
  });
}

export async function listCustomerCategories(_req: Request, res: Response): Promise<void> {
  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  res.status(200).json({ categories });
}

export async function listCustomerTenants(req: Request, res: Response): Promise<void> {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const categoryId = req.query.categoryId ? Number(req.query.categoryId) : undefined;
  const isOpenParam = req.query.isOpen;
  const sortBy = req.query.sortBy === "createdAt" ? "createdAt" : "name";
  const sortOrder = req.query.order === "desc" ? "desc" : "asc";
  const { page, limit, skip } = parsePagination(req.query);
  const canteenOpen = isCanteenOpenNow();

  const where: Prisma.TenantWhereInput = {
    user: { status: "ACTIVE" },
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
            { prefix: { contains: search, mode: "insensitive" } },
            { menus: { some: { name: { contains: search, mode: "insensitive" } } } },
          ],
        }
      : {}),
    ...(categoryId && Number.isInteger(categoryId)
      ? {
          menus: {
            some: {
              categories: { some: { categoryId } },
            },
          },
        }
      : {}),
    ...(isOpenParam === "true"
      ? { isOpen: true }
      : isOpenParam === "false"
        ? { isOpen: false }
        : {}),
  };

  const [total, tenants] = await Promise.all([
    prisma.tenant.count({ where }),
    prisma.tenant.findMany({
      where,
      orderBy: [{ [sortBy]: sortOrder }, { id: "asc" }],
      skip,
      take: limit,
      select: {
        id: true,
        tenantId: true,
        prefix: true,
        name: true,
        description: true,
        isOpen: true,
        _count: {
          select: {
            menus: { where: { isAvailable: true } },
          },
        },
        menus: {
          where: { isAvailable: true },
          select: {
            categories: {
              select: {
                category: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    }),
  ]);

  const data = tenants.map((tenant) => {
    const categoryMap = new Map<number, { id: number; name: string }>();
    for (const menu of tenant.menus) {
      for (const mc of menu.categories) {
        categoryMap.set(mc.category.id, mc.category);
      }
    }

    return {
      id: tenant.id,
      tenantId: tenant.tenantId,
      prefix: tenant.prefix,
      name: tenant.name,
      description: tenant.description,
      isOpen: canteenOpen && tenant.isOpen,
      availableMenuCount: tenant._count.menus,
      categories: Array.from(categoryMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    };
  });

  res.status(200).json({
    canteenOpen,
    operatingHours: "07:00 - 19:00 WIB",
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function getCustomerTenantMenus(req: Request, res: Response): Promise<void> {
  const tenantId = parsePositiveInt(req.params.id, "ID Tenant");
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const categoryId = req.query.categoryId ? Number(req.query.categoryId) : undefined;
  const sortBy = req.query.sortBy === "price" || req.query.sortBy === "name" ? req.query.sortBy : "name";
  const sortOrder = req.query.order === "desc" ? "desc" : "asc";
  const canteenOpen = isCanteenOpenNow();

  const tenant = await prisma.tenant.findFirst({
    where: {
      id: tenantId,
      user: { status: "ACTIVE" },
    },
    select: {
      id: true,
      tenantId: true,
      prefix: true,
      name: true,
      description: true,
      isOpen: true,
    },
  });

  if (!tenant) {
    throw new HttpError(404, "Tenant tidak ditemukan atau sedang tidak aktif.");
  }

  const menuWhere: Prisma.MenuWhereInput = {
    tenantId: tenant.id,
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(categoryId && Number.isInteger(categoryId)
      ? { categories: { some: { categoryId } } }
      : {}),
  };

  const menus = await prisma.menu.findMany({
    where: menuWhere,
    orderBy: [{ isAvailable: "desc" }, { [sortBy]: sortOrder }, { id: "asc" }],
    include: {
      categories: {
        include: { category: { select: { id: true, name: true } } },
      },
      addonGroups: {
        orderBy: { id: "asc" },
        include: {
          options: { orderBy: { id: "asc" } },
        },
      },
    },
  });

  res.status(200).json({
    canteenOpen,
    tenant: {
      ...tenant,
      isOpen: canteenOpen && tenant.isOpen,
    },
    menus: menus.map((menu) => ({
      id: menu.id,
      tenantId: menu.tenantId,
      name: menu.name,
      description: menu.description,
      price: menu.price,
      isAvailable: menu.isAvailable,
      categories: menu.categories.map((mc) => mc.category),
      addonGroups: menu.addonGroups.map((group) => ({
        id: group.id,
        category: group.category,
        isAvailable: group.isAvailable,
        options: group.options,
      })),
    })),
  });
}
