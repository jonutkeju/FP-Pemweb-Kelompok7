import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { apiRequest } from "../../lib/api";
import type {
  AdminDashboardResponse,
  CanteenOperatingMode,
  OrderStatus,
} from "../../types";

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString("id-ID")}`;
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

const ORDER_STATUS_LABELS: Array<{ key: OrderStatus; label: string; colorClass: string }> = [
  { key: "Pending", label: "Pending (Menunggu QRIS)", colorClass: "bg-[#f3f5f0] text-[#55635b]" },
  { key: "Ordered", label: "Ordered (Dibayar)", colorClass: "bg-[#eef4ff] text-[#2856a3]" },
  { key: "Processed", label: "Processed (Diproses)", colorClass: "bg-[#fff6e6] text-[#9b6214]" },
  { key: "Ready", label: "Ready (Siap Diambil)", colorClass: "bg-[#eaf6ee] text-[#1f6a46]" },
  { key: "Canceled", label: "Canceled (Dibatalkan)", colorClass: "bg-[#fff2ef] text-[#a4422e]" },
];

const CANTEEN_MODE_OPTIONS: Array<{
  mode: CanteenOperatingMode;
  title: string;
  description: string;
}> = [
  {
    mode: "SCHEDULED",
    title: "Jadwal Normal",
    description: "Kantin buka 07:00–19:00 WIB; Tenant mengatur status tokonya sendiri.",
  },
  {
    mode: "FORCE_OPEN",
    title: "Paksa Buka Semua",
    description: "Semua Tenant aktif dapat menerima order, mengabaikan jam dan status toko.",
  },
  {
    mode: "FORCE_CLOSED",
    title: "Paksa Tutup Semua",
    description: "Semua Tenant berhenti menerima order, termasuk pada jam operasional.",
  },
];

export function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [savingCanteenMode, setSavingCanteenMode] = useState(false);
  const [canteenModeError, setCanteenModeError] = useState("");
  const [canteenModeNotice, setCanteenModeNotice] = useState("");

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await apiRequest<AdminDashboardResponse>("/admin/dashboard");
      setData(res);
      setError("");
      setLastUpdated(
        new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data dashboard admin.");
    } finally {
      setLoading(false);
    }
  }, []);

  async function updateCanteenMode(mode: CanteenOperatingMode): Promise<void> {
    setSavingCanteenMode(true);
    setCanteenModeError("");
    setCanteenModeNotice("");
    try {
      const response = await apiRequest<{
        message: string;
        canteen: AdminDashboardResponse["canteen"];
      }>("/admin/canteen-mode", {
        method: "PATCH",
        body: JSON.stringify({ mode }),
      });
      setData((current) =>
        current ? { ...current, canteen: response.canteen } : current,
      );
      setCanteenModeNotice(response.message);
    } catch (err) {
      setCanteenModeError(
        err instanceof Error ? err.message : "Gagal mengubah mode operasional kantin.",
      );
    } finally {
      setSavingCanteenMode(false);
    }
  }

  useEffect(() => {
    void fetchDashboard();
    // Auto-refresh every 4 seconds per AGENTS.md
    const interval = window.setInterval(() => {
      void fetchDashboard();
    }, 4000);
    return () => window.clearInterval(interval);
  }, [fetchDashboard]);

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-[#e3e7de] bg-white p-10 text-center text-sm text-[#76847c]">
        Memuat ringkasan dashboard admin...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#e3e7de] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-extrabold text-[#21352c]">Ringkasan Sistem Kantin</h2>
          <p className="mt-1 text-xs text-[#75837b]">
            Data operasional tanggal <span className="font-bold">{data?.date ?? "-"}</span> • Pembaruan otomatis setiap 4 detik
            {lastUpdated ? ` (terakhir: ${lastUpdated})` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchDashboard()}
          className="rounded-xl border border-[#dce3db] bg-[#f7f9f5] px-4 py-2 text-xs font-bold text-[#3c5747] hover:bg-[#ebf1e7]"
        >
          Muat Ulang Sekarang
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">
          {error}
        </div>
      )}

      {data && (
        <section className="rounded-2xl border border-[#e3e7de] bg-white p-5">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
            <div>
              <h3 className="text-sm font-extrabold text-[#21352c]">Kontrol Operasional Kantin</h3>
              <p className="mt-1 text-xs text-[#75837b]">
                Mode aktif:{" "}
                <span className="font-bold text-[#287352]">
                  {CANTEEN_MODE_OPTIONS.find((option) => option.mode === data.canteen.mode)?.title}
                </span>{" "}
                • Status global: {data.canteen.isOpen ? "Buka" : "Tutup"}
              </p>
            </div>
            {savingCanteenMode && (
              <span className="text-xs font-semibold text-[#75837b]">Menyimpan perubahan...</span>
            )}
          </div>

          {canteenModeError && (
            <div role="alert" className="mt-3 rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-3 py-2 text-xs text-[#a4422e]">
              {canteenModeError}
            </div>
          )}
          {canteenModeNotice && (
            <div role="status" className="mt-3 rounded-xl border border-[#cbe2d0] bg-[#f1f8f1] px-3 py-2 text-xs text-[#2d6a46]">
              {canteenModeNotice}
            </div>
          )}

          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {CANTEEN_MODE_OPTIONS.map((option) => {
              const selected = data.canteen.mode === option.mode;
              return (
                <button
                  key={option.mode}
                  type="button"
                  aria-pressed={selected}
                  disabled={savingCanteenMode}
                  onClick={() => void updateCanteenMode(option.mode)}
                  className={`rounded-xl border p-4 text-left transition disabled:cursor-wait disabled:opacity-60 ${
                    selected
                      ? option.mode === "FORCE_CLOSED"
                        ? "border-[#d9907f] bg-[#fff2ef]"
                        : "border-[#78b18c] bg-[#eef7ef]"
                      : "border-[#e3e7de] bg-[#fbfcfa] hover:border-[#afc8b4]"
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-[#21352c]">{option.title}</span>
                    <span
                      className={`h-3 w-3 rounded-full border ${
                        selected ? "border-[#287352] bg-[#287352]" : "border-[#aab5ac]"
                      }`}
                    />
                  </span>
                  <span className="mt-2 block text-xs leading-relaxed text-[#75837b]">
                    {option.description}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {data && (
        <>
          {/* Primary KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#e3e7de] bg-white p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#75837b]">
                Pengajuan Tenant Pending
              </p>
              <p className="mt-2 text-3xl font-black text-[#d66b43]">
                {data.metrics.pendingApplications}
              </p>
              <p className="mt-1 text-[11px] text-[#839088]">Menunggu verifikasi Admin</p>
            </div>

            <div className="rounded-2xl border border-[#e3e7de] bg-white p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#75837b]">
                Tenant Aktif / Buka
              </p>
              <p className="mt-2 text-3xl font-black text-[#21352c]">
                {data.metrics.openTenants}{" "}
                <span className="text-base font-bold text-[#75837b]">
                  / {data.metrics.activeTenants}
                </span>
              </p>
              <p className="mt-1 text-[11px] text-[#839088]">
                {data.metrics.suspendedTenants} tenant ditangguhkan
              </p>
            </div>

            <div className="rounded-2xl border border-[#e3e7de] bg-white p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#75837b]">
                Omzet Simulasi Hari Ini
              </p>
              <p className="mt-2 text-2xl font-black text-[#287352]">
                {formatRupiah(data.metrics.today.revenue)}
              </p>
              <p className="mt-1 text-[11px] text-[#839088]">
                Dari {data.metrics.today.validTransactions} transaksi berhasil hari ini
              </p>
            </div>

            <div className="rounded-2xl border border-[#e3e7de] bg-white p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#75837b]">
                Customer Aktif & Kategori
              </p>
              <p className="mt-2 text-3xl font-black text-[#21352c]">
                {data.metrics.activeCustomers}
              </p>
              <p className="mt-1 text-[11px] text-[#839088]">
                Customer aktif •{" "}
                <Link to="/admin/categories" className="font-bold text-[#287352] hover:underline">
                  {data.metrics.totalCategories} Kategori Global
                </Link>
              </p>
            </div>
          </div>

          {/* Today's Order Status Breakdown & All-time Summary */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-[#e3e7de] bg-white p-5 lg:col-span-2">
              <h3 className="text-sm font-extrabold text-[#21352c]">
                Distribusi Status Pesanan Hari Ini ({data.date})
              </h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {ORDER_STATUS_LABELS.map((item) => (
                  <div
                    key={item.key}
                    className={`rounded-xl px-4 py-3 ${item.colorClass}`}
                  >
                    <p className="text-[11px] font-bold">{item.label}</p>
                    <p className="mt-1 text-2xl font-black">
                      {data.metrics.today.byStatus[item.key] ?? 0}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-[#e3e7de] bg-white p-5">
              <div>
                <h3 className="text-sm font-extrabold text-[#21352c]">
                  Akumulasi Seluruh Waktu
                </h3>
                <p className="mt-1 text-xs text-[#75837b]">
                  Total transaksi sukses lintas tenant (tidak termasuk Pending & Canceled).
                </p>
                <div className="mt-4 space-y-3 rounded-xl bg-[#f7f8f4] p-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase text-[#75837b]">
                      Total Omzet Simulasi
                    </p>
                    <p className="mt-0.5 text-xl font-black text-[#287352]">
                      {formatRupiah(data.metrics.allTime.revenue)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase text-[#75837b]">
                      Total Transaksi Sukses
                    </p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#21352c]">
                      {data.metrics.allTime.validTransactions} Order
                    </p>
                  </div>
                </div>
              </div>

              <Link
                to="/admin/categories"
                className="mt-4 block rounded-xl bg-[#23332f] px-4 py-2.5 text-center text-xs font-bold text-white hover:bg-[#192622]"
              >
                Kelola Kategori Global →
              </Link>
            </div>
          </div>

          {/* Recent Audit Logs */}
          <div className="rounded-2xl border border-[#e3e7de] bg-white p-5">
            <h3 className="text-sm font-extrabold text-[#21352c]">
              Aktivitas Audit Admin Terbaru
            </h3>
            {data.recentAuditLogs.length === 0 ? (
              <p className="mt-3 text-xs text-[#7f8c84]">
                Belum ada aktivitas administratif yang tercatat.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#ebefe9] text-[11px] font-extrabold uppercase text-[#6a7970]">
                      <th className="py-2.5 pr-4">Waktu</th>
                      <th className="py-2.5 pr-4">Aksi</th>
                      <th className="py-2.5 pr-4">Objek</th>
                      <th className="py-2.5">Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f4ee]">
                    {data.recentAuditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-4 text-[#74827a]">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="py-2.5 pr-4 font-mono font-bold text-[#21352c]">
                          {log.action}
                        </td>
                        <td className="py-2.5 pr-4 text-[#45584d]">
                          {log.objectType} #{log.objectId}
                        </td>
                        <td className="py-2.5 text-[#58685f]">{log.admin.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}