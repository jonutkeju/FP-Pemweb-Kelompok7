import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiRequest } from "../../lib/api";
import type { GlobalCategory } from "../../types";

export function AdminCategoriesPage() {
  const [categories, setCategories] = useState<GlobalCategory[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Create form state
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [savingId, setSavingId] = useState<number | null>(null);

  const fetchCategories = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      const query = params.toString();
      const res = await apiRequest<{ categories: GlobalCategory[] }>(
        `/admin/categories${query ? `?${query}` : ""}`,
      );
      setCategories(res.categories);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat daftar kategori.");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    setLoading(true);
    void fetchCategories();
  }, [fetchCategories]);

  async function handleCreateCategory(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setError("Nama kategori wajib diisi.");
      return;
    }

    setCreating(true);
    setError("");
    setNotice("");
    try {
      const res = await apiRequest<{ message: string }>("/admin/categories", {
        method: "POST",
        body: JSON.stringify({ name: trimmed }),
      });
      setNewName("");
      setNotice(res.message);
      await fetchCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambahkan kategori.");
    } finally {
      setCreating(false);
    }
  }

  function startEdit(cat: GlobalCategory): void {
    setEditingId(cat.id);
    setEditName(cat.name);
    setError("");
    setNotice("");
  }

  async function handleUpdateCategory(categoryId: number): Promise<void> {
    const trimmed = editName.trim();
    if (!trimmed) {
      setError("Nama kategori wajib diisi.");
      return;
    }

    setSavingId(categoryId);
    setError("");
    setNotice("");
    try {
      const res = await apiRequest<{ message: string }>(`/admin/categories/${categoryId}`, {
        method: "PATCH",
        body: JSON.stringify({ name: trimmed }),
      });
      setEditingId(null);
      setNotice(res.message);
      await fetchCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memperbarui kategori.");
    } finally {
      setSavingId(null);
    }
  }

  async function handleDeleteCategory(cat: GlobalCategory): Promise<void> {
    if ((cat.menuCount ?? 0) > 0) {
      setError(
        `Kategori "${cat.name}" masih digunakan oleh ${cat.menuCount} menu dan tidak dapat dihapus.`,
      );
      return;
    }

    if (!window.confirm(`Hapus kategori global "${cat.name}"?`)) {
      return;
    }

    setSavingId(cat.id);
    setError("");
    setNotice("");
    try {
      const res = await apiRequest<{ message: string }>(`/admin/categories/${cat.id}`, {
        method: "DELETE",
      });
      setNotice(res.message);
      await fetchCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus kategori.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#e3e7de] bg-white p-5">
        <h2 className="text-xl font-extrabold text-[#21352c]">Manajemen Kategori Global</h2>
        <p className="mt-1 text-xs text-[#75837b]">
          Kategori global digunakan oleh seluruh tenant untuk mengelompokkan menu makanan dan minuman. Kategori yang masih terhubung ke menu tidak dapat dihapus.
        </p>

        <form
          onSubmit={(e) => void handleCreateCategory(e)}
          className="mt-4 flex flex-col gap-2.5 sm:flex-row"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nama kategori baru (misal: Makanan Berat, Minuman Dingin, Camilan)..."
            className="flex-1 rounded-xl border border-[#dce3db] px-3.5 py-2.5 text-sm text-[#23332f] focus:border-[#287352] focus:outline-none"
          />
          <button
            type="submit"
            disabled={creating}
            className="rounded-xl bg-[#287352] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#205f43] disabled:opacity-60"
          >
            {creating ? "Menambahkan..." : "+ Tambah Kategori"}
          </button>
        </form>
      </div>

      <div className="flex items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari kategori global..."
          className="w-full rounded-xl border border-[#dce3db] bg-white px-3.5 py-2 text-sm text-[#23332f] focus:border-[#287352] focus:outline-none sm:w-80"
        />
        <span className="text-xs font-semibold text-[#6a7970]">
          Total: <strong>{categories.length}</strong> kategori
        </span>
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
          Memuat daftar kategori...
        </div>
      ) : categories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#cfd8ce] bg-white p-12 text-center">
          <p className="text-sm font-bold text-[#3c4f44]">Belum ada kategori global</p>
          <p className="mt-1 text-xs text-[#7d8b83]">
            Tambahkan kategori pertama menggunakan formulir di atas.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#e3e7de] bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#e8ece4] bg-[#f8f9f6] text-[11px] font-extrabold uppercase tracking-wider text-[#627268]">
                <th className="px-4 py-3.5">ID</th>
                <th className="px-4 py-3.5">Nama Kategori</th>
                <th className="px-4 py-3.5 text-center">Jumlah Menu Terkait</th>
                <th className="px-4 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eff2ec]">
              {categories.map((cat) => {
                const isEditing = editingId === cat.id;
                const busy = savingId === cat.id;
                const inUse = (cat.menuCount ?? 0) > 0;

                return (
                  <tr key={cat.id} className="hover:bg-[#fafbf8]">
                    <td className="px-4 py-3 font-mono text-[#7c8981]">#{cat.id}</td>
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full max-w-xs rounded-lg border border-[#287352] px-2.5 py-1.5 text-xs font-semibold text-[#23332f]"
                        />
                      ) : (
                        <span className="text-sm font-bold text-[#21352c]">{cat.name}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          inUse
                            ? "bg-[#eef4ff] text-[#2856a3]"
                            : "bg-[#f2f5ef] text-[#6d7c73]"
                        }`}
                      >
                        {cat.menuCount ?? 0} menu
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isEditing ? (
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUpdateCategory(cat.id)}
                            className="rounded-lg bg-[#287352] px-3 py-1.5 font-bold text-white hover:bg-[#205f43] disabled:opacity-50"
                          >
                            {busy ? "Menyimpan..." : "Simpan"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setEditingId(null)}
                            className="rounded-lg border border-[#dce3db] px-3 py-1.5 font-bold text-[#52655a]"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => startEdit(cat)}
                            className="rounded-lg border border-[#dce3db] px-3 py-1.5 font-bold text-[#3f5b4a] hover:bg-[#f4f7f2]"
                          >
                            Ubah Nama
                          </button>
                          <button
                            type="button"
                            disabled={busy || inUse}
                            title={
                              inUse
                                ? "Tidak dapat dihapus karena masih digunakan oleh menu"
                                : "Hapus kategori"
                            }
                            onClick={() => void handleDeleteCategory(cat)}
                            className="rounded-lg border border-[#f0c7bc] bg-[#fff4f0] px-3 py-1.5 font-bold text-[#a4422e] hover:bg-[#ffe8e1] disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            Hapus
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}