import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api";
import { formatShortDateTime } from "../../lib/format";
import { AdminPagination } from "../../components/AdminPagination";

type Account = {
  id: number;
  name: string;
  email: string;
  role: "USER" | "TENANT";
  status: "ACTIVE" | "SUSPENDED";
  createdAt: string;
  tenant: { tenantId: string; prefix: string; name: string } | null;
};
type ListResponse = { data: Account[]; pagination: { totalPages: number } };

const cardClass = "rounded-2xl border border-[#e3e7de] bg-white p-5";
const inputClass = "rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3.5 py-2.5 text-sm text-[#23332f] focus:border-[#287352] focus:outline-none";

export function AdminAccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<"" | "USER" | "TENANT">("");
  const [status, setStatus] = useState<"" | "ACTIVE" | "SUSPENDED">("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fetchAccounts = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (search.trim()) params.set("search", search.trim());
      if (role) params.set("role", role);
      if (status) params.set("status", status);
      const result = await apiRequest<ListResponse>(`/admin/accounts?${params}`);
      setAccounts(result.data);
      setTotalPages(result.pagination.totalPages);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Gagal memuat akun.");
    } finally {
      setLoading(false);
    }
  }, [page, role, search, status]);

  function changePage(nextPage: number): void {
    setLoading(true);
    setPage(nextPage);
  }

  useEffect(() => {
    void fetchAccounts();
  }, [fetchAccounts]);

  async function changeStatus(account: Account): Promise<void> {
    const nextStatus = account.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    if (!window.confirm(`${nextStatus === "SUSPENDED" ? "Tangguhkan" : "Aktifkan kembali"} akun ${account.email}?`)) return;
    setBusyId(account.id);
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ message: string }>(`/admin/accounts/${account.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(result.message);
      await fetchAccounts();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Status akun gagal diperbarui.");
    } finally {
      setBusyId(null);
    }
  }

  async function requestPasswordReset(account: Account): Promise<void> {
    if (!window.confirm(`Kirim tautan reset password ke ${account.email}? Password lama tidak akan dikirim atau ditampilkan.`)) return;
    setBusyId(account.id);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ message: string }>(`/admin/accounts/${account.id}/password-reset`, {
        method: "POST",
      });
      setNotice(result.message);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Tautan reset password gagal dikirim.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <section className={cardClass}>
        <h2 className="text-xl font-extrabold text-[#21352c]">Manajemen Akun</h2>
        <p className="mt-1 text-sm text-[#75837b]">Kelola Customer dan Tenant. Akun Admin tidak ditampilkan dan tidak dapat ditangguhkan atau di-reset dari halaman ini.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <input type="search" value={search} onChange={(event) => { setLoading(true); setSearch(event.target.value); setPage(1); }} placeholder="Cari nama, email, Tenant ID..." className={inputClass} />
          <select value={role} onChange={(event) => { setLoading(true); setRole(event.target.value as "" | "USER" | "TENANT"); setPage(1); }} aria-label="Filter peran" className={inputClass}>
            <option value="">Semua peran</option><option value="USER">Customer</option><option value="TENANT">Tenant</option>
          </select>
          <select value={status} onChange={(event) => { setLoading(true); setStatus(event.target.value as "" | "ACTIVE" | "SUSPENDED"); setPage(1); }} aria-label="Filter status akun" className={inputClass}>
            <option value="">Semua status</option><option value="ACTIVE">Aktif</option><option value="SUSPENDED">Ditangguhkan</option>
          </select>
        </div>
      </section>

      {error && <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-[#cbe2d0] bg-[#f1f8f1] px-4 py-3 text-sm text-[#2d6a46]">{notice}</div>}

      <section className={`${cardClass} space-y-3`}>
        {loading ? <p className="py-8 text-center text-sm text-[#75837b]">Memuat akun...</p> :
          accounts.length === 0 ? <p className="py-8 text-center text-sm text-[#75837b]">Tidak ada akun yang cocok.</p> :
            accounts.map((account) => (
              <article key={account.id} className="flex flex-col justify-between gap-3 rounded-xl border border-[#edf0eb] p-4 md:flex-row md:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-extrabold text-[#21352c]">{account.name}</h3>
                    <span className="rounded-md bg-[#f1f5ef] px-2 py-0.5 text-[11px] font-bold">{account.role === "USER" ? "Customer" : "Tenant"}</span>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${account.status === "ACTIVE" ? "bg-[#eaf6ee] text-[#1f6a46]" : "bg-[#fff2ef] text-[#a4422e]"}`}>{account.status === "ACTIVE" ? "Aktif" : "Ditangguhkan"}</span>
                  </div>
                  <p className="mt-1 text-sm text-[#5f7066]">{account.email}{account.tenant ? ` · ${account.tenant.name} (${account.tenant.tenantId})` : ""}</p>
                  <p className="mt-1 text-xs text-[#87938b]">Terdaftar {formatShortDateTime(account.createdAt)}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button type="button" disabled={busyId === account.id} onClick={() => void requestPasswordReset(account)} className="rounded-lg border border-[#dce3db] px-3 py-2 text-xs font-bold text-[#466250] disabled:opacity-50">{busyId === account.id ? "Memproses..." : "Kirim Reset Password"}</button>
                  <button type="button" disabled={busyId === account.id} onClick={() => void changeStatus(account)} className={`rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50 ${account.status === "ACTIVE" ? "border border-[#f1c8bd] text-[#a4422e]" : "bg-[#287352] text-white"}`}>{account.status === "ACTIVE" ? "Tangguhkan" : "Aktifkan"}</button>
                </div>
              </article>
            ))}
        {!loading && accounts.length > 0 && <AdminPagination page={page} totalPages={totalPages} onChange={changePage} />}
      </section>
    </div>
  );
}
