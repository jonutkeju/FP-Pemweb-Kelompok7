import type { Request, Response } from "express";
import prisma from "../prisma.js";

export async function getDisplayOrders(_req: Request, res: Response): Promise<void> {
  const readyAfter = new Date(Date.now() - 5 * 60 * 1000);
  const [processedOrders, readyOrders] = await Promise.all([
    prisma.order.findMany({
      where: { status: "Processed", processedAt: { not: null }, queueNumber: { not: null } },
      orderBy: [{ processedAt: "desc" }, { id: "desc" }],
      select: {
        queueNumber: true,
        processedAt: true,
        tenant: { select: { name: true, prefix: true } },
      },
    }),
    prisma.order.findMany({
      where: {
        status: "Ready",
        readyAt: { gte: readyAfter },
        queueNumber: { not: null },
      },
      orderBy: [{ readyAt: "desc" }, { id: "desc" }],
      select: {
        queueNumber: true,
        readyAt: true,
        tenant: { select: { name: true, prefix: true } },
      },
    }),
  ]);

  res.status(200).json({
    processed: processedOrders.map((order) => ({
      ticketId: `${order.tenant.prefix}${String(order.queueNumber).padStart(3, "0")}`,
      tenantName: order.tenant.name,
      changedAt: order.processedAt,
    })),
    ready: readyOrders.map((order) => ({
      ticketId: `${order.tenant.prefix}${String(order.queueNumber).padStart(3, "0")}`,
      tenantName: order.tenant.name,
      changedAt: order.readyAt,
    })),
  });
}
