# Lunchmate

Lunchmate adalah sistem pemesanan kantin berbasis web dengan banyak Tenant. Customer memesan dari satu Tenant per pesanan, menggunakan simulasi QRIS, lalu memantau status dan nomor antrean. `FEATURES.md` adalah sumber kebutuhan fungsional; [PRD.md](./PRD.md) mencatat progres implementasi dan pembagian kerja.

## Anggota Kelompok

| Nama | NRP |
| :--- | :--- |
| Jonathan Steven Tjahjaputra | 5027251036 |
| Donnavie Aulia | 5027251093 |
| Rido Patra Yudhistira Edwin | 5027251120 |

## Peran dan Fitur

- **Customer (`USER`)**: mendaftar dengan nama, e-mail unik, dan password; mencari Tenant/menu; memilih add-on opsional; menambahkan catatan per item; checkout ke satu Tenant; membayar secara simulasi; membatalkan pesanan yang masih `Pending`; dan melihat riwayat serta nota.
- **Tenant (`TENANT`)**: mengajukan akun untuk ditinjau Admin. Setelah disetujui, Tenant masuk dengan Tenant ID, e-mail terdaftar, dan password. Tenant mengelola menu, add-on, ketersediaan, status stan, pesanan, dan ringkasan finansial.
- **TV Display**: layar publik tanpa login, bersifat read-only, menampilkan tiket `Processed` dan `Ready`, serta menyediakan kontrol kembali ke halaman login.
- **Admin (`ADMIN`)**: satu akun yang diprovisikan secara aman; meninjau aplikasi Tenant, mengelola akun dan kategori, memantau transaksi, melihat ringkasan finansial, meninjau audit log, serta mengatur mode operasional kantin. Pendaftaran Admin publik tidak tersedia.

Admin dapat memilih **Jadwal Normal** (kantin buka 07:00–19:00 WIB dan mengikuti status tiap Tenant), **Paksa Buka Semua** (semua Tenant aktif dapat menerima order tanpa terpengaruh jam maupun status toko), atau **Paksa Tutup Semua** (semua Tenant berhenti menerima order). Mode tersimpan di database, perubahan dicatat di Audit Log, dan status buka/tutup yang dipilih Tenant tetap tersimpan saat override aktif.

Pilihan Admin yang ditampilkan melalui interaksi tambahan pada halaman login hanya membuka UI. Interaksi tersebut bukan autentikasi/otorisasi; backend tetap memeriksa kredensial dan role `ADMIN`. Login Admin memerlukan OTP e-mail yang berlaku satu menit. Tenant tidak menggunakan OTP. Sesi harus diminta login kembali setelah lebih dari 60 menit.

## Alur Bisnis

### Alur Pemesanan Customer

Satu pesanan hanya boleh berisi menu dari satu Tenant. Add-on bersifat opsional, dan catatan disimpan untuk setiap item pesanan.

```mermaid
flowchart TD
    A["Customer mendaftar atau masuk"] --> B["Memilih satu Tenant yang buka"]
    B --> C["Memilih menu, jumlah, add-on opsional, dan catatan"]
    C --> D{"Keranjang berisi item?"}
    D -- "Tidak" --> C
    D -- "Ya" --> E["Checkout membuat pesanan Pending"]
    E --> F["Sesi QRIS simulasi berlaku lima menit"]
    F --> G{"Aksi Customer"}
    G -- "Simulasikan pembayaran berhasil" --> H["Status menjadi Ordered"]
    G -- "Batalkan pesanan" --> I["Status menjadi Canceled; tanpa nomor antrean"]
    G -- "Sesi kedaluwarsa" --> J["Pembayaran tidak dianggap berhasil"]
    H --> K["Pesanan berbayar tampil pada Tenant"]
    K --> L{"Aksi Tenant"}
    L -- "Proses pesanan" --> M["Status menjadi Processed"]
    M --> N["Sistem membuat nomor antrean"]
    N --> O["Kirim nota e-mail dan tampilkan tiket di Display Processed"]
    O --> P["Tenant menandai pesanan Ready"]
    P --> Q["Tampilkan di Display Ready dan beri notifikasi Customer"]
    L -- "Batalkan pesanan" --> R["Alasan wajib; kirim popup dan e-mail"]
    I --> S["Customer dapat melihat status dan nota di History"]
    Q --> S
    R --> S
```

