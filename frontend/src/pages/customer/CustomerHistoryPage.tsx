import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api";
import type { CustomerOrder, OrderStatus } from "../../types";
import { formatFullDateTime, formatRupiah } from "../../lib/format";
import { OrderStatusBadge } from "../../components/OrderStatusBadge";
import { OrderReceiptModal } from "../../components/OrderReceiptModal";

type CustomerHistoryPageProps = {
  openQrisOverlay: (order: CustomerOrder) => void;
  activeQrisOrder: CustomerOrder | null;
};

type OrdersListResponse = {
  data: CustomerOrder[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const STATUS_FILTERS: Array<{ label: string; value: "" | OrderStatus }> = [
  { label: "Semua Status", value: "" },
  { label: "Pending", value: "Pending" },
  { label: "Ordered", value: "Ordered" },
  { label: "Processed", value: "Processed" },
  { label: "Ready", value: "Ready" },
  { label: "Canceled", value: "Canceled" },
];

export function CustomerHistoryPage({ openQrisOverlay, activeQrisOrder }: CustomerHistoryPageProps) {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState<"" | OrderStatus>("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<CustomerOrder | null>(null);

  const fetchOrders = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "15");
      if (statusFilter) params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await apiRequest<OrdersListResponse>(`/orders?${params.toString()}`);
      setOrders(res.data);
      setTotalPages(res.pagination.totalPages);
      setTotalOrders(res.pagination.total);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat riwayat pesanan.");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    void fetchOrders();
    const interval = window.setInterval(() => {
      void fetchOrders();
    }, 5000);
    return () => window.clearInterval(interval);
  }, [fetchOrders]);

  async function handleOpenOrder(order: CustomerOrder): Promise<void> {
    setSelectedOrder(order);
    try {
      const res = await apiRequest<{ order: CustomerOrder }>(`/orders/${order.id}`);
      setSelectedOrder(res.order);
    } catch {
      // Keep summary view if refresh fails
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#e3e7de] bg-white p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-xl font-extrabold text-[#21352c]">Riwayat Pesanan</h2>
            <p className="mt-1 text-xs text-[#75837b]">
              Klik salah satu pesanan untuk melihat nota lengkap, catatan item, dan riwayat status ({totalOrders} pesanan).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari tenant atau ID antrean..."
              className="w-full rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3.5 py-2 text-sm text-[#23332f] placeholder:text-[#98a39c] focus:border-[#287352] focus:outline-none sm:w-64"
            />
            <button
              type="button"
              onClick={() => void fetchOrders()}
              className="rounded-xl border border-[#dce3db] bg-[#f7f9f5] px-4 py-2 text-xs font-bold text-[#3c5747] hover:bg-[#ebf1e7]"
            >
              Muat Ulang
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {STATUS_FILTERS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.label}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-[#287352] text-white"
                    : "border border-[#dce3db] bg-white text-[#4c6254] hover:bg-[#f2f5ef]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#e3e7de] bg-white p-10 text-center text-sm text-[#76847c]">
          Memuat riwayat pesanan...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#d4ddd2] bg-white p-12 text-center">
          <p className="text-sm font-bold text-[#46594e]">Belum ada riwayat pesanan.</p>
          <p className="mt-1 text-xs text-[#7c8a82]">
            Pesanan yang Anda buat dari halaman Buy akan muncul di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const timestampToShow = order.paidAt ?? order.createdAt;
            const canResumeQris =
              order.status === "Pending" && activeQrisOrder?.id === order.id;

            return (
              <article
                key={order.id}
                className="rounded-2xl border border-[#e3e7de] bg-white p-5 transition hover:border-[#287352]/40 hover:shadow-sm"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => void handleOpenOrder(order)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      void handleOpenOrder(order);
                    }
                  }}
                  className="cursor-pointer space-y-2.5"
                >
                  {/* Top row: Full date & time + Status beside it */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-xs font-bold text-[#5e6e64]">
                        {formatFullDateTime(timestampToShow)}
                      </span>
                      <OrderStatusBadge status={order.status} />
                    </div>
                    <span className="text-sm font-black text-[#21352c]">
                      {formatRupiah(order.totalPrice)}
                    </span>
                  </div>

                  {/* Bottom row: Tenant name on left + Queue ID ("-" if not processed) on right */}
                  <div className="flex items-center justify-between gap-4 border-t border-[#f0f3ee] pt-2.5">
                    <div>
                      <h3 className="text-base font-extrabold text-[#21352c]">
                        {order.tenant.name}
                      </h3>
                      <p className="text-xs text-[#75837b]">
                        {order.itemCount} item • Klik untuk lihat nota
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#75837b]">
                        ID Order
                      </p>
                      <p className="font-mono text-lg font-black text-[#287352]">
                        {order.queueId}
                      </p>
                    </div>
                  </div>
                </div>

                {canResumeQris && (
                  <div className="mt-3 flex items-center justify-end border-t border-[#f4ebe0] pt-3">
                    <button
                      type="button"
                      onClick={() => openQrisOverlay(order)}
                      className="rounded-xl bg-[#9b6214] px-4 py-1.5 text-xs font-extrabold text-white hover:bg-[#7d4e0d]"
                    >
                      Lanjutkan Pembayaran QRIS
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-[#e3e7de] bg-white px-5 py-3 text-xs">
          <span className="font-semibold text-[#6e7c74]">
            Halaman {page} dari {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-[#dce3db] px-3 py-1.5 font-bold text-[#3c5747] disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-[#dce3db] px-3 py-1.5 font-bold text-[#3c5747] disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}

      {selectedOrder && (
        <OrderReceiptModal
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
        />
      )}
    </div>
  );
}
