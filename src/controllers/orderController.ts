import type { Request, Response } from "express";
import type { OrderStatus, Prisma } from "@prisma/client";
import prisma from "../prisma.js";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { formatQueueId, isCanteenOpenNow } from "../services/canteenTimeService.js";
import { HttpError } from "../utils/httpError.js";

const VALID_ORDER_STATUSES: OrderStatus[] = [
  "Pending",
  "Ordered",
  "Processed",
  "Ready",
  "Canceled",
];

const QRIS_SESSION_DURATION_MS = 5 * 60 * 1000;

function parsePagination(query: Request["query"]) {
  const page = Math.max(1, Number.parseInt(String(query.page ?? "1"), 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(String(query.limit ?? "20"), 10) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

function buildQueueSearchCondition(search: string): Prisma.OrderWhereInput[] {
  const conditions: Prisma.OrderWhereInput[] = [
    { id: { contains: search, mode: "insensitive" } },
    { tenant: { name: { contains: search, mode: "insensitive" } } },
  ];

  const queueMatch = /^([A-Za-z]{2})[- ]?(\d{1,3})$/.exec(search);
  if (queueMatch) {
    const [, prefix, numStr] = queueMatch;
    const queueNumber = Number.parseInt(numStr, 10);
    if (Number.isInteger(queueNumber) && queueNumber >= 1) {
      conditions.push({
        AND: [
          { tenant: { prefix: { equals: prefix.toUpperCase(), mode: "insensitive" } } },
          { queueNumber },
        ],
      });
    }
  } else if (/^\d{1,3}$/.test(search)) {
    const queueNumber = Number.parseInt(search, 10);
    if (queueNumber >= 1) {
      conditions.push({ queueNumber });
    }
  }

  return conditions;
}

const customerOrderInclude = {
  tenant: {
    select: {
      id: true,
      tenantId: true,
      prefix: true,
      name: true,
    },
  },
  items: {
    orderBy: { id: "asc" as const },
    include: {
      selectedAddons: {
        orderBy: { id: "asc" as const },
      },
    },
  },
  statusHistory: {
    orderBy: { occurredAt: "asc" as const },
    include: {
      actor: {
        select: { id: true, name: true, role: true },
      },
    },
  },
};

type FormattedOrderInput = Prisma.OrderGetPayload<{
  include: typeof customerOrderInclude;
}>;

function formatCustomerOrder(order: FormattedOrderInput) {
  return {
    id: order.id,
    queueId: formatQueueId(order.tenant.prefix, order.queueNumber),
    queueNumber: order.queueNumber,
    status: order.status,
    totalPrice: order.totalPrice,
    cancellationReason: order.cancellationReason,
    qrExpiresAt: order.qrExpiresAt,
    paidAt: order.paidAt,
    processedAt: order.processedAt,
    readyAt: order.readyAt,
    canceledAt: order.canceledAt,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    tenant: order.tenant,
    itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
    items: order.items,
    statusHistory: order.statusHistory,
  };
}

export async function createOrder(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const { tenantId, items } = req.body as {
    tenantId: number;
    items: Array<{
      menuId: number;
      quantity: number;
      notes?: string | null;
      selectedOptionIds: number[];
    }>;
  };

  const now = new Date();
  const qrExpiresAt = new Date(now.getTime() + QRIS_SESSION_DURATION_MS);

  const createdOrder = await prisma.$transaction(async (tx) => {
    const settings = await tx.canteenSettings.findUnique({
      where: { id: 1 },
      select: { mode: true },
    });
    const canteenMode = settings?.mode ?? "SCHEDULED";
    if (!isCanteenOpenNow(canteenMode, now)) {
      throw new HttpError(400, "Kantin sedang tutup, tunggu hingga jam 07:00!");
    }

    const tenant = await tx.tenant.findFirst({
      where: {
        id: tenantId,
        user: { status: "ACTIVE" },
      },
      include: {
        user: { select: { status: true } },
      },
    });

    if (!tenant) {
      throw new HttpError(404, "Tenant tidak ditemukan atau sedang tidak aktif.");
    }

    if (canteenMode !== "FORCE_OPEN" && !tenant.isOpen) {
      throw new HttpError(400, "Tenant sedang tutup dan tidak menerima pesanan saat ini.");
    }

    const menuIds = [...new Set(items.map((item) => item.menuId))];
    const menus = await tx.menu.findMany({
      where: {
        id: { in: menuIds },
        tenantId: tenant.id,
      },
      include: {
        addonGroups: {
          include: {
            options: true,
          },
        },
      },
    });

    const menuMap = new Map(menus.map((menu) => [menu.id, menu]));
    let totalPrice = 0;

    const orderItemsData: Array<{
      menuId: number;
      menuName: string;
      quantity: number;
      unitPrice: number;
      notes: string | null;
      selectedAddons: {
        create: Array<{
          groupName: string;
          optionName: string;
          extraPrice: number;
        }>;
      };
    }> = [];

    for (const reqItem of items) {
      const menu = menuMap.get(reqItem.menuId);
      if (!menu) {
        throw new HttpError(400, "Ada menu yang tidak ditemukan pada tenant yang dipilih.");
      }

      if (!menu.isAvailable) {
        throw new HttpError(409, `Menu "${menu.name}" sedang habis.`);
      }

      const optionMap = new Map<
        number,
        { groupName: string; groupAvailable: boolean; optionName: string; extraPrice: number; optionAvailable: boolean }
      >();

      for (const group of menu.addonGroups) {
        for (const option of group.options) {
          optionMap.set(option.id, {
            groupName: group.category,
            groupAvailable: group.isAvailable,
            optionName: option.name,
            extraPrice: option.extraPrice,
            optionAvailable: option.isAvailable,
          });
        }
      }

      const uniqueOptionIds = [...new Set(reqItem.selectedOptionIds)];
      const selectedAddonsCreate: Array<{
        groupName: string;
        optionName: string;
        extraPrice: number;
      }> = [];
      let addonUnitTotal = 0;

      for (const optionId of uniqueOptionIds) {
        const optionInfo = optionMap.get(optionId);
        if (!optionInfo) {
          throw new HttpError(400, `Opsi add-on tidak valid untuk menu "${menu.name}".`);
        }
        if (!optionInfo.groupAvailable || !optionInfo.optionAvailable) {
          throw new HttpError(
            409,
            `Opsi add-on "${optionInfo.optionName}" pada menu "${menu.name}" sedang habis.`,
          );
        }
        addonUnitTotal += optionInfo.extraPrice;
        selectedAddonsCreate.push({
          groupName: optionInfo.groupName,
          optionName: optionInfo.optionName,
          extraPrice: optionInfo.extraPrice,
        });
      }

      totalPrice += (menu.price + addonUnitTotal) * reqItem.quantity;

      const cleanNotes = reqItem.notes?.trim() ? reqItem.notes.trim() : null;
      orderItemsData.push({
        menuId: menu.id,
        menuName: menu.name,
        quantity: reqItem.quantity,
        unitPrice: menu.price,
        notes: cleanNotes,
        selectedAddons: {
          create: selectedAddonsCreate,
        },
      });
    }

    return tx.order.create({
      data: {
        customerId: user.id,
        tenantId: tenant.id,
        status: "Pending",
        totalPrice,
        qrExpiresAt,
        items: {
          create: orderItemsData,
        },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: "Pending",
            actorId: user.id,
            occurredAt: now,
          },
        },
      },
      include: customerOrderInclude,
    });
  });

  res.status(201).json({
    message: "Pesanan berhasil dibuat. Silakan selesaikan pembayaran QRIS dalam 5 menit.",
    order: formatCustomerOrder(createdOrder),
  });
}

export async function getActiveQrisOrder(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const now = new Date();

  const order = await prisma.order.findFirst({
    where: {
      customerId: user.id,
      status: "Pending",
      qrExpiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
    include: customerOrderInclude,
  });

  res.status(200).json({
    serverTime: now.toISOString(),
    order: order ? formatCustomerOrder(order) : null,
  });
}

export async function listCustomerOrders(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const statusParam = typeof req.query.status === "string" ? req.query.status : undefined;
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const sortByRaw = typeof req.query.sortBy === "string" ? req.query.sortBy : "createdAt";
  const sortBy =
    sortByRaw === "totalPrice" || sortByRaw === "status" ? sortByRaw : "createdAt";
  const sortOrder = req.query.order === "asc" ? "asc" : "desc";
  const { page, limit, skip } = parsePagination(req.query);

  if (statusParam && !VALID_ORDER_STATUSES.includes(statusParam as OrderStatus)) {
    throw new HttpError(400, "Filter status pesanan tidak valid.");
  }

  const where: Prisma.OrderWhereInput = {
    customerId: user.id,
    ...(statusParam ? { status: statusParam as OrderStatus } : {}),
    ...(search ? { OR: buildQueueSearchCondition(search) } : {}),
  };

  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: [{ [sortBy]: sortOrder }, { id: "desc" }],
      skip,
      take: limit,
      include: customerOrderInclude,
    }),
  ]);

  res.status(200).json({
    data: orders.map(formatCustomerOrder),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function getCustomerOrderDetail(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const orderId = String(req.params.id ?? "").trim();

  if (!orderId) {
    throw new HttpError(400, "ID Pesanan wajib diisi.");
  }

  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      customerId: user.id,
    },
    include: customerOrderInclude,
  });

  if (!order) {
    throw new HttpError(404, "Pesanan tidak ditemukan.");
  }

  res.status(200).json({
    order: formatCustomerOrder(order),
  });
}

