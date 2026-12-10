# Lunchmate

Lunchmate adalah sistem pemesanan kantin berbasis web dengan banyak Tenant. Customer memesan dari satu Tenant per pesanan, menggunakan simulasi QRIS, lalu memantau status dan nomor antrean. `FEATURES.md` adalah sumber kebutuhan fungsional; [PRD.md](./PRD.md) mencatat progres implementasi dan pembagian kerja.

## Anggota Kelompok

| Nama | NRP |
| :--- | :--- |
| Jonathan Steven Tjahjaputra | 5027251036 |
| Donnavie Aulia | 5027251093 |
| Rido Patra Yudhistira Edwin | 5027251120 |
| Bayu Kurniawan | 5027241055 |

## Peran dan Fitur

- **Customer (`USER`)**: mendaftar dengan nama, e-mail unik, dan password; mencari Tenant/menu; memilih add-on opsional; menambahkan catatan per item; checkout ke satu Tenant; membayar secara simulasi; membatalkan pesanan yang masih `Pending`; dan melihat riwayat serta nota.
- **Tenant (`TENANT`)**: mengajukan akun untuk ditinjau Admin. Setelah disetujui, Tenant masuk dengan Tenant ID, e-mail terdaftar, dan password. Tenant mengelola menu, add-on, ketersediaan, status stan, pesanan, dan ringkasan finansial.
- **TV Display**: layar publik tanpa login, bersifat read-only, menampilkan tiket `Processed` dan `Ready`, serta menyediakan kontrol kembali ke halaman login.
- **Admin (`ADMIN`)**: satu akun yang diprovisikan secara aman; meninjau aplikasi Tenant, mengelola akun dan kategori, memantau transaksi, melihat ringkasan finansial, dan meninjau audit log. Pendaftaran Admin publik tidak tersedia.

Pilihan Admin yang ditampilkan melalui interaksi tambahan pada halaman login hanya membuka UI. Interaksi tersebut bukan autentikasi/otorisasi; backend tetap memeriksa kredensial dan role `ADMIN`. Login Admin memerlukan OTP e-mail yang berlaku satu menit. Tenant tidak menggunakan OTP. Sesi harus diminta login kembali setelah lebih dari 60 menit.

## Alur Pesanan dan Status

Satu checkout hanya memuat pesanan untuk satu Tenant. Status pesanan mengikuti urutan dan aturan berikut:

| Status/Aksi | Hasil |
|---|---|
| Checkout | Membuat pesanan `Pending` dan membuka sesi QRIS simulasi selama lima menit. Sesi tetap dapat dilanjutkan setelah Customer berpindah halaman. |
| Pembayaran simulasi berhasil | Mengubah `Pending` menjadi `Ordered`. Nomor antrean belum dibuat pada tahap ini. |
| Customer membatalkan pembayaran | Mengubah pesanan `Pending` menjadi `Canceled`; pesanan terminal dan tidak memperoleh nomor antrean. |
| Tenant memproses pesanan | Mengubah `Ordered` menjadi `Processed`, membuat nomor antrean, menampilkannya di Display, dan mengirim nota melalui e-mail. |
| Tenant menyiapkan pesanan | Mengubah `Processed` menjadi `Ready`, menampilkannya pada kolom Ready, dan memberi notifikasi kepada Customer. |
| Tenant membatalkan pesanan | Wajib menyertakan alasan; alasan dikirim kepada Customer melalui popup dan e-mail. Refund belum diimplementasikan. |

Backend menolak transisi ilegal atau duplikat. Pembayaran QRIS hanya simulasi, bukan integrasi payment gateway. Jangan menganggap atau menyatakan refund telah terjadi.

## Aturan Tenant, Antrean, dan Display

