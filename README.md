# Kelompok 7 - Lunchmate

## Anggota Kelompok

| Nama | NRP |
| :--- | :--- |
| Jonathan Steven Tjahjaputra | 5027251036 |
| Donnavie Aulia | 5027251093 |
| Rido Patra Yudhistira Edwin | 5027251120 |
| Bayu Kurniawan | 5027241055 |

## Menjalankan Login dan API

1. Buat file `.env` lokal (jangan commit) dengan `DATABASE_URL` untuk migrasi, `DATABASE_URL_POOLED` untuk runtime, `JWT_SECRET` acak minimal 32 karakter, serta `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, dan `MAIL_FROM` untuk OTP Admin.
2. Jalankan API dari root proyek dengan `npm run api:dev`.
3. Di terminal lain, jalankan frontend dengan `cd frontend` lalu `npm run dev`.
4. Buat satu akun Admin secara interaktif dengan `npm run admin:provision`. Password dimasukkan tanpa ditampilkan dan perintah akan menolak jika akun Admin sudah ada.

SMTP wajib aktif agar login Admin dapat mengirim OTP. Customer dan Tenant tidak memakai OTP; Tenant tetap harus memiliki akun hasil persetujuan Admin.

## Alur Bisnis
# SPESIFIKASI SISTEM & ALUR BISNIS: Lunchmate

### 1. Gambaran Umum & Ilustrasi Alur
**Lunchmate** adalah aplikasi web layanan pemesanan kantin terintegrasi berbasis multi-tenant untuk mengatasi antrean fisik dan miskomunikasi pesanan antara pembeli dan penjual.

**Ilustrasi Alur:**
Pembeli (*User*) masuk ke aplikasi, memilih stan makanan (*Tenant*), memilih menu beserta catatan khusus (*notes*), lalu melakukan *checkout*. Sistem menampilkan struk digital dan kode QRIS (simulasi) dengan status awal **`MENUNGGU_PEMBAYARAN`**.
* Jika pembayaran gagal (**"Gagal Dibayar"**), pesanan berpindah ke status **`DIBATALKAN`** dan alur berhenti tanpa mengubah stok menu.
* Jika pembayaran berhasil (**"Sukses Dibayar"**), sistem secara atomik mengurangi stok menu, menerbitkan nomor antrian unik sesuai *prefix* tenant (contoh: `CI001`), dan meneruskan pesanan ke layar Penjual (*Tenant*) serta kolom **Sedang Diproses** di **TV Display**.
* Setelah makanan selesai dimasak, Penjual mengubah status menjadi **`SIAP_DIAMBIL`** sehingga nomor tiket berpindah ke kolom **Siap Diambil** di TV Display hingga pesanan diserahkan kepada pembeli (**`SELESAI`**).

---

### 2. Hak Akses Pengguna (Role Access Control)
Sistem mewajibkan autentikasi berbasis JWT (*email* & *password*, di mana satu email hanya dapat digunakan untuk satu akun) dengan pembagian 4 peran (*role*):

* **Login sebagai `USER` (Pembeli):**
  * `/kantin` — Halaman daftar tenant & eksplorasi menu.
  * `/tenant/:id` — Halaman detail menu tenant & tambah ke keranjang.
  * `/checkout` & `/orders/:id` — Halaman pembayaran QRIS simulasi, struk digital, dan riwayat pesanan pribadi.
* **Login sebagai `TENANT` (Penjual):**
  * `/tenant/dashboard` — Panel tiket pesanan masuk & kelola status masakan.
  * `/tenant/menus` — Operasi CRUD menu milik tenant sendiri.
* **Login sebagai `TV_DISPLAY` (Layar Monitor Kantin):**
  * `/tv-display` — Layar pantauan antrian *real-time* (*Sedang Diproses* vs *Siap Diambil*).
* **Login sebagai `ADMIN` (Pengelola Sistem):**
  * `/admin/dashboard` — Dashboard monitoring global & audit log transaksi.
  * `/admin/tenants` — Manajemen akun tenant, akun TV Display, dan pengaturan *prefix* 2 huruf unik.
  * `/admin/categories` — Operasi CRUD kategori/tag makanan global.

---

### 3. Ketentuan Teknis & Arsitektur
* **Frontend:** React (React Router, `useState`, `useEffect`, Fetch API) dengan Tailwind CSS. Wajib menangani state *loading*, *empty state*, dan pesan error validasi dari API.
* **Backend:** Node.js & ExpressJS dengan operasi CRUD lengkap, mendukung pencarian (*search*), filter, pengurutan (*sorting*), dan *pagination* pada endpoint utama.
* **Database:** PostgreSQL dengan Prisma ORM. Wajib menerapkan `prisma.$transaction` untuk aksi perubahan data majemuk (pembayaran sukses $\rightarrow$ potong stok + terbitkan nomor antrian + catat log audit).

---

### 4. Spesifikasi Fitur & Halaman

#### a. Halaman Autentikasi (`/login` & `/register`)
* **Registrasi Publik (`/register`):** Pendaftaran mandiri menggunakan nama, email (unik), dan password. Akun yang mendaftar melalui form ini otomatis diberikan *role* **`USER`**. Akun `TENANT` dan `TV_DISPLAY` hanya dapat dibuat secara manual oleh `ADMIN`.
* **Form Login (`/login`):** Input email dan password dengan indikator *loading state* saat verifikasi kredensial berlangsung.
* **Auto Redirect & Auth Guard:** Jika kredensial valid, simpan token sesi dan arahkan otomatis ke halaman utama sesuai *role* masing-masing. Pengguna yang belum login akan di-*redirect* paksa ke `/login` saat mencoba mengakses rute terproteksi.

#### b. Halaman Pembeli (`/kantin`, `/tenant/:id`, `/orders/:id`)
* **Eksplorasi & Filter Menu:** Menampilkan daftar tenant yang sedang buka (`is_open = true`) beserta daftar menu. Mendukung pencarian nama makanan, filter kategori (opsi diambil dari endpoint backend), dan pengurutan harga.
* **Keranjang & Catatan Pesanan:** Pembeli dapat menambah/mengurangi kuantitas item, menghapus item, serta mengisi kolom `notes` per item (misal: *"tidak pedas"*, *"es sedikit"*). Apabila keranjang berisi item dari beberapa tenant berbeda, sistem memecahnya menjadi pesanan terpisah per tenant saat *checkout*.
* **Pembayaran QRIS Simulasi & Struk:**
  * Saat *checkout*, pesanan dibuat dengan status **`MENUNGGU_PEMBAYARAN`** dan sistem menampilkan rincian struk beserta gambar QR dummy.
  * Tersedia dua tombol simulasi: **"Sukses Dibayar"** dan **"Gagal Dibayar"**.
  * **Aturan Transaksi:** Klik **"Sukses Dibayar"** memicu `prisma.$transaction` yang mengecek kecukupan stok, mengurangi stok menu, menghasilkan nomor tiket (`[PREFIX][3-DIGIT]`, misal `CI001`), mengubah status ke **`DIPROSES`**, dan mencatat ke `OrderLogs`. Jika stok tidak mencukupi, seluruh transaksi dibatalkan (*rollback*).

#### c. Halaman Panel Penjual / Tenant (`/tenant/dashboard`)
* **Auth & Role Guard:** Hanya dapat diakses oleh akun ber-role `TENANT` dan hanya menampilkan tiket pesanan milik tenant yang bersangkutan.
* **Manajemen Tiket Pesanan:**
  * Menampilkan daftar tiket aktif berstatus **`DIPROSES`** lengkap dengan nomor antrian (`CI001`), rincian item, kuantitas, dan `notes` dari pembeli.
  * **Tombol "Siap Diambil":** Mengubah status tiket dari **`DIPROSES`** menjadi **`SIAP_DIAMBIL`** dan memindahkannya ke daftar siap serah.
  * **Tombol "Selesai":** Menutup tiket berstatus **`SIAP_DIAMBIL`** menjadi **`SELESAI`** saat makanan telah diambil pembeli.
  * **Backend Guard:** Mencegah perpindahan status mundur atau memproses ulang tiket yang sudah berstatus `SELESAI` maupun `DIBATALKAN`.
* **Manajemen Menu (CRUD):** Tenant dapat menambah menu baru, mengubah harga/stok, mengaktifkan/menonaktifkan ketersediaan menu, dan memilih kategori (relasi *many-to-many*).

#### d. Halaman TV Display (`/tv-display`)
* **Tampilan Split-Screen Real-time:** Layar monitor kantin yang terbagi menjadi dua panel besar:
  1. **Panel Kiri — Sedang Diproses (`DIPROSES`):** Menampilkan seluruh nomor antrian dari semua tenant yang sedang dimasak, diurutkan berdasarkan waktu masuk tiket (FIFO).
  2. **Panel Kanan — Siap Diambil (`SIAP_DIAMBIL`):** Menampilkan nomor antrian yang sudah matang dan siap diambil di loket tenant masing-masing.
* **Auto-Polling & Fullscreen:** Memperbarui data secara otomatis setiap 3–5 detik menggunakan `setInterval` di `useEffect` tanpa *reload* halaman, dilengkapi tombol **Layar Penuh** (JavaScript Fullscreen API).

#### e. Halaman Dashboard Admin (`/admin/dashboard`)
* **Dashboard Monitoring Global:** Menampilkan ringkasan metrik seluruh kantin (total transaksi, omzet harian, rekap status pesanan) yang diperbarui secara otomatis.
* **Manajemen Akun & Master Tenant:**
  * Form pembuatan akun baru untuk `TENANT` dan `TV_DISPLAY`.
  * Pengaturan profil Tenant termasuk penetapan **2 Karakter Prefix Unik Non-Angka** (validasi Regex `/^[A-Z]{2}$/` dan pengecekan anti-duplikasi di backend, contoh: `CI` untuk *Chikuro*).
* **Manajemen Kategori Makanan (CRUD):** Mengelola daftar kategori global yang dipakai sebagai pilihan *dropdown* pada form menu tenant dan filter pembeli.
* **Audit Log Transaksi:** Tabel riwayat perpindahan status pesanan (`OrderLogs`) dengan dukungan pencarian, filter, dan *pagination*.

### 5. Matriks Perpindahan Status (State Machine)

| Status Awal | Aksi / Pemicu | Status Akhir | Aktor | Efek Sistem / Database |
| :--- | :--- | :--- | :--- | :--- |
| *(Baru)* | Checkout keranjang | `MENUNGGU_PEMBAYARAN` | User | Simpan `Orders` & `OrderItems`, `queue_number = null` |
| `MENUNGGU_PEMBAYARAN` | Klik **"Gagal Dibayar"** | `DIBATALKAN` | User | Catat `OrderLogs`, alur berhenti (stok tidak berubah) |
| `MENUNGGU_PEMBAYARAN` | Klik **"Sukses Dibayar"** | `DIPROSES` | User | **`$transaction`:** Cek & kurangi `stock`, generate `queue_number` (`CI001`), catat `OrderLogs` |
| `DIPROSES` | Klik **"Siap Diambil"** | `SIAP_DIAMBIL` | Tenant | Catat `OrderLogs`, nomor pindah ke kolom *Ready* di TV Display |
| `SIAP_DIAMBIL` | Klik **"Selesai"** | `SELESAI` | Tenant | Catat `OrderLogs`, nomor hilang dari TV Display |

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