export async function payOrder(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const orderId = String(req.params.id ?? "").trim();

  if (!orderId) {
    throw new HttpError(400, "ID Pesanan wajib diisi.");
  }

  const now = new Date();

  const updatedOrder = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: {
        id: orderId,
        customerId: user.id,
      },
      include: {
        tenant: {
          include: { user: { select: { status: true } } },
        },
      },
    });

    if (!order) {
      throw new HttpError(404, "Pesanan tidak ditemukan.");
    }

    if (order.status !== "Pending") {
      throw new HttpError(409, "Pesanan sudah dibayar atau tidak lagi berstatus Pending.");
    }

    if (order.tenant.user.status !== "ACTIVE") {
      throw new HttpError(403, "Tenant sedang ditangguhkan sehingga pembayaran tidak dapat diproses.");
    }

    if (!order.qrExpiresAt || order.qrExpiresAt <= now) {
      throw new HttpError(409, "Sesi pembayaran QRIS telah kedaluwarsa. Silakan buat pesanan baru.");
    }

    const claimed = await tx.order.updateMany({
      where: {
        id: order.id,
        customerId: user.id,
        status: "Pending",
        qrExpiresAt: { gt: now },
      },
      data: {
        status: "Ordered",
        paidAt: now,
      },
    });

    if (claimed.count !== 1) {
      throw new HttpError(409, "Pembayaran duplikat atau status pesanan telah berubah.");
    }

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus: "Pending",
        toStatus: "Ordered",
        actorId: user.id,
        occurredAt: now,
      },
    });

    return tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: customerOrderInclude,
    });
  });

  res.status(200).json({
    message: "Pembayaran Berhasil, Cek detail di 'History'!",
    order: formatCustomerOrder(updatedOrder),
  });
}

