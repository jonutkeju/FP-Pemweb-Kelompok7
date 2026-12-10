# Lunchmate — Product Requirements Document

**Status:** MVP dalam pengembangan

**Tanggal pembaruan:** 11 Desember 2026

**Sumber kebutuhan:** [`FEATURES.md`](./FEATURES.md)
**Status implementasi:** diperiksa dari kode di repository pada tanggal di atas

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

`Selesai` berarti implementasi kode untuk lingkup tersebut sudah ada; bukan berarti seluruh alur sistem telah diuji end-to-end.

| Area/Fitur | Status | Yang sudah tersedia | Sisa pekerjaan / kriteria selesai |
|---|---|---|---|
| Database dan model utama | Selesai | PostgreSQL/Prisma, migrasi awal, relasi pengguna, tenant, menu, add-on, kategori, order, OTP, dan audit | Pertahankan migrasi bertahap jika ada perubahan; jangan mengedit migrasi yang sudah diterapkan |
| Login Customer | Selesai — e2e pending | Form daftar/masuk; validasi e-mail; password di-hash; sesi cookie JWT 60 menit; pesan error sesuai spesifikasi | Uji daftar, login, logout, duplikasi e-mail, dan kedaluwarsa sesi terhadap database uji |
| Pengajuan dan login Tenant | Parsial | Form pengajuan nama/e-mail; penyimpanan aplikasi; form login Tenant ID/e-mail/password; backend mencocokkan ID dan e-mail; tanpa OTP | Admin approval belum membuat akun Tenant/ID; tentukan cara Tenant menetapkan password awal; uji login Tenant yang disetujui dan akun tersuspensi |
| Login Admin dan OTP | Parsial | Opsi Admin tersembunyi sesuai rangkaian klik; backend tetap memeriksa role; OTP hash, kedaluwarsa 1 menit, sekali pakai, batas resend; perintah provisioning satu Admin tersedia | SMTP belum dikonfigurasi dan akun Admin belum diprovisikan di environment tim; uji kirim, verifikasi, OTP salah/kedaluwarsa, resend, dan pembatasan akses |
| TV Display | Parsial | Halaman publik, tombol kembali ke login, polling 4 detik, tiga tiket Processed terbaru, tiga Ready terbaru dalam jendela 5 menit | Uji integrasi dengan transisi Tenant, urutan tiket dan batas waktu tanpa mengubah status order |
| Customer — Buy dan menu | Belum dikerjakan | Belum ada halaman katalog/keranjang | Pencarian tenant, menu, add-on opsional, catatan per item, kuantitas, satu tenant per checkout, loading/empty/error |
| Customer — order dan pembayaran | Belum dikerjakan | Belum ada endpoint order Customer | Buat `Pending`, QRIS dummy 5 menit yang bertahan setelah navigasi, pembatalan unpaid, simulasi payment idempotent menuju `Ordered` |
| Customer — History dan notifikasi | Belum dikerjakan | Belum ada halaman History/receipt | Riwayat dan nota lengkap; notifikasi status; e-mail nota setelah Processed; popup sesuai durasi spesifikasi |
| Tenant — menu dan add-on | Belum dikerjakan | Model database tersedia | CRUD menu, grup/opsi add-on, harga integer, ketersediaan, isolasi data per Tenant |
| Tenant — toko dan pesanan | Belum dikerjakan | Model status order dan counter antrean tersedia | Buka/tutup dengan batas jam; hanya tampilkan `Ordered`; transisi legal; alasan pembatalan; antrean atomik saat Processed; audit/status history |
| Tenant — ringkasan finansial | Belum dikerjakan | Belum ada UI/API laporan | Filter tanggal, rincian item/kuantitas/harga, total per order |
| Admin — aplikasi Tenant | Belum dikerjakan | Model `TenantApplication` dan autentikasi Admin tersedia | Dashboard aplikasi, approve/reject sekali saja, pembuatan akun/ID, e-mail hasil, alasan penolakan |
| Admin — pengelolaan dan laporan | Belum dikerjakan | Model kategori dan audit tersedia | Manajemen akun/Tenant, suspend/reactivate, kategori, monitoring order read-only, laporan pendapatan, audit log |
| Integrasi dan rilis | Belum dikerjakan | Frontend build, lint, dan backend type-check berhasil | Tes alur end-to-end, validasi akses role, konfigurasi staging/deployment, dan uji lintas perangkat |

