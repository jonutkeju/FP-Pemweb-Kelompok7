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
| Database dan model utama | Selesai | PostgreSQL/Prisma 7, model bisnis utama, OTP Admin, audit, serta token setup/reset password satu kali yang menyimpan hash dan expiry | Pertahankan migrasi bertahap; deployment memakai `npm run db:deploy`, jangan mengedit migrasi yang sudah diterapkan |
| Login Customer | Selesai — cakupan integrasi parsial | Form daftar/masuk; validasi e-mail; password hash; cookie JWT 60 menit; pesan error; checkout dan isolasi order tercakup tes integrasi | Tambahkan pengujian browser penuh untuk seluruh variasi register, logout, dan expiry sesi |
| Pengajuan dan login Tenant | Selesai — email perlu konfigurasi | Pengajuan, halaman review, keputusan sekali, Tenant ID/prefix unik, akun aktif, setup password lewat token hash satu kali, resend email, penolakan dengan alasan; login ID/e-mail/password tanpa OTP | Uji email delivery dengan SMTP staging dan jalankan full browser flow |
| Login Admin dan OTP | Selesai — email perlu konfigurasi | Opsi Admin hanya membuka UI; backend memeriksa role; OTP hash, expiry satu menit, sekali pakai, resend limit, dan provisioning aman | Pastikan kredensial SMTP produksi disediakan melalui secret manager environment deployment |
| TV Display | Selesai — cakupan integrasi | Halaman publik, polling 4 detik, tiga tiket unggulan per kolom dan grid tambahan, filter Ready lima menit tanpa mengubah status database | Uji browser penuh pada layar kantin dan timeout nyata |
| Customer — Buy dan menu | Selesai — cakupan integrasi | Katalog Tenant/menu dengan pagination, pencarian, add-on opsional, notes per item, satu Tenant per checkout, serta loading/empty/error state | Tambahkan pengujian browser penuh dan uji katalog berukuran besar |
| Customer — order dan pembayaran | Selesai — cakupan integrasi | `Pending`, QRIS simulasi lima menit lintas navigasi, cancel unpaid, dan payment idempotent menuju `Ordered`; tercakup tes API | Jalankan skenario QRIS lintas refresh di browser |
| Customer — History dan notifikasi | Selesai — cakupan integrasi | History/receipt, status popup, e-mail struk dan isolasi Customer tersedia | Verifikasi delivery email dan seluruh durasi popup pada browser |
| Tenant — menu dan add-on | Selesai | UI `/tenant/menus` & API `/api/tenant/menus`; CRUD menu, grup & opsi add-on, harga integer, toggle ketersediaan menu/opsi, relasi kategori global, isolasi data per Tenant, serta loading/empty/error state | Uji tampilan pilihan menu & add-on dari sisi katalog Customer setelah modul Buy selesai |
| Tenant — toko dan pesanan | Selesai | UI `/tenant/orders` & API `/api/tenant/store` + `/api/tenant/orders`; hanya menampilkan order non-`Pending`; receipt; transisi atomik, queue ID, status history, Ready, dan cancellation beralasan. Jadwal 07.00–19.00 berlaku pada mode normal; Admin dapat memaksa semua Tenant buka/tutup | Uji browser dan delivery email di staging |
| Tenant — ringkasan finansial | Selesai | UI `/tenant/finance` & API `/api/tenant/financial-summary`; filter tanggal (`Hari`, `Bulan`, `Tahun`), tabel rincian one-to-many per ID antrean (`ID`, `Pesanan`, `Jumlah`, `Harga`, `Harga Total`), serta perhitungan pemasukan sukses (mengecualikan `Pending` dan `Canceled`) | Uji konsistensi nominal dengan transaksi yang dibuat langsung dari checkout Customer |
| Admin — aplikasi Tenant | Selesai — SMTP perlu konfigurasi | Pencarian/status/pagination; approve/reject hanya sekali; akun dan ID; link password aman; alasan reject; resend email; audit transaksi | Verifikasi browser dan SMTP staging |
| Admin — dashboard & kategori global | Selesai | Metrik dashboard, polling, kontrol mode Jadwal Normal/Paksa Buka/Paksa Tutup global, CRUD kategori, proteksi kategori terpakai, dan audit atomik | Uji integrasi browser dan polling lintas skenario |
| Admin — tenant, akun, monitoring & laporan | Selesai — cakupan integrasi parsial | Edit Tenant ID/profil, suspend/reactivate, account search/filter, reset password aman, monitoring read-only, ringkasan finansial per tanggal dengan drilldown, audit log penuh dan filter | Lengkapi browser E2E untuk semua keputusan/status dan cek delivery SMTP |
| Integrasi dan rilis | Parsial — build tersedia, deployment belum dikonfigurasi | 12/12 tes API/integrasi lulus, termasuk override operasional kantin, SMTP lokal tertangkap (tanpa mengirim email eksternal), RBAC, paginasi, token satu kali, keputusan Tenant dan pengecualian transaksi canceled; build API/frontend dan checklist environment | Tentukan platform/hostname, provision SMTP dan secrets produksi, lalu jalankan smoke test di staging; belum ada deployment |

## 5. Aturan Produk dan Keamanan

- Status order yang digunakan: `Pending`, `Ordered`, `Processed`, `Ready`, `Canceled`.
- Setiap order hanya untuk satu Tenant. QRIS dan pembayaran hanya simulasi; jangan menyatakan refund berhasil.
- ID antrean dibuat hanya pada transisi `Ordered` → `Processed`, dengan format prefix Tenant dua huruf + nomor tiga digit, dan otomatis direset kembali ke `001` setelah jam tutup kantin (19:00 WIB).
- Perubahan status, nomor antrean, dan status history yang saling terkait memakai `prisma.$transaction`; backend menolak transisi ilegal/duplikat.
- Mode operasional global tersimpan di database: `SCHEDULED` (buka 07:00–19:00 WIB, mengikuti status masing-masing Tenant), `FORCE_OPEN` (memaksa seluruh Tenant aktif buka tanpa mengubah status tersimpan Tenant), atau `FORCE_CLOSED` (memaksa seluruh Tenant tutup). Hanya Admin yang dapat mengubah mode; setiap perubahan dicatat pada Audit Log. Reset antrean pukul 19:00 WIB tetap berlaku.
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