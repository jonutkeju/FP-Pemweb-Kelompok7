import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { apiRequest } from "../lib/api";
import "../App.css";

export function PasswordActionPage() {
  const [searchParams] = useSearchParams();
  const [token] = useState(() => {
    return searchParams.get("token") ?? "";
  });
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState(() => token ? "" : "Tautan pengaturan password tidak lengkap.");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (token) window.history.replaceState({}, "", "/password/setup");
  }, [token]);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!token) {
      setError("Tautan pengaturan password tidak lengkap.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Konfirmasi password tidak sama.");
      return;
    }

    setBusy(true);
    try {
      const result = await apiRequest<{ message: string }>("/auth/password-action", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      setNotice(result.message);
      setPassword("");
      setConfirmPassword("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Password gagal diperbarui.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-background grid min-h-screen place-items-center px-4 py-10">
      <section className="auth-card w-full max-w-md rounded-3xl border border-[#e3e7de] bg-white p-7 sm:p-9">
        <div className="mb-6">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-[#287352]">Lunchmate</p>
          <h1 className="mt-2 text-2xl font-extrabold text-[#21352c]">Atur Password</h1>
          <p className="mt-2 text-sm text-[#75837b]">
            Gunakan password baru minimal 8 karakter. Tautan hanya dapat digunakan sekali.
          </p>
        </div>

        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="mb-4 rounded-xl border border-[#cbe2d0] bg-[#f1f8f1] px-4 py-3 text-sm text-[#2d6a46]">
            {notice}
          </div>
        )}

        {!notice && (
          <form onSubmit={(event) => void submit(event)} className="space-y-4">
            <label className="block text-sm font-bold text-[#3d5146]">
              Password baru
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="field-input mt-2 w-full rounded-xl border border-[#dce3db] bg-white px-4 py-3 text-sm text-[#23332f]"
              />
            </label>
            <label className="block text-sm font-bold text-[#3d5146]">
              Konfirmasi password
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="field-input mt-2 w-full rounded-xl border border-[#dce3db] bg-white px-4 py-3 text-sm text-[#23332f]"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !token}
              className="w-full rounded-xl bg-[#287352] px-5 py-3 text-sm font-extrabold text-white hover:bg-[#205f43] disabled:opacity-50"
            >
              {busy ? "Menyimpan..." : "Simpan Password"}
            </button>
          </form>
        )}

        <Link to="/" className="mt-5 inline-block text-sm font-bold text-[#287352] hover:underline">
          Kembali ke halaman login
        </Link>
      </section>
    </main>
  );
}
