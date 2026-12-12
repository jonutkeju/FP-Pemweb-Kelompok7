import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { apiRequest, ApiError } from "../lib/api";
import type { SessionUser } from "../types";
import "../App.css";

type Role = "CUSTOMER" | "TENANT" | "ADMIN";
type Mode = "signup" | "login";
type AdminStep = "credentials" | "otp";

type AuthResponse = {
  user: SessionUser;
};

type ChallengeResponse = {
  challengeId: string;
  expiresAt: string;
  message: string;
};

const inputClass =
  "field-input mt-2 w-full rounded-xl border border-[#dce3db] bg-white px-4 py-3 text-sm text-[#23332f] placeholder:text-[#9aa59d]";

function getHomeRouteByRole(role: SessionUser["role"]): string {
  if (role === "TENANT") return "/tenant";
  if (role === "ADMIN") return "/admin";
  return "/customer";
}

function BowlMark() {
  return (
    <svg viewBox="0 0 40 40" className="h-10 w-10" aria-hidden="true">
      <rect width="40" height="40" rx="14" fill="#287352" />
      <path d="M9 21h22c-1.2 7-5.2 10.5-11 10.5S10.2 28 9 21Z" fill="#fff8e4" />
      <path d="M8 18c2.6-2.7 5.3-2.7 8 0 2.7-2.7 5.4-2.7 8 0 2.7-2.7 5.4-2.7 8 0" fill="none" stroke="#f4c96b" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M14 12c-1-1.2-.8-2.4.3-3.5M21 12c-1-1.2-.8-2.4.3-3.5M27 12c-1-1.2-.8-2.4.3-3.5" fill="none" stroke="#fff8e4" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const [role, setRole] = useState<Role>("CUSTOMER");
  const [mode, setMode] = useState<Mode>("signup");
  const [name, setName] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [challenge, setChallenge] = useState<ChallengeResponse | null>(null);
  const [adminStep, setAdminStep] = useState<AdminStep>("credentials");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loginClicks, setLoginClicks] = useState(0);
  const [customerClicks, setCustomerClicks] = useState(0);
  const [submitQuestionClicks, setSubmitQuestionClicks] = useState(0);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [otpSeconds, setOtpSeconds] = useState(0);
  const [resendSeconds, setResendSeconds] = useState(0);

  const questionSubmitEnabled =
    role === "CUSTOMER" &&
    mode === "login" &&
    loginClicks >= 7 &&
    customerClicks >= 4 &&
    !adminUnlocked;

  useEffect(() => {
    if (!challenge || adminStep !== "otp") {
      return;
    }

    const expiresAt = new Date(challenge.expiresAt).getTime();
    const updateRemaining = () => {
      setOtpSeconds(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    };
    updateRemaining();
    const interval = window.setInterval(updateRemaining, 1000);
    const timeout = window.setTimeout(() => {
      void apiRequest("/auth/admin/cancel-challenge", {
        method: "POST",
        body: JSON.stringify({ challengeId: challenge.challengeId }),
      }).then(
        () => window.location.replace("/"),
        () => setError("Sesi OTP kedaluwarsa, tetapi belum dapat dibatalkan. Silakan coba kembali."),
      );
    }, Math.max(0, expiresAt - Date.now()));

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [adminStep, challenge]);

  useEffect(() => {
    if (resendSeconds <= 0) {
      return;
    }
    const interval = window.setInterval(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [resendSeconds]);

  function chooseCustomer(): void {
    if (mode === "login" && loginClicks >= 7) {
      setCustomerClicks((count) => count + 1);
    }
    setRole("CUSTOMER");
    setError("");
    setNotice("");
  }

  function chooseMode(nextMode: Mode): void {
    setMode(nextMode);
    setError("");
    setNotice("");
    if (nextMode === "login") {
      setLoginClicks((count) => count + 1);
    }
  }

  function chooseRole(nextRole: Role): void {
    if (nextRole === "ADMIN" && !adminUnlocked) {
      return;
    }
    setRole(nextRole);
    setMode(nextRole === "ADMIN" ? "login" : "signup");
    setAdminStep("credentials");
    setChallenge(null);
    setOtpCode("");
    setError("");
    setNotice("");
  }

  async function beginAdminLogin(): Promise<void> {
    const result = await apiRequest<ChallengeResponse>("/auth/admin/challenge", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setChallenge(result);
    setAdminStep("otp");
    setOtpCode("");
    setResendSeconds(30);
    setNotice(result.message);
  }

  async function submitForm(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError("");
    setNotice("");

    if (questionSubmitEnabled) {
      const nextCount = submitQuestionClicks + 1;
      setSubmitQuestionClicks(nextCount);
      if (nextCount >= 3) {
        setAdminUnlocked(true);
      }
      return;
    }

    setBusy(true);
    try {
      if (role === "CUSTOMER" && mode === "signup") {
        const result = await apiRequest<AuthResponse>("/auth/register", {
          method: "POST",
          body: JSON.stringify({ name, email, password }),
        });
        navigate(getHomeRouteByRole(result.user.role), { replace: true, state: { user: result.user } });
        return;
      }

      if (role === "CUSTOMER") {
        const result = await apiRequest<AuthResponse>("/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        navigate(getHomeRouteByRole(result.user.role), { replace: true, state: { user: result.user } });
        return;
      }

      if (role === "TENANT" && mode === "signup") {
        const result = await apiRequest<{ message: string }>("/auth/tenant/apply", {
          method: "POST",
          body: JSON.stringify({ name, email }),
        });
        setNotice(result.message);
        setName("");
        setEmail("");
        return;
      }

      if (role === "TENANT") {
        const result = await apiRequest<AuthResponse>("/auth/tenant/login", {
          method: "POST",
          body: JSON.stringify({ tenantId, email, password }),
        });
        navigate(getHomeRouteByRole(result.user.role), { replace: true, state: { user: result.user } });
        return;
      }

      if (adminStep === "credentials") {
        await beginAdminLogin();
        return;
      }

      if (!challenge) {
        throw new Error("Sesi verifikasi tidak ditemukan. Silakan mulai ulang login.");
      }

      const result = await apiRequest<AuthResponse>("/auth/admin/verify", {
        method: "POST",
        body: JSON.stringify({ challengeId: challenge.challengeId, code: otpCode }),
      });
      navigate(getHomeRouteByRole(result.user.role), { replace: true, state: { user: result.user } });
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "Permintaan gagal. Silakan coba kembali.";
      if (role === "ADMIN" && adminStep === "otp" && requestError instanceof ApiError && requestError.status === 401) {
        window.location.replace("/");
        return;
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function resendOtp(): Promise<void> {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await beginAdminLogin();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "OTP gagal dikirim. Silakan coba kembali.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function cancelOtp(): Promise<void> {
    if (challenge) {
      try {
        await apiRequest("/auth/admin/cancel-challenge", {
          method: "POST",
          body: JSON.stringify({ challengeId: challenge.challengeId }),
        });
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Sesi OTP gagal dibatalkan. Silakan coba kembali.",
        );
        return;
      }
    }
    window.location.replace("/");
  }

  function clickLogIn(): void {
    chooseMode("login");
  }

  return (
    <main className="auth-background min-h-screen px-4 py-5 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between">
          <a href="/" className="flex items-center gap-3 no-underline" aria-label="Lunchmate beranda">
            <BowlMark />
            <span className="text-xl font-extrabold tracking-tight text-[#23332f]">lunchmate</span>
          </a>
          <Link
            to="/display"
            className="rounded-full border border-[#dce3db] bg-white/80 px-4 py-2 text-sm font-semibold text-[#42614f] transition hover:border-[#9db6a3] hover:bg-white"
          >
            Layar Display <span aria-hidden="true">↗</span>
          </Link>
        </header>

        <div className="grid items-center gap-10 py-8 md:grid-cols-[1.05fr_0.95fr] md:gap-16 md:py-14">
          <section className="hidden md:block">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#e3e8dc] bg-white/80 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.15em] text-[#52735c]">
              <span className="h-2 w-2 rounded-full bg-[#71a263]" />
              Satu kantin, banyak pilihan
            </div>
            <h1 className="max-w-xl text-5xl font-black leading-[1.08] tracking-[-0.05em] text-[#21352c] lg:text-6xl">
              Makan enak,
              <br />
              <span className="font-serif font-medium italic text-[#d66b43]">antre lebih singkat.</span>
            </h1>
            <p className="mt-5 max-w-md text-base leading-7 text-[#718078]">
              Pesan dari tenant favoritmu, pantau antrean, lalu ambil saat sudah siap.
            </p>

            <div className="relative mt-9 max-w-md overflow-hidden rounded-[2rem] border border-white bg-[#e6eddc] p-5 shadow-[0_24px_70px_rgba(52,77,55,0.12)]">
              <div className="food-art mx-auto flex aspect-[1.65] max-w-sm items-center justify-center rounded-[1.5rem]">
                <div className="rounded-2xl border border-white/60 bg-white/85 px-4 py-3 shadow-lg backdrop-blur">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#748178]">Contoh tiket</p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-2xl font-black tracking-tight text-[#25382f]">GC<span className="text-[#d66b43]">008</span></span>
                    <span className="rounded-full bg-[#e5f1e4] px-2 py-1 text-[10px] font-bold text-[#3d7552]">Diproses</span>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between px-1 text-sm">
                <span className="font-semibold text-[#41584a]">Dibuat untuk kantin kampus</span>
                <span className="text-[#d66b43]" aria-hidden="true">✦ ✦ ✦</span>
              </div>
            </div>
          </section>

          <section className="auth-card mx-auto w-full max-w-[500px] rounded-[2rem] border border-white bg-white p-5 sm:p-8">
            <div className="mb-6">
              <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#75927b]">Selamat datang</p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#23332f]">
                {role === "ADMIN" ? "Verifikasi Admin" : "Mulai dari sini"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#78847c]">
                {role === "ADMIN"
                  ? adminStep === "otp"
                    ? "Masukkan kode yang dikirim ke e-mail Admin terdaftar."
                    : "Masukkan email dan password akun Admin. OTP dikirim setelah kredensial diverifikasi."
                  : role === "TENANT" && mode === "signup"
                    ? "Ajukan tenant kantinmu untuk ditinjau Admin."
                    : "Masuk atau daftar untuk menikmati pemesanan yang lebih praktis."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#f3f5f0] p-1.5">
              <button
                type="button"
                onClick={chooseCustomer}
                aria-pressed={role === "CUSTOMER"}
                className={`rounded-xl px-3 py-2.5 text-sm font-bold transition ${role === "CUSTOMER" ? "bg-white text-[#276d4d] shadow-sm" : "text-[#7f8a82] hover:text-[#41584a]"}`}
              >
                Customer
              </button>
              <button
                type="button"
                onClick={() => chooseRole("TENANT")}
                aria-pressed={role === "TENANT"}
                className={`rounded-xl px-3 py-2.5 text-sm font-bold transition ${role === "TENANT" ? "bg-white text-[#276d4d] shadow-sm" : "text-[#7f8a82] hover:text-[#41584a]"}`}
              >
                Tenant
              </button>
            </div>

            {role !== "ADMIN" && (
              <div className="mt-4 flex items-center gap-5 border-b border-[#e9ede7] px-1">
                <button
                  type="button"
                  onClick={() => chooseMode("signup")}
                  aria-pressed={mode === "signup"}
                  className={`relative py-3 text-sm font-bold ${mode === "signup" ? "text-[#287352]" : "text-[#9aa39d]"}`}
                >
                  Sign-in
                  {mode === "signup" && <span className="absolute inset-x-0 -bottom-px h-0.5 rounded bg-[#287352]" />}
                </button>
                <button
                  type="button"
                  onClick={clickLogIn}
                  aria-pressed={mode === "login"}
                  className={`relative py-3 text-sm font-bold ${mode === "login" ? "text-[#287352]" : "text-[#9aa39d]"}`}
                >
                  Log-In
                  {mode === "login" && <span className="absolute inset-x-0 -bottom-px h-0.5 rounded bg-[#287352]" />}
                </button>
              </div>
            )}

            {adminUnlocked && role !== "ADMIN" && (
              <div className="mt-4 flex justify-end rounded-xl bg-[#f8f6ef] px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => chooseRole("ADMIN")}
                  className="rounded-lg bg-[#283b32] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1e3028]"
                >
                  Admin
                </button>
              </div>
            )}

            <form noValidate className="mt-5 space-y-4" onSubmit={(event) => void submitForm(event)}>
              {role === "ADMIN" && adminStep === "otp" ? (
                <>
                  <label className="block text-sm font-semibold text-[#42534a]">
                    Kode OTP
                    <input
                      autoComplete="one-time-code"
                      autoFocus
                      className={inputClass}
                      inputMode="numeric"
                      maxLength={6}
                      onChange={(event) => setOtpCode(event.target.value)}
                      placeholder="Masukkan 6 digit kode"
                      required
                      value={otpCode}
                    />
                  </label>
                  <div className="flex items-center justify-between text-xs text-[#87938b]">
                    <span>Kode berlaku {otpSeconds} detik</span>
                    <button
                      type="button"
                      disabled={busy || resendSeconds > 0}
                      onClick={() => void resendOtp()}
                      className="font-bold text-[#287352] disabled:text-[#aab2ac]"
                    >
                      {resendSeconds > 0 ? `Kirim ulang (${resendSeconds})` : "Kirim ulang kode"}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {mode === "signup" && (
                    <label className="block text-sm font-semibold text-[#42534a]">
                      {role === "TENANT" ? "Nama Tenant" : "Nama"}
                      <input
                        autoComplete="name"
                        className={inputClass}
                        onChange={(event) => setName(event.target.value)}
                        placeholder={role === "TENANT" ? "Contoh: Kantin Sehat" : "Nama lengkap"}
                        required
                        value={name}
                      />
                    </label>
                  )}

                  {role === "TENANT" && mode === "login" && (
                    <label className="block text-sm font-semibold text-[#42534a]">
                      Tenant ID
                      <input
                        autoComplete="username"
                        className={inputClass}
                        onChange={(event) => setTenantId(event.target.value)}
                        placeholder="ID tenant"
                        required
                        value={tenantId}
                      />
                    </label>
                  )}

                  <label className="block text-sm font-semibold text-[#42534a]">
                    E-mail
                    <input
                      autoComplete="email"
                      className={inputClass}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="nama@email.com"
                      required
                      type="email"
                      value={email}
                    />
                  </label>

                  {(role !== "TENANT" || mode === "login") && (
                    <label className="block text-sm font-semibold text-[#42534a]">
                      Password
                      <input
                        autoComplete={mode === "signup" ? "new-password" : "current-password"}
                        className={inputClass}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="Masukkan password"
                        required
                        type="password"
                        value={password}
                      />
                    </label>
                  )}
                </>
              )}

              {error && (
                <p role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-3 py-2.5 text-sm text-[#a4422e]">
                  {error}
                </p>
              )}
              {notice && (
                <p role="status" className="rounded-xl border border-[#cbe2d0] bg-[#f1f8f1] px-3 py-2.5 text-sm text-[#34714d]">
                  {notice}
                </p>
              )}

              <button
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#287352] px-4 py-3.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(40,115,82,0.18)] transition hover:bg-[#205f43] disabled:opacity-60"
                disabled={busy}
                type="submit"
              >
                {busy
                  ? "Memproses..."
                  : role === "ADMIN" && adminStep === "otp"
                    ? "Verifikasi OTP"
                    : questionSubmitEnabled
                      ? "Masuk?"
                      : role === "TENANT" && mode === "signup"
                        ? "Kirim Pengajuan"
                        : mode === "signup"
                          ? "Buat Akun"
                          : role === "ADMIN"
                            ? "Kirim Kode OTP"
                            : "Masuk"}
                {!busy && role !== "ADMIN" && !questionSubmitEnabled && <span aria-hidden="true">→</span>}
              </button>
              {role === "ADMIN" && adminStep === "otp" && (
                <button
                  type="button"
                  onClick={() => void cancelOtp()}
                  className="w-full py-1 text-sm font-semibold text-[#87938b] hover:text-[#40574b]"
                >
                  Batalkan dan kembali ke halaman login
                </button>
              )}
            </form>

            <div className="mt-6 flex items-center justify-center gap-2 text-xs text-[#99a29b]">
              <span className="h-px flex-1 bg-[#edf0eb]" />
              <span>atau lanjut sebagai pengunjung</span>
              <span className="h-px flex-1 bg-[#edf0eb]" />
            </div>
            <Link
              to="/display"
              className="mt-3 flex w-full items-center justify-center rounded-xl border border-[#dce3db] px-4 py-3 text-sm font-bold text-[#466250] transition hover:bg-[#f7f9f5]"
            >
              Buka TV Display
            </Link>

            <p className="mt-6 text-center text-[11px] leading-5 text-[#a1aaa3]">
              Dengan melanjutkan, kamu menyetujui ketentuan penggunaan Lunchmate.
            </p>
          </section>
        </div>

        <footer className="flex flex-col items-center justify-between gap-2 border-t border-[#e6e9e1] py-5 text-xs text-[#98a29a] sm:flex-row">
          <span>Lunchmate</span>
          <span>Pesan dengan mudah, ambil tanpa antre panjang.</span>
        </footer>
      </div>
    </main>
  );
}

export default AuthPage;