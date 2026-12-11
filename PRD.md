# Lunchmate — Product Requirements Document

**Status:** MVP dalam pengembangan

**Tanggal pembaruan:** 12 Desember 2026

**Sumber kebutuhan:** [`FEATURES.md`](./FEATURES.md)
**Status implementasi:** diperiksa dan diuji dari kode di repository pada tanggal di atas

## 1. Ringkasan Produk

Lunchmate adalah aplikasi pemesanan kantin multi-tenant. Customer dapat memesan makanan dari satu tenant per pesanan, menggunakan simulasi pembayaran QRIS, dan memantau status pesanan. Tenant mengelola menu dan antrean. Admin mengelola tenant, akun, kategori, transaksi, dan audit. TV Display memperlihatkan tiket yang sedang diproses dan siap diambil.

## 2. Tujuan MVP

- Mengurangi antrean dan miskomunikasi pesanan di kantin.
- Memisahkan data dan kewenangan Customer, Tenant, dan Admin.
- Memberi Tenant tiket antrean yang unik dan ditampilkan secara langsung.
- Menyediakan simulasi pembayaran tanpa menghubungkan payment gateway sungguhan.

## 3. Pengguna dan Alur Utama

| Pengguna | Kebutuhan utama | Alur utama |
|---|---|---|
| Customer (`USER`) | Mendaftar, mencari tenant/menu, membuat pesanan, membayar secara simulasi, dan melihat riwayat | Daftar/masuk → pilih satu tenant → buat pesanan `Pending` → simulasi pembayaran → `Ordered` → pantau status |
| Tenant (`TENANT`) | Mengelola menu dan pesanan tenant sendiri | Ajukan akun → disetujui Admin → masuk dengan Tenant ID, e-mail, dan password → kelola menu/pesanan |
| Admin (`ADMIN`) | Menyetujui tenant dan mengelola sistem | Masuk dengan kredensial → verifikasi OTP e-mail → kelola tenant, akun, kategori, laporan, dan audit |
| TV Display | Memperlihatkan tiket terbaru tanpa login | Buka Display → lihat `Processed` dan `Ready` → kembali ke halaman login |

## 4. Status Implementasi

`Selesai` berarti implementasi kode untuk lingkup tersebut sudah ada dan telah diverifikasi secara fungsional; bagian yang masih menunggu integrasi penuh lintas peran ditandai secara spesifik.

