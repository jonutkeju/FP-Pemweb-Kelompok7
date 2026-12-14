import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { apiRequest } from "../lib/api";
import type {
  CanteenOperatingMode,
  CustomerOrder,
  OrderStatus,
  SessionUser,
} from "../types";
import { CustomerQrisModal } from "./CustomerQrisModal";

type CustomerLayoutProps = {
  user: SessionUser;
  children: (context: {
    customerName: string;
    canteenOpen: boolean;
    canteenMode: CanteenOperatingMode;
    openQrisOverlay: (order: CustomerOrder) => void;
    activeQrisOrder: CustomerOrder | null;
  }) => ReactNode;
};

type StatusNotificationPopup = {
  id: string;
  orderId: string;
  queueId: string;
  tenantName: string;
  status: Extract<OrderStatus, "Processed" | "Ready" | "Canceled">;
  reason: string | null;
};

function getQrisStorageKey(userId: number): string {
  return `lunchmate_active_qris_${userId}`;
}

export function CustomerLayout({ user, children }: CustomerLayoutProps) {
  const navigate = useNavigate();
  const [customerName, setCustomerName] = useState(user.name);
  const [canteenOpen, setCanteenOpen] = useState(true);
  const [canteenMode, setCanteenMode] = useState<CanteenOperatingMode>("SCHEDULED");
  const [profileLoaded, setProfileLoaded] = useState(false);

  // Editable customer name state
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState("");

  // Active QRIS session state (persisted across navigation / reload)
  const [activeQrisOrder, setActiveQrisOrder] = useState<CustomerOrder | null>(null);
  const [qrisModalOpen, setQrisModalOpen] = useState(false);

  // Payment success 5-minute popup (closes on any click or after 5 min)
  const [paymentSuccessVisible, setPaymentSuccessVisible] = useState(false);

  // 5-second status change popups (Processed, Ready, Canceled)
  const [statusPopups, setStatusPopups] = useState<StatusNotificationPopup[]>([]);
  const knownStatusesRef = useRef<Map<string, OrderStatus> | null>(null);
  const popupTimersRef = useRef<Map<string, number>>(new Map());

  const dismissStatusPopup = useCallback((popupId: string) => {
    const existingTimer = popupTimersRef.current.get(popupId);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      popupTimersRef.current.delete(popupId);
    }
    setStatusPopups((prev) => prev.filter((item) => item.id !== popupId));
  }, []);

  const pushStatusPopup = useCallback(
    (order: CustomerOrder, status: Extract<OrderStatus, "Processed" | "Ready" | "Canceled">) => {
      const popupId = `${order.id}-${status}-${Date.now()}`;
      setStatusPopups((prev) => [
        ...prev,
        {
          id: popupId,
          orderId: order.id,
          queueId: order.queueId,
          tenantName: order.tenant.name,
          status,
          reason: order.cancellationReason,
        },
      ]);

      const timer = window.setTimeout(() => {
        dismissStatusPopup(popupId);
      }, 5000);
      popupTimersRef.current.set(popupId, timer);
    },
    [dismissStatusPopup],
  );

  // Load profile + canteen open state + recover active QRIS session
  useEffect(() => {
    let active = true;

    async function initCustomerState(): Promise<void> {
      try {
        const [profileRes, activeQrisRes] = await Promise.all([
          apiRequest<{
            user: SessionUser;
            canteenOpen: boolean;
            canteenMode: CanteenOperatingMode;
          }>("/customer/profile"),
          apiRequest<{ order: CustomerOrder | null }>("/orders/active-qris"),
        ]);
        if (!active) return;

        setCustomerName(profileRes.user.name);
        setDraftName(profileRes.user.name);
        setCanteenOpen(profileRes.canteenOpen);
        setCanteenMode(profileRes.canteenMode);
        setProfileLoaded(true);

        if (activeQrisRes.order) {
          setActiveQrisOrder(activeQrisRes.order);
          const storedOrderId = window.localStorage.getItem(getQrisStorageKey(user.id));
          if (storedOrderId === activeQrisRes.order.id || !storedOrderId) {
            window.localStorage.setItem(getQrisStorageKey(user.id), activeQrisRes.order.id);
            setQrisModalOpen(true);
          }
        } else {
          window.localStorage.removeItem(getQrisStorageKey(user.id));
          setActiveQrisOrder(null);
          setQrisModalOpen(false);
        }
      } catch {
        if (active) {
          setProfileLoaded(true);
        }
      }
    }

    void initCustomerState();

    // Refresh canteen operating status periodically
    const profileInterval = window.setInterval(() => {
      void apiRequest<{
        canteenOpen: boolean;
        canteenMode: CanteenOperatingMode;
      }>("/customer/profile")
        .then((res) => {
          if (active) {
            setCanteenOpen(res.canteenOpen);
            setCanteenMode(res.canteenMode);
          }
        })
        .catch(() => {});
    }, 5_000);

    return () => {
      active = false;
      window.clearInterval(profileInterval);
    };
  }, [user.id]);

  // Poll order status changes every 4 seconds for Processed / Ready / Canceled popups
  useEffect(() => {
    let active = true;

    async function pollOrders(): Promise<void> {
      try {
        const res = await apiRequest<{ data: CustomerOrder[] }>("/orders?limit=25");
        if (!active) return;

        const nextMap = new Map<string, OrderStatus>();
        for (const order of res.data) {
          nextMap.set(order.id, order.status);
        }

        const prevMap = knownStatusesRef.current;
        if (prevMap !== null) {
          for (const order of res.data) {
            const prevStatus = prevMap.get(order.id);
            const changedToNotifiable =
              prevStatus !== undefined &&
              prevStatus !== order.status &&
              (order.status === "Processed" ||
                order.status === "Ready" ||
                order.status === "Canceled");

            // Ignore Canceled triggered by customer themselves while Pending (if already cleared)
            if (changedToNotifiable) {
              pushStatusPopup(
                order,
                order.status as Extract<OrderStatus, "Processed" | "Ready" | "Canceled">,
              );
            }
          }
        }

        knownStatusesRef.current = nextMap;
      } catch {
        // Ignore transient background polling failures
      }
    }

    void pollOrders();
    const pollInterval = window.setInterval(() => void pollOrders(), 4000);
    const timersMap = popupTimersRef.current;

    return () => {
      active = false;
      window.clearInterval(pollInterval);
      for (const timer of timersMap.values()) {
        window.clearTimeout(timer);
      }
      timersMap.clear();
    };
  }, [pushStatusPopup]);

  // Payment success popup: auto-dismiss after 5 minutes OR dismiss on click anywhere
  useEffect(() => {
    if (!paymentSuccessVisible) return;

    const timeout = window.setTimeout(() => {
      setPaymentSuccessVisible(false);
    }, 5 * 60 * 1000);

    const handleAnywhereClick = () => {
      setPaymentSuccessVisible(false);
    };

    // Defer listener registration to next tick so the simulate-payment click itself doesn't dismiss it immediately
    const attachTimer = window.setTimeout(() => {
      window.addEventListener("click", handleAnywhereClick, { once: true });
    }, 0);

    return () => {
      window.clearTimeout(timeout);
      window.clearTimeout(attachTimer);
      window.removeEventListener("click", handleAnywhereClick);
    };
  }, [paymentSuccessVisible]);

  function openQrisOverlay(order: CustomerOrder): void {
    window.localStorage.setItem(getQrisStorageKey(user.id), order.id);
    setActiveQrisOrder(order);
    setQrisModalOpen(true);
  }

  function handlePaymentSuccess(updatedOrder: CustomerOrder): void {
    window.localStorage.removeItem(getQrisStorageKey(user.id));
    setActiveQrisOrder(null);
    setQrisModalOpen(false);
    knownStatusesRef.current?.set(updatedOrder.id, updatedOrder.status);
    setPaymentSuccessVisible(true);
    navigate("/customer/buy");
  }

  function handleOrderCanceled(canceledOrder: CustomerOrder): void {
    window.localStorage.removeItem(getQrisStorageKey(user.id));
    setActiveQrisOrder(null);
    setQrisModalOpen(false);
    knownStatusesRef.current?.set(canceledOrder.id, canceledOrder.status);
  }

  async function handleSaveName(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) {
      setNameError("Nama customer tidak boleh kosong.");
      return;
    }

    setSavingName(true);
    setNameError("");
    try {
      const res = await apiRequest<{ user: SessionUser }>("/customer/profile", {
        method: "PATCH",
        body: JSON.stringify({ name: trimmed }),
      });
      setCustomerName(res.user.name);
      setDraftName(res.user.name);
      setEditingName(false);
    } catch (err) {
      setNameError(err instanceof Error ? err.message : "Gagal memperbarui nama.");
    } finally {
      setSavingName(false);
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
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-[#e6ddce] bg-[#fffdf8] p-1.5">
              <img src="/icon.png" alt="" className="h-full w-full object-contain" />
            </div>
            <div>
              {editingName ? (
                <form onSubmit={(e) => void handleSaveName(e)} className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    aria-label="Ubah nama customer"
                    className="rounded-lg border border-[#347b5d] bg-white px-2.5 py-1 text-sm font-bold text-[#21352c] focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={savingName}
                    className="rounded-lg bg-[#287352] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#205f43] disabled:opacity-50"
                  >
                    {savingName ? "..." : "Simpan"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingName(false);
                      setDraftName(customerName);
                      setNameError("");
                    }}
                    className="rounded-lg border border-[#dce3db] px-2.5 py-1 text-xs font-bold text-[#5a6a60] hover:bg-[#f5f7f3]"
                  >
                    Batal
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(customerName);
                    setEditingName(true);
                  }}
                  title="Klik untuk mengubah nama Anda"
                  className="group flex items-center gap-1.5 text-left"
                >
                  <h1 className="text-base font-extrabold tracking-tight text-[#21352c] group-hover:text-[#287352]">
                    {customerName}
                  </h1>
                  <span className="rounded-md bg-[#eef4ed] px-1.5 py-0.5 text-[10px] font-bold text-[#287352]">
                    ✎ Ubah
                  </span>
                </button>
              )}
              {nameError && <p className="mt-1 text-xs text-[#a4422e]">{nameError}</p>}
              <p className="text-xs text-[#75837b]">
                Customer • {user.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeQrisOrder && !qrisModalOpen && (
              <button
                type="button"
                onClick={() => setQrisModalOpen(true)}
                className="animate-pulse rounded-xl border border-[#f4dba8] bg-[#fff6e6] px-3.5 py-2 text-xs font-extrabold text-[#9b6214] hover:bg-[#ffedd0]"
              >
                Lanjutkan Pembayaran QRIS →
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
          <NavLink to="/customer/buy" className={navClass}>
            Buy
          </NavLink>
          <NavLink to="/customer/history" className={navClass}>
            History
          </NavLink>
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {profileLoaded && !canteenOpen && (
          <div
            role="alert"
            className="mb-5 rounded-2xl border border-[#f1c8bd] bg-[#fff4f0] px-5 py-4 text-center text-sm font-extrabold text-[#a4422e]"
          >
            Kantin sedang tutup, tunggu hingga jam 07:00!
          </div>
        )}

        {children({
          customerName,
          canteenOpen,
          canteenMode,
          openQrisOverlay,
          activeQrisOrder,
        })}
      </main>

      {/* Preserved QRIS Overlay */}
      {qrisModalOpen && activeQrisOrder && (
        <CustomerQrisModal
          order={activeQrisOrder}
          onCloseTemporary={() => setQrisModalOpen(false)}
          onPaymentSuccess={handlePaymentSuccess}
          onCanceled={handleOrderCanceled}
        />
      )}

      {/* 5-Minute Payment Success Popup (Click anywhere to dismiss) */}
      {paymentSuccessVisible && (
        <div
          role="status"
          onClick={() => setPaymentSuccessVisible(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101a17]/40 px-4 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-md cursor-pointer rounded-[1.75rem] border border-[#b9dec5] bg-white p-7 text-center shadow-2xl">
            <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-[#eaf6ee] text-2xl font-black text-[#1f6a46]">
              ✓
            </div>
            <h2 className="text-lg font-extrabold text-[#21352c]">
              Pembayaran Berhasil, Cek detail di &apos;History&apos;!
            </h2>
            <p className="mt-2 text-xs text-[#6f7d74]">
              Tekan di mana saja untuk menutup pemberitahuan ini (otomatis tertutup dalam 5 menit).
            </p>
          </div>
        </div>
      )}

      {/* 5-Second Real-Time Order Status Popups */}
      {statusPopups.length > 0 && (
        <div className="fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0">
          {statusPopups.map((popup) => {
            const isCanceled = popup.status === "Canceled";
            const isReady = popup.status === "Ready";
            return (
              <button
                key={popup.id}
                type="button"
                onClick={() => dismissStatusPopup(popup.id)}
                className={`w-full rounded-2xl border p-4 text-left shadow-xl transition hover:scale-[1.01] ${
                  isCanceled
                    ? "border-[#f1c8bd] bg-[#fff4f0] text-[#a4422e]"
                    : isReady
                      ? "border-[#b9dec5] bg-[#eaf6ee] text-[#1f6a46]"
                      : "border-[#f4dba8] bg-[#fff9ec] text-[#9b6214]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider">
                    {popup.status === "Processed" && "Pesanan Diproses"}
                    {popup.status === "Ready" && "Pesanan Siap Diambil!"}
                    {popup.status === "Canceled" && "Pesanan Dibatalkan"}
                  </p>
                  <span className="text-[11px] font-bold opacity-70">✕</span>
                </div>
                <p className="mt-1 text-sm font-extrabold">
                  {popup.tenantName} • Antrean {popup.queueId}
                </p>
                {popup.status === "Processed" && (
                  <p className="mt-1 text-xs opacity-90">
                    Struk pesanan telah dikirim ke e-mail Anda.
                  </p>
                )}
                {popup.status === "Ready" && (
                  <p className="mt-1 text-xs opacity-90">
                    Silakan ambil pesanan Anda di konter tenant.
                  </p>
                )}
                {popup.status === "Canceled" && (
                  <p className="mt-1 text-xs opacity-90">
                    Alasan: {popup.reason || "Dibatalkan oleh tenant."}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
