import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiRequest } from "../../lib/api";
import type { AddOnGroup, GlobalCategory, TenantMenu } from "../../types";

type MenusListResponse = {
  data: TenantMenu[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString("id-ID")}`;
}

export function TenantMenusPage() {
  const [menus, setMenus] = useState<TenantMenu[]>([]);
  const [categories, setCategories] = useState<GlobalCategory[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  // Form modal state (Create / Edit Menu)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<TenantMenu | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
  const [addonGroups, setAddonGroups] = useState<AddOnGroup[]>([]);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      params.set("limit", "50");
      if (search.trim()) params.set("search", search.trim());
      if (categoryFilter) params.set("categoryId", categoryFilter);

      const [menusRes, catRes] = await Promise.all([
        apiRequest<MenusListResponse>(`/tenant/menus?${params.toString()}`),
        apiRequest<{ categories: GlobalCategory[] }>("/tenant/categories"),
      ]);
      setMenus(menusRes.data);
      setCategories(catRes.categories);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat daftar menu.");
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, search]);

  useEffect(() => {
    setLoading(true);
    void loadData();
  }, [loadData]);

  function openCreateModal(): void {
    setEditingMenu(null);
    setName("");
    setDescription("");
    setPrice("");
    setIsAvailable(true);
    setSelectedCategoryIds([]);
    setAddonGroups([]);
    setFormError("");
    setModalOpen(true);
  }

  function openEditModal(menu: TenantMenu): void {
    setEditingMenu(menu);
    setName(menu.name);
    setDescription(menu.description ?? "");
    setPrice(String(menu.price));
    setIsAvailable(menu.isAvailable);
    setSelectedCategoryIds(menu.categories.map((c) => c.id));
    setAddonGroups(
      menu.addonGroups.map((g) => ({
        id: g.id,
        category: g.category,
        isAvailable: g.isAvailable,
        options: g.options.map((o) => ({
          id: o.id,
          name: o.name,
          extraPrice: o.extraPrice,
          isAvailable: o.isAvailable,
        })),
      })),
    );
    setFormError("");
    setModalOpen(true);
  }

  function toggleCategorySelection(catId: number): void {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId],
    );
  }

  function addAddonGroup(): void {
    setAddonGroups((prev) => [
      ...prev,
      {
        category: "",
        isAvailable: true,
        options: [{ name: "", extraPrice: 0, isAvailable: true }],
      },
    ]);
  }

  function removeAddonGroup(groupIndex: number): void {
    setAddonGroups((prev) => prev.filter((_, idx) => idx !== groupIndex));
  }

  function updateAddonGroupCategory(groupIndex: number, value: string): void {
    setAddonGroups((prev) =>
      prev.map((g, idx) => (idx === groupIndex ? { ...g, category: value } : g)),
    );
  }

  function updateAddonGroupAvailable(groupIndex: number, value: boolean): void {
    setAddonGroups((prev) =>
      prev.map((g, idx) => (idx === groupIndex ? { ...g, isAvailable: value } : g)),
    );
  }

  function addAddonOption(groupIndex: number): void {
    setAddonGroups((prev) =>
      prev.map((g, idx) =>
        idx === groupIndex
          ? {
              ...g,
              options: [...g.options, { name: "", extraPrice: 0, isAvailable: true }],
            }
          : g,
      ),
    );
  }

  function removeAddonOption(groupIndex: number, optionIndex: number): void {
    setAddonGroups((prev) =>
      prev.map((g, idx) =>
        idx === groupIndex
          ? { ...g, options: g.options.filter((_, oIdx) => oIdx !== optionIndex) }
          : g,
      ),
    );
  }

  function updateAddonOptionField(
    groupIndex: number,
    optionIndex: number,
    field: "name" | "extraPrice" | "isAvailable",
    value: string | number | boolean,
  ): void {
    setAddonGroups((prev) =>
      prev.map((g, idx) => {
        if (idx !== groupIndex) return g;
        return {
          ...g,
          options: g.options.map((opt, oIdx) =>
            oIdx === optionIndex ? { ...opt, [field]: value } : opt,
          ),
        };
      }),
    );
  }

  async function handleSaveMenu(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError("");

    const trimmedName = name.trim();
    const parsedPrice = Number(price);

    if (!trimmedName) {
      setFormError("Nama menu wajib diisi.");
      return;
    }
    if (!Number.isInteger(parsedPrice) || parsedPrice < 0) {
      setFormError("Harga menu harus berupa angka bulat non-negatif.");
      return;
    }

    for (let i = 0; i < addonGroups.length; i += 1) {
      const g = addonGroups[i];
      if (!g.category.trim()) {
        setFormError(`Nama grup add-on #${i + 1} wajib diisi.`);
        return;
      }
      if (g.options.length === 0) {
        setFormError(`Grup add-on "${g.category}" minimal memiliki 1 opsi.`);
        return;
      }
      for (let j = 0; j < g.options.length; j += 1) {
        const opt = g.options[j];
        if (!opt.name.trim()) {
          setFormError(`Nama opsi #${j + 1} pada grup "${g.category}" wajib diisi.`);
          return;
        }
        if (!Number.isInteger(opt.extraPrice) || opt.extraPrice < 0) {
          setFormError(`Harga tambahan opsi "${opt.name}" harus bilangan bulat >= 0.`);
          return;
        }
      }
    }

    const payload = {
      name: trimmedName,
      description: description.trim() || null,
      price: parsedPrice,
      isAvailable,
      categoryIds: selectedCategoryIds,
      addonGroups: addonGroups.map((g) => ({
        category: g.category.trim(),
        isAvailable: g.isAvailable,
        options: g.options.map((o) => ({
          name: o.name.trim(),
          extraPrice: o.extraPrice,
          isAvailable: o.isAvailable,
        })),
      })),
    };

    setSaving(true);
    setNotice("");
    try {
      if (editingMenu) {
        const res = await apiRequest<{ message: string }>(`/tenant/menus/${editingMenu.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setNotice(res.message);
      } else {
        const res = await apiRequest<{ message: string }>("/tenant/menus", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setNotice(res.message);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan menu.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleMenuAvailable(menu: TenantMenu): Promise<void> {
    setBusyId(menu.id);
    setError("");
    setNotice("");
    try {
      const res = await apiRequest<{ message: string }>(`/tenant/menus/${menu.id}/availability`, {
        method: "PATCH",
        body: JSON.stringify({ isAvailable: !menu.isAvailable }),
      });
      setNotice(res.message);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah ketersediaan menu.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleOptionAvailable(optionId: number, current: boolean): Promise<void> {
    setError("");
    try {
      const res = await apiRequest<{ message: string }>(
        `/tenant/addon-options/${optionId}/availability`,
        {
          method: "PATCH",
          body: JSON.stringify({ isAvailable: !current }),
        },
      );
      setNotice(res.message);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah ketersediaan add-on.");
    }
  }

  async function handleDeleteMenu(menu: TenantMenu): Promise<void> {
    if (!window.confirm(`Hapus menu "${menu.name}" secara permanen?`)) {
      return;
    }
    setBusyId(menu.id);
    setError("");
    setNotice("");
    try {
      const res = await apiRequest<{ message: string }>(`/tenant/menus/${menu.id}`, {
        method: "DELETE",
      });
      setNotice(res.message);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus menu.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#e3e7de] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-extrabold text-[#21352c]">Manajemen Menu & Add-on</h2>
          <p className="mt-1 text-xs text-[#75837b]">
            Kelola daftar makanan/minuman, kategori global, variasi add-on, serta ketersediaan stok harian.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="rounded-xl bg-[#287352] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#205f43]"
        >
          + Tambah Menu Baru
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama atau deskripsi menu..."
          className="flex-1 rounded-xl border border-[#dce3db] bg-white px-3.5 py-2.5 text-sm text-[#23332f] focus:border-[#287352] focus:outline-none"
        />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-[#dce3db] bg-white px-3.5 py-2.5 text-sm text-[#23332f] focus:border-[#287352] focus:outline-none sm:w-60"
        >
          <option value="">Semua Kategori</option>
          {categories.map((cat) => (
            <option key={cat.id} value={String(cat.id)}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#f1c8bd] bg-[#fff4f0] px-4 py-3 text-sm text-[#a4422e]">
          {error}
        </div>
      )}

      {notice && (
        <div role="status" className="rounded-xl border border-[#cbe2d0] bg-[#f1f8f1] px-4 py-3 text-sm text-[#2d6a46]">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#e3e7de] bg-white p-10 text-center text-sm text-[#76847c]">
          Memuat daftar menu...
        </div>
      ) : menus.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#cfd8ce] bg-white p-12 text-center">
          <p className="text-sm font-bold text-[#3c4f44]">Belum ada menu terdaftar</p>
          <p className="mt-1 text-xs text-[#7d8b83]">
            Klik tombol &ldquo;+ Tambah Menu Baru&rdquo; untuk mulai menambahkan menu toko Anda.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {menus.map((menu) => (
            <article
              key={menu.id}
              className="flex flex-col justify-between rounded-2xl border border-[#e3e7de] bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-[#21352c]">{menu.name}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          menu.isAvailable
                            ? "bg-[#eaf6ee] text-[#1f6a46]"
                            : "bg-[#fff2ef] text-[#a4422e]"
                        }`}
                      >
                        {menu.isAvailable ? "Tersedia" : "Habis"}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-extrabold text-[#287352]">
                      {formatRupiah(menu.price)}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === menu.id}
                    onClick={() => void handleToggleMenuAvailable(menu)}
                    className="rounded-xl border border-[#dce3db] px-3 py-1.5 text-xs font-bold text-[#445e4f] hover:bg-[#f4f7f2] disabled:opacity-50"
                  >
                    {menu.isAvailable ? "Set Habis" : "Set Tersedia"}
                  </button>
                </div>

                {menu.description && (
                  <p className="mt-2 text-xs leading-5 text-[#697870]">{menu.description}</p>
                )}

                {menu.categories.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {menu.categories.map((cat) => (
                      <span
                        key={cat.id}
                        className="rounded-lg bg-[#f2f5ef] px-2.5 py-1 text-[11px] font-semibold text-[#475d50]"
                      >
                        {cat.name}
                      </span>
                    ))}
                  </div>
                )}

                {menu.addonGroups.length > 0 && (
                  <div className="mt-4 space-y-2 border-t border-[#eff2ec] pt-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#78877e]">
                      Grup Add-on ({menu.addonGroups.length})
                    </p>
                    {menu.addonGroups.map((group) => (
                      <div key={group.id ?? group.category} className="rounded-xl bg-[#f8f9f6] p-2.5 text-xs">
                        <p className="font-bold text-[#2f4238]">{group.category}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {group.options.map((opt) => (
                            <button
                              key={opt.id ?? opt.name}
                              type="button"
                              disabled={!opt.id}
                              onClick={() =>
                                opt.id && void handleToggleOptionAvailable(opt.id, opt.isAvailable)
                              }
                              title="Klik untuk toggle ketersediaan opsi add-on"
                              className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                                opt.isAvailable
                                  ? "border-[#cfe0d3] bg-white text-[#2f473a] hover:bg-[#eef5ef]"
                                  : "border-[#f1c8bd] bg-[#fff4f0] text-[#a4422e] line-through"
                              }`}
                            >
                              {opt.name} (+{formatRupiah(opt.extraPrice)})
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 flex justify-end gap-2 border-t border-[#eff2ec] pt-3">
                <button
                  type="button"
                  onClick={() => openEditModal(menu)}
                  className="rounded-xl border border-[#dce3db] px-3.5 py-2 text-xs font-bold text-[#3b5747] hover:bg-[#f4f7f2]"
                >
                  Edit Menu
                </button>
                <button
                  type="button"
                  disabled={busyId === menu.id}
                  onClick={() => void handleDeleteMenu(menu)}
                  className="rounded-xl border border-[#f0c7bc] bg-[#fff4f0] px-3.5 py-2 text-xs font-bold text-[#a4422e] hover:bg-[#ffe8e1] disabled:opacity-50"
                >
                  Hapus
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modal Tambah / Edit Menu */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveMenu(e)}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#ebefe9] pb-4">
              <h3 className="text-lg font-extrabold text-[#21352c]">
                {editingMenu ? `Edit Menu: ${editingMenu.name}` : "Tambah Menu Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-[#dce3db] px-3 py-1.5 text-xs font-bold text-[#4a6053]"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-bold text-[#3d4f44]">
                  Nama Menu *
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Nasi Ayam Geprek"
                    className="mt-1.5 w-full rounded-xl border border-[#dce3db] px-3.5 py-2.5 text-sm text-[#23332f] focus:border-[#287352] focus:outline-none"
                  />
                </label>

                <label className="block text-xs font-bold text-[#3d4f44]">
                  Harga (Rp, Bilangan Bulat) *
                  <input
                    type="number"
                    required
                    min={0}
                    step={1}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="15000"
                    className="mt-1.5 w-full rounded-xl border border-[#dce3db] px-3.5 py-2.5 text-sm text-[#23332f] focus:border-[#287352] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block text-xs font-bold text-[#3d4f44]">
                Deskripsi (Opsional)
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Keterangan singkat porsi atau komposisi menu"
                  className="mt-1.5 w-full rounded-xl border border-[#dce3db] px-3.5 py-2 text-sm text-[#23332f] focus:border-[#287352] focus:outline-none"
                />
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#3d4f44]">
                <input
                  type="checkbox"
                  checked={isAvailable}
                  onChange={(e) => setIsAvailable(e.target.checked)}
                  className="h-4 w-4 accent-[#287352]"
                />
                Menu tersedia untuk dipesan saat ini
              </label>

              {/* Global Categories */}
              <div>
                <p className="text-xs font-bold text-[#3d4f44]">Kategori Global (Opsional)</p>
                {categories.length === 0 ? (
                  <p className="mt-1 text-xs text-[#839088]">
                    Belum ada kategori global yang dibuat Admin.
                  </p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {categories.map((cat) => {
                      const active = selectedCategoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategorySelection(cat.id)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                            active
                              ? "border-[#287352] bg-[#eaf6ee] text-[#1f6a46]"
                              : "border-[#dce3db] bg-white text-[#5d6c63]"
                          }`}
                        >
                          {active ? "✓ " : ""}
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Add-on Groups */}
              <div className="border-t border-[#ebefe9] pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-[#3d4f44]">Grup Add-on (Opsional)</p>
                    <p className="text-[11px] text-[#7c8981]">
                      Contoh grup: Level Pedas, Topping Tambahan, atau Ukuran Gelas.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addAddonGroup}
                    className="rounded-xl border border-[#287352] px-3 py-1.5 text-xs font-bold text-[#287352] hover:bg-[#f0f7f2]"
                  >
                    + Tambah Grup Add-on
                  </button>
                </div>

                <div className="mt-3 space-y-3">
                  {addonGroups.map((group, gIdx) => (
                    <div
                      key={gIdx}
                      className="rounded-2xl border border-[#dce3db] bg-[#f9faf7] p-4"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={group.category}
                          onChange={(e) => updateAddonGroupCategory(gIdx, e.target.value)}
                          placeholder="Nama Grup (misal: Level Pedas)"
                          className="flex-1 rounded-xl border border-[#dce3db] bg-white px-3 py-2 text-xs font-semibold text-[#23332f]"
                        />
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4c5f53]">
                          <input
                            type="checkbox"
                            checked={group.isAvailable}
                            onChange={(e) => updateAddonGroupAvailable(gIdx, e.target.checked)}
                            className="accent-[#287352]"
                          />
                          Aktif
                        </label>
                        <button
                          type="button"
                          onClick={() => removeAddonGroup(gIdx)}
                          className="rounded-lg bg-[#fff0ec] px-2.5 py-1.5 text-xs font-bold text-[#a4422e]"
                        >
                          Hapus Grup
                        </button>
                      </div>

                      <div className="mt-3 space-y-2">
                        {group.options.map((opt, oIdx) => (
                          <div key={oIdx} className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={opt.name}
                              onChange={(e) =>
                                updateAddonOptionField(gIdx, oIdx, "name", e.target.value)
                              }
                              placeholder="Nama opsi (misal: Extra Keju)"
                              className="min-w-[160px] flex-1 rounded-xl border border-[#dce3db] bg-white px-3 py-1.5 text-xs text-[#23332f]"
                            />
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={opt.extraPrice}
                              onChange={(e) =>
                                updateAddonOptionField(
                                  gIdx,
                                  oIdx,
                                  "extraPrice",
                                  Number.parseInt(e.target.value || "0", 10) || 0,
                                )
                              }
                              placeholder="Harga +Rp"
                              className="w-28 rounded-xl border border-[#dce3db] bg-white px-3 py-1.5 text-xs text-[#23332f]"
                            />
                            <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4c5f53]">
                              <input
                                type="checkbox"
                                checked={opt.isAvailable}
                                onChange={(e) =>
                                  updateAddonOptionField(
                                    gIdx,
                                    oIdx,
                                    "isAvailable",
                                    e.target.checked,
                                  )
                                }
                                className="accent-[#287352]"
                              />
                              Ada
                            </label>
                            {group.options.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeAddonOption(gIdx, oIdx)}
                                className="px-2 text-xs font-bold text-[#a4422e]"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => addAddonOption(gIdx)}
                          className="text-xs font-bold text-[#287352] hover:underline"
                        >
                          + Tambah Opsi
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {formError && (
              <p role="alert" className="mt-4 rounded-xl bg-[#fff4f0] px-3 py-2 text-xs font-semibold text-[#a4422e]">
                {formError}
              </p>
            )}

            <div className="mt-6 flex justify-end gap-2 border-t border-[#ebefe9] pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-[#dce3db] px-4 py-2.5 text-xs font-bold text-[#4a6053]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#287352] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#205f43] disabled:opacity-60"
              >
                {saving ? "Menyimpan..." : "Simpan Menu"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}