| Area/Fitur | Status | Yang sudah tersedia | Sisa pekerjaan / kriteria selesai |
|---|---|---|---|
| Database dan model utama | Selesai | PostgreSQL/Prisma 7, migrasi awal, relasi pengguna, tenant, menu, add-on, kategori, order, OTP, dan audit | Pertahankan migrasi bertahap jika ada perubahan; jangan mengedit migrasi yang sudah diterapkan |
| Login Customer | Selesai — e2e pending | Form daftar/masuk; validasi e-mail; password di-hash; sesi cookie JWT 60 menit; pesan error sesuai spesifikasi | Uji daftar, login, logout, duplikasi e-mail, dan kedaluwarsa sesi terhadap alur checkout Customer |
| Pengajuan dan login Tenant | Parsial | Form pengajuan nama/e-mail; penyimpanan aplikasi; form login Tenant ID/e-mail/password; backend mencocokkan ID dan e-mail; tanpa OTP | Admin approval belum membuat akun Tenant/ID otomatis; tentukan cara Tenant menetapkan password awal; uji akun tersuspensi |
| Login Admin dan OTP | Selesai | Opsi Admin tersembunyi sesuai rangkaian klik; backend memeriksa role `ADMIN`; OTP hash 6 digit via SMTP, kedaluwarsa 1 menit, sekali pakai, batas resend, `pg_advisory_xact_lock` via `$executeRaw`; skrip `npm run admin:provision` terverifikasi | Pastikan kredensial SMTP produksi dikonfigurasi terpisah di environment deployment tanpa disimpan di repository |
| TV Display | Parsial | Halaman publik, tombol kembali ke login, polling 4 detik, tiga tiket Processed terbaru, tiga Ready terbaru dalam jendela 5 menit | Uji integrasi akhir dengan alur pemesanan Customer penuh dan batas waktu 5 menit tanpa mengubah status order |
| Customer — Buy dan menu | Belum dikerjakan | Belum ada halaman katalog/keranjang | Pencarian tenant, menu, add-on opsional, catatan per item, kuantitas, satu tenant per checkout, loading/empty/error |
| Customer — order dan pembayaran | Belum dikerjakan | Belum ada endpoint order Customer | Buat `Pending`, QRIS dummy 5 menit yang bertahan setelah navigasi, pembatalan unpaid, simulasi payment idempotent menuju `Ordered` |
| Customer — History dan notifikasi | Belum dikerjakan | Belum ada halaman History/receipt | Riwayat dan nota lengkap; notifikasi status; e-mail nota setelah Processed; popup sesuai durasi spesifikasi |
| Tenant — menu dan add-on | Selesai | UI `/tenant/menus` & API `/api/tenant/menus`; CRUD menu, grup & opsi add-on, harga integer, toggle ketersediaan menu/opsi, relasi kategori global, isolasi data per Tenant, serta loading/empty/error state | Uji tampilan pilihan menu & add-on dari sisi katalog Customer setelah modul Buy selesai |
| Tenant — toko dan pesanan | Selesai | UI `/tenant/orders` & API `/api/tenant/store` + `/api/tenant/orders`; buka/tutup toko dengan kunci otomatis jam 19:00–07:00 WIB; hanya tampilkan order non-`Pending`; modal nota detail; transisi atomik `Ordered` → `Processed` (pembuatan tiket harian `<Prefix><001–999>` & reset jam tutup), `Ready`, dan `Canceled` dengan alasan wajib + pencatatan `OrderStatusHistory` | Uji integrasi notifikasi real-time ke halaman & e-mail Customer saat status berubah menjadi `Processed`, `Ready`, dan `Canceled` |
| Tenant — ringkasan finansial | Selesai | UI `/tenant/finance` & API `/api/tenant/financial-summary`; filter tanggal (`Hari`, `Bulan`, `Tahun`), tabel rincian one-to-many per ID antrean (`ID`, `Pesanan`, `Jumlah`, `Harga`, `Harga Total`), serta perhitungan pemasukan sukses (mengecualikan `Pending` dan `Canceled`) | Uji konsistensi nominal dengan transaksi yang dibuat langsung dari checkout Customer |
| Admin — aplikasi Tenant | Belum dikerjakan | Model `TenantApplication` dan autentikasi Admin tersedia | Dashboard aplikasi, approve/reject sekali saja, pembuatan akun/ID, e-mail hasil, alasan penolakan |
| Admin — dashboard & kategori global | Selesai | UI `/admin/dashboard` & `/admin/categories` beserta API `/api/admin/dashboard` & `/api/admin/categories`; metrik real-time (auto-refresh 4 detik), distribusi status pesanan harian, akumulasi omzet lintas tenant, aktivitas audit terbaru, serta CRUD kategori global dengan validasi duplikat, proteksi kategori terpakai, dan pencatatan `AdminAuditLog` | Lanjutkan modul pengelolaan akun/Tenant, monitoring order read-only, laporan finansial lintas tenant, dan halaman audit log lengkap |
| Admin — manajemen akun, monitoring & laporan | Belum dikerjakan | Model akun, order, dan audit log tersedia | Manajemen akun/Tenant, suspend/reactivate, monitoring order read-only, laporan pendapatan lintas tenant, halaman audit log lengkap |
| Integrasi dan rilis | Belum dikerjakan | Frontend build (`npm run build`), lint, dan backend type-check (`npx tsc --noEmit`) lulus tanpa error | Tes alur end-to-end lintas role, validasi akses RBAC menyeluruh, dan konfigurasi deployment |

## 5. Aturan Produk dan Keamanan

