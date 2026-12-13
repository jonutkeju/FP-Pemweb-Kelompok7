import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api";
import { formatShortDateTime } from "../../lib/format";
import { AdminPagination } from "../../components/AdminPagination";

type AuditLog = {
  id: number;
  action: string;
  objectType: string;
  objectId: string;
  details: Record<string, unknown> | null;
  createdAt: string;
  admin: { id: number; name: string; email: string };
};
type ListResponse = { data: AuditLog[]; pagination: { totalPages: number; total: number } };
type FilterResponse = { actions: string[]; objectTypes: string[] };

const inputClass = "rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3 py-2.5 text-sm text-[#23332f] focus:border-[#287352] focus:outline-none";

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [filters, setFilters] = useState<FilterResponse>({ actions: [], objectTypes: [] });
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [objectType, setObjectType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchLogs = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      if (search.trim()) params.set("search", search.trim());
      if (action) params.set("action", action);
      if (objectType) params.set("objectType", objectType);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const result = await apiRequest<ListResponse>(`/admin/audit-logs?${params}`);
      setLogs(result.data);
      setTotalPages(result.pagination.totalPages);
      setTotal(result.pagination.total);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Gagal memuat audit log.");
    } finally {
      setLoading(false);
    }
  }, [action, from, objectType, page, search, to]);

  useEffect(() => {
    let active = true;
    void apiRequest<FilterResponse>("/admin/audit-logs/filters")
      .then((result) => { if (active) setFilters(result); })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Gagal memuat opsi filter audit log.");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  function applyFilter(update: () => void): void {
    setLoading(true);
    update();
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#e3e7de] bg-white p-5">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-xl font-extrabold text-[#21352c]">Audit Log</h2>
            <p className="mt-1 text-sm text-[#75837b]">Riwayat lengkap tindakan Admin yang mengubah aplikasi, akun, Tenant, dan kategori ({total} entri).</p>
          </div>
          <button type="button" onClick={() => { setLoading(true); void fetchLogs(); }} className="rounded-xl border border-[#dce3db] px-3.5 py-2 text-xs font-bold text-[#466250]">Muat Ulang</button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input type="search" value={search} onChange={(event) => applyFilter(() => { setSearch(event.target.value); setPage(1); })} placeholder="Cari Admin, aksi, objek..." className={`${inputClass} lg:col-span-2`} />
          <select value={action} onChange={(event) => applyFilter(() => { setAction(event.target.value); setPage(1); })} aria-label="Filter aksi" className={inputClass}>
            <option value="">Semua aksi</option>{filters.actions.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <select value={objectType} onChange={(event) => applyFilter(() => { setObjectType(event.target.value); setPage(1); })} aria-label="Filter jenis objek" className={inputClass}>
            <option value="">Semua objek</option>{filters.objectTypes.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <div className="flex gap-2">
            <input type="date" aria-label="Tanggal mulai" value={from} onChange={(event) => applyFilter(() => { setFrom(event.target.value); setPage(1); })} className={`min-w-0 flex-1 ${inputClass}`} />
            <input type="date" aria-label="Tanggal akhir" value={to} onChange={(event) => applyFilter(() => { setTo(event.target.value); setPage(1); })} className={`min-w-0 flex-1 ${inputClass}`} />
          </div>
        </div>
      </section>

      {error && <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">{error}</div>}

      <section className="overflow-hidden rounded-2xl border border-[#e3e7de] bg-white">
        {loading ? <p className="p-10 text-center text-sm text-[#75837b]">Memuat audit log...</p> :
          logs.length === 0 ? <p className="p-10 text-center text-sm text-[#75837b]">Belum ada aktivitas Admin yang sesuai dengan filter.</p> :
            <div className="divide-y divide-[#edf0eb]">
              {logs.map((log) => (
                <article key={log.id} className="grid gap-3 p-4 md:grid-cols-[1fr_1.2fr] md:p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#f1f5ef] px-2 py-1 text-[11px] font-extrabold text-[#466250]">{log.action}</span>
                      <span className="text-xs font-bold text-[#75837b]">{log.objectType} · {log.objectId}</span>
                    </div>
                    <p className="mt-2 text-sm font-bold text-[#21352c]">{log.admin.name}</p>
                    <p className="text-xs text-[#75837b]">{log.admin.email}</p>
                    <p className="mt-1 text-xs text-[#87938b]">{formatShortDateTime(log.createdAt)}</p>
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wide text-[#87938b]">Detail</p>
                    <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[#f7f9f5] p-3 text-[11px] text-[#53645a]">{log.details ? JSON.stringify(log.details, null, 2) : "Tidak ada detail tambahan."}</pre>
                  </div>
                </article>
              ))}
            </div>}
        {!loading && logs.length > 0 && <div className="px-5 pb-4"><AdminPagination page={page} totalPages={totalPages} onChange={setPage} /></div>}
      </section>
    </div>
  );
}
