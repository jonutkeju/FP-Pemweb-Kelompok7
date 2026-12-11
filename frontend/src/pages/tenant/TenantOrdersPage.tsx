import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiRequest } from "../../lib/api";
import type { OrderStatus, TenantOrder, TenantProfile } from "../../types";

type TenantOrdersPageProps = {
  tenant: TenantProfile;
};

type OrdersListResponse = {
  data: TenantOrder[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const STATUS_TABS: Array<{ label: string; value: string }> = [
  { label: "Semua Pesanan", value: "" },
  { label: "Ordered (Masuk)", value: "Ordered" },
  { label: "Processed (Diproses)", value: "Processed" },
  { label: "Ready (Siap Ambil)", value: "Ready" },
  { label: "Canceled (Dibatalkan)", value: "Canceled" },
];

function statusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case "Ordered":
      return "bg-[#eef4ff] text-[#2856a3] border-[#c8dafb]";
    case "Processed":
      return "bg-[#fff6e6] text-[#9b6214] border-[#f4dba8]";
    case "Ready":
      return "bg-[#eaf6ee] text-[#1f6a46] border-[#b9dec5]";
    case "Canceled":
      return "bg-[#fff2ef] text-[#a4422e] border-[#f1c8bd]";
    default:
      return "bg-[#f3f5f0] text-[#5c6a62] border-[#dce3db]";
  }
}

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString("id-ID")}`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function TenantOrdersPage({ tenant }: TenantOrdersPageProps) {
  const [orders, setOrders] = useState<TenantOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Detail modal state
  const [selectedOrder, setSelectedOrder] = useState<TenantOrder | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Cancellation modal state
  const [cancelTarget, setCancelTarget] = useState<TenantOrder | null>(null);
  const [cancellationReason, setCancellationReason] = useState("");
  const [cancelError, setCancelError] = useState("");

  const fetchOrders = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "15");
      if (statusFilter) params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await apiRequest<OrdersListResponse>(`/tenant/orders?${params.toString()}`);
      setOrders(res.data);
      setTotalPages(res.pagination.totalPages);
      setTotalOrders(res.pagination.total);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat daftar pesanan.");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    setLoading(true);
    void fetchOrders();
  }, [fetchOrders]);

  // Poll incoming paid orders every 5 seconds
  useEffect(() => {
    const interval = window.setInterval(() => {
      void fetchOrders();
    }, 5000);
    return () => window.clearInterval(interval);
  }, [fetchOrders]);

  async function openOrderDetail(order: TenantOrder): Promise<void> {
    setSelectedOrder(order);
    setDetailLoading(true);
    try {
      const res = await apiRequest<{ order: TenantOrder }>(`/tenant/orders/${order.id}`);
      setSelectedOrder(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat detail pesanan.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleAdvanceStatus(
    order: TenantOrder,
    nextStatus: "Processed" | "Ready",
  ): Promise<void> {
    setActionBusyId(order.id);
    setError("");
    setNotice("");
    try {
      const res = await apiRequest<{ message: string; order: TenantOrder }>(
        `/tenant/orders/${order.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      setNotice(
        nextStatus === "Processed"
          ? `${res.message} Nomor antrean: ${res.order.queueId}. Struk dikirim ke e-mail pembeli.`
          : `${res.message} Tiket ${res.order.queueId} tampil di kolom Ready.`,
      );
      if (selectedOrder?.id === order.id) {
        setSelectedOrder((prev) => (prev ? { ...prev, ...res.order } : null));
      }
      await fetchOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memperbarui status pesanan.");
    } finally {
      setActionBusyId(null);
    }
  }

  function openCancelModal(order: TenantOrder): void {
    setCancelTarget(order);
    setCancellationReason("");
    setCancelError("");
  }

  async function submitCancellation(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!cancelTarget) return;

    const trimmed = cancellationReason.trim();
    if (!trimmed) {
      setCancelError("Alasan pembatalan wajib diisi.");
      return;
    }

    setActionBusyId(cancelTarget.id);
    setCancelError("");
    setError("");
    setNotice("");
    try {
      const res = await apiRequest<{ message: string; order: TenantOrder }>(
        `/tenant/orders/${cancelTarget.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: "Canceled",
            cancellationReason: trimmed,
          }),
        },
      );
      setNotice(`${res.message} Alasan pembatalan telah dikirimkan ke pembeli.`);
      setCancelTarget(null);
      if (selectedOrder?.id === cancelTarget.id) {
        setSelectedOrder((prev) => (prev ? { ...prev, ...res.order } : null));
      }
      await fetchOrders();
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : "Gagal membatalkan pesanan.");
    } finally {
      setActionBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#e3e7de] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-extrabold text-[#21352c]">Daftar Pesanan ({tenant.name})</h2>
          <p className="mt-1 text-xs text-[#75837b]">
            Menampilkan pesanan yang sudah dibayar. Nomor antrean ({tenant.prefix}001–{tenant.prefix}999) dibuat saat status diubah ke Processed.
          </p>
        </div>
        <div className="text-xs font-semibold text-[#5a6c61]">
          Total ditampilkan: <span className="font-extrabold text-[#21352c]">{totalOrders}</span> pesanan
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                statusFilter === tab.value
                  ? "bg-[#287352] text-white"
                  : "border border-[#dce3db] bg-white text-[#4b6355] hover:bg-[#f2f6f0]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Cari nama pembeli atau ID order..."
          className="w-full rounded-xl border border-[#dce3db] bg-white px-3.5 py-2 text-sm text-[#23332f] placeholder:text-[#98a49c] focus:border-[#287352] focus:outline-none sm:w-72"
        />
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">
          {error}
        </div>
      )}

      {notice && (
        <div role="status" className="rounded-xl border border-[#cbe2d0] bg-[#f1f8f1] px-4 py-3 text-sm text-[#2d6a46]">
          {notice}
        </div>
      )}

      {/* Orders List */}
      {loading ? (
        <div className="rounded-2xl border border-[#e3e7de] bg-white p-10 text-center text-sm text-[#76847c]">
          Memuat daftar pesanan...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#cfd8ce] bg-white p-12 text-center">
          <p className="text-sm font-bold text-[#3c4f44]">Belum ada pesanan pada filter ini</p>
          <p className="mt-1 text-xs text-[#7d8b83]">
            Pesanan baru akan muncul secara otomatis setelah pembeli menyelesaikan pembayaran.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {orders.map((order) => {
            const busy = actionBusyId === order.id;
            return (
              <article
                key={order.id}
                className="flex flex-col justify-between rounded-2xl border border-[#e3e7de] bg-white p-5 shadow-xs transition hover:border-[#bfd0c3]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs text-[#7c8981]">#{order.id.slice(-8)}</span>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className="text-2xl font-black tracking-tight text-[#21352c]">
                          {order.queueId}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${statusBadgeClass(
                            order.status,
                          )}`}
                        >
                          {order.status}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openOrderDetail(order)}
                      className="rounded-lg border border-[#dce3db] px-2.5 py-1.5 text-xs font-bold text-[#3f5c4b] hover:bg-[#f4f7f2]"
                    >
                      Detail
                    </button>
                  </div>

                  <div className="mt-3 border-t border-[#eff2ec] pt-3 text-xs text-[#5d6c63]">
                    <p className="font-bold text-[#23332f]">{order.customer.name}</p>
                    <p className="mt-0.5 text-[11px] text-[#839088]">
                      Masuk: {formatDateTime(order.paidAt ?? order.createdAt)}
                    </p>
                  </div>

                  <ul className="mt-3 space-y-1.5 border-t border-[#eff2ec] pt-3 text-xs">
                    {order.items.slice(0, 3).map((item) => (
                      <li key={item.id} className="flex justify-between gap-2 text-[#32443b]">
                        <span className="truncate">
                          <span className="font-bold">{item.quantity}x</span> {item.menuName}
                        </span>
                        <span className="shrink-0 font-semibold">
                          {formatRupiah(
                            (item.unitPrice +
                              item.selectedAddons.reduce((s, a) => s + a.extraPrice, 0)) *
                              item.quantity,
                          )}
                        </span>
                      </li>
                    ))}
                    {order.items.length > 3 && (
                      <li className="text-[11px] font-semibold text-[#75847b]">
                        +{order.items.length - 3} item lainnya...
                      </li>
                    )}
                  </ul>

                  {order.status === "Canceled" && order.cancellationReason && (
                    <p className="mt-3 rounded-lg bg-[#fff4f0] px-3 py-2 text-[11px] text-[#a4422e]">
                      <span className="font-bold">Alasan batal:</span> {order.cancellationReason}
                    </p>
                  )}
                </div>

                <div className="mt-4 border-t border-[#eff2ec] pt-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-xs font-semibold text-[#75837b]">Total</span>
                    <span className="font-extrabold text-[#21352c]">
                      {formatRupiah(order.totalPrice)}
                    </span>
                  </div>

                  {(order.status === "Ordered" || order.status === "Processed") && (
                    <div className="mt-3 flex gap-2">
                      {order.status === "Ordered" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAdvanceStatus(order, "Processed")}
                          className="flex-1 rounded-xl bg-[#287352] px-3 py-2 text-xs font-bold text-white hover:bg-[#205f43] disabled:opacity-60"
                        >
                          {busy ? "Memproses..." : "Proses Pesanan"}
                        </button>
                      )}
                      {order.status === "Processed" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAdvanceStatus(order, "Ready")}
                          className="flex-1 rounded-xl bg-[#d66b43] px-3 py-2 text-xs font-bold text-white hover:bg-[#bf5a34] disabled:opacity-60"
                        >
                          {busy ? "Menyimpan..." : "Tandai Ready"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openCancelModal(order)}
                        className="rounded-xl border border-[#f0c7bc] bg-[#fff4f0] px-3 py-2 text-xs font-bold text-[#a4422e] hover:bg-[#ffe8e1] disabled:opacity-60"
                      >
                        Batalkan
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-xl border border-[#dce3db] bg-white px-3.5 py-2 text-xs font-bold text-[#425b4c] disabled:opacity-50"
          >
            ← Sebelumnya
          </button>
          <span className="text-xs font-semibold text-[#5f6e65]">
            Halaman {page} dari {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-xl border border-[#dce3db] bg-white px-3.5 py-2 text-xs font-bold text-[#425b4c] disabled:opacity-50"
          >
            Berikutnya →
          </button>
        </div>
      )}

      {/* Order Receipt / Detail Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#ebefe9] pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#75927b]">
                  Detail & Struk Pesanan
                </p>
                <div className="mt-1 flex items-center gap-2.5">
                  <h3 className="text-2xl font-black text-[#21352c]">{selectedOrder.queueId}</h3>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${statusBadgeClass(
                      selectedOrder.status,
                    )}`}
                  >
                    {selectedOrder.status}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-[#7e8b83]">ID: {selectedOrder.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-xl border border-[#dce3db] px-3 py-1.5 text-xs font-bold text-[#495f52] hover:bg-[#f4f7f2]"
              >
                ✕ Tutup
              </button>
            </div>

            <div className="mt-4 grid gap-2 rounded-2xl bg-[#f7f8f4] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-[#728078]">Pembeli</span>
                <span className="font-bold text-[#23332f]">
                  {selectedOrder.customer.name} ({selectedOrder.customer.email})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#728078]">Waktu Bayar</span>
                <span className="font-semibold">{formatDateTime(selectedOrder.paidAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#728078]">Waktu Diproses</span>
                <span className="font-semibold">{formatDateTime(selectedOrder.processedAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#728078]">Waktu Ready</span>
                <span className="font-semibold">{formatDateTime(selectedOrder.readyAt)}</span>
              </div>
            </div>

            {selectedOrder.cancellationReason && (
              <div className="mt-4 rounded-xl border border-[#f1c8bd] bg-[#fff4f0] p-3.5 text-xs text-[#a4422e]">
                <p className="font-bold">Alasan Pembatalan:</p>
                <p className="mt-1">{selectedOrder.cancellationReason}</p>
              </div>
            )}

            <div className="mt-5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#6f7e75]">
                Rincian Item
              </h4>
              <div className="mt-2.5 divide-y divide-[#eff2ec] rounded-2xl border border-[#e3e7de]">
                {selectedOrder.items.map((item) => {
                  const addonSum = item.selectedAddons.reduce((s, a) => s + a.extraPrice, 0);
                  const lineTotal = (item.unitPrice + addonSum) * item.quantity;
                  return (
                    <div key={item.id} className="p-3.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#21352c]">
                            {item.quantity}x {item.menuName}
                          </p>
                          <p className="text-[#78867e]">
                            Harga dasar: {formatRupiah(item.unitPrice)} / item
                          </p>
                        </div>
                        <span className="font-extrabold text-[#21352c]">
                          {formatRupiah(lineTotal)}
                        </span>
                      </div>
                      {item.selectedAddons.length > 0 && (
                        <ul className="mt-2 space-y-0.5 pl-3 text-[11px] text-[#516459]">
                          {item.selectedAddons.map((addon) => (
                            <li key={addon.id}>
                              + {addon.groupName}: {addon.optionName} (
                              {formatRupiah(addon.extraPrice)})
                            </li>
                          ))}
                        </ul>
                      )}
                      {item.notes && (
                        <p className="mt-2 rounded-lg bg-[#f6f8f3] px-2.5 py-1.5 text-[11px] text-[#45594d]">
                          <span className="font-bold">Catatan:</span> {item.notes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#ebefe9] pt-4">
              <span className="text-sm font-bold text-[#5a6960]">Total Pembayaran</span>
              <span className="text-xl font-black text-[#287352]">
                {formatRupiah(selectedOrder.totalPrice)}
              </span>
            </div>

            {detailLoading ? (
              <p className="mt-4 text-xs text-[#7c8981]">Memuat riwayat status...</p>
            ) : (
              selectedOrder.statusHistory &&
              selectedOrder.statusHistory.length > 0 && (
                <div className="mt-5 border-t border-[#ebefe9] pt-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#6f7e75]">
                    Riwayat Perubahan Status
                  </h4>
                  <ul className="mt-2 space-y-1.5 text-xs text-[#54635a]">
                    {selectedOrder.statusHistory.map((h) => (
                      <li key={h.id} className="flex flex-wrap justify-between gap-2">
                        <span>
                          {h.fromStatus ? `${h.fromStatus} → ` : ""}
                          <strong>{h.toStatus}</strong>
                          {h.actor ? ` oleh ${h.actor.name}` : ""}
                        </span>
                        <span className="text-[#85928a]">{formatDateTime(h.occurredAt)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* Cancellation Reason Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void submitCancellation(e)}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
          >
            <h3 className="text-lg font-extrabold text-[#21352c]">
              Batalkan Pesanan ({cancelTarget.queueId})
            </h3>
            <p className="mt-1 text-xs leading-5 text-[#6f7e75]">
              Alasan pembatalan wajib diisi dan akan dikirimkan ke pembeli melalui popup notifikasi serta e-mail. Sistem saat ini belum memproses refund otomatis.
            </p>

            <label className="mt-4 block text-xs font-bold text-[#3d4f44]">
              Alasan Pembatalan *
              <textarea
                rows={3}
                required
                value={cancellationReason}
                onChange={(e) => setCancellationReason(e.target.value)}
                placeholder="Contoh: Bahan baku menu sedang habis mendadak."
                className="mt-1.5 w-full rounded-xl border border-[#dce3db] p-3 text-sm text-[#23332f] focus:border-[#287352] focus:outline-none"
              />
            </label>

            {cancelError && (
              <p role="alert" className="mt-2 text-xs font-semibold text-[#a4422e]">
                {cancelError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={actionBusyId === cancelTarget.id}
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-[#dce3db] px-4 py-2.5 text-xs font-bold text-[#4b6254]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={actionBusyId === cancelTarget.id}
                className="rounded-xl bg-[#b93e28] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#9c321f] disabled:opacity-60"
              >
                {actionBusyId === cancelTarget.id ? "Membatalkan..." : "Konfirmasi Pembatalan"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}