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
    return (
      <section className="flex min-h-[65vh] flex-col rounded-[2rem] border border-white/10 bg-white/[0.035] p-5 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className={`text-xs font-bold uppercase tracking-[0.2em] ${accent}`}>{subtitle}</p>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-white sm:text-4xl">{title}</h2>
          </div>
          <span className="rounded-full border border-white/10 px-3 py-1 text-sm font-bold text-white/70">{tickets.length}/3</span>
        </div>
        <div className="mt-6 grid flex-1 content-start gap-3">
          {loading ? (
            <p className="animate-pulse rounded-2xl bg-white/5 px-5 py-8 text-center text-white/50">Memuat antrean...</p>
          ) : tickets.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-white/15 px-5 py-10 text-center text-sm text-white/45">Belum ada pesanan di kolom ini.</p>
          ) : (
            tickets.map((ticket) => (
              <article key={`${ticket.ticketId}-${ticket.changedAt}`} className="flex items-center justify-between gap-4 rounded-2xl bg-white/[0.07] px-5 py-4">
                <div>
                  <p className="text-xs font-medium text-white/50">{ticket.tenantName}</p>
                  <p className="mt-1 text-3xl font-black tracking-[0.08em] text-white sm:text-4xl">{ticket.ticketId}</p>
                </div>
                <span className={`h-3 w-3 rounded-full ${color === "green" ? "bg-[#8ad29b]" : "bg-[#ffad70]"}`} />
              </article>
            ))
          )}
        </div>
      </section>
    );
  }

  return (
    <main className="display-grid min-h-screen px-4 py-5 text-white sm:px-8 sm:py-7">
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#287352] text-lg font-black">L</span>
          <div>
            <p className="font-extrabold tracking-tight">Lunchmate</p>
            <p className="text-xs text-white/45">TV Display Kantin</p>
          </div>
        </div>
        <Link to="/" className="rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-white/75 hover:bg-white/10">
          Kembali ke Login
        </Link>
      </header>

      <div className="mx-auto mt-10 grid w-full max-w-7xl gap-5 lg:grid-cols-2">
        {ticketColumn("Processed", "Sedang disiapkan", data.processed, "green")}
        {ticketColumn("Ready", "Siap diambil", data.ready, "orange")}
      </div>

      <footer className="mx-auto mt-6 flex max-w-7xl flex-col items-center justify-between gap-2 text-xs text-white/40 sm:flex-row">
        <span>
          {error ? <span role="alert" className="text-[#ffc18d]">{error}</span> : "Pembaruan otomatis setiap 4 detik"}
        </span>
        <span>{lastUpdated ? `Terakhir diperbarui ${lastUpdated.toLocaleTimeString("id-ID")}` : "Menunggu data antrean"}</span>
      </footer>
    </main>
  );
}

export default DisplayPage;
