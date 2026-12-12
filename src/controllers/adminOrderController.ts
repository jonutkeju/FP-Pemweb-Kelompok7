import type { Request, Response } from "express";
import type { OrderStatus, Prisma } from "@prisma/client";
import prisma from "../prisma.js";
import { formatQueueId, getJakartaDayBounds } from "../services/canteenTimeService.js";
import { HttpError } from "../utils/httpError.js";

const VALID_ORDER_STATUSES: OrderStatus[] = [
  "Pending",
  "Ordered",
  "Processed",
  "Ready",
  "Canceled",
];

function parsePagination(query: Request["query"]) {
  const page = Math.max(1, Number.parseInt(String(query.page ?? "1"), 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(String(query.limit ?? "20"), 10) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

function buildAdminOrderSearchConditions(search: string): Prisma.OrderWhereInput[] {
  const conditions: Prisma.OrderWhereInput[] = [
    { id: { contains: search, mode: "insensitive" } },
    { customer: { name: { contains: search, mode: "insensitive" } } },
    { customer: { email: { contains: search, mode: "insensitive" } } },
    { tenant: { name: { contains: search, mode: "insensitive" } } },
    { tenant: { tenantId: { contains: search, mode: "insensitive" } } },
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

const adminOrderInclude = {
  tenant: {
    select: {
      id: true,
      tenantId: true,
      prefix: true,
      name: true,
    },
  },
  customer: {
    select: {
      id: true,
      name: true,
      email: true,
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

type AdminOrderInput = Prisma.OrderGetPayload<{
  include: typeof adminOrderInclude;
}>;

function formatAdminOrder(order: AdminOrderInput) {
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
    customer: order.customer,
    itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
    items: order.items,
    statusHistory: order.statusHistory,
  };
}

export async function getAdminOrderFilters(_req: Request, res: Response): Promise<void> {
  const tenants = await prisma.tenant.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      tenantId: true,
      prefix: true,
      name: true,
    },
  });

  res.status(200).json({
    tenants,
    statuses: VALID_ORDER_STATUSES,
  });
}

export async function listAdminOrders(req: Request, res: Response): Promise<void> {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const statusParam = typeof req.query.status === "string" ? req.query.status : undefined;
  const tenantIdParam = req.query.tenantId ? Number(req.query.tenantId) : undefined;
  const dateParam = typeof req.query.date === "string" ? req.query.date.trim() : "";
  const sortByRaw = typeof req.query.sortBy === "string" ? req.query.sortBy : "createdAt";
  const sortBy =
    sortByRaw === "totalPrice" || sortByRaw === "status" ? sortByRaw : "createdAt";
  const sortOrder = req.query.order === "asc" ? "asc" : "desc";
  const { page, limit, skip } = parsePagination(req.query);

  if (statusParam && !VALID_ORDER_STATUSES.includes(statusParam as OrderStatus)) {
    throw new HttpError(400, "Filter status pesanan tidak valid.");
  }

  if (
    req.query.tenantId !== undefined &&
    req.query.tenantId !== "" &&
    (!Number.isInteger(tenantIdParam) || (tenantIdParam ?? 0) < 1)
  ) {
    throw new HttpError(400, "Filter tenantId tidak valid.");
  }

  let dateFilter: Prisma.DateTimeFilter | undefined;
  if (dateParam) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      throw new HttpError(400, "Format tanggal harus YYYY-MM-DD.");
    }
    const { start, end } = getJakartaDayBounds(dateParam);
    dateFilter = { gte: start, lte: end };
  }

  const where: Prisma.OrderWhereInput = {
    ...(statusParam ? { status: statusParam as OrderStatus } : {}),
    ...(tenantIdParam ? { tenantId: tenantIdParam } : {}),
    ...(dateFilter ? { createdAt: dateFilter } : {}),
    ...(search ? { OR: buildAdminOrderSearchConditions(search) } : {}),
  };

  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: [{ [sortBy]: sortOrder }, { id: "desc" }],
      skip,
      take: limit,
      include: adminOrderInclude,
    }),
  ]);

  res.status(200).json({
    data: orders.map(formatAdminOrder),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function getAdminOrderDetail(req: Request, res: Response): Promise<void> {
  const orderId = String(req.params.id ?? "").trim();

  if (!orderId) {
    throw new HttpError(400, "ID Pesanan wajib diisi.");
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: adminOrderInclude,
  });

  if (!order) {
    throw new HttpError(404, "Pesanan tidak ditemukan.");
  }

  res.status(200).json({
    order: formatAdminOrder(order),
  });
}
