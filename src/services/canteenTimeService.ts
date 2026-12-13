import type { CanteenOperatingMode } from "@prisma/client";
import prisma from "../prisma.js";

const CANTEEN_TIMEZONE = "Asia/Jakarta";
const OPEN_HOUR = 7;
const CLOSE_HOUR = 19;

interface JakartaClockParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function getJakartaParts(date: Date = new Date()): JakartaClockParts {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: CANTEEN_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const map: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }

  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

export function isCanteenOpenNow(
  mode: CanteenOperatingMode = "SCHEDULED",
  now: Date = new Date(),
): boolean {
  if (mode === "FORCE_OPEN") return true;
  if (mode === "FORCE_CLOSED") return false;
  const { hour } = getJakartaParts(now);
  return hour >= OPEN_HOUR && hour < CLOSE_HOUR;
}

export function isTenantOpenNow(
  tenantIsOpen: boolean,
  mode: CanteenOperatingMode,
  now: Date = new Date(),
): boolean {
  if (mode === "FORCE_OPEN") return true;
  return mode !== "FORCE_CLOSED" && tenantIsOpen && isCanteenOpenNow(mode, now);
}

export async function getCanteenOperatingMode(): Promise<CanteenOperatingMode> {
  const settings = await prisma.canteenSettings.findUnique({
    where: { id: 1 },
    select: { mode: true },
  });
  return settings?.mode ?? "SCHEDULED";
}

/**
 * Returns the operational service date (as UTC midnight Date for Prisma @db.Date).
 * Because the queue resets at 19:00 WIB closing time, any time >= 19:00 belongs to the next service day.
 */
export function getQueueServiceDate(now: Date = new Date()): Date {
  const parts = getJakartaParts(now);
  const baseUtc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  if (parts.hour >= CLOSE_HOUR) {
    baseUtc.setUTCDate(baseUtc.getUTCDate() + 1);
  }
  return baseUtc;
}

/**
 * Parses a YYYY-MM-DD string (or today in WIB if omitted) into a UTC midnight Date for @db.Date queries.
 */
export function parseServiceDateFilter(dateStr?: string): Date {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  const parts = getJakartaParts(new Date());
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

export function getJakartaDayBounds(dateStr?: string): { start: Date; end: Date; dateLabel: string } {
  const target = parseServiceDateFilter(dateStr);
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, "0");
  const d = String(target.getUTCDate()).padStart(2, "0");
  const dateLabel = `${y}-${m}-${d}`;

  // WIB is UTC+07:00
  const start = new Date(`${dateLabel}T00:00:00.000+07:00`);
  const end = new Date(`${dateLabel}T23:59:59.999+07:00`);
  return { start, end, dateLabel };
}

export function formatQueueId(prefix: string, queueNumber: number | null): string {
  if (queueNumber === null || queueNumber === undefined) {
    return "-";
  }
  return `${prefix.toUpperCase()}${String(queueNumber).padStart(3, "0")}`;
}

export function formatQueueSuffix(queueNumber: number | null): string {
  if (queueNumber === null || queueNumber === undefined) {
    return "-";
  }
  return String(queueNumber).padStart(3, "0");
}