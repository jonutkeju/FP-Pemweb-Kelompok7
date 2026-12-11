import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { apiRequest, ApiError } from "../lib/api";
import type { SessionUser } from "../types";
import "../App.css";

type SessionResponse = {
  user: SessionUser;
};

function getHomeRouteByRole(role: SessionUser["role"]): string {
  if (role === "TENANT") return "/tenant";
  if (role === "ADMIN") return "/admin";
  return "/session";
}

function SessionPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const initialUser = (location.state as { user?: SessionUser } | null)?.user ?? null;
  const [user, setUser] = useState<SessionUser | null>(initialUser);
  const [loading, setLoading] = useState(!initialUser);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialUser && initialUser.role !== "USER") {
      navigate(getHomeRouteByRole(initialUser.role), { replace: true });
      return;
    }

    let active = true;
    let checking = false;
    const checkSession = async () => {
      if (checking) {
        return;
      }
      checking = true;
      try {
        const result = await apiRequest<SessionResponse>("/auth/me");
        if (!active) return;

        if (result.user.role !== "USER") {
          navigate(getHomeRouteByRole(result.user.role), { replace: true });
          return;
        }

        setUser(result.user);
        setError("");
      } catch (requestError: unknown) {
        if (active) {
          if (requestError instanceof ApiError && requestError.status === 401) {
            setUser(null);
            navigate("/", { replace: true });
          } else {
            setError(requestError instanceof Error ? requestError.message : "Sesi tidak dapat dimuat.");
          }
        }
      } finally {
        checking = false;
        if (active) {
          setLoading(false);
        }
      }
    };
    const checkWhenVisible = () => {
      if (document.visibilityState === "visible") {
        void checkSession();
      }
    };

    void checkSession();
    const interval = window.setInterval(() => void checkSession(), 60_000);
    window.addEventListener("focus", checkWhenVisible);
    document.addEventListener("visibilitychange", checkWhenVisible);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", checkWhenVisible);
      document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }, [initialUser, navigate]);

  async function signOut(): Promise<void> {
    setError("");
    try {
      await apiRequest("/auth/logout", { method: "POST" });
      navigate("/", { replace: true });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Gagal keluar dari sesi.");
    }
  }

  if (loading) {
    return <main className="grid min-h-screen place-items-center text-sm text-[#758178]">Memeriksa sesi...</main>;
  }

  if (!user) {
    return <main className="grid min-h-screen place-items-center text-sm text-[#a4422e]" role="alert">{error}</main>;
  }

  const roleLabel = user.role === "USER" ? "Customer" : user.role === "TENANT" ? "Tenant" : "Admin";

  return (
    <main className="auth-background grid min-h-screen place-items-center px-4 py-10">
      <section className="auth-card w-full max-w-lg rounded-[2rem] border border-white bg-white p-8 text-center">
        <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-[#eaf4e9] text-2xl text-[#287352]" aria-hidden="true">✓</div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#75927b]">Sesi aktif</p>
        <h1 className="mt-2 text-3xl font-extrabold text-[#23332f]">Halo, {user.name}</h1>
        <p className="mt-3 text-sm leading-6 text-[#78847c]">
          Berhasil masuk sebagai {roleLabel}. Sesi berakhir otomatis setelah 60 menit.
        </p>
        <p className="mt-2 text-sm text-[#78847c]">{user.email}</p>
        {error && <p role="alert" className="mt-4 text-sm text-[#a4422e]">{error}</p>}
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <Link to="/display" className="flex-1 rounded-xl border border-[#dce3db] px-4 py-3 text-sm font-bold text-[#466250] hover:bg-[#f7f9f5]">
            Layar Display
          </Link>
          <button onClick={() => void signOut()} className="flex-1 rounded-xl bg-[#287352] px-4 py-3 text-sm font-bold text-white hover:bg-[#205f43]">
            Keluar
          </button>
        </div>
      </section>
    </main>
  );
}

export default SessionPage;