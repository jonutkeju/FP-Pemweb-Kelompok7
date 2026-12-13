import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { apiRequest } from "../../lib/api";
import { formatRupiah } from "../../lib/format";
import { AdminPagination } from "../../components/AdminPagination";

type TenantFinance = {
  id: number;
  tenantId: string;
  prefix: string;
  name: string;
  user: { status: "ACTIVE" | "SUSPENDED" };
  orderCount: number;
  revenue: number;
};
type FinanceResponse = {
  date: string;
  totals: { orderCount: number; revenue: number };
  data: TenantFinance[];
  pagination: { totalPages: number; total: number };
};

function todayInJakarta(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function AdminFinancePage() {
  const [date, setDate] = useState(todayInJakarta);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "orderCount" | "revenue">("name");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState<FinanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchSummary = useCallback(async () => {
    try {
      const params = new URLSearchParams({ date });
      params.set("page", String(page));
      params.set("limit", "20");
      params.set("sortBy", sortBy);
      params.set("order", order);
      if (search.trim()) params.set("search", search.trim());
      const result = await apiRequest<FinanceResponse>(`/admin/finance?${params}`);
      setSummary(result);
      setTotalPages(result.pagination.totalPages);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Gagal memuat ringkasan keuangan.");
    } finally {
      setLoading(false);
    }
  }, [date, order, page, search, sortBy]);

  useEffect(() => {
    void fetchSummary();
  }, [fetchSummary]);

  function changePage(nextPage: number): void {
    setLoading(true);
    setPage(nextPage);
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#e3e7de] bg-white p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-xl font-extrabold text-[#21352c]">Ringkasan Keuangan</h2>
            <p className="mt-1 text-sm text-[#75837b]">Pendapatan simulasi dari pesanan yang telah dibayar. Pesanan Pending dan Canceled tidak dihitung.</p>
          </div>
          <label className="text-xs font-bold text-[#53645a]">Tanggal (WIB)
            <input type="date" value={date} onChange={(event) => { setLoading(true); setPage(1); setDate(event.target.value); }} className="mt-1.5 block rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3 py-2 text-sm text-[#23332f]" />
          </label>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_200px_150px]">
          <input type="search" value={search} onChange={(event) => { setLoading(true); setPage(1); setSearch(event.target.value); }} placeholder="Cari nama, Tenant ID, atau email..." className="rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3 py-2.5 text-sm focus:border-[#287352] focus:outline-none" />
          <select value={sortBy} onChange={(event) => { setLoading(true); setPage(1); setSortBy(event.target.value as "name" | "orderCount" | "revenue"); }} aria-label="Urutkan laporan" className="rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3 py-2.5 text-sm">
            <option value="name">Nama Tenant</option><option value="revenue">Pendapatan</option><option value="orderCount">Jumlah transaksi</option>
          </select>
          <select value={order} onChange={(event) => { setLoading(true); setPage(1); setOrder(event.target.value as "asc" | "desc"); }} aria-label="Urutan laporan" className="rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3 py-2.5 text-sm">
            <option value="asc">Naik</option><option value="desc">Turun</option>
          </select>
        </div>
      </section>

      {error && <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">{error}</div>}

      {loading ? (
        <div className="rounded-2xl border border-[#e3e7de] bg-white p-10 text-center text-sm text-[#75837b]">Memuat ringkasan keuangan...</div>
      ) : !summary ? (
        <div className="rounded-2xl border border-dashed border-[#d4ddd2] bg-white p-10 text-center text-sm text-[#75837b]">Ringkasan belum tersedia.</div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-[#23332f] p-5 text-white">
              <p className="text-xs font-bold text-white/70">Total transaksi berhasil · {summary.date}</p>
              <p className="mt-2 text-2xl font-black">{summary.totals.orderCount}</p>
            </div>
            <div className="rounded-2xl bg-[#287352] p-5 text-white">
              <p className="text-xs font-bold text-white/70">Total pendapatan simulasi · {summary.date}</p>
              <p className="mt-2 text-2xl font-black">{formatRupiah(summary.totals.revenue)}</p>
            </div>
          </div>

          <section className="overflow-hidden rounded-2xl border border-[#e3e7de] bg-white">
            <div className="border-b border-[#edf0eb] px-5 py-4">
              <h3 className="font-extrabold text-[#21352c]">Rincian per Tenant ({summary.pagination.total})</h3>
            </div>
            {summary.data.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#75837b]">Tidak ada Tenant yang sesuai pada filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-[#f7f9f5] text-xs uppercase text-[#75837b]">
                    <tr><th className="px-5 py-3">Tenant</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Transaksi</th><th className="px-5 py-3 text-right">Pendapatan</th><th className="px-5 py-3 text-right">Detail</th></tr>
                  </thead>
                  <tbody>
                    {summary.data.map((tenant) => (
                      <tr key={tenant.id} className="border-t border-[#edf0eb]">
                        <td className="px-5 py-3"><strong>{tenant.name}</strong><div className="text-xs text-[#87938b]">{tenant.tenantId} · {tenant.prefix}</div></td>
                        <td className="px-5 py-3 text-xs">{tenant.user.status === "ACTIVE" ? "Aktif" : "Ditangguhkan"}</td>
                        <td className="px-5 py-3 text-right tabular-nums">{tenant.orderCount}</td>
                        <td className="px-5 py-3 text-right font-bold tabular-nums">{formatRupiah(tenant.revenue)}</td>
                        <td className="px-5 py-3 text-right">
                          {tenant.orderCount > 0 ? (
                            <Link to={`/admin/orders?tenantId=${tenant.id}&date=${summary.date}`} className="font-bold text-[#287352] hover:underline">Lihat pesanan</Link>
                          ) : <span className="text-xs text-[#9aa59d]">-</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {summary.data.length > 0 && <div className="px-5 pb-4"><AdminPagination page={page} totalPages={totalPages} onChange={changePage} /></div>}
          </section>
        </>
      )}
    </div>
  );
}