- Tenant ditutup secara default pada pukul 19.00–07.00 dan tidak dapat dibuka selama jam tersebut.
- Prefix antrean Tenant harus unik dan terdiri dari tepat dua huruf kapital (`/^[A-Z]{2}$/`). Nomor antrean berformat `GC001` dan dibuat **hanya** ketika status berubah dari `Ordered` menjadi `Processed`.
- Urutan antrean direset ke `001` pada pukul 19.00 setiap hari.
- Display menampilkan hingga tiga tiket `Processed` terbaru dan tiga tiket yang paling baru berubah menjadi `Ready`, lalu memperbarui data setiap 3–5 detik.
- Tiket pada Display memiliki batas tampil lima menit sesuai `FEATURES.md`. Habisnya waktu tampil tidak mengubah status pesanan yang tersimpan.
- Customer dapat melihat status, waktu pemesanan, Tenant, dan nota pada riwayat. Nomor antrean ditampilkan sebagai `-` sebelum pesanan diproses atau jika Customer membatalkan pesanan yang belum dibayar.

## Arsitektur

- **Frontend:** React, TypeScript, Vite, React Router, Tailwind CSS, dan Fetch API. View yang mengambil data menangani loading, empty, dan error/API validation state.
- **Backend:** Node.js, TypeScript, dan Express 4 dengan pemisahan routes, controllers, dan middleware; validasi input; logging request; serta kontrol akses berbasis role di backend.
- **Database:** PostgreSQL dengan Prisma 7. Migrasi menggunakan `DATABASE_URL` langsung; koneksi runtime menggunakan `DATABASE_URL_POOLED`.
- **Transaksi:** perubahan status pesanan dan audit ditulis secara atomik. Penetapan nomor antrean dan transisi ke `Processed` dilakukan dalam transaksi agar nomor tidak terduplikasi.
- **API daftar:** endpoint utama dirancang mendukung pencarian, filter, pengurutan, dan pagination.

## Status Implementasi

README ini merangkum rancangan produk, bukan klaim bahwa seluruh fitur sudah selesai. Saat ini fondasi database, autentikasi Customer, sebagian alur Tenant/Admin, dan TV Display telah tersedia. Fitur pemesanan Customer, dashboard/menu Tenant, serta sebagian besar manajemen dan pelaporan Admin masih dalam pengerjaan. Rincian terkini ada di [PRD.md](./PRD.md).

## Menjalankan Proyek secara Lokal

Buat file `.env` lokal secara manual; file ini tidak boleh di-commit. Isi konfigurasi berikut menggunakan nilai dari environment-mu sendiri:

- `DATABASE_URL`: URL PostgreSQL langsung untuk Prisma migration.
- `DATABASE_URL_POOLED`: URL PostgreSQL pooled untuk koneksi runtime.
- `JWT_SECRET`: secret acak minimal 32 karakter.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, dan `MAIL_FROM`: konfigurasi pengiriman OTP Admin dan e-mail aplikasi.

Install dependency dari root proyek dan frontend, lalu siapkan database:

```bash
npm install
cd frontend
npm install
cd ..
npm run db:generate
npm run db:migrate
```

Jalankan API dan frontend di terminal terpisah:

```bash
# Terminal 1, dari root proyek
npm run api:dev

# Terminal 2, dari root proyek
cd frontend
npm run dev
```

Vite meneruskan request `/api` ke API lokal pada port `3001`. Untuk memprovisikan satu akun Admin secara aman, konfigurasi database dan SMTP terlebih dahulu, lalu jalankan sekali dari root:

```bash
npm run admin:provision
```

Password Admin dimasukkan secara interaktif dan tidak ditampilkan. Tidak ada kredensial Admin bawaan di source code. OTP Admin tidak dapat diuji end-to-end sampai layanan SMTP dan akun Admin environment tersebut siap.

Pemeriksaan proyek:

```bash
# Dari root
npm run typecheck

# Dari frontend
npm run build
npm run lint
```

## Struktur Proyek

- `frontend/` — aplikasi React dan proxy development API.
- `src/` — Express API, autentikasi, layanan e-mail/OTP, dan TV Display.
- `prisma/` — schema PostgreSQL dan migration Prisma.
- `FEATURES.md` — sumber kebutuhan dan rancangan fungsional.
- `PRD.md` — status progres, kriteria penyelesaian, dan pembagian kerja.

## Di Luar Cakupan

QRIS adalah simulasi; payment gateway sungguhan dan refund tidak termasuk implementasi saat ini. Status Display yang kedaluwarsa juga tidak boleh mengubah status order di database.

## Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o| Tenant : "akun tenant"
    User ||--o{ Order : "pesanan customer"
    User o|--o{ TenantApplication : "meninjau"
    TenantApplication ||--o| Tenant : "aplikasi yang disetujui"
    Tenant ||--o| TenantQueueCounter : "counter antrean"
    Tenant ||--o{ Menu : "memiliki"
    Tenant ||--o{ Order : "menerima"
    Menu ||--o{ AddOnGroup : "memiliki grup add-on"
    AddOnGroup ||--o{ AddOnOption : "memiliki opsi"
    Menu ||--o{ MenuCategory : "relasi kategori"
    Category ||--o{ MenuCategory : "relasi menu"
    Order ||--o{ OrderItem : "berisi"
    Menu o|--o{ OrderItem : "menu asal"
    OrderItem ||--o{ OrderItemAddon : "pilihan add-on"
    Order ||--o{ OrderStatusHistory : "riwayat status"
    User o|--o{ OrderStatusHistory : "aktor perubahan"
    User ||--o{ AdminOtp : "challenge OTP admin"
    User ||--o{ AdminAuditLog : "aksi admin"

    User {
        int id PK
        text name
        text email UK
        text passwordHash
        UserRole role "USER, TENANT, ADMIN"
        AccountStatus status "ACTIVE, SUSPENDED"
        timestamp createdAt
        timestamp updatedAt
    }

    TenantApplication {
        int id PK
        text applicantName
        text email
        ApplicationStatus status "PENDING, APPROVED, REJECTED"
        timestamp submittedAt
        timestamp reviewedAt "nullable"
        text rejectionReason "nullable"
        int reviewedById FK "nullable"
    }

    Tenant {
        int id PK
        text tenantId UK
        char prefix UK "2 huruf"
        text name
        text description "nullable"
        boolean isOpen
        int userId FK "unique"
        int applicationId FK "unique"
        timestamp createdAt
        timestamp updatedAt
    }

    TenantQueueCounter {
        int tenantId PK
        int sequence
        date serviceDate
        timestamp lastResetAt "nullable"
        timestamp updatedAt
    }

    Menu {
        int id PK
        int tenantId FK
        text name
        text description "nullable"
        int price
        boolean isAvailable
        timestamp createdAt
        timestamp updatedAt
    }

    AddOnGroup {
        int id PK
        int menuId FK
        text category
        boolean isAvailable
        timestamp createdAt
        timestamp updatedAt
    }

    AddOnOption {
        int id PK
        int groupId FK
        text name "unique with groupId"
        int extraPrice
        boolean isAvailable
    }

    Category {
        int id PK
        text name UK
        timestamp createdAt
        timestamp updatedAt
    }

    MenuCategory {
        int menuId PK
        int categoryId PK
    }

    Order {
        text id PK
        int customerId FK
        int tenantId FK "part of composite unique with queueDate and queueNumber"
        OrderStatus status "Pending, Ordered, Processed, Ready, Canceled"
        int totalPrice
        int queueNumber "nullable; part of composite unique"
        date queueDate "nullable; part of composite unique"
        timestamp qrExpiresAt "nullable"
        timestamp paidAt "nullable"
        timestamp processedAt "nullable"
        timestamp readyAt "nullable"
        timestamp canceledAt "nullable"
        text cancellationReason "nullable"
        timestamp createdAt
        timestamp updatedAt
    }

    OrderItem {
        int id PK
        text orderId FK
        int menuId FK "nullable"
        text menuName
        int quantity
        int unitPrice
        text notes "nullable"
    }

    OrderItemAddon {
        int id PK
        int orderItemId FK
        text groupName
        text optionName
        int extraPrice
    }

    OrderStatusHistory {
        int id PK
        text orderId FK
        OrderStatus fromStatus "nullable"
        OrderStatus toStatus
        int actorId FK "nullable"
        text reason "nullable"
        timestamp occurredAt
    }

    AdminOtp {
        text id PK
        int adminId FK
        text codeHash
        timestamp expiresAt
        timestamp usedAt "nullable"
        timestamp invalidatedAt "nullable"
        int attempts
        timestamp createdAt
    }

    AdminAuditLog {
        int id PK
        int adminId FK
        text action
        text objectType
        text objectId
        jsonb details "nullable"
        timestamp createdAt
    }
```