## 5. Aturan Produk dan Keamanan

- Status order yang digunakan: `Pending`, `Ordered`, `Processed`, `Ready`, `Canceled`.
- Setiap order hanya untuk satu Tenant. QRIS dan pembayaran hanya simulasi; jangan menyatakan refund berhasil.
- ID antrean dibuat hanya pada transisi `Ordered` → `Processed`, dengan format prefix Tenant dua huruf + nomor tiga digit.
- Perubahan status, nomor antrean, dan status history yang saling terkait harus memakai `prisma.$transaction`; backend menolak transisi ilegal/duplikat.
- Admin hanya satu akun yang diprovisikan secara aman. Rangkaian klik Admin hanya mengungkap UI, bukan autentikasi atau otorisasi.
- OTP hanya untuk Admin; password disimpan sebagai hash; sesi memakai cookie HttpOnly dengan batas 60 menit.
- Tenant tidak menggunakan OTP. E-mail dan Tenant ID harus cocok pada akun Tenant aktif.
- Endpoint Admin wajib memeriksa role di backend. Menyembunyikan tombol di frontend bukan kontrol akses.
- Endpoint daftar utama mendukung pencarian, filter, pengurutan, dan pagination sesuai kebutuhan fitur.
- Setiap tampilan data memiliki loading, empty, dan error state.

## 6. Pembagian Pekerjaan untuk Tiga Rekan

Pembagian berikut menargetkan beban yang setara: **sekitar 8 effort point per rekan**. Estimasi ini mengasumsikan setiap paket mencakup UI, API, validasi/RBAC, dan tes; evaluasi ulang setelah kontrak API disepakati. Fitur Admin sengaja dibagi ke ketiga paket agar tidak menumpuk pada satu orang.

| Penanggung jawab | Paket kerja | Estimasi beban | Batas tanggung jawab dan hasil |
|---|---|---|---|
| **Rekan A — Customer + monitoring order Admin** | Buy, pencarian tenant/menu, keranjang, add-on, notes, checkout QRIS dummy, simulasi payment, cancel Pending, History, receipt/notifikasi Customer; ditambah halaman/API Admin untuk mencari order, melihat receipt dan riwayat status secara read-only | **8 SP** | Memiliki alur order Customer dari checkout sampai History serta endpoint read-only `/api/admin/orders`; tidak menangani transisi Tenant atau approval Admin. Serahkan UI/API dan tes order kosong, pembayaran duplikat, cancel, isolasi Customer, serta monitoring yang tidak mengubah order. |
| **Rekan B — Tenant + dashboard/kategori Admin** | Dashboard Tenant, buka/tutup toko, CRUD menu/add-on, daftar/detail order, transisi status, queue ID, alasan pembatalan, financial summary Tenant; ditambah dashboard Admin dan CRUD kategori global | **8 SP** | Memiliki transisi `Ordered` → `Processed`/`Ready`/`Canceled` dan queue ID. Serahkan UI/API Tenant, dashboard/kategori Admin, transaksi atomik status/queue/history, serta tes RBAC, isolasi Tenant, kategori terpakai, dan transisi legal/ilegal. |
| **Rekan C — manajemen dan pelaporan Admin** | Approval/rejection aplikasi Tenant, pembuatan Tenant ID dan akun, alur aman penetapan password awal, manajemen Tenant/akun dan suspend/reactivate, financial summary Admin, audit log | **8 SP** | Semua endpoint wajib memeriksa `ADMIN`; keputusan aplikasi hanya sekali; sediakan helper audit yang dapat dipakai Rekan B. Serahkan UI/API aplikasi dan manajemen akun, finansial, audit, serta tes approval ganda, uniqueness Tenant ID/e-mail, penangguhan, dan audit. |

