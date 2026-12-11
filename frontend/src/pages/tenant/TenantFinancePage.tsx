import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api";
import type { TenantFinanceResponse } from "../../types";

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString("id-ID")}`;
}

function getTodayJakartaParts(): { day: number; month: number; year: number } {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const [y, m, d] = formatter.format(new Date()).split("-").map(Number);
  return { day: d, month: m, year: y };
}

export function TenantFinancePage() {
  const today = getTodayJakartaParts();
  const [day, setDay] = useState(today.day);
  const [month, setMonth] = useState(today.month);
  const [year, setYear] = useState(String(today.year));

  const [data, setData] = useState<TenantFinanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchFinance = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        day: String(day),
        month: String(month),
        year: year.trim(),
      });
      const res = await apiRequest<TenantFinanceResponse>(`/tenant/finance?${params.toString()}`);
      setData(res);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat ringkasan keuangan.");
    } finally {
      setLoading(false);
    }
  }, [day, month, year]);

  useEffect(() => {
    void fetchFinance();
  }, [fetchFinance]);

  function resetToToday(): void {
    const current = getTodayJakartaParts();
    setDay(current.day);
    setMonth(current.month);
    setYear(String(current.year));
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#e3e7de] bg-white p-5 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-xl font-extrabold text-[#21352c]">Ringkasan Keuangan Tenant</h2>
          <p className="mt-1 text-xs text-[#75837b]">
            Menghitung transaksi valid yang sudah dibayar (mengecualikan status Pending dan Canceled).
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <label className="text-xs font-bold text-[#4a5d52]">
            Tanggal
            <select
              value={day}
              onChange={(e) => setDay(Number(e.target.value))}
              className="mt-1 block rounded-xl border border-[#dce3db] bg-white px-3 py-2 text-xs font-semibold text-[#23332f]"
            >
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {String(d).padStart(2, "0")}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-bold text-[#4a5d52]">
            Bulan
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="mt-1 block rounded-xl border border-[#dce3db] bg-white px-3 py-2 text-xs font-semibold text-[#23332f]"
            >
              {[
                "Januari",
                "Februari",
                "Maret",
                "April",
                "Mei",
                "Juni",
                "Juli",
                "Agustus",
                "September",
                "Oktober",
                "November",
                "Desember",
              ].map((label, idx) => (
                <option key={label} value={idx + 1}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-bold text-[#4a5d52]">
            Tahun
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={year}
              onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))}
              className="mt-1 block w-24 rounded-xl border border-[#dce3db] bg-white px-3 py-2 text-xs font-semibold text-[#23332f]"
            />
          </label>

          <button
            type="button"
            onClick={resetToToday}
            className="rounded-xl border border-[#dce3db] bg-[#f6f8f4] px-3.5 py-2 text-xs font-bold text-[#3f5b4a] hover:bg-[#ebf0e7]"
          >
            Hari Ini
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#e3e7de] bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#75837b]">
            Total Pemasukan ({data?.date ?? "-"})
          </p>
          <p className="mt-2 text-2xl font-black text-[#287352]">
            {loading ? "..." : formatRupiah(data?.summary.totalRevenue ?? 0)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#e3e7de] bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#75837b]">
            Transaksi Berhasil
          </p>
          <p className="mt-2 text-2xl font-black text-[#21352c]">
            {loading ? "..." : `${data?.summary.totalOrders ?? 0} Order`}
          </p>
        </div>

        <div className="rounded-2xl border border-[#e3e7de] bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#75837b]">
            Total Porsi Terjual
          </p>
          <p className="mt-2 text-2xl font-black text-[#21352c]">
            {loading ? "..." : `${data?.summary.totalItemsSold ?? 0} Item`}
          </p>
        </div>
      </div>

      {/* Itemized Table */}
      {loading ? (
        <div className="rounded-2xl border border-[#e3e7de] bg-white p-10 text-center text-sm text-[#76847c]">
          Memuat rincian transaksi...
        </div>
      ) : !data || data.rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#cfd8ce] bg-white p-12 text-center">
          <p className="text-sm font-bold text-[#3c4f44]">
            Tidak ada transaksi tercatat pada tanggal {data?.date ?? "-"}
          </p>
          <p className="mt-1 text-xs text-[#7d8b83]">
            Pilih tanggal lain atau tunggu transaksi masuk hari ini.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#e3e7de] bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#e8ece4] bg-[#f8f9f6] text-[11px] font-extrabold uppercase tracking-wider text-[#627268]">
                <th className="px-4 py-3.5">No. Antrean</th>
                <th className="px-4 py-3.5">Nama Menu</th>
                <th className="px-4 py-3.5 text-center">Qty</th>
                <th className="px-4 py-3.5 text-right">Harga Baris</th>
                <th className="px-4 py-3.5 text-right">Total Order</th>
                <th className="px-4 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eff2ec]">
              {data.rows.map((row, index) => (
                <tr key={`${row.orderId}-${index}`} className="hover:bg-[#fafbf8]">
                  <td className="px-4 py-3 font-mono font-extrabold text-[#21352c]">
                    {row.queueSuffix}
                  </td>
                  <td className="px-4 py-3 font-semibold text-[#23332f]">
                    {row.menuName}
                    <span className="block text-[11px] font-normal text-[#808e86]">
                      Pembeli: {row.customerName}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-bold">{row.quantity}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatRupiah(row.linePrice)}
                  </td>
                  <td className="px-4 py-3 text-right font-extrabold text-[#287352]">
                    {formatRupiah(row.orderTotalPrice)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-[#eef4ef] px-2.5 py-0.5 text-[11px] font-bold text-[#2f5e42]">
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}