1. Customer memilih Tenant yang sedang buka, lalu menyusun keranjang dari menu Tenant tersebut. Jumlah, pilihan add-on, dan notes per item ikut disimpan.
2. Checkout membuat order `Pending` dan membuka QRIS dummy selama lima menit. Sesi pembayaran tetap dapat dilanjutkan setelah Customer berpindah halaman. Customer dapat membatalkan order yang belum dibayar; sesi yang kedaluwarsa tidak boleh dianggap sebagai pembayaran sukses.
3. Aksi **Simulasikan Payment** yang berhasil mengubah `Pending` menjadi `Ordered`. Order berbayar baru terlihat oleh Tenant setelah status ini.
4. Tenant memproses order `Ordered` menjadi `Processed`. Tepat pada transisi ini, backend membuat ID antrean unik, mencatat perubahan status secara atomik, menampilkan tiket di Display Processed, dan mengirim nota ke e-mail Customer.
5. Tenant mengubah `Processed` menjadi `Ready`. Tiket muncul pada Display Ready dan Customer menerima notifikasi yang dapat ditutup atau hilang setelah lima detik.
6. Tenant dapat membatalkan order yang memenuhi syarat dengan mengisi alasan. Sistem menyampaikan alasan melalui popup dan e-mail. Refund tidak termasuk implementasi.
7. History Customer menampilkan semua order, waktu, Tenant, status, dan nota. Queue ID ditampilkan sebagai `-` sebelum order diproses atau jika Customer membatalkan order yang belum dibayar.

### Alur Pengajuan Tenant dan Login Admin

Calon Tenant mengirim nama Tenant dan e-mail untuk ditinjau Admin. Admin menyetujui atau menolak setiap pengajuan hanya satu kali. Persetujuan membuat Tenant ID unik yang terhubung dengan e-mail pendaftar dan mengirimkan hasilnya melalui e-mail; penolakan wajib menyertakan alasan. Tenant login memakai Tenant ID, e-mail terdaftar, dan password, tanpa OTP.

Admin masuk menggunakan akun tunggal yang diprovisikan secara aman, lalu memverifikasi OTP e-mail yang berlaku satu menit. Interaksi tambahan pada halaman login hanya menampilkan pilihan Admin; backend tetap wajib memverifikasi password, role `ADMIN`, dan OTP.

### Siklus Status Order

| Status awal | Aksi | Status berikutnya | Dampak |
|---|---|---|---|
| — | Customer checkout | `Pending` | Membuat order dan sesi QRIS simulasi; belum memiliki queue ID. |
| `Pending` | Pembayaran simulasi berhasil | `Ordered` | Order berbayar terlihat oleh Tenant; belum memiliki queue ID. |
| `Pending` | Customer membatalkan | `Canceled` | Order unpaid berakhir tanpa queue ID. |
| `Ordered` | Tenant memproses | `Processed` | Membuat queue ID dan menampilkan tiket pada Display Processed. |
| `Processed` | Tenant menyiapkan | `Ready` | Menampilkan tiket pada Display Ready dan memberi notifikasi Customer. |
| Status yang dapat dibatalkan | Tenant membatalkan dengan alasan | `Canceled` | Mengirim alasan melalui popup dan e-mail; tidak melakukan refund. |

`Canceled` adalah status terminal. Backend menolak transisi ilegal dan konfirmasi pembayaran duplikat. Pembayaran QRIS hanya simulasi, bukan integrasi payment gateway; jangan menganggap atau menyatakan refund telah terjadi.

## Aturan Tenant, Antrean, dan Display

- Pada mode normal, kantin hanya menerima pesanan pukul 07.00–19.00 WIB dan status buka/tutup tiap Tenant menentukan apakah Tenant tersebut menerima order. Admin dapat mengesampingkan jadwal dan status semua Tenant dengan mode Paksa Buka atau Paksa Tutup.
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

