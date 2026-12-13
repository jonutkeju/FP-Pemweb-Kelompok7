import type { Request, Response } from "express";
import type { Prisma } from "@prisma/client";
import prisma from "../prisma.js";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import {
  getCanteenOperatingMode,
  isCanteenOpenNow,
  isTenantOpenNow,
} from "../services/canteenTimeService.js";
import { HttpError } from "../utils/httpError.js";

function parsePositiveInt(raw: unknown, fieldName: string): number {
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new HttpError(400, `${fieldName} tidak valid.`);
  }
  return parsed;
}

function getQueryString(query: Request["query"], key: string): string {
  const raw = query[key];
  if (raw === undefined) return "";
  if (typeof raw !== "string") {
    throw new HttpError(400, `Parameter ${key} tidak valid.`);
  }
  return raw.trim();
}

function parseCategoryFilter(raw: string): number | undefined {
  if (!raw) return undefined;
  const categoryId = Number(raw);
  if (!Number.isSafeInteger(categoryId) || categoryId < 1) {
    throw new HttpError(400, "Filter categoryId tidak valid.");
  }
  return categoryId;
}

function parsePagination(query: Request["query"]) {
  const parse = (raw: unknown, fallback: number, max: number, label: string) => {
    if (raw === undefined) return fallback;
    if (typeof raw !== "string" || !/^\d+$/.test(raw)) {
      throw new HttpError(400, `${label} tidak valid.`);
    }
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < 1 || value > max) {
      throw new HttpError(400, `${label} tidak valid.`);
    }
    return value;
  };
  const page = parse(query.page, 1, 1_000_000, "Halaman");
  const limit = parse(query.limit, 20, 100, "Batas data");
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

export async function getCustomerProfile(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const canteenMode = await getCanteenOperatingMode();
  const canteenOpen = isCanteenOpenNow(canteenMode);

  res.status(200).json({
    user,
    canteenOpen,
    canteenMode,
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
  const search = getQueryString(req.query, "search");
  const categoryId = parseCategoryFilter(getQueryString(req.query, "categoryId"));
  const isOpenParam = getQueryString(req.query, "isOpen");
  const sortByParam = getQueryString(req.query, "sortBy");
  const orderParam = getQueryString(req.query, "order");
  if (isOpenParam && isOpenParam !== "true" && isOpenParam !== "false") {
    throw new HttpError(400, "Filter isOpen tidak valid.");
  }
  if (sortByParam && sortByParam !== "createdAt" && sortByParam !== "name") {
    throw new HttpError(400, "Kolom pengurutan Tenant tidak valid.");
  }
  if (orderParam && orderParam !== "asc" && orderParam !== "desc") {
    throw new HttpError(400, "Urutan data tidak valid.");
  }
  const sortBy = sortByParam === "createdAt" ? "createdAt" : "name";
  const sortOrder = orderParam === "desc" ? "desc" : "asc";
  const { page, limit, skip } = parsePagination(req.query);
  const canteenMode = await getCanteenOperatingMode();
  const canteenOpen = isCanteenOpenNow(canteenMode);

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
  };
  if (isOpenParam) {
    if (canteenMode === "FORCE_OPEN") {
      if (isOpenParam === "false") where.id = { in: [] };
    } else if (canteenMode === "FORCE_CLOSED" || !canteenOpen) {
      if (isOpenParam === "true") where.id = { in: [] };
    } else {
      where.isOpen = isOpenParam === "true";
    }
  }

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
      isOpen: isTenantOpenNow(tenant.isOpen, canteenMode),
      configuredIsOpen: tenant.isOpen,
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
  const search = getQueryString(req.query, "search");
  const categoryId = parseCategoryFilter(getQueryString(req.query, "categoryId"));
  const sortByParam = getQueryString(req.query, "sortBy");
  const orderParam = getQueryString(req.query, "order");
  if (sortByParam && sortByParam !== "price" && sortByParam !== "name") {
    throw new HttpError(400, "Kolom pengurutan menu tidak valid.");
  }
  if (orderParam && orderParam !== "asc" && orderParam !== "desc") {
    throw new HttpError(400, "Urutan data tidak valid.");
  }
  const sortBy = sortByParam === "price" ? "price" : "name";
  const sortOrder = orderParam === "desc" ? "desc" : "asc";
  const { page, limit, skip } = parsePagination(req.query);
  const canteenMode = await getCanteenOperatingMode();
  const canteenOpen = isCanteenOpenNow(canteenMode);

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

  const [total, menus] = await Promise.all([
    prisma.menu.count({ where: menuWhere }),
    prisma.menu.findMany({
      where: menuWhere,
      orderBy: [{ isAvailable: "desc" }, { [sortBy]: sortOrder }, { id: "asc" }],
      skip,
      take: limit,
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
    }),
  ]);

  res.status(200).json({
    canteenOpen,
    tenant: {
      ...tenant,
      isOpen: isTenantOpenNow(tenant.isOpen, canteenMode),
      configuredIsOpen: tenant.isOpen,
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
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
