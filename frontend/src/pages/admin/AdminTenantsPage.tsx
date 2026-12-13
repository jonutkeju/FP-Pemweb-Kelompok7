import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api";
import { formatShortDateTime } from "../../lib/format";
import { AdminPagination } from "../../components/AdminPagination";

type AdminTenant = {
  id: number;
  tenantId: string;
  prefix: string;
  name: string;
  description: string | null;
  isOpen: boolean;
  createdAt: string;
  user: { id: number; email: string; status: "ACTIVE" | "SUSPENDED" };
};
type ListResponse = {
  data: AdminTenant[];
  pagination: { totalPages: number };
};

const cardClass = "rounded-2xl border border-[#e3e7de] bg-white p-5";
const inputClass = "rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3.5 py-2.5 text-sm text-[#23332f] focus:border-[#287352] focus:outline-none";

export function AdminTenantsPage() {
  const [tenants, setTenants] = useState<AdminTenant[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | "ACTIVE" | "SUSPENDED">("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [editing, setEditing] = useState<AdminTenant | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editTenantId, setEditTenantId] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fetchTenants = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20", sortBy: "name", order: "asc" });
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      const result = await apiRequest<ListResponse>(`/admin/tenants?${params}`);
      setTenants(result.data);
      setTotalPages(result.pagination.totalPages);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Gagal memuat daftar Tenant.");
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  function changePage(nextPage: number): void {
    setLoading(true);
    setPage(nextPage);
  }

  useEffect(() => {
    void fetchTenants();
  }, [fetchTenants]);

  function startEdit(tenant: AdminTenant): void {
    setEditing(tenant);
    setEditName(tenant.name);
    setEditDescription(tenant.description ?? "");
    setEditTenantId(tenant.tenantId);
    setError("");
    setNotice("");
  }

  async function saveProfile(): Promise<void> {
    if (!editing) return;
    if (!editName.trim()) {
      setError("Nama Tenant wajib diisi.");
      return;
    }
    setBusyId(editing.id);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ message: string }>(`/admin/tenants/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editName.trim(),
          description: editDescription.trim() || null,
          tenantId: editTenantId.trim(),
        }),
      });
      setNotice(result.message);
      setEditing(null);
      setLoading(true);
      await fetchTenants();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Profil Tenant gagal diperbarui.");
    } finally {
      setBusyId(null);
    }
  }

  async function changeStatus(tenant: AdminTenant): Promise<void> {
    const nextStatus = tenant.user.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const action = nextStatus === "SUSPENDED" ? "menangguhkan" : "mengaktifkan kembali";
    if (!window.confirm(`Yakin ${action} ${tenant.name}?`)) return;
    setBusyId(tenant.id);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ message: string }>(`/admin/tenants/${tenant.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(result.message);
      setLoading(true);
      await fetchTenants();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Status Tenant gagal diperbarui.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <section className={cardClass}>
        <h2 className="text-xl font-extrabold text-[#21352c]">Manajemen Tenant</h2>
        <p className="mt-1 text-sm text-[#75837b]">Cari Tenant berdasarkan nama, Tenant ID, atau email. Tenant ID dapat diubah dengan validasi keunikan; prefix antrean tetap untuk menjaga konsistensi tiket.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_220px]">
          <input type="search" value={search} onChange={(event) => { setLoading(true); setSearch(event.target.value); setPage(1); }} placeholder="Cari nama, ID, atau email..." className={inputClass} />
          <select value={status} onChange={(event) => { setLoading(true); setStatus(event.target.value as "" | "ACTIVE" | "SUSPENDED"); setPage(1); }} aria-label="Filter status Tenant" className={inputClass}>
            <option value="">Semua status</option>
            <option value="ACTIVE">Aktif</option>
            <option value="SUSPENDED">Ditangguhkan</option>
          </select>
        </div>
      </section>

      {error && <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-[#cbe2d0] bg-[#f1f8f1] px-4 py-3 text-sm text-[#2d6a46]">{notice}</div>}

      <section className={`${cardClass} space-y-3`}>
        {loading ? <p className="py-8 text-center text-sm text-[#75837b]">Memuat daftar Tenant...</p> :
          tenants.length === 0 ? <p className="py-8 text-center text-sm text-[#75837b]">Tidak ada Tenant yang cocok.</p> :
            tenants.map((tenant) => (
              <article key={tenant.id} className="rounded-xl border border-[#edf0eb] p-4">
                <div className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-extrabold text-[#21352c]">{tenant.name}</h3>
                      <span className="rounded-md bg-[#f1f5ef] px-2 py-0.5 text-xs font-bold">{tenant.prefix}</span>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${tenant.user.status === "ACTIVE" ? "bg-[#eaf6ee] text-[#1f6a46]" : "bg-[#fff2ef] text-[#a4422e]"}`}>{tenant.user.status === "ACTIVE" ? "Aktif" : "Ditangguhkan"}</span>
                    </div>
                    <p className="mt-1 text-sm text-[#5f7066]">{tenant.tenantId} · {tenant.user.email}</p>
                    {tenant.description && <p className="mt-1 max-w-2xl text-sm text-[#75837b]">{tenant.description}</p>}
                    <p className="mt-1 text-xs text-[#87938b]">Dibuat {formatShortDateTime(tenant.createdAt)} · {tenant.isOpen ? "Sedang buka" : "Tutup"}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => startEdit(tenant)} className="rounded-lg border border-[#dce3db] px-3 py-2 text-xs font-bold text-[#466250]">Edit Profil</button>
                    <button type="button" disabled={busyId === tenant.id} onClick={() => void changeStatus(tenant)} className={`rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50 ${tenant.user.status === "ACTIVE" ? "border border-[#f1c8bd] text-[#a4422e]" : "bg-[#287352] text-white"}`}>{tenant.user.status === "ACTIVE" ? "Tangguhkan" : "Aktifkan"}</button>
                  </div>
                </div>
              </article>
            ))}
        {!loading && tenants.length > 0 && <AdminPagination page={page} totalPages={totalPages} onChange={changePage} />}
      </section>

      {editing && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-[#101a17]/60 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-tenant-title">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl">
            <h3 id="edit-tenant-title" className="text-lg font-extrabold text-[#21352c]">Edit Profil Tenant</h3>
            <label className="mt-4 block text-sm font-bold text-[#53645a]">Nama Tenant
              <input value={editName} onChange={(event) => setEditName(event.target.value)} maxLength={100} className={`mt-1.5 w-full ${inputClass}`} />
            </label>
            <label className="mt-3 block text-sm font-bold text-[#53645a]">Tenant ID
              <input value={editTenantId} onChange={(event) => setEditTenantId(event.target.value)} maxLength={30} className={`mt-1.5 w-full ${inputClass}`} />
            </label>
            <label className="mt-3 block text-sm font-bold text-[#53645a]">Deskripsi
              <textarea rows={4} value={editDescription} onChange={(event) => setEditDescription(event.target.value)} maxLength={500} className={`mt-1.5 w-full ${inputClass}`} />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-[#dce3db] px-4 py-2 text-xs font-bold">Batal</button>
              <button type="button" disabled={busyId === editing.id} onClick={() => void saveProfile()} className="rounded-lg bg-[#287352] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{busyId === editing.id ? "Menyimpan..." : "Simpan"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
