import type { Request, Response } from "express";
import type { Prisma } from "@prisma/client";
import prisma from "../prisma.js";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import {
  formatQueueId,
  formatQueueSuffix,
  getCanteenOperatingMode,
  getJakartaDayBounds,
  getQueueServiceDate,
  isCanteenOpenNow,
  isTenantOpenNow,
} from "../services/canteenTimeService.js";
import {
  sendOrderCancellationEmail,
  sendOrderReceiptEmail,
} from "../services/emailService.js";
import { HttpError } from "../utils/httpError.js";

async function getOwnedTenant(userId: number) {
  const tenant = await prisma.tenant.findUnique({
    where: { userId },
    include: {
      user: { select: { id: true, name: true, email: true, status: true } },
    },
  });

  if (!tenant) {
    throw new HttpError(404, "Profil tenant tidak ditemukan.");
  }

  return tenant;
}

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

function formatMenuResponse(menu: {
  id: number;
  tenantId: number;
  name: string;
  description: string | null;
  price: number;
  isAvailable: boolean;
  createdAt: Date;
  updatedAt: Date;
  categories: Array<{ category: { id: number; name: string } }>;
  addonGroups: Array<{
    id: number;
    category: string;
    isAvailable: boolean;
    options: Array<{
      id: number;
      name: string;
      extraPrice: number;
      isAvailable: boolean;
    }>;
  }>;
}) {
  return {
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
    createdAt: menu.createdAt,
    updatedAt: menu.updatedAt,
  };
}

// ============================================================================
// 1. PROFIL & STATUS BUKA/TUTUP TOKO
// ============================================================================

export async function getTenantProfile(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const tenant = await getOwnedTenant(user.id);
  const canteenMode = await getCanteenOperatingMode();
  const canteenOpen = isCanteenOpenNow(canteenMode);

  res.status(200).json({
    tenant: {
      id: tenant.id,
      tenantId: tenant.tenantId,
      prefix: tenant.prefix,
      name: tenant.name,
      description: tenant.description,
      isOpen: isTenantOpenNow(tenant.isOpen, canteenMode),
      configuredIsOpen: tenant.isOpen,
      canteenOpen,
      operatingMode: canteenMode,
      operatingHours: "07:00 - 19:00 WIB",
      owner: tenant.user,
    },
  });
}

export async function updateTenantStatus(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const { isOpen } = req.body as { isOpen: boolean };
  const tenant = await getOwnedTenant(user.id);
  const canteenMode = await getCanteenOperatingMode();

  if (canteenMode !== "SCHEDULED") {
    throw new HttpError(409, "Status toko sedang dipaksa oleh Admin dan tidak dapat diubah.");
  }

  if (isOpen && !isCanteenOpenNow(canteenMode)) {
    throw new HttpError(
      400,
      "Kantin tutup pada pukul 19:00 hingga 07:00 WIB. Toko tidak dapat dibuka di luar jam operasional.",
    );
  }

  const updated = await prisma.tenant.update({
    where: { id: tenant.id },
    data: { isOpen },
    select: {
      id: true,
      tenantId: true,
      prefix: true,
      name: true,
      isOpen: true,
    },
  });

  res.status(200).json({
    message: updated.isOpen ? "Toko berhasil dibuka." : "Toko berhasil ditutup.",
    tenant: {
      ...updated,
      configuredIsOpen: updated.isOpen,
      canteenOpen: isCanteenOpenNow(canteenMode),
      operatingMode: canteenMode,
    },
  });
}

export async function getGlobalCategories(_req: Request, res: Response): Promise<void> {
  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  res.status(200).json({ categories });
}

// ============================================================================
// 2. CRUD MENU & ADD-ONS
// ============================================================================

