import type { ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { apiRequest } from "../lib/api";
import type { SessionUser } from "../types";

type AdminLayoutProps = {
  user: SessionUser;
  children: ReactNode;
};

export function AdminLayout({ user, children }: AdminLayoutProps) {
  const navigate = useNavigate();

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
        ? "bg-[#23332f] text-white shadow-sm"
        : "text-[#4a6354] hover:bg-[#edf2ea]"
    }`;

  return (
    <div className="editorial-shell min-h-screen text-[#23332f]">
      <header className="sticky top-0 z-20 border-b border-[#e3e7de] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-[#e6ddce] bg-[#fffdf8] p-1.5">
              <img src="/icon.png" alt="" className="h-full w-full object-contain" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-[#21352c]">
                Lunchmate Admin Console
              </h1>
              <p className="text-xs text-[#75837b]">
                Masuk sebagai {user.name} ({user.email})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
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
          <NavLink to="/admin/dashboard" className={navClass}>
            Dashboard Ringkasan
          </NavLink>
          <NavLink to="/admin/categories" className={navClass}>
            Kategori Global
          </NavLink>
          <NavLink to="/admin/orders" className={navClass}>
            Monitoring Pesanan
          </NavLink>
          <NavLink to="/admin/applications" className={navClass}>
            Pengajuan Tenant
          </NavLink>
          <NavLink to="/admin/tenants" className={navClass}>
            Tenant
          </NavLink>
          <NavLink to="/admin/accounts" className={navClass}>
            Akun
          </NavLink>
          <NavLink to="/admin/finance" className={navClass}>
            Keuangan
          </NavLink>
          <NavLink to="/admin/audit-logs" className={navClass}>
            Audit Log
          </NavLink>
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}