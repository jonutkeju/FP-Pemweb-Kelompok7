import type { AdminMonitoringOrder, CustomerOrder } from "../types";
import { formatFullDateTime, formatRupiah } from "../lib/format";
import { OrderStatusBadge } from "./OrderStatusBadge";

type OrderReceiptModalProps = {
  order: CustomerOrder | AdminMonitoringOrder;
  showCustomerInfo?: boolean;
  onClose: () => void;
};

export function OrderReceiptModal({
  order,
  showCustomerInfo = false,
  onClose,
}: OrderReceiptModalProps) {
  const customerInfo = "customer" in order ? order.customer : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101a17]/65 px-4 py-6 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[1.75rem] border border-[#dce3db] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#ebefe9] bg-[#f7f9f5] px-6 py-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#287352]">
              Nota Pesanan
            </p>
            <h2 id="receipt-modal-title" className="mt-0.5 text-lg font-extrabold text-[#21352c]">
              {order.tenant.name}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-[#6e7c74]">
              ID Antrean: <span className="font-bold text-[#21352c]">{order.queueId}</span> • Order #{order.id.slice(-8).toUpperCase()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup nota pesanan"
            className="rounded-xl border border-[#dce3db] bg-white px-2.5 py-1 text-xs font-bold text-[#53645a] hover:bg-[#f0f4ee]"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Status & Meta */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f7f8f4] p-4">
            <div>
              <p className="text-[11px] font-bold uppercase text-[#75837b]">Waktu Pemesanan</p>
              <p className="mt-0.5 text-xs font-bold text-[#21352c]">
                {formatFullDateTime(order.createdAt)}
              </p>
              {showCustomerInfo && customerInfo && (
                <p className="mt-1 text-xs text-[#5d6c63]">
                  Customer: <span className="font-bold">{customerInfo.name}</span> ({customerInfo.email})
                </p>
              )}
            </div>
            <OrderStatusBadge status={order.status} />
          </div>

          {order.status === "Canceled" && (
            <div className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] p-4 text-xs text-[#a4422e]">
              <p className="font-extrabold">Alasan Pembatalan:</p>
              <p className="mt-1">{order.cancellationReason || "Tidak ada keterangan."}</p>
              <p className="mt-2 text-[11px] opacity-80">
                Catatan: Pembayaran menggunakan simulasi QRIS; proses pengembalian dana (refund) tidak disimulasikan pada sistem ini.
              </p>
            </div>
          )}

          {/* Items Breakdown */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6a7970]">
              Rincian Menu
            </h3>
            <div className="mt-2.5 divide-y divide-[#eff2ec] rounded-2xl border border-[#e3e7de]">
              {order.items.map((item) => {
                const addonTotal = item.selectedAddons.reduce((sum, a) => sum + a.extraPrice, 0);
                const lineSubtotal = (item.unitPrice + addonTotal) * item.quantity;

                return (
                  <div key={item.id} className="p-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-extrabold text-[#21352c]">
                          {item.menuName}{" "}
                          <span className="text-xs font-bold text-[#6e7c74]">
                            x{item.quantity}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#75837b]">
                          Harga satuan: {formatRupiah(item.unitPrice)}
                        </p>
                      </div>
                      <p className="text-sm font-black text-[#21352c]">
                        {formatRupiah(lineSubtotal)}
                      </p>
                    </div>

                    {item.selectedAddons.length > 0 && (
                      <ul className="mt-2 space-y-0.5 rounded-lg bg-[#f7f9f5] px-3 py-2 text-[11px] text-[#4b5c52]">
                        {item.selectedAddons.map((addon) => (
                          <li key={addon.id} className="flex justify-between gap-2">
                            <span>
                              + {addon.groupName}: {addon.optionName}
                            </span>
                            <span className="font-semibold">
                              {addon.extraPrice > 0 ? `+${formatRupiah(addon.extraPrice)}` : "Gratis"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {item.notes && (
                      <p className="mt-2 rounded-lg border border-[#e8ede5] bg-[#fcfdfb] px-3 py-1.5 text-xs text-[#45584d]">
                        <span className="font-bold">Catatan:</span> {item.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Total */}
          <div className="flex items-center justify-between rounded-2xl bg-[#23332f] px-5 py-4 text-white">
            <span className="text-xs font-bold uppercase tracking-wider text-white/75">
              Total Harga Keseluruhan
            </span>
            <span className="text-xl font-black">{formatRupiah(order.totalPrice)}</span>
          </div>

          {/* Status History */}
          {order.statusHistory && order.statusHistory.length > 0 && (
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6a7970]">
                Riwayat Status
              </h3>
              <ol className="mt-2.5 space-y-2">
                {order.statusHistory.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ebefe9] bg-[#fbfcfa] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#21352c]">
                        {entry.fromStatus ? `${entry.fromStatus} → ${entry.toStatus}` : entry.toStatus}
                      </p>
                      {entry.actor && (
                        <p className="text-[11px] text-[#75837b]">
                          Oleh {entry.actor.name} ({entry.actor.role})
                        </p>
                      )}
                      {entry.reason && (
                        <p className="mt-0.5 text-[11px] text-[#a4422e]">
                          Alasan: {entry.reason}
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] text-[#6e7c74]">
                      {formatFullDateTime(entry.occurredAt)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[#ebefe9] bg-[#f7f9f5] px-6 py-3.5 text-right">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#23332f] px-5 py-2 text-xs font-bold text-white hover:bg-[#192622]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