Alur utama Customer, Tenant, Display, dan Admin sudah tersedia. Cakupan pengujian API/integrasi masih parsial; verifikasi penuh melalui browser, SMTP staging, dan deployment produksi belum dilakukan. Status terperinci ada di [PRD.md](./PRD.md).

## Menjalankan Proyek secara Lokal

Buat file `.env` lokal secara manual; file ini tidak boleh di-commit. Isi konfigurasi berikut menggunakan nilai dari environment-mu sendiri:

- `DATABASE_URL`: URL PostgreSQL langsung untuk Prisma migration.
- `DATABASE_URL_POOLED`: URL PostgreSQL pooled untuk koneksi runtime.
- `JWT_SECRET`: secret acak minimal 32 karakter.
- `FRONTEND_URL`: origin frontend yang dipakai dalam tautan setup/reset password (lokal: `http://localhost:5173`; production wajib HTTPS).
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, dan `MAIL_FROM`: konfigurasi pengiriman OTP Admin dan e-mail aplikasi. Simpan nilai production di secret manager, bukan di repository.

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

Untuk mengganti password Admin yang sudah ada, jalankan perintah berikut dari root proyek menggunakan terminal interaktif dan konfigurasi database yang benar:

```bash
npm run admin:password-reset
```

Masukkan e-mail Admin, lalu password baru dua kali. Password tidak ditampilkan dan hanya hash bcrypt yang disimpan. Perintah ini hanya berjalan jika tepat satu akun Admin terdaftar, memvalidasi e-mail terhadap akun tersebut, dan membatalkan OTP Admin yang masih aktif. Sesi yang sudah login tetap berlaku sampai token sesi kedaluwarsa (maksimal 60 menit); logout lalu login kembali setelah reset.

### Build dan deployment

Build terverifikasi untuk API dan frontend:

```bash
npm run build
```

`npm run build` juga memerlukan `DATABASE_URL` tersedia sebagai secret saat Prisma Client dibuat (proses generate tidak membuka koneksi database). `npm start` menjalankan API hasil build pada `PORT` dan `HOST`; pada container, set `HOST=0.0.0.0` dan `NODE_ENV=production`. Frontend statis dihasilkan pada `frontend/dist`. Saat deploy, sajikan frontend dengan fallback SPA ke `index.html` dan reverse-proxy `/api` pada origin yang sama ke API (frontend memakai URL relatif `/api`). Set `FRONTEND_URL` ke origin HTTPS yang benar, sediakan `DATABASE_URL` langsung untuk migrasi dan `DATABASE_URL_POOLED` untuk runtime, lalu jalankan migrasi rilis sebelum aplikasi menerima trafik:

```bash
npm run db:deploy
npm start
```

Jangan menjalankan `db:migrate` terhadap database produksi; gunakan migrasi yang sudah direview melalui `db:deploy`. Deployment platform belum dipilih atau dilakukan. Sebelum rilis, konfigurasi SMTP dan secrets melalui platform, provision satu Admin dengan `npm run admin:provision`, lalu jalankan smoke test staging untuk login/OTP, approval Tenant, setup/reset password, alur pembayaran simulasi, dan Display.

Tes API/integrasi memerlukan database PostgreSQL yang skemanya sudah dimigrasikan serta `JWT_SECRET` valid. Email approval/reset diuji menggunakan SMTP stub lokal dan tidak dikirim ke alamat eksternal. Tes membuat fixture unik dan menghapusnya setelah selesai:

```bash
npm test
```

Pemeriksaan proyek:

```bash
# Dari root
npm run typecheck
npm run build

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
    User ||--o{ PasswordActionToken : "setup/reset password sekali pakai"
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

    PasswordActionToken {
        text id PK
        int userId FK
        PasswordActionPurpose purpose "INITIAL_SETUP, PASSWORD_RESET"
        text tokenHash UK
        timestamp expiresAt
        timestamp usedAt "nullable"
        timestamp invalidatedAt "nullable"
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
