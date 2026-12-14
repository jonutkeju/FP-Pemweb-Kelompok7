import { useEffect, useState } from "react";
import { Link } from "react-router";
import { apiRequest } from "../lib/api";
import type { DisplayResponse } from "../types";

function DisplayPage() {
  const [data, setData] = useState<DisplayResponse>({ processed: [], ready: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const result = await apiRequest<DisplayResponse>("/display/orders");
        if (active) {
          setData(result);
          setError("");
          setLastUpdated(new Date());
          setLoading(false);
        }
      } catch (requestError) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "Data antrean gagal dimuat.");
          setLoading(false);
        }
      }
    };

    void refresh();
    const interval = window.setInterval(() => void refresh(), 4000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  function ticketColumn(
    title: string,
    subtitle: string,
    tickets: DisplayResponse["processed"],
    color: "green" | "orange",
  ) {
    const accent = color === "green" ? "text-[#96d7a8]" : "text-[#ffc18d]";
    const featuredTickets = tickets.slice(0, 3);
    const additionalTickets = tickets.slice(3);

    return (
      <section className="flex h-[68vh] min-h-[500px] flex-col rounded-[2rem] border border-white/10 bg-white/[0.035] p-4 sm:p-5">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className={`text-xs font-bold uppercase tracking-[0.2em] ${accent}`}>{subtitle}</p>
            <h2 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">{title}</h2>
          </div>
          <span className="rounded-full border border-white/10 px-3 py-1 text-xs font-bold text-white/70">
            {tickets.length} tiket
          </span>
        </div>

        <div className="mt-3 shrink-0">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/50">Top 3 terbaru</p>
            <span className="text-[11px] font-bold text-white/45">{featuredTickets.length}/3</span>
          </div>
          {loading ? (
            <p className="animate-pulse rounded-xl bg-white/5 px-4 py-6 text-center text-sm text-white/50">Memuat antrean...</p>
          ) : featuredTickets.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/15 px-4 py-6 text-center text-sm text-white/45">Belum ada pesanan di kolom ini.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-3">
              {featuredTickets.map((ticket) => (
                <article
                  key={`${ticket.ticketId}-${ticket.changedAt}`}
                  aria-label={`${ticket.tenantName} ${ticket.ticketId}`}
                  className="flex h-16 min-w-0 flex-col justify-center rounded-xl bg-white/[0.07] px-3"
                >
                  <p className="truncate text-[10px] font-medium text-white/50">{ticket.tenantName}</p>
                  <p className="text-2xl font-black tracking-[0.06em] text-white">{ticket.ticketId}</p>
                </article>
              ))}
            </div>
          )}
        </div>

        {additionalTickets.length > 0 && (
          <div className="mt-3 flex min-h-0 flex-1 flex-col border-t border-white/10 pt-3">
            <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/50">Pesanan lainnya</p>
              <span className="text-[11px] font-bold text-white/45">{additionalTickets.length}</span>
            </div>
            <div className="grid min-h-0 flex-1 content-start grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 xl:grid-cols-5">
              {additionalTickets.map((ticket) => (
                <article
                  key={`${ticket.ticketId}-${ticket.changedAt}`}
                  aria-label={`${ticket.tenantName} ${ticket.ticketId}`}
                  title={ticket.tenantName}
                  className="flex h-10 items-center justify-center rounded-lg bg-white/[0.07] px-2"
                >
                  <span className="text-lg font-extrabold tracking-[0.06em] text-white">{ticket.ticketId}</span>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <main className="display-grid min-h-screen px-4 py-5 text-white sm:px-8 sm:py-7">
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/95 p-1.5">
            <img src="/icon.png" alt="" className="h-full w-full object-contain" />
          </span>
          <div>
            <p className="font-extrabold tracking-tight">Lunchmate</p>
            <p className="text-xs text-white/45">TV Display Kantin</p>
          </div>
        </div>
        <Link to="/" className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-white/75 hover:bg-white/10">
          Kembali ke Login
        </Link>
      </header>

      <div className="mx-auto mt-5 grid w-full max-w-7xl gap-4 lg:grid-cols-2">
        {ticketColumn("Processed", "Sedang disiapkan", data.processed, "green")}
        {ticketColumn("Ready", "Siap diambil", data.ready, "orange")}
      </div>

      <footer className="mx-auto mt-4 flex max-w-7xl flex-col items-center justify-between gap-2 text-xs text-white/40 sm:flex-row">
        <span>
          {error ? <span role="alert" className="text-[#ffc18d]">{error}</span> : "Pembaruan otomatis setiap 4 detik"}
        </span>
        <span>{lastUpdated ? `Terakhir diperbarui ${lastUpdated.toLocaleTimeString("id-ID")}` : "Menunggu data antrean"}</span>
      </footer>
    </main>
  );
}

export default DisplayPage;