### Tugas Koordinator / Integrator

1. Adakan kickoff singkat untuk mengunci kontrak endpoint, response, error, pagination, dan pemilik tiap route sebelum semua mulai coding.
2. Siapkan environment uji, SMTP, akun Admin hasil provisioning, serta fixture Customer/Tenant; jangan membagikan kredensial lewat source code atau commit.
3. Jaga autentikasi bersama yang sudah ada, integrasi Display, dan aturan migrasi Prisma; jangan mengambil alih salah satu paket fitur rekan.
4. Review PR menggunakan checklist yang sama untuk ketiga rekan, bantu menyelesaikan konflik, lalu jalankan tes integrasi dan demo end-to-end.

## 7. Cara Kerja Tim yang Disarankan

1. Buat branch `fp` dari `main` dan kerjakan perubahan final project di sana; jangan commit langsung ke `main`. Jika bekerja di branch pribadi, pindahkan commit terfokus ke `fp` sebelum membuat PR.
2. Sepakati pemilik route: Rekan A `/api/orders` dan `/api/admin/orders`; Rekan B `/api/tenant/*`, `/api/admin/dashboard`, dan `/api/admin/categories`; Rekan C `/api/admin/applications`, `/api/admin/tenants`, `/api/admin/accounts`, `/api/admin/financial-summary`, dan `/api/admin/audit`.
3. Buat satu commit untuk setiap perubahan yang utuh dan terfokus. Stage hanya file terkait, gunakan pesan yang menjelaskan perubahan, dan **jangan menambahkan `Co-authored-by: Copilot`**. Contoh:

   ```bash
   git add frontend/src/pages/AuthPage.tsx
   git commit -m "Menambahkan alur login Admin dengan verifikasi OTP"
   ```

   Contoh commit fitur lain: `Menambahkan alur checkout QRIS simulasi`, `Mengelola transisi status dan ID antrean Tenant`, dan `Menampilkan ringkasan finansial Admin`.
4. Gunakan schema yang sudah ada. Perubahan schema harus berupa migration baru, direview, dan dijalankan hanya pada database uji sebelum database bersama. Kembangkan dengan fixture lokal; Rekan B dapat memakai Tenant dummy sementara approval Rekan C belum selesai.
5. Seimbangkan paket dengan estimasi **8 SP per rekan**. Jika selisih estimasi lebih dari 1 SP, pindahkan subtask kecil sebelum coding. Integrasikan berurutan: approval Tenant dan menu → order Customer → status/queue Tenant → Display dan monitoring Admin → laporan/audit → tes end-to-end.
6. Setelah semua commit terfokus berada di `fp`, buka **Pull requests → New pull request**. Pilih **base: `main`** dan **compare: `fp`**. Gabungkan seluruh fitur dalam **satu PR**, bukan satu PR per commit.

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

- **Password awal Tenant:** spesifikasi menyebut pengajuan hanya mengirim nama dan e-mail, tetapi login Tenant memerlukan password. Rekomendasi: setelah approval, kirim tautan satu kali untuk membuat password; jangan mengirim password plaintext. Sepakati sebelum Rekan C menyelesaikan approval dan Rekan B menguji login.
- **SMTP:** perlu kredensial layanan e-mail pada environment lokal/staging sebelum Admin OTP dan e-mail nota dapat diuji.
- **Database bersama:** jangan jalankan reset/seed destruktif pada Neon bersama. Pakai database uji atau data fixture yang disepakati.
- **Scope simulasi:** gateway pembayaran nyata dan refund tetap di luar MVP.
