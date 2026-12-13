import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api";
import { formatShortDateTime } from "../../lib/format";
import { AdminPagination } from "../../components/AdminPagination";

type ApplicationStatus = "PENDING" | "APPROVED" | "REJECTED";
type Application = {
  id: number;
  applicantName: string;
  email: string;
  status: ApplicationStatus;
  submittedAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
  tenant: { id: number; tenantId: string; prefix: string } | null;
};
type ApplicationsResponse = {
  data: Application[];
  pagination: { page: number; total: number; totalPages: number };
};

const cardClass = "rounded-2xl border border-[#e3e7de] bg-white p-5";
const inputClass = "rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3.5 py-2.5 text-sm text-[#23332f] focus:border-[#287352] focus:outline-none";

export function AdminApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | ApplicationStatus>("PENDING");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fetchApplications = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      const result = await apiRequest<ApplicationsResponse>(`/admin/applications?${params}`);
      setApplications(result.data);
      setTotalPages(result.pagination.totalPages);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Gagal memuat pengajuan Tenant.");
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  function changePage(nextPage: number): void {
    setLoading(true);
    setPage(nextPage);
  }

  useEffect(() => {
    void fetchApplications();
  }, [fetchApplications]);

  async function approve(application: Application): Promise<void> {
    if (!window.confirm(`Setujui pengajuan ${application.applicantName}? Akun Tenant akan dibuat.`)) return;
    setBusyId(application.id);
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ message: string }>(`/admin/applications/${application.id}/approve`, {
        method: "POST",
      });
      setNotice(result.message);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Pengajuan gagal disetujui.");
    } finally {
      setBusyId(null);
      await fetchApplications();
    }
  }

  async function reject(applicationId: number): Promise<void> {
    if (!reason.trim()) {
      setError("Alasan penolakan wajib diisi.");
      return;
    }
    setBusyId(applicationId);
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ message: string }>(`/admin/applications/${applicationId}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setNotice(result.message);
      setRejectingId(null);
      setReason("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Pengajuan gagal ditolak.");
    } finally {
      setBusyId(null);
      await fetchApplications();
    }
  }

  async function resend(applicationId: number): Promise<void> {
    setBusyId(applicationId);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ message: string }>(`/admin/applications/${applicationId}/resend`, {
        method: "POST",
      });
      setNotice(result.message);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Email notifikasi gagal dikirim.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <section className={cardClass}>
        <h2 className="text-xl font-extrabold text-[#21352c]">Pengajuan Tenant</h2>
        <p className="mt-1 text-sm text-[#75837b]">Setujui atau tolak pengajuan satu kali. Tenant yang disetujui menerima Tenant ID dan tautan pengaturan password melalui email.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_220px]">
          <input
            type="search"
            value={search}
            onChange={(event) => { setLoading(true); setSearch(event.target.value); setPage(1); }}
            placeholder="Cari nama pemohon atau email..."
            className={inputClass}
          />
          <select
            value={status}
            onChange={(event) => { setLoading(true); setStatus(event.target.value as "" | ApplicationStatus); setPage(1); }}
            aria-label="Filter status pengajuan"
            className={inputClass}
          >
            <option value="">Semua status</option>
            <option value="PENDING">Menunggu</option>
            <option value="APPROVED">Disetujui</option>
            <option value="REJECTED">Ditolak</option>
          </select>
        </div>
      </section>

      {error && <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-[#cbe2d0] bg-[#f1f8f1] px-4 py-3 text-sm text-[#2d6a46]">{notice}</div>}

      <section className={`${cardClass} space-y-3`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-[#75837b]">Memuat daftar pengajuan...</p>
        ) : applications.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#75837b]">Tidak ada pengajuan Tenant yang cocok.</p>
        ) : (
          applications.map((application) => (
            <article key={application.id} className="rounded-xl border border-[#edf0eb] p-4">
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
                <div>
                  <h3 className="font-extrabold text-[#21352c]">{application.applicantName}</h3>
                  <p className="mt-0.5 text-sm text-[#5f7066]">{application.email}</p>
                  <p className="mt-1 text-xs text-[#87938b]">Diajukan {formatShortDateTime(application.submittedAt)}</p>
                  {application.tenant && <p className="mt-1 text-xs font-bold text-[#287352]">Tenant ID: {application.tenant.tenantId} · Prefix {application.tenant.prefix}</p>}
                  {application.rejectionReason && <p className="mt-2 text-xs text-[#8b4b3b]">Alasan: {application.rejectionReason}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${application.status === "PENDING" ? "bg-[#fff6e6] text-[#9b6214]" : application.status === "APPROVED" ? "bg-[#eaf6ee] text-[#1f6a46]" : "bg-[#fff2ef] text-[#a4422e]"}`}>
                    {application.status === "PENDING" ? "Menunggu" : application.status === "APPROVED" ? "Disetujui" : "Ditolak"}
                  </span>
                  {application.status === "PENDING" ? (
                    <>
                      <button type="button" disabled={busyId === application.id} onClick={() => void approve(application)} className="rounded-lg bg-[#287352] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Setujui</button>
                      <button type="button" disabled={busyId === application.id} onClick={() => { setRejectingId(application.id); setReason(""); setError(""); }} className="rounded-lg border border-[#f1c8bd] px-3 py-2 text-xs font-bold text-[#a4422e] disabled:opacity-50">Tolak</button>
                    </>
                  ) : (
                    <button type="button" disabled={busyId === application.id} onClick={() => void resend(application.id)} className="rounded-lg border border-[#dce3db] px-3 py-2 text-xs font-bold text-[#466250] disabled:opacity-50">
                      {busyId === application.id ? "Mengirim..." : "Kirim Ulang Email"}
                    </button>
                  )}
                </div>
              </div>
              {rejectingId === application.id && (
                <div className="mt-4 space-y-2 border-t border-[#edf0eb] pt-3">
                  <label className="block text-xs font-bold text-[#53645a]" htmlFor={`reject-reason-${application.id}`}>Alasan penolakan wajib disampaikan ke pemohon</label>
                  <textarea id={`reject-reason-${application.id}`} rows={3} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} className="w-full rounded-xl border border-[#dce3db] px-3 py-2 text-sm focus:border-[#287352] focus:outline-none" />
                  <div className="flex gap-2">
                    <button type="button" disabled={busyId === application.id} onClick={() => void reject(application.id)} className="rounded-lg bg-[#a4422e] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{busyId === application.id ? "Menyimpan..." : "Konfirmasi Penolakan"}</button>
                    <button type="button" onClick={() => setRejectingId(null)} className="rounded-lg border border-[#dce3db] px-3 py-2 text-xs font-bold">Batal</button>
                  </div>
                </div>
              )}
            </article>
          ))
        )}
        {!loading && applications.length > 0 && <AdminPagination page={page} totalPages={totalPages} onChange={changePage} />}
      </section>
    </div>
  );
}
