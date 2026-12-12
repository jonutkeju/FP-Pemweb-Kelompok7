import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { apiRequest, ApiError } from "../lib/api";
import type { SessionUser, UserRole } from "../types";

type ProtectedRouteProps = {
  allowedRoles: UserRole[];
  children: (user: SessionUser) => ReactNode;
};

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const navigate = useNavigate();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const verifySession = async () => {
      try {
        const res = await apiRequest<{ user: SessionUser }>("/auth/me");
        if (!active) return;

        if (!allowedRoles.includes(res.user.role)) {
          if (res.user.role === "TENANT") {
            navigate("/tenant", { replace: true });
          } else if (res.user.role === "ADMIN") {
            navigate("/admin", { replace: true });
          } else {
            navigate("/customer", { replace: true });
          }
          return;
        }

        setUser(res.user);
        setError("");
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          navigate("/", { replace: true });
        } else {
          setError(err instanceof Error ? err.message : "Gagal memverifikasi sesi.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void verifySession();
    const interval = window.setInterval(() => void verifySession(), 60_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [allowedRoles, navigate]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f7f6f1] text-sm font-medium text-[#6f7d74]">
        Memuat ruang kerja...
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f7f6f1] px-4 text-center" role="alert">
        <div className="max-w-md rounded-2xl border border-[#f1c8bd] bg-white p-6">
          <p className="text-sm font-semibold text-[#a4422e]">{error || "Akses ditolak."}</p>
          <button
            type="button"
            onClick={() => navigate("/", { replace: true })}
            className="mt-4 rounded-xl bg-[#287352] px-4 py-2 text-xs font-bold text-white"
          >
            Kembali ke Login
          </button>
        </div>
      </div>
    );
  }

  return <>{children(user)}</>;
}