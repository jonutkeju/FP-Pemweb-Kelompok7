import { useCallback, useEffect, useMemo, useState } from "react";
import { CanteenIllustration } from "../../components/CanteenIllustration";
import { apiRequest } from "../../lib/api";
import type {
  CustomerMenu,
  CustomerOrder,
  CustomerTenantSummary,
  CanteenOperatingMode,
  GlobalCategory,
} from "../../types";
import { formatRupiah } from "../../lib/format";

type CustomerBuyPageProps = {
  canteenOpen: boolean;
  canteenMode: CanteenOperatingMode;
  openQrisOverlay: (order: CustomerOrder) => void;
  activeQrisOrder: CustomerOrder | null;
};

type CartEntry = {
  cartItemId: string;
  menu: CustomerMenu;
  selectedOptions: Array<{
    id: number;
    groupName: string;
    optionName: string;
    extraPrice: number;
  }>;
  notes: string;
};

function computeCartEntryPrice(entry: CartEntry): number {
  const addonSum = entry.selectedOptions.reduce((sum, opt) => sum + opt.extraPrice, 0);
  return entry.menu.price + addonSum;
}

export function CustomerBuyPage({
  canteenOpen,
  canteenMode,
  openQrisOverlay,
  activeQrisOrder,
}: CustomerBuyPageProps) {
  const [tenants, setTenants] = useState<CustomerTenantSummary[]>([]);
  const [categories, setCategories] = useState<GlobalCategory[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [tenantPage, setTenantPage] = useState(1);
  const [tenantTotalPages, setTenantTotalPages] = useState(1);
  const [loadingTenants, setLoadingTenants] = useState(true);
  const [tenantsError, setTenantsError] = useState("");

  // Overlay 1: Selected Tenant Full Menu Overlay
  const [selectedTenant, setSelectedTenant] = useState<CustomerTenantSummary | null>(null);
  const [tenantMenus, setTenantMenus] = useState<CustomerMenu[]>([]);
  const [menuSearch, setMenuSearch] = useState("");
  const [menuPage, setMenuPage] = useState(1);
  const [menuTotalPages, setMenuTotalPages] = useState(1);
  const [loadingMenus, setLoadingMenus] = useState(false);
  const [menusError, setMenusError] = useState("");
  const [cartStack, setCartStack] = useState<CartEntry[]>([]);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");

  // Overlay 2: Add-on & Notes selector when clicking "+" on menu with add-ons
  const [addonMenuTarget, setAddonMenuTarget] = useState<CustomerMenu | null>(null);
  const [selectedOptionIds, setSelectedOptionIds] = useState<number[]>([]);
  const [addonNotes, setAddonNotes] = useState("");
  const selectedTenantIsOpen =
    canteenMode === "FORCE_OPEN"
      ? true
      : canteenMode === "FORCE_CLOSED"
        ? false
        : canteenOpen && Boolean(selectedTenant?.configuredIsOpen);

  const fetchTenantsAndCategories = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.set("limit", "12");
      params.set("page", String(tenantPage));
      if (search.trim()) params.set("search", search.trim());
      if (categoryFilter) params.set("categoryId", categoryFilter);

      const [tenantsRes, catRes] = await Promise.all([
        apiRequest<{
          data: CustomerTenantSummary[];
          pagination: { totalPages: number };
        }>(`/customer/tenants?${params.toString()}`),
        apiRequest<{ categories: GlobalCategory[] }>("/customer/categories"),
      ]);
      setTenants(tenantsRes.data);
      setTenantTotalPages(tenantsRes.pagination.totalPages);
      setCategories(catRes.categories);
      setTenantsError("");
    } catch (err) {
      setTenantsError(err instanceof Error ? err.message : "Gagal memuat daftar tenant.");
    } finally {
      setLoadingTenants(false);
    }
  }, [categoryFilter, search, tenantPage]);

  useEffect(() => {
    void fetchTenantsAndCategories();
  }, [fetchTenantsAndCategories]);

  const loadTenantMenus = useCallback(async (tenantId: number, searchTerm: string, page = 1) => {
    setLoadingMenus(true);
    setMenusError("");
    try {
      const params = new URLSearchParams();
      if (searchTerm.trim()) params.set("search", searchTerm.trim());
      params.set("page", String(page));
      params.set("limit", "12");
      const query = params.toString();
      const res = await apiRequest<{
        tenant: CustomerTenantSummary;
        menus: CustomerMenu[];
        pagination: { totalPages: number };
      }>(`/customer/tenants/${tenantId}/menus${query ? `?${query}` : ""}`);
      setSelectedTenant((prev) => (prev ? { ...prev, ...res.tenant } : res.tenant));
      setTenantMenus(res.menus);
      setMenuPage(page);
      setMenuTotalPages(res.pagination.totalPages);
    } catch (err) {
      setMenusError(err instanceof Error ? err.message : "Gagal memuat menu tenant.");
    } finally {
      setLoadingMenus(false);
    }
  }, []);

  function openTenantOverlay(tenant: CustomerTenantSummary): void {
    setSelectedTenant(tenant);
    setMenuSearch("");
    setMenuPage(1);
    setCartStack([]);
    setCheckoutError("");
    setAddonMenuTarget(null);
    void loadTenantMenus(tenant.id, "");
  }

  function closeTenantOverlay(): void {
    setSelectedTenant(null);
    setTenantMenus([]);
    setMenuPage(1);
    setCartStack([]);
    setCheckoutError("");
    setAddonMenuTarget(null);
  }

  function handleMenuPlusClick(menu: CustomerMenu): void {
    if (!canteenOpen || !selectedTenantIsOpen || !menu.isAvailable) {
      return;
    }
    setCheckoutError("");

    if (menu.addonGroups.length > 0) {
      setAddonMenuTarget(menu);
      setSelectedOptionIds([]);
      setAddonNotes("");
      return;
    }

    const entry: CartEntry = {
      cartItemId: `${menu.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      menu,
      selectedOptions: [],
      notes: "",
    };
    setCartStack((prev) => [...prev, entry]);
  }

  function handleMenuMinusClick(menuId: number): void {
    setCheckoutError("");
    // Remove the MOST RECENTLY added instance of this menu
    setCartStack((prev) => {
      const lastIndex = [...prev].reverse().findIndex((item) => item.menu.id === menuId);
      if (lastIndex === -1) return prev;
      const actualIndex = prev.length - 1 - lastIndex;
      return prev.filter((_, idx) => idx !== actualIndex);
    });
  }

  function toggleAddonOption(optionId: number): void {
    setSelectedOptionIds((prev) =>
      prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId],
    );
  }

  function handleConfirmAddonEntry(): void {
    if (!addonMenuTarget) return;

    const chosen: CartEntry["selectedOptions"] = [];
    for (const group of addonMenuTarget.addonGroups) {
      if (!group.isAvailable) continue;
      for (const option of group.options) {
        if (option.isAvailable && selectedOptionIds.includes(option.id)) {
          chosen.push({
            id: option.id,
            groupName: group.category,
            optionName: option.name,
            extraPrice: option.extraPrice,
          });
        }
      }
    }

    const entry: CartEntry = {
      cartItemId: `${addonMenuTarget.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      menu: addonMenuTarget,
      selectedOptions: chosen,
      notes: addonNotes.trim(),
    };

    setCartStack((prev) => [...prev, entry]);
    setAddonMenuTarget(null);
    setSelectedOptionIds([]);
    setAddonNotes("");
  }

  function updateEntryNotes(cartItemId: string, notes: string): void {
    setCartStack((prev) =>
      prev.map((entry) => (entry.cartItemId === cartItemId ? { ...entry, notes } : entry)),
    );
  }

  function removeCartEntry(cartItemId: string): void {
    setCartStack((prev) => prev.filter((entry) => entry.cartItemId !== cartItemId));
  }

  const menuCountMap = useMemo(() => {
    const counts = new Map<number, number>();
    for (const entry of cartStack) {
      counts.set(entry.menu.id, (counts.get(entry.menu.id) ?? 0) + 1);
    }
    return counts;
  }, [cartStack]);

  const cartTotal = useMemo(
    () => cartStack.reduce((sum, entry) => sum + computeCartEntryPrice(entry), 0),
    [cartStack],
  );

  async function handleSubmitOrder(): Promise<void> {
    if (!selectedTenant) return;

    if (cartStack.length === 0) {
      setCheckoutError("Pilih minimal 1 menu terlebih dahulu sebelum submit order.");
      return;
    }

    if (!canteenOpen) {
      setCheckoutError("Kantin sedang tutup, tunggu hingga jam 07:00!");
      return;
    }

    setSubmittingOrder(true);
    setCheckoutError("");
    try {
      const res = await apiRequest<{ message: string; order: CustomerOrder }>("/orders", {
        method: "POST",
        body: JSON.stringify({
          tenantId: selectedTenant.id,
          items: cartStack.map((entry) => ({
            menuId: entry.menu.id,
            quantity: 1,
            notes: entry.notes.trim() || null,
            selectedOptionIds: entry.selectedOptions.map((opt) => opt.id),
          })),
        }),
      });

      closeTenantOverlay();
      openQrisOverlay(res.order);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : "Gagal membuat pesanan.");
    } finally {
      setSubmittingOrder(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Search */}
      <div className="rounded-2xl border border-[#e3e7de] bg-white p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-3">
            <CanteenIllustration className="customer-food-accent hidden sm:block" />
            <div>
              <h2 className="text-xl font-extrabold text-[#21352c]">Pesan Makanan & Minuman</h2>
              <p className="mt-1 text-xs text-[#75837b]">
                Pilih satu tenant per transaksi untuk melihat daftar menu, tambah opsi add-on, dan bayar via QRIS simulasi.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setLoadingTenants(true);
                setSearch(e.target.value);
                setTenantPage(1);
              }}
              placeholder="Cari nama tenant atau menu..."
              className="w-full rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3.5 py-2 text-sm text-[#23332f] placeholder:text-[#98a39c] focus:border-[#287352] focus:outline-none sm:w-64"
            />
            <select
              value={categoryFilter}
              onChange={(e) => {
                setLoadingTenants(true);
                setCategoryFilter(e.target.value);
                setTenantPage(1);
              }}
              aria-label="Filter kategori menu"
              className="rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3 py-2 text-sm font-medium text-[#23332f] focus:border-[#287352] focus:outline-none"
            >
              <option value="">Semua Kategori</option>
              {categories.map((cat) => (
                <option key={cat.id} value={String(cat.id)}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {activeQrisOrder && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f4dba8] bg-[#fff9ec] px-5 py-3.5 text-sm text-[#9b6214]">
          <span>
            Anda masih memiliki sesi QRIS <strong>{activeQrisOrder.tenant.name}</strong> senilai{" "}
            <strong>{formatRupiah(activeQrisOrder.totalPrice)}</strong> yang menunggu pembayaran.
          </span>
          <button
            type="button"
            onClick={() => openQrisOverlay(activeQrisOrder)}
            className="rounded-xl bg-[#9b6214] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#7d4e0d]"
          >
            Buka QRIS
          </button>
        </div>
      )}

      {tenantsError && (
        <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">
          {tenantsError}
        </div>
      )}

      {/* Tenant Cards */}
      {loadingTenants ? (
        <div className="rounded-2xl border border-[#e3e7de] bg-white p-10 text-center text-sm text-[#76847c]">
          Memuat daftar tenant kantin...
        </div>
      ) : tenants.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#d4ddd2] bg-white p-12 text-center">
          <p className="text-sm font-bold text-[#46594e]">Tidak ada tenant ditemukan.</p>
          <p className="mt-1 text-xs text-[#7c8a82]">
            Coba ubah kata kunci pencarian atau pilih kategori lain.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tenants.map((tenant) => {
            const tenantIsOpen =
              canteenMode === "FORCE_OPEN"
                ? true
                : canteenMode === "FORCE_CLOSED"
                  ? false
                  : canteenOpen && tenant.configuredIsOpen;
            return (
            <button
              key={tenant.id}
              type="button"
              onClick={() => openTenantOverlay(tenant)}
              className="group flex flex-col justify-between rounded-2xl border border-[#e3e7de] bg-white p-5 text-left transition hover:-translate-y-0.5 hover:border-[#287352]/50 hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#287352] text-sm font-black text-white">
                      {tenant.prefix}
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-[#21352c] group-hover:text-[#287352]">
                        {tenant.name}
                      </h3>
                      <p className="text-xs text-[#75837b]">
                        {tenant.availableMenuCount} menu tersedia
                      </p>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                      tenantIsOpen
                        ? "border-[#b9dec5] bg-[#eaf6ee] text-[#1f6a46]"
                        : "border-[#f1c8bd] bg-[#fff2ef] text-[#a4422e]"
                    }`}
                  >
                    {tenantIsOpen ? "Buka" : "Tutup"}
                  </span>
                </div>

                {tenant.description && (
                  <p className="mt-3 line-clamp-2 text-xs text-[#64736b]">{tenant.description}</p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#f0f3ee] pt-3">
                <div className="flex flex-wrap gap-1.5">
                  {tenant.categories.slice(0, 3).map((cat) => (
                    <span
                      key={cat.id}
                      className="rounded-md bg-[#f2f5ef] px-2 py-0.5 text-[11px] font-semibold text-[#4c6254]"
                    >
                      {cat.name}
                    </span>
                  ))}
                </div>
                <span className="text-xs font-extrabold text-[#287352]">
                  Lihat Menu →
                </span>
              </div>
            </button>
            );
          })}
        </div>
      )}
      {!loadingTenants && tenants.length > 0 && tenantTotalPages > 1 && (
        <div className="flex items-center justify-between rounded-xl border border-[#e3e7de] bg-white px-4 py-3">
          <span className="text-xs text-[#75837b]">Halaman {tenantPage} dari {tenantTotalPages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={tenantPage <= 1} onClick={() => { setLoadingTenants(true); setTenantPage((page) => page - 1); }} className="rounded-lg border border-[#dce3db] px-3 py-1.5 text-xs font-bold disabled:opacity-40">Sebelumnya</button>
            <button type="button" disabled={tenantPage >= tenantTotalPages} onClick={() => { setLoadingTenants(true); setTenantPage((page) => page + 1); }} className="rounded-lg border border-[#dce3db] px-3 py-1.5 text-xs font-bold disabled:opacity-40">Berikutnya</button>
          </div>
        </div>
      )}

      {/* Overlay 1: Full Tenant Menu Overlay */}
      {selectedTenant && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#101a17]/65 p-0 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tenant-overlay-title"
        >
          <div className="flex h-full w-full max-w-4xl flex-col overflow-hidden bg-[#f7f6f1] sm:max-h-[92vh] sm:rounded-[1.75rem] sm:border sm:border-[#dce3db] sm:shadow-2xl">
            {/* Overlay Top Bar */}
            <div className="flex items-start justify-between gap-4 border-b border-[#e3e7de] bg-white px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#287352] text-sm font-black text-white">
                  {selectedTenant.prefix}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 id="tenant-overlay-title" className="text-lg font-extrabold text-[#21352c]">
                      {selectedTenant.name}
                    </h2>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${
                        selectedTenantIsOpen
                          ? "border-[#b9dec5] bg-[#eaf6ee] text-[#1f6a46]"
                          : "border-[#f1c8bd] bg-[#fff2ef] text-[#a4422e]"
                      }`}
                    >
                      {selectedTenantIsOpen ? "Buka" : "Tutup"}
                    </span>
                  </div>
                  <p className="text-xs text-[#75837b]">
                    {selectedTenant.description || "Pilih menu dan tambahkan catatan atau add-on opsional."}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeTenantOverlay}
                aria-label="Batalkan dan tutup menu tenant"
                className="rounded-xl border border-[#dce3db] bg-white px-3 py-1.5 text-sm font-extrabold text-[#53645a] hover:bg-[#fff4f0] hover:text-[#a4422e]"
              >
                X
              </button>
            </div>

            {/* Menu Search Bar */}
            <div className="border-b border-[#e3e7de] bg-white/80 px-5 py-3 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="search"
                  value={menuSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMenuSearch(val);
                    setMenuPage(1);
                    void loadTenantMenus(selectedTenant.id, val, 1);
                  }}
                  placeholder={`Cari menu di ${selectedTenant.name}...`}
                  className="w-full rounded-xl border border-[#dce3db] bg-white px-3.5 py-2 text-sm text-[#23332f] placeholder:text-[#98a39c] focus:border-[#287352] focus:outline-none sm:max-w-sm"
                />
                {!canteenOpen ? (
                  <p className="text-xs font-extrabold text-[#a4422e]">
                    Kantin sedang tutup, tunggu hingga jam 07:00!
                  </p>
                ) : !selectedTenantIsOpen ? (
                  <p className="text-xs font-extrabold text-[#a4422e]">
                    Tenant ini sedang tutup dan tidak menerima pesanan.
                  </p>
                ) : null}
              </div>
            </div>

            {/* Scrollable Menu & Cart Content */}
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              {menusError && (
                <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">
                  {menusError}
                </div>
              )}

              {loadingMenus ? (
                <div className="rounded-2xl border border-[#e3e7de] bg-white p-10 text-center text-sm text-[#76847c]">
                  Memuat daftar menu...
                </div>
              ) : tenantMenus.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#d4ddd2] bg-white p-10 text-center text-sm text-[#6d7b72]">
                  Belum ada menu yang sesuai pada tenant ini.
                </div>
              ) : (
                <div className="grid gap-3.5 sm:grid-cols-2">
                  {tenantMenus.map((menu) => {
                    const count = menuCountMap.get(menu.id) ?? 0;
                    const canAdd = canteenOpen && selectedTenantIsOpen && menu.isAvailable;

                    return (
                      <article
                        key={menu.id}
                        className={`flex flex-col justify-between rounded-2xl border bg-white p-4 ${
                          menu.isAvailable ? "border-[#e3e7de]" : "border-[#eadbd7] bg-[#fcfaf9] opacity-75"
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                              <h3 className="text-sm font-extrabold text-[#21352c]">{menu.name}</h3>
                              <span className="text-sm font-black text-[#287352]">
                                {formatRupiah(menu.price)}
                              </span>
                            </div>
                            {!menu.isAvailable && (
                              <span className="shrink-0 rounded-full border border-[#f1c8bd] bg-[#fff2ef] px-2 py-0.5 text-[10px] font-extrabold text-[#a4422e]">
                                Habis
                              </span>
                            )}
                          </div>

                          {menu.description && (
                            <p className="mt-1.5 text-xs text-[#6e7c74]">{menu.description}</p>
                          )}

                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {menu.categories.map((cat) => (
                              <span
                                key={cat.id}
                                className="rounded-md bg-[#f1f5ef] px-2 py-0.5 text-[10px] font-bold text-[#4a6655]"
                              >
                                {cat.name}
                              </span>
                            ))}
                            {menu.addonGroups.length > 0 && (
                              <span className="rounded-md bg-[#eef4ff] px-2 py-0.5 text-[10px] font-bold text-[#2856a3]">
                                + Add-on tersedia
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-[#f0f3ee] pt-3">
                          <span className="text-xs font-semibold text-[#75837b]">
                            {count > 0 ? `${count} dipilih` : "Belum dipilih"}
                          </span>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={count === 0}
                              onClick={() => handleMenuMinusClick(menu.id)}
                              aria-label={`Kurangi ${menu.name}`}
                              className="grid h-8 w-8 place-items-center rounded-lg border border-[#dce3db] bg-white text-sm font-black text-[#23332f] hover:bg-[#f2f5ef] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              -
                            </button>
                            <span className="min-w-[1.5rem] text-center text-sm font-extrabold text-[#21352c]">
                              {count}
                            </span>
                            <button
                              type="button"
                              disabled={!canAdd}
                              onClick={() => handleMenuPlusClick(menu)}
                              aria-label={`Tambah ${menu.name}`}
                              className="grid h-8 w-8 place-items-center rounded-lg bg-[#287352] text-sm font-black text-white hover:bg-[#205f43] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
              {!loadingMenus && tenantMenus.length > 0 && menuTotalPages > 1 && (
                <div className="flex items-center justify-between rounded-xl border border-[#e3e7de] bg-white px-4 py-3">
                  <span className="text-xs text-[#75837b]">Halaman menu {menuPage} dari {menuTotalPages}</span>
                  <div className="flex gap-2">
                    <button type="button" disabled={menuPage <= 1} onClick={() => void loadTenantMenus(selectedTenant.id, menuSearch, menuPage - 1)} className="rounded-lg border border-[#dce3db] px-3 py-1.5 text-xs font-bold disabled:opacity-40">Sebelumnya</button>
                    <button type="button" disabled={menuPage >= menuTotalPages} onClick={() => void loadTenantMenus(selectedTenant.id, menuSearch, menuPage + 1)} className="rounded-lg border border-[#dce3db] px-3 py-1.5 text-xs font-bold disabled:opacity-40">Berikutnya</button>
                  </div>
                </div>
              )}

              {/* Selected Items & Per-Item Notes */}
              {cartStack.length > 0 && (
                <section className="rounded-2xl border border-[#dce3db] bg-white p-4">
                  <div className="flex items-center justify-between gap-2 border-b border-[#eff2ec] pb-3">
                    <h3 className="text-sm font-extrabold text-[#21352c]">
                      Rincian Pesanan &amp; Catatan ({cartStack.length} item)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setCartStack([])}
                      className="text-xs font-bold text-[#a4422e] hover:underline"
                    >
                      Kosongkan
                    </button>
                  </div>

                  <div className="mt-3 space-y-3">
                    {cartStack.map((entry, idx) => (
                      <div
                        key={entry.cartItemId}
                        className="rounded-xl border border-[#ebefe9] bg-[#fbfcfa] p-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-extrabold text-[#21352c]">
                              #{idx + 1} • {entry.menu.name}
                            </p>
                            {entry.selectedOptions.length > 0 && (
                              <p className="mt-0.5 text-[11px] text-[#5e6e64]">
                                Add-on:{" "}
                                {entry.selectedOptions
                                  .map(
                                    (opt) =>
                                      `${opt.groupName}: ${opt.optionName}${opt.extraPrice > 0 ? ` (+${formatRupiah(opt.extraPrice)})` : ""}`,
                                  )
                                  .join(", ")}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="text-xs font-black text-[#287352]">
                              {formatRupiah(computeCartEntryPrice(entry))}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeCartEntry(entry.cartItemId)}
                              className="rounded-md border border-[#f1c8bd] px-2 py-0.5 text-[11px] font-bold text-[#a4422e] hover:bg-[#fff4f0]"
                            >
                              Hapus
                            </button>
                          </div>
                        </div>

                        <input
                          type="text"
                          value={entry.notes}
                          onChange={(e) => updateEntryNotes(entry.cartItemId, e.target.value)}
                          placeholder="Catatan untuk item ini (opsional, mis. tanpa bawang)..."
                          maxLength={500}
                          className="mt-2 w-full rounded-lg border border-[#dce3db] bg-white px-3 py-1.5 text-xs text-[#23332f] placeholder:text-[#98a39c] focus:border-[#287352] focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Fixed Bottom Submit Bar */}
            <div className="sticky bottom-0 border-t border-[#dce3db] bg-white px-5 py-4 shadow-[0_-8px_24px_rgba(0,0,0,0.06)] sm:px-6">
              {checkoutError && (
                <div
                  role="alert"
                  className="mb-3 rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-3.5 py-2 text-xs font-semibold text-[#a4422e]"
                >
                  {checkoutError}
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#75837b]">
                    Total Harga ({cartStack.length} item)
                  </p>
                  <p className="text-xl font-black text-[#21352c]">{formatRupiah(cartTotal)}</p>
                </div>

                <button
                  type="button"
                  disabled={
                    submittingOrder ||
                    cartStack.length === 0 ||
                    !canteenOpen ||
                    !selectedTenantIsOpen
                  }
                  onClick={() => void handleSubmitOrder()}
                  className="w-full rounded-xl bg-[#287352] px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#205f43] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  {submittingOrder ? "Membuat Pesanan..." : "Submit Order"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Overlay 2: Optional Add-On & Notes Selector */}
      {addonMenuTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101a17]/75 px-4 py-6 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="addon-overlay-title"
        >
          <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-[1.5rem] border border-[#dce3db] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#ebefe9] bg-[#f7f9f5] px-5 py-4">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#287352]">
                  Opsi Tambahan (Opsional)
                </p>
                <h3 id="addon-overlay-title" className="mt-0.5 text-base font-extrabold text-[#21352c]">
                  {addonMenuTarget.name} • {formatRupiah(addonMenuTarget.price)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAddonMenuTarget(null)}
                className="rounded-lg border border-[#dce3db] bg-white px-2.5 py-1 text-xs font-bold text-[#53645a] hover:bg-[#f0f4ee]"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {addonMenuTarget.addonGroups.map((group) => (
                <div key={group.id ?? group.category} className="rounded-xl border border-[#ebefe9] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#21352c]">{group.category}</p>
                    {!group.isAvailable && (
                      <span className="rounded-full bg-[#fff2ef] px-2 py-0.5 text-[10px] font-bold text-[#a4422e]">
                        Grup Habis
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 space-y-2">
                    {group.options.map((option) => {
                      const optId = option.id;
                      if (optId === undefined) return null;
                      const disabled = !group.isAvailable || !option.isAvailable;
                      const checked = selectedOptionIds.includes(optId);

                      return (
                        <label
                          key={optId}
                          className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs ${
                            disabled
                              ? "cursor-not-allowed border-[#f0e6e3] bg-[#fcfaf9] text-[#9aa59d]"
                              : checked
                                ? "cursor-pointer border-[#287352] bg-[#f1f8f1] text-[#21352c]"
                                : "cursor-pointer border-[#e3e7de] bg-white text-[#23332f] hover:bg-[#f9fbf8]"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              disabled={disabled}
                              checked={checked}
                              onChange={() => toggleAddonOption(optId)}
                              className="h-4 w-4 accent-[#287352]"
                            />
                            <span className="font-semibold">
                              {option.name} {!option.isAvailable ? "(Habis)" : ""}
                            </span>
                          </div>
                          <span className="font-bold text-[#287352]">
                            {option.extraPrice > 0 ? `+${formatRupiah(option.extraPrice)}` : "Gratis"}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div>
                <label className="block text-xs font-extrabold text-[#21352c]">
                  Catatan Pesanan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={addonNotes}
                  onChange={(e) => setAddonNotes(e.target.value)}
                  maxLength={500}
                  placeholder="Contoh: Es sedikit saja, sambal dipisah..."
                  className="mt-1.5 w-full rounded-xl border border-[#dce3db] bg-[#fbfcfa] px-3 py-2 text-xs text-[#23332f] placeholder:text-[#98a39c] focus:border-[#287352] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#ebefe9] bg-[#f7f9f5] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setAddonMenuTarget(null)}
                className="rounded-xl border border-[#dce3db] bg-white px-4 py-2 text-xs font-bold text-[#53645a] hover:bg-[#f0f4ee]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmAddonEntry}
                className="rounded-xl bg-[#287352] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#205f43]"
              >
                Tambah ke Pesanan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
