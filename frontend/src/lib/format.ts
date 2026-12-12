import type { OrderStatus } from "../types";

export function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString("id-ID")}`;
}

export function formatFullDateTime(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatShortDateTime(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getStatusBadgeStyle(status: OrderStatus): { label: string; className: string } {
  switch (status) {
    case "Pending":
      return {
        label: "Pending (Menunggu QRIS)",
        className: "border-[#dce3db] bg-[#f4f6f2] text-[#55635b]",
      };
    case "Ordered":
      return {
        label: "Ordered",
        className: "border-[#c8dafb] bg-[#eef4ff] text-[#2856a3]",
      };
    case "Processed":
      return {
        label: "Processed",
        className: "border-[#f4dba8] bg-[#fff6e6] text-[#9b6214]",
      };
    case "Ready":
      return {
        label: "Ready",
        className: "border-[#b9dec5] bg-[#eaf6ee] text-[#1f6a46]",
      };
    case "Canceled":
      return {
        label: "Canceled",
        className: "border-[#f1c8bd] bg-[#fff2ef] text-[#a4422e]",
      };
  }
}