export async function listTenantMenus(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const tenant = await getOwnedTenant(user.id);

  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const categoryId = req.query.categoryId ? Number(req.query.categoryId) : undefined;
  const availableParam = req.query.isAvailable;
  const sortBy = req.query.sortBy === "price" || req.query.sortBy === "name" ? req.query.sortBy : "createdAt";
  const order = req.query.order === "asc" ? "asc" : "desc";
  const { page, limit, skip } = parsePagination(req.query);

  const where: Prisma.MenuWhereInput = {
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
    ...(availableParam === "true"
      ? { isAvailable: true }
      : availableParam === "false"
        ? { isAvailable: false }
        : {}),
  };

  const [total, menus] = await Promise.all([
    prisma.menu.count({ where }),
    prisma.menu.findMany({
      where,
      orderBy: { [sortBy]: order },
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
    data: menus.map(formatMenuResponse),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function createTenantMenu(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const tenant = await getOwnedTenant(user.id);

  const { name, description, price, isAvailable, categoryIds, addonGroups } = req.body as {
    name: string;
    description?: string | null;
    price: number;
    isAvailable: boolean;
    categoryIds: number[];
    addonGroups: Array<{
      category: string;
      isAvailable: boolean;
      options: Array<{ name: string; extraPrice: number; isAvailable: boolean }>;
    }>;
  };

  const uniqueCategoryIds = [...new Set(categoryIds)];
  if (uniqueCategoryIds.length > 0) {
    const existingCount = await prisma.category.count({
      where: { id: { in: uniqueCategoryIds } },
    });
    if (existingCount !== uniqueCategoryIds.length) {
      throw new HttpError(400, "Sebagian kategori yang dipilih tidak ditemukan.");
    }
  }

  const created = await prisma.menu.create({
    data: {
      tenantId: tenant.id,
      name,
      description: description?.trim() || null,
      price,
      isAvailable,
      ...(uniqueCategoryIds.length > 0
        ? {
            categories: {
              create: uniqueCategoryIds.map((categoryId) => ({ categoryId })),
            },
          }
        : {}),
      ...(addonGroups.length > 0
        ? {
            addonGroups: {
              create: addonGroups.map((group) => ({
                category: group.category,
                isAvailable: group.isAvailable,
                options: {
                  create: group.options.map((opt) => ({
                    name: opt.name,
                    extraPrice: opt.extraPrice,
                    isAvailable: opt.isAvailable,
                  })),
                },
              })),
            },
          }
        : {}),
    },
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

  res.status(201).json({
    message: "Menu berhasil ditambahkan.",
    menu: formatMenuResponse(created),
  });
}

export async function updateTenantMenu(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const tenant = await getOwnedTenant(user.id);
  const menuId = parsePositiveInt(req.params.id, "ID Menu");

  const existing = await prisma.menu.findFirst({
    where: { id: menuId, tenantId: tenant.id },
    select: { id: true },
  });
  if (!existing) {
    throw new HttpError(404, "Menu tidak ditemukan.");
  }

  const { name, description, price, isAvailable, categoryIds, addonGroups } = req.body as {
    name?: string;
    description?: string | null;
    price?: number;
    isAvailable?: boolean;
    categoryIds?: number[];
    addonGroups?: Array<{
      category: string;
      isAvailable: boolean;
      options: Array<{ name: string; extraPrice: number; isAvailable: boolean }>;
    }>;
  };

  const uniqueCategoryIds = categoryIds ? [...new Set(categoryIds)] : undefined;
  if (uniqueCategoryIds && uniqueCategoryIds.length > 0) {
    const existingCount = await prisma.category.count({
      where: { id: { in: uniqueCategoryIds } },
    });
    if (existingCount !== uniqueCategoryIds.length) {
      throw new HttpError(400, "Sebagian kategori yang dipilih tidak ditemukan.");
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (uniqueCategoryIds !== undefined) {
      await tx.menuCategory.deleteMany({ where: { menuId } });
      if (uniqueCategoryIds.length > 0) {
        await tx.menuCategory.createMany({
          data: uniqueCategoryIds.map((categoryId) => ({ menuId, categoryId })),
        });
      }
    }

    if (addonGroups !== undefined) {
      await tx.addOnGroup.deleteMany({ where: { menuId } });
      for (const group of addonGroups) {
        await tx.addOnGroup.create({
          data: {
            menuId,
            category: group.category,
            isAvailable: group.isAvailable,
            options: {
              create: group.options.map((opt) => ({
                name: opt.name,
                extraPrice: opt.extraPrice,
                isAvailable: opt.isAvailable,
              })),
            },
          },
        });
      }
    }

    return tx.menu.update({
      where: { id: menuId },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(description !== undefined ? { description: description?.trim() || null } : {}),
        ...(price !== undefined ? { price } : {}),
        ...(isAvailable !== undefined ? { isAvailable } : {}),
      },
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
  });

  res.status(200).json({
    message: "Menu berhasil diperbarui.",
    menu: formatMenuResponse(updated),
  });
}

export async function toggleMenuAvailability(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const tenant = await getOwnedTenant(user.id);
  const menuId = parsePositiveInt(req.params.id, "ID Menu");
  const { isAvailable } = req.body as { isAvailable: boolean };

  const existing = await prisma.menu.findFirst({
    where: { id: menuId, tenantId: tenant.id },
    select: { id: true },
  });
  if (!existing) {
    throw new HttpError(404, "Menu tidak ditemukan.");
  }

  const updated = await prisma.menu.update({
    where: { id: menuId },
    data: { isAvailable },
    select: { id: true, name: true, isAvailable: true },
  });

  res.status(200).json({
    message: updated.isAvailable ? "Menu ditandai tersedia." : "Menu ditandai habis.",
    menu: updated,
  });
}

export async function toggleAddOnGroupAvailability(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const tenant = await getOwnedTenant(user.id);
  const groupId = parsePositiveInt(req.params.groupId, "ID Grup Add-on");
  const { isAvailable } = req.body as { isAvailable: boolean };

  const group = await prisma.addOnGroup.findFirst({
    where: { id: groupId, menu: { tenantId: tenant.id } },
    select: { id: true },
  });
  if (!group) {
    throw new HttpError(404, "Grup add-on tidak ditemukan.");
  }

  const updated = await prisma.addOnGroup.update({
    where: { id: groupId },
    data: { isAvailable },
    select: { id: true, category: true, isAvailable: true },
  });

  res.status(200).json({
    message: "Status ketersediaan grup add-on berhasil diperbarui.",
    addonGroup: updated,
  });
}

export async function toggleAddOnOptionAvailability(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const tenant = await getOwnedTenant(user.id);
  const optionId = parsePositiveInt(req.params.optionId, "ID Opsi Add-on");
  const { isAvailable } = req.body as { isAvailable: boolean };

  const option = await prisma.addOnOption.findFirst({
    where: { id: optionId, group: { menu: { tenantId: tenant.id } } },
    select: { id: true },
  });
  if (!option) {
    throw new HttpError(404, "Opsi add-on tidak ditemukan.");
  }

  const updated = await prisma.addOnOption.update({
    where: { id: optionId },
    data: { isAvailable },
    select: { id: true, name: true, extraPrice: true, isAvailable: true },
  });

  res.status(200).json({
    message: "Status ketersediaan opsi add-on berhasil diperbarui.",
    addonOption: updated,
  });
}

export async function deleteTenantMenu(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const tenant = await getOwnedTenant(user.id);
  const menuId = parsePositiveInt(req.params.id, "ID Menu");

  const existing = await prisma.menu.findFirst({
    where: { id: menuId, tenantId: tenant.id },
    select: { id: true },
  });
  if (!existing) {
    throw new HttpError(404, "Menu tidak ditemukan.");
  }

  await prisma.menu.delete({ where: { id: menuId } });
  res.status(200).json({ message: "Menu berhasil dihapus." });
}

// ============================================================================
// 3. DAFTAR & DETAIL ORDER + TRANSISI STATUS & QUEUE ID
// ============================================================================

const TENANT_VISIBLE_STATUSES = ["Ordered", "Processed", "Ready", "Canceled"] as const;
type TenantVisibleStatus = (typeof TENANT_VISIBLE_STATUSES)[number];

export async function listTenantOrders(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const tenant = await getOwnedTenant(user.id);

  const statusParam = typeof req.query.status === "string" ? req.query.status : undefined;
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const sortOrder = req.query.order === "asc" ? "asc" : "desc";
  const { page, limit, skip } = parsePagination(req.query);

  if (statusParam && !TENANT_VISIBLE_STATUSES.includes(statusParam as TenantVisibleStatus)) {
    throw new HttpError(400, "Filter status pesanan tidak valid.");
  }

  const where: Prisma.OrderWhereInput = {
    tenantId: tenant.id,
    status: statusParam
      ? (statusParam as TenantVisibleStatus)
      : { in: [...TENANT_VISIBLE_STATUSES] },
    ...(search
      ? {
          OR: [
            { id: { contains: search, mode: "insensitive" } },
            { customer: { name: { contains: search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: [{ createdAt: sortOrder }],
      skip,
      take: limit,
      include: {
        customer: { select: { id: true, name: true, email: true } },
        items: {
          include: {
            selectedAddons: true,
          },
        },
      },
    }),
  ]);

  res.status(200).json({
    data: orders.map((order) => ({
      id: order.id,
      queueId: formatQueueId(tenant.prefix, order.queueNumber),
      queueNumber: order.queueNumber,
      status: order.status,
      totalPrice: order.totalPrice,
      cancellationReason: order.cancellationReason,
      paidAt: order.paidAt,
      processedAt: order.processedAt,
      readyAt: order.readyAt,
      canceledAt: order.canceledAt,
      createdAt: order.createdAt,
      customer: order.customer,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      items: order.items,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function getTenantOrderDetail(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const tenant = await getOwnedTenant(user.id);
  const orderId = String(req.params.id ?? "").trim();

  if (!orderId) {
    throw new HttpError(400, "ID Pesanan wajib diisi.");
  }

  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      tenantId: tenant.id,
      status: { not: "Pending" },
    },
    include: {
      customer: { select: { id: true, name: true, email: true } },
      items: {
        include: {
          selectedAddons: true,
        },
      },
      statusHistory: {
        orderBy: { occurredAt: "asc" },
        include: {
          actor: { select: { id: true, name: true, role: true } },
        },
      },
    },
  });

  if (!order) {
    throw new HttpError(404, "Pesanan tidak ditemukan.");
  }

  res.status(200).json({
    order: {
      id: order.id,
      queueId: formatQueueId(tenant.prefix, order.queueNumber),
      queueNumber: order.queueNumber,
      status: order.status,
      totalPrice: order.totalPrice,
      cancellationReason: order.cancellationReason,
      paidAt: order.paidAt,
      processedAt: order.processedAt,
      readyAt: order.readyAt,
      canceledAt: order.canceledAt,
      createdAt: order.createdAt,
      customer: order.customer,
      items: order.items,
      statusHistory: order.statusHistory,
    },
  });
}

export async function updateTenantOrderStatus(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const tenant = await getOwnedTenant(user.id);
  const orderId = String(req.params.id ?? "").trim();
  const { status: nextStatus, cancellationReason } = req.body as {
    status: "Processed" | "Ready" | "Canceled";
    cancellationReason?: string;
  };

  if (!orderId) {
    throw new HttpError(400, "ID Pesanan wajib diisi.");
  }

  const now = new Date();
  const serviceDate = getQueueServiceDate(now);

  const result = await prisma.$transaction(async (tx) => {
    // Serialize queue assignment & status transitions per tenant to prevent duplicate queue numbers
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(884120912, ${tenant.id})`;

    const order = await tx.order.findFirst({
      where: {
        id: orderId,
        tenantId: tenant.id,
      },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        items: {
          include: {
            selectedAddons: true,
          },
        },
      },
    });

    if (!order || order.status === "Pending") {
      throw new HttpError(404, "Pesanan tidak ditemukan atau belum dibayar.");
    }

    if (order.status === "Canceled") {
      throw new HttpError(409, "Pesanan yang sudah dibatalkan tidak dapat diubah statusnya.");
    }

    if (order.status === nextStatus) {
      throw new HttpError(409, `Pesanan sudah berstatus ${nextStatus}.`);
    }

    // Validate state machine transitions:
    // Ordered -> Processed | Canceled
    // Processed -> Ready | Canceled
    // Ready -> (terminal for tenant)
    const isAllowedTransition =
      (order.status === "Ordered" && (nextStatus === "Processed" || nextStatus === "Canceled")) ||
      (order.status === "Processed" && (nextStatus === "Ready" || nextStatus === "Canceled"));

    if (!isAllowedTransition) {
      throw new HttpError(
        409,
        `Transisi status dari ${order.status} ke ${nextStatus} tidak diizinkan.`,
      );
    }

    let assignedQueueNumber = order.queueNumber;
    let assignedQueueDate = order.queueDate;

    if (nextStatus === "Processed") {
      const counter = await tx.tenantQueueCounter.findUnique({
        where: { tenantId: tenant.id },
      });

      const isSameServiceDay =
        counter &&
        counter.serviceDate.toISOString().slice(0, 10) === serviceDate.toISOString().slice(0, 10);

      const nextSequence = isSameServiceDay ? counter.sequence + 1 : 1;
      if (nextSequence > 999) {
        throw new HttpError(409, "Batas nomor antrean harian (999) telah tercapai.");
      }

      await tx.tenantQueueCounter.upsert({
        where: { tenantId: tenant.id },
        create: {
          tenantId: tenant.id,
          sequence: nextSequence,
          serviceDate,
          lastResetAt: now,
        },
        update: {
          sequence: nextSequence,
          serviceDate,
          ...(isSameServiceDay ? {} : { lastResetAt: now }),
        },
      });

      assignedQueueNumber = nextSequence;
      assignedQueueDate = serviceDate;
    }

    const cleanReason =
      nextStatus === "Canceled" ? cancellationReason!.trim() : null;

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        status: nextStatus,
        ...(nextStatus === "Processed"
          ? {
              queueNumber: assignedQueueNumber,
              queueDate: assignedQueueDate,
              processedAt: now,
            }
          : {}),
        ...(nextStatus === "Ready" ? { readyAt: now } : {}),
        ...(nextStatus === "Canceled"
          ? {
              canceledAt: now,
              cancellationReason: cleanReason,
            }
          : {}),
      },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        items: {
          include: {
            selectedAddons: true,
          },
        },
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus: order.status,
        toStatus: nextStatus,
        actorId: user.id,
        reason: cleanReason,
        occurredAt: now,
      },
    });

    return updatedOrder;
  });

  const queueId = formatQueueId(tenant.prefix, result.queueNumber);

  if (nextStatus === "Processed") {
    await sendOrderReceiptEmail({
      customerEmail: result.customer.email,
      customerName: result.customer.name,
      tenantName: tenant.name,
      queueId,
      totalPrice: result.totalPrice,
      items: result.items,
    });
  } else if (nextStatus === "Canceled") {
    await sendOrderCancellationEmail({
      customerEmail: result.customer.email,
      customerName: result.customer.name,
      tenantName: tenant.name,
      orderId: result.id,
      queueId,
      reason: result.cancellationReason ?? "-",
      totalPrice: result.totalPrice,
    });
  }

  res.status(200).json({
    message: `Status pesanan berhasil diubah menjadi ${nextStatus}.`,
    order: {
      id: result.id,
      queueId,
      queueNumber: result.queueNumber,
      status: result.status,
      totalPrice: result.totalPrice,
      cancellationReason: result.cancellationReason,
      processedAt: result.processedAt,
      readyAt: result.readyAt,
      canceledAt: result.canceledAt,
      customer: result.customer,
      items: result.items,
    },
  });
}

// ============================================================================
// 4. FINANCIAL SUMMARY TENANT
// ============================================================================

export async function getTenantFinancialSummary(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const tenant = await getOwnedTenant(user.id);

  // Supports ?date=YYYY-MM-DD OR ?day=D&month=M&year=YYYY (defaults to today WIB)
  let dateStr: string | undefined;
  if (typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)) {
    dateStr = req.query.date;
  } else if (req.query.day && req.query.month && req.query.year) {
    const day = Number(req.query.day);
    const month = Number(req.query.month);
    const year = Number(req.query.year);
    if (
      !Number.isInteger(day) ||
      day < 1 ||
      day > 31 ||
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12 ||
      !Number.isInteger(year) ||
      year < 2000 ||
      year > 2100
    ) {
      throw new HttpError(400, "Parameter tanggal tidak valid.");
    }
    const candidate = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const parsedCheck = new Date(`${candidate}T00:00:00.000Z`);
    if (
      Number.isNaN(parsedCheck.getTime()) ||
      parsedCheck.getUTCMonth() + 1 !== month ||
      parsedCheck.getUTCDate() !== day
    ) {
      throw new HttpError(400, "Kombinasi tanggal, bulan, dan tahun tidak valid.");
    }
    dateStr = candidate;
  }

  const { start, end, dateLabel } = getJakartaDayBounds(dateStr);

  // Valid paid revenue orders exclude Pending and Canceled
  const orders = await prisma.order.findMany({
    where: {
      tenantId: tenant.id,
      status: { in: ["Ordered", "Processed", "Ready"] },
      createdAt: { gte: start, lte: end },
    },
    orderBy: [{ queueNumber: "asc" }, { createdAt: "asc" }],
    include: {
      customer: { select: { id: true, name: true } },
      items: {
        include: {
          selectedAddons: true,
        },
      },
    },
  });

  const totalRevenue = orders.reduce((sum, order) => sum + order.totalPrice, 0);
  const totalOrders = orders.length;

  // Flatten item rows per FEATURES.md: queue ID suffix, menu name, quantity, line price, and total order price
  const rows = orders.flatMap((order) =>
    order.items.map((item) => {
      const addonUnitTotal = item.selectedAddons.reduce((sum, a) => sum + a.extraPrice, 0);
      const linePrice = (item.unitPrice + addonUnitTotal) * item.quantity;
      return {
        orderId: order.id,
        queueId: formatQueueId(tenant.prefix, order.queueNumber),
        queueSuffix: formatQueueSuffix(order.queueNumber),
        status: order.status,
        customerName: order.customer.name,
        menuName: item.menuName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        addonUnitTotal,
        linePrice,
        orderTotalPrice: order.totalPrice,
        createdAt: order.createdAt,
      };
    }),
  );

  res.status(200).json({
    date: dateLabel,
    summary: {
      totalRevenue,
      totalOrders,
      totalItemsSold: rows.reduce((sum, row) => sum + row.quantity, 0),
    },
    rows,
  });
}