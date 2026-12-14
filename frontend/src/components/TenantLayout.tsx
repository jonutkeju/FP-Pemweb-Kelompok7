import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { apiRequest } from "../lib/api";
import type { SessionUser, TenantProfile } from "../types";

type TenantLayoutProps = {
  user: SessionUser;
  children: (context: {
    tenant: TenantProfile;
    refreshTenant: () => Promise<void>;
  }) => ReactNode;
};

export function TenantLayout({ user, children }: TenantLayoutProps) {
  const navigate = useNavigate();
  const [tenant, setTenant] = useState<TenantProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState("");
  const [bannerNotice, setBannerNotice] = useState("");

  const refreshTenant = useCallback(async () => {
    try {
      const res = await apiRequest<{ tenant: TenantProfile }>("/tenant/me");
      setTenant(res.tenant);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat profil tenant.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshTenant();
    const interval = window.setInterval(() => {
      void refreshTenant();
    }, 5_000);
    return () => window.clearInterval(interval);
  }, [refreshTenant]);

  async function handleToggleStore(): Promise<void> {
    if (!tenant) return;
    setToggling(true);
    setError("");
    setBannerNotice("");
    try {
      const nextState = !tenant.configuredIsOpen;
      const res = await apiRequest<{
        message: string;
        tenant: {
          isOpen: boolean;
          configuredIsOpen: boolean;
          canteenOpen: boolean;
          operatingMode: TenantProfile["operatingMode"];
        };
      }>("/tenant/status", {
        method: "PATCH",
        body: JSON.stringify({ isOpen: nextState }),
      });
      setTenant((prev) =>
        prev
          ? {
              ...prev,
              isOpen: res.tenant.isOpen,
              configuredIsOpen: res.tenant.configuredIsOpen,
              canteenOpen: res.tenant.canteenOpen,
              operatingMode: res.tenant.operatingMode,
            }
          : prev,
      );
      setBannerNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah status toko.");
    } finally {
      setToggling(false);
    }
  }

  async function handleLogout(): Promise<void> {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } finally {
      navigate("/", { replace: true });
    }
  }

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-xl px-4 py-2 text-sm font-bold transition ${
      isActive
        ? "bg-[#287352] text-white shadow-sm"
        : "text-[#4a6354] hover:bg-[#edf2ea]"
    }`;

  return (
    <div className="editorial-shell min-h-screen text-[#23332f]">
      <header className="sticky top-0 z-20 border-b border-[#e3e7de] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#287352] text-base font-black text-white">
              {tenant?.prefix ?? "TN"}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-[#21352c]">
                  {tenant?.name ?? user.name}
                </h1>
                {tenant && (
                  <span className="rounded-md bg-[#f1f5ef] px-2 py-0.5 font-mono text-xs font-bold text-[#4a6655]">
                    {tenant.tenantId}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#75837b]">
                Panel Tenant • Jam Operasional {tenant?.operatingHours ?? "07:00 - 19:00 WIB"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {tenant && (
              <button
                type="button"
                disabled={
                  toggling ||
                  tenant.operatingMode !== "SCHEDULED" ||
                  (!tenant.isOpen && !tenant.canteenOpen)
                }
                onClick={() => void handleToggleStore()}
                title={
                  tenant.operatingMode === "FORCE_OPEN"
                    ? "Admin sedang memaksa semua Tenant untuk buka"
                    : tenant.operatingMode === "FORCE_CLOSED"
                      ? "Admin sedang memaksa semua Tenant untuk tutup"
                      : !tenant.canteenOpen && !tenant.isOpen
                        ? "Kantin tutup pukul 19:00 - 07:00 WIB"
                        : "Ubah status buka/tutup toko"
                }
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  tenant.isOpen
                    ? "border border-[#b9dec5] bg-[#eaf6ee] text-[#1f6a46] hover:bg-[#dcf0e3]"
                    : "border border-[#f0c7bc] bg-[#fff3ef] text-[#a4422e] hover:bg-[#ffe8e1]"
                } disabled:opacity-60`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    tenant.isOpen ? "bg-[#28965a]" : "bg-[#d65b3e]"
                  }`}
                />
                {toggling
                  ? "Menyimpan..."
                  : tenant.operatingMode === "FORCE_OPEN"
                    ? "Paksa Buka oleh Admin"
                    : tenant.operatingMode === "FORCE_CLOSED"
                      ? "Paksa Tutup oleh Admin"
                      : tenant.isOpen
                        ? "Toko BUKA (Klik untuk Tutup)"
                        : tenant.canteenOpen
                          ? "Toko TUTUP (Klik untuk Buka)"
                          : "Tutup (Di luar 07:00-19:00)"}
              </button>
            )}

            <Link
              to="/display"
              className="rounded-xl border border-[#dce3db] bg-white px-3.5 py-2 text-xs font-bold text-[#466250] hover:bg-[#f7f9f5]"
            >
              TV Display ↗
            </Link>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-xl border border-[#dce3db] bg-white px-3.5 py-2 text-xs font-bold text-[#7a3f33] hover:bg-[#fff4f0]"
            >
              Keluar
            </button>
          </div>
        </div>

        <nav className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto border-t border-[#eff2ec] px-4 py-2.5 sm:px-6">
          <NavLink to="/tenant/orders" className={navClass}>
            Pesanan Masuk
          </NavLink>
          <NavLink to="/tenant/menus" className={navClass}>
            Menu & Add-on
          </NavLink>
          <NavLink to="/tenant/finance" className={navClass}>
            Ringkasan Keuangan
          </NavLink>
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]"
          >
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} className="font-bold">
              ✕
            </button>
          </div>
        )}

        {bannerNotice && (
          <div
            role="status"
            className="mb-4 flex items-center justify-between rounded-xl border border-[#cbe2d0] bg-[#f1f8f1] px-4 py-3 text-sm text-[#2d6a46]"
          >
            <span>{bannerNotice}</span>
            <button type="button" onClick={() => setBannerNotice("")} className="font-bold">
              ✕
            </button>
          </div>
        )}

        {loading || !tenant ? (
          <div className="rounded-2xl border border-[#e3e7de] bg-white p-10 text-center text-sm text-[#76847c]">
            Memuat data toko...
          </div>
        ) : (
          children({ tenant, refreshTenant })
        )}
      </main>
    </div>
  );
}