export async function cancelPendingOrder(req: Request, res: Response): Promise<void> {
  const { user } = req as AuthenticatedRequest;
  const orderId = String(req.params.id ?? "").trim();

  if (!orderId) {
    throw new HttpError(400, "ID Pesanan wajib diisi.");
  }

  const now = new Date();
  const cancelReason = "Dibatalkan oleh Customer sebelum pembayaran";

  const canceledOrder = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: {
        id: orderId,
        customerId: user.id,
      },
    });

    if (!order) {
      throw new HttpError(404, "Pesanan tidak ditemukan.");
    }

    if (order.status !== "Pending") {
      throw new HttpError(409, "Hanya pesanan berstatus Pending yang dapat dibatalkan oleh Customer.");
    }

    const claimed = await tx.order.updateMany({
      where: {
        id: order.id,
        customerId: user.id,
        status: "Pending",
      },
      data: {
        status: "Canceled",
        canceledAt: now,
        cancellationReason: cancelReason,
      },
    });

    if (claimed.count !== 1) {
      throw new HttpError(409, "Pesanan tidak dapat dibatalkan karena status telah berubah.");
    }

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus: "Pending",
        toStatus: "Canceled",
        actorId: user.id,
        reason: cancelReason,
        occurredAt: now,
      },
    });

    return tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: customerOrderInclude,
    });
  });

  res.status(200).json({
    message: "Pesanan berhasil dibatalkan.",
    order: formatCustomerOrder(canceledOrder),
  });
}
