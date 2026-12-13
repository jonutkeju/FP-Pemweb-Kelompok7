import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { apiRequest } from "../../lib/api";
import type {
  AdminMonitoringOrder,
  AdminOrderFilterOptions,
  OrderStatus,
} from "../../types";
import { formatRupiah, formatShortDateTime } from "../../lib/format";
import { OrderStatusBadge } from "../../components/OrderStatusBadge";
import { OrderReceiptModal } from "../../components/OrderReceiptModal";

type AdminOrdersResponse = {
  data: AdminMonitoringOrder[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export function AdminOrdersPage() {
  const [searchParams] = useSearchParams();
  const [orders, setOrders] = useState<AdminMonitoringOrder[]>([]);
  const [filterOptions, setFilterOptions] = useState<AdminOrderFilterOptions>({
    tenants: [],
    statuses: ["Pending", "Ordered", "Processed", "Ready", "Canceled"],
  });

  const [search, setSearch] = useState("");
  const [tenantId, setTenantId] = useState(() => searchParams.get("tenantId") ?? "");
  const [statusFilter, setStatusFilter] = useState<"" | OrderStatus>("");
  const [dateFilter, setDateFilter] = useState(() => searchParams.get("date") ?? "");
  const [sortOption, setSortOption] = useState("createdAt:desc");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<AdminMonitoringOrder | null>(null);

  useEffect(() => {
    let active = true;
    void apiRequest<AdminOrderFilterOptions>("/admin/orders/filters")
      .then((res) => {
        if (active) setFilterOptions(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const fetchOrders = useCallback(async () => {
    try {
      const [sortBy, order] = sortOption.split(":");
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "20");
      params.set("sortBy", sortBy);
      params.set("order", order);
      if (search.trim()) params.set("search", search.trim());
      if (tenantId) params.set("tenantId", tenantId);
      if (statusFilter) params.set("status", statusFilter);
      if (dateFilter) params.set("date", dateFilter);

      const res = await apiRequest<AdminOrdersResponse>(`/admin/orders?${params.toString()}`);
      setOrders(res.data);
      setTotalPages(res.pagination.totalPages);
      setTotalOrders(res.pagination.total);
      setError("");
      setLastUpdated(
        new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat daftar monitoring pesanan.");
    } finally {
      setLoading(false);
    }
  }, [dateFilter, page, search, sortOption, statusFilter, tenantId]);

  useEffect(() => {
    void fetchOrders();
    const interval = window.setInterval(() => {
      void fetchOrders();
    }, 4000);
    return () => window.clearInterval(interval);
  }, [fetchOrders]);

  async function openOrderDetail(order: AdminMonitoringOrder): Promise<void> {
    setSelectedOrder(order);
    try {
      const res = await apiRequest<{ order: AdminMonitoringOrder }>(`/admin/orders/${order.id}`);
      setSelectedOrder(res.order);
    } catch {
      // Keep list row snapshot if detail fetch fails
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#e3e7de] bg-white p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-[#21352c]">
                Monitoring Pesanan &amp; Transaksi
              </h2>
              <span className="rounded-full border border-[#dce3db] bg-[#f4f6f2] px-2.5 py-0.5 text-[11px] font-extrabold text-[#4a6354]">
                Read-Only
              </span>
            </div>
            <p className="mt-1 text-xs text-[#75837b]">
              Pantau seluruh pesanan lintas tenant ({totalOrders} pesanan) • Pembaruan otomatis setiap 4 detik
              {lastUpdated ? ` (terakhir: ${lastUpdated})` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchOrders()}
            className="rounded-xl border border-[#dce3db] bg-[#f7f9f5] px-4 py-2 text-xs font-bold text-[#3c5747] hover:bg-[#ebf1e7]"
          >
            Muat Ulang Sekarang
          </button>
        </div>

        {/* Filters */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari ID, antrean, customer, tenant..."
            className="rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3.5 py-2 text-xs text-[#23332f] placeholder:text-[#98a39c] focus:border-[#23332f] focus:outline-none"
          />

          <select
            value={tenantId}
            onChange={(e) => {
              setTenantId(e.target.value);
              setPage(1);
            }}
            aria-label="Filter Tenant"
            className="rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3 py-2 text-xs font-medium text-[#23332f] focus:border-[#23332f] focus:outline-none"
          >
            <option value="">Semua Tenant</option>
            {filterOptions.tenants.map((tenant) => (
              <option key={tenant.id} value={String(tenant.id)}>
                {tenant.name} ({tenant.prefix})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "" | OrderStatus);
              setPage(1);
            }}
            aria-label="Filter Status"
            className="rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3 py-2 text-xs font-medium text-[#23332f] focus:border-[#23332f] focus:outline-none"
          >
            <option value="">Semua Status</option>
            {filterOptions.statuses.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter Tanggal"
            className="rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3 py-2 text-xs font-medium text-[#23332f] focus:border-[#23332f] focus:outline-none"
          />

          <select
            value={sortOption}
            onChange={(e) => {
              setSortOption(e.target.value);
              setPage(1);
            }}
            aria-label="Urutkan pesanan"
            className="rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3 py-2 text-xs font-medium text-[#23332f] focus:border-[#23332f] focus:outline-none"
          >
            <option value="createdAt:desc">Terbaru</option>
            <option value="createdAt:asc">Terlama</option>
            <option value="totalPrice:desc">Nominal Tertinggi</option>
            <option value="totalPrice:asc">Nominal Terendah</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">
          {error}
        </div>
      )}

      {loading && orders.length === 0 ? (
        <div className="rounded-2xl border border-[#e3e7de] bg-white p-10 text-center text-sm text-[#76847c]">
          Memuat data pesanan kantin...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#d4ddd2] bg-white p-12 text-center">
          <p className="text-sm font-bold text-[#46594e]">Tidak ada pesanan yang sesuai filter.</p>
          <p className="mt-1 text-xs text-[#7c8a82]">
            Sesuaikan filter tenant, tanggal, status, atau kata kunci pencarian.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#e3e7de] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#ebefe9] bg-[#f8faf7] text-[11px] font-extrabold uppercase text-[#6a7970]">
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Antrean</th>
                  <th className="px-4 py-3">Tenant</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Nota</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f4ee]">
                {orders.map((order) => (
                  <tr
                    key={order.id}
                    onClick={() => void openOrderDetail(order)}
                    className="cursor-pointer transition hover:bg-[#f9fbf8]"
                  >
                    <td className="px-4 py-3 text-[#5f6e65]">
                      <p className="font-semibold text-[#21352c]">
                        {formatShortDateTime(order.createdAt)}
                      </p>
                      <p className="font-mono text-[10px] text-[#839088]">
                        #{order.id.slice(-8).toUpperCase()}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-sm font-black text-[#287352]">
                      {order.queueId}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#21352c]">{order.tenant.name}</p>
                      <p className="text-[11px] text-[#75837b]">{order.tenant.tenantId}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#21352c]">{order.customer.name}</p>
                      <p className="text-[11px] text-[#75837b]">{order.customer.email}</p>
                    </td>
                    <td className="px-4 py-3 font-extrabold text-[#21352c]">
                      {formatRupiah(order.totalPrice)}
                      <span className="block text-[10px] font-normal text-[#75837b]">
                        {order.itemCount} item
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void openOrderDetail(order);
                        }}
                        className="rounded-lg border border-[#dce3db] bg-white px-3 py-1.5 text-xs font-bold text-[#3c5747] hover:bg-[#eef4ed]"
                      >
                        Lihat Nota
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
          showCustomerInfo
          onClose={() => setSelectedOrder(null)}
        />
      )}
    </div>
  );
}
