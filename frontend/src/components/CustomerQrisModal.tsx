import { useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import type { CustomerOrder } from "../types";
import { formatRupiah } from "../lib/format";

type CustomerQrisModalProps = {
  order: CustomerOrder;
  onCloseTemporary: () => void;
  onPaymentSuccess: (updatedOrder: CustomerOrder) => void;
  onCanceled: (canceledOrder: CustomerOrder) => void;
};

function computeRemainingSeconds(expiresAt: string | null): number {
  if (!expiresAt) return 0;
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000));
}

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function CustomerQrisModal({
  order,
  onCloseTemporary,
  onPaymentSuccess,
  onCanceled,
}: CustomerQrisModalProps) {
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    computeRemainingSeconds(order.qrExpiresAt),
  );
  const [busyAction, setBusyAction] = useState<"pay" | "cancel" | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const update = () => {
      setRemainingSeconds(computeRemainingSeconds(order.qrExpiresAt));
    };
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [order.qrExpiresAt]);

  const isExpired = remainingSeconds <= 0;

  async function handleSimulatePayment(): Promise<void> {
    setBusyAction("pay");
    setError("");
    try {
      const res = await apiRequest<{ message: string; order: CustomerOrder }>(
        `/orders/${order.id}/pay`,
        { method: "POST" },
      );
      onPaymentSuccess(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses simulasi pembayaran.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCancelOrder(): Promise<void> {
    setBusyAction("cancel");
    setError("");
    try {
      const res = await apiRequest<{ message: string; order: CustomerOrder }>(
        `/orders/${order.id}/cancel`,
        { method: "POST" },
      );
      onCanceled(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membatalkan pesanan.");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101a17]/70 px-4 py-6 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qris-modal-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-[1.75rem] border border-[#dce3db] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#ebefe9] bg-[#f7f9f5] px-6 py-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#287352]">
              Pembayaran QRIS Simulasi
            </p>
            <h2 id="qris-modal-title" className="mt-1 text-lg font-extrabold text-[#21352c]">
              {order.tenant.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCloseTemporary}
            aria-label="Tutup sementara overlay QRIS"
            className="rounded-xl border border-[#dce3db] bg-white px-2.5 py-1 text-xs font-bold text-[#53645a] hover:bg-[#f0f4ee]"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4 px-6 py-5 text-center">
          <div className="flex items-center justify-between rounded-xl bg-[#f7f8f4] px-4 py-2.5 text-xs">
            <span className="font-semibold text-[#6a7970]">Sisa Waktu QRIS</span>
            <span
              className={`font-mono text-sm font-black ${
                isExpired ? "text-[#a4422e]" : "text-[#287352]"
              }`}
            >
              {isExpired ? "Kedaluwarsa" : formatCountdown(remainingSeconds)}
            </span>
          </div>

          {/* Dummy QRIS Matrix */}
          <div className="mx-auto flex w-52 flex-col items-center rounded-2xl border-2 border-dashed border-[#cdd9cc] bg-white p-4">
            <div className="mb-2 flex w-full items-center justify-between text-[10px] font-black tracking-widest text-[#23332f]">
              <span>QRIS</span>
              <span className="text-[#287352]">LUNCHMATE</span>
            </div>
            <svg viewBox="0 0 120 120" className="h-36 w-36 text-[#1a2923]" aria-label="Kode QRIS Dummy">
              <rect width="120" height="120" fill="#ffffff" />
              {/* Corner finder squares */}
              <rect x="6" y="6" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="5" />
              <rect x="14" y="14" width="12" height="12" fill="currentColor" />
              <rect x="86" y="6" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="5" />
              <rect x="94" y="14" width="12" height="12" fill="currentColor" />
              <rect x="6" y="86" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="5" />
              <rect x="14" y="94" width="12" height="12" fill="currentColor" />
              {/* Deterministic dummy pattern */}
              <rect x="44" y="10" width="8" height="8" fill="currentColor" />
              <rect x="60" y="10" width="16" height="8" fill="currentColor" />
              <rect x="44" y="26" width="16" height="8" fill="currentColor" />
              <rect x="68" y="26" width="8" height="16" fill="currentColor" />
              <rect x="10" y="44" width="16" height="8" fill="currentColor" />
              <rect x="34" y="44" width="16" height="16" fill="currentColor" />
              <rect x="58" y="44" width="10" height="8" fill="currentColor" />
              <rect x="86" y="44" width="24" height="8" fill="currentColor" />
              <rect x="10" y="60" width="8" height="16" fill="currentColor" />
              <rect x="26" y="68" width="16" height="8" fill="currentColor" />
              <rect x="52" y="62" width="18" height="14" fill="currentColor" />
              <rect x="78" y="60" width="12" height="16" fill="currentColor" />
              <rect x="98" y="60" width="12" height="8" fill="currentColor" />
              <rect x="44" y="86" width="12" height="12" fill="currentColor" />
              <rect x="64" y="86" width="16" height="8" fill="currentColor" />
              <rect x="88" y="86" width="22" height="12" fill="currentColor" />
              <rect x="44" y="104" width="24" height="8" fill="currentColor" />
              <rect x="76" y="102" width="12" height="10" fill="currentColor" />
              <rect x="96" y="102" width="14" height="10" fill="currentColor" />
            </svg>
            <p className="mt-2 font-mono text-[10px] text-[#75837b]">
              Order #{order.id.slice(-8).toUpperCase()}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-[#75837b]">Total yang harus dibayar</p>
            <p className="mt-0.5 text-2xl font-black text-[#21352c]">
              {formatRupiah(order.totalPrice)}
            </p>
            <p className="mt-1 text-xs text-[#75837b]">
              {order.itemCount} item • Sesi tetap tersimpan selama 5 menit
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-3.5 py-2.5 text-xs font-medium text-[#a4422e]"
            >
              {error}
            </div>
          )}

          {isExpired && (
            <div className="rounded-xl border border-[#f4dba8] bg-[#fff9ec] px-3.5 py-2.5 text-xs font-semibold text-[#9b6214]">
              Waktu QRIS 5 menit sudah habis. Batalkan pesanan ini lalu buat pesanan baru.
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={busyAction !== null || isExpired}
              onClick={() => void handleSimulatePayment()}
              className="w-full rounded-xl bg-[#287352] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#205f43] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busyAction === "pay" ? "Memproses Pembayaran..." : "Simulasikan Payment"}
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleCancelOrder()}
              className="w-full rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-2.5 text-xs font-extrabold text-[#a4422e] transition hover:bg-[#ffe7df] disabled:opacity-50"
            >
              {busyAction === "cancel" ? "Membatalkan..." : "Batalkan Pesanan (Cancel)"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
