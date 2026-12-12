import { getStatusBadgeStyle } from "../lib/format";
import type { OrderStatus } from "../types";

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { label, className } = getStatusBadgeStyle(status);
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${className}`}>
      {label}
    </span>
  );
}
