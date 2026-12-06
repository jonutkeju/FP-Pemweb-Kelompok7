# Kelompok 7 - Smart Canteen

## Anggota Kelompok

| Nama | NRP |
| :--- | :--- |
| Jonathan Steven Tjahjaputra | 5027251036 |
| Donnavie Aulia | 5027251093 |
| Rido Patra Yudhistira Edwin | 5027251120 |
| Bayu Kurniawan | 5027241055 |

## Alur Bisnis
# SPESIFIKASI SISTEM & ALUR BISNIS: SPD (Scan, Purchase, Dine)

### 1. Gambaran Umum & Ilustrasi Alur
**SPD (Scan, Purchase, Dine)** adalah aplikasi web layanan pemesanan kantin terintegrasi berbasis multi-tenant untuk mengatasi antrean fisik dan miskomunikasi pesanan antara pembeli dan penjual.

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
    USERS ||--o| TENANTS : "mengelola (1:1)"
    USERS ||--o{ ORDERS : "membuat (1:N)"
    TENANTS ||--o{ MENUS : "memiliki (1:N)"
    TENANTS ||--o{ ORDERS : "menerima (1:N)"
    
    ORDERS ||--|{ ORDER_ITEMS : "memuat detail (Induk-Detail)"
    MENUS ||--o{ ORDER_ITEMS : "dipesan dalam (1:N)"
    ORDERS ||--o{ ORDER_LOGS : "mencatat riwayat (1:N)"
    
    MENUS ||--o{ MENU_CATEGORIES : "dikategorikan (M:N)"
    CATEGORIES ||--o{ MENU_CATEGORIES : "mengelompokkan (M:N)"

    USERS {
        int id PK
        string name
        string email UK "Unique, 1 email 1 akun"
        string password
        enum role "ADMIN, TENANT, TV_DISPLAY, USER"
        datetime created_at
    }

    TENANTS {
        int id PK
        int user_id FK "Unique, pemilik akun tenant"
        string name "Contoh: Chikuro"
        string prefix UK "2 huruf unik, contoh: CI"
        string description
        boolean is_open
        datetime created_at
    }

    MENUS {
        int id PK
        int tenant_id FK
        string name
        text description
        decimal price
        int stock "Berkurang saat bayar sukses"
        string image_url
        boolean is_available
    }

    CATEGORIES {
        int id PK
        string name UK "Contoh: Makanan Berat, Pedas, Minuman"
    }

    MENU_CATEGORIES {
        int menu_id PK, FK "Tabel penghubung Many-to-Many"
        int category_id PK, FK
    }

    ORDERS {
        int id PK
        int user_id FK "Pembeli"
        int tenant_id FK "Tenant tujuan"
        string queue_number "Null saat unpaid, isi CI001 saat paid"
        decimal total_price
        enum status "MENUNGGU_PEMBAYARAN, DIPROSES, SIAP_DIAMBIL, SELESAI, DIBATALKAN"
        datetime created_at
        datetime updated_at
    }

    ORDER_ITEMS {
        int id PK
        int order_id FK "Induk Order"
        int menu_id FK
        int quantity
        decimal price_at_order "Harga saat transaksi"
        string notes "Catatan pembeli (misal: pedas/tanpa sayur)"
    }

    ORDER_LOGS {
        int id PK
        int order_id FK
        enum old_status
        enum new_status
        string description "Catatan perubahan status untuk audit"
        datetime created_at
    }
```