- Status order yang digunakan: `Pending`, `Ordered`, `Processed`, `Ready`, `Canceled`.
- Setiap order hanya untuk satu Tenant. QRIS dan pembayaran hanya simulasi; jangan menyatakan refund berhasil.
- ID antrean dibuat hanya pada transisi `Ordered` → `Processed`, dengan format prefix Tenant dua huruf + nomor tiga digit, dan otomatis direset kembali ke `001` setelah jam tutup kantin (19:00 WIB).
- Perubahan status, nomor antrean, dan status history yang saling terkait memakai `prisma.$transaction`; backend menolak transisi ilegal/duplikat.
- Jam operasional toko Tenant dibatasi pada rentang pukul 07:00–19:00 WIB dan divalidasi di backend maupun frontend agar tidak dapat dibuka di luar jam operasional.
- Admin hanya satu akun yang diprovisikan secara aman. Rangkaian klik Admin hanya mengungkap UI, bukan autentikasi atau otorisasi.
- OTP hanya untuk Admin; password disimpan sebagai hash; sesi memakai cookie HttpOnly dengan batas 60 menit.
- Tenant tidak menggunakan OTP. E-mail dan Tenant ID harus cocok pada akun Tenant aktif.
- Endpoint Tenant dan Admin wajib memeriksa role (`TENANT` / `ADMIN`) serta isolasi kepemilikan data di backend. Menyembunyikan tombol di frontend bukan kontrol akses.
- Endpoint daftar utama mendukung pencarian, filter, pengurutan, dan pagination sesuai kebutuhan fitur.
- Setiap tampilan data memiliki loading, empty, dan error state.

## 6. Pembagian Pekerjaan untuk Tiga Rekan

Pembagian berikut menargetkan beban yang setara: **sekitar 8 effort point per rekan**. Estimasi ini mengasumsikan setiap paket mencakup UI, API, validasi/RBAC, dan tes; evaluasi ulang setelah kontrak API disepakati. Fitur Admin sengaja dibagi ke ketiga paket agar tidak menumpuk pada satu orang.

| Penanggung jawab | Paket kerja | Estimasi beban | Status & batas tanggung jawab |
|---|---|---|---|
| **Rekan A — Customer + monitoring order Admin** | Buy, pencarian tenant/menu, keranjang, add-on, notes, checkout QRIS dummy, simulasi payment, cancel Pending, History, receipt/notifikasi Customer; ditambah halaman/API Admin untuk mencari order, melihat receipt dan riwayat status secara read-only | **8 SP** | Belum dikerjakan. Memiliki alur order Customer dari checkout sampai History serta endpoint read-only `/api/admin/orders`; tidak menangani transisi Tenant atau approval Admin. |
| **Rekan B — Tenant + dashboard/kategori Admin** | Dashboard Tenant, buka/tutup toko, CRUD menu/add-on, daftar/detail order, transisi status, queue ID, alasan pembatalan, financial summary Tenant; ditambah dashboard Admin dan CRUD kategori global | **8 SP** | **Selesai (UI, API, RBAC, dan verifikasi database).** Memiliki portal Tenant (`/tenant/orders`, `/tenant/menus`, `/tenant/finance`), transisi atomik `Ordered` → `Processed`/`Ready`/`Canceled`, pembuatan queue ID harian, serta halaman Admin Dashboard (`/admin/dashboard`) dan Kategori Global (`/admin/categories`) yang terintegrasi dengan `AdminAuditLog`. |
| **Rekan C — manajemen dan pelaporan Admin** | Approval/rejection aplikasi Tenant, pembuatan Tenant ID dan akun, alur aman penetapan password awal, manajemen Tenant/akun dan suspend/reactivate, financial summary Admin, audit log | **8 SP** | Belum dikerjakan. Semua endpoint wajib memeriksa `ADMIN`; keputusan aplikasi hanya sekali; gunakan struktur `AdminAuditLog` yang sudah berjalan pada modul kategori Admin. |

### Tugas Koordinator / Integrator

1. Adakan kickoff singkat untuk mengunci kontrak endpoint, response, error, pagination, dan pemilik tiap route sebelum semua mulai coding.
2. Siapkan environment uji, SMTP, akun Admin hasil provisioning, serta fixture Customer/Tenant; jangan membagikan kredensial lewat source code atau commit.
3. Jaga autentikasi bersama yang sudah ada, integrasi Display, dan aturan migrasi Prisma; jangan mengambil alih salah satu paket fitur rekan.
4. Review PR menggunakan checklist yang sama untuk ketiga rekan, bantu menyelesaikan konflik, lalu jalankan tes integrasi dan demo end-to-end.

## 7. Cara Kerja Tim yang Disarankan

1. Buat branch `fp` dari `main` dan kerjakan perubahan final project di sana (atau pada branch yang disepakati tim). Jika bekerja di branch pribadi, pindahkan commit terfokus ke branch integrasi sebelum membuat PR.
2. Sepakati pemilik route: Rekan A `/api/orders` dan `/api/admin/orders`; Rekan B `/api/tenant/*`, `/api/admin/dashboard`, dan `/api/admin/categories`; Rekan C `/api/admin/applications`, `/api/admin/tenants`, `/api/admin/accounts`, `/api/admin/financial-summary`, dan `/api/admin/audit`.
3. Buat satu commit untuk setiap perubahan yang utuh dan terfokus. Stage hanya file terkait, gunakan pesan yang menjelaskan perubahan, dan **jangan menambahkan `Co-authored-by: Copilot`**. Contoh:

   ```bash
   git add frontend/src/pages/AuthPage.tsx
   git commit -m "Menambahkan alur login Admin dengan verifikasi OTP"
   ```

Contoh commit fitur lain: `Menambahkan alur checkout QRIS simulasi`, `Mengelola transisi status dan ID antrean Tenant`, dan `Menampilkan ringkasan finansial Admin`.
4. Gunakan schema yang sudah ada. Perubahan schema harus berupa migration baru, direview, dan dijalankan hanya pada database uji sebelum database bersama. Kembangkan dengan fixture lokal; modul Tenant dapat diuji dengan fixture `TenantApplication` + `Tenant` sementara approval Rekan C belum selesai.
5. Seimbangkan paket dengan estimasi **8 SP per rekan**. Jika selisih estimasi lebih dari 1 SP, pindahkan subtask kecil sebelum coding. Integrasikan berurutan: approval Tenant dan menu → order Customer → status/queue Tenant → Display dan monitoring Admin → laporan/audit → tes end-to-end.
6. Setelah semua commit terfokus siap digabungkan, buka **Pull requests → New pull request** (jika menggunakan alur PR). Pilih **base: `main**` dan **compare: `fp**`. Gabungkan seluruh fitur dalam **satu PR**, bukan satu PR per commit.

Gunakan judul:

```text
[Final Project: Initial Commit] <Ringkasan Perubahan>
```

Contoh: `[Final Project: Initial Commit] Menambahkan alur pemesanan Customer dan dashboard Tenant`.

Isi deskripsi PR dengan template ini dan lampirkan screenshot/rekaman:

```markdown
## Ringkasan Perubahan
Jelaskan fitur atau perbaikan yang dibuat dalam PR ini.

## Bukti Pengujian
Tuliskan skenario pengujian, hasil yang diharapkan, dan hasil aktual.
Lampirkan screenshot atau rekaman singkat sebagai bukti.

| Skenario | Hasil yang Diharapkan | Hasil Aktual |
|---|---|---|
| <skenario uji> | <hasil yang diharapkan> | <hasil aktual> |
```

7. Periksa judul, deskripsi, seluruh commit, dan perubahan kode sebelum memilih **Create pull request**. Untuk meniru riwayat repository referensi, gunakan metode **Create a merge commit** setelah PR disetujui dan pemeriksaan lulus.

## 8. Risiko dan Keputusan Terbuka

* **Password awal Tenant:** spesifikasi menyebut pengajuan hanya mengirim nama dan e-mail, tetapi login Tenant memerlukan password. Rekomendasi: setelah approval, kirim tautan satu kali untuk membuat password; jangan mengirim password plaintext. Sepakati sebelum Rekan C menyelesaikan approval dan Rekan B menguji login.
* **SMTP:** pastikan kredensial layanan e-mail (`SMTP_USER`, `SMTP_PASSWORD`) diisi pada `.env` lokal/staging saat menguji Admin OTP dan e-mail nota, serta tidak pernah di-commit ke repository.
* **Database bersama:** jangan jalankan reset/seed destruktif pada Neon bersama setelah anggota lain mulai mengintegrasikan fitur. Pakai database uji atau data fixture yang disepakati.
* **Scope simulasi:** gateway pembayaran nyata dan refund tetap di luar MVP.