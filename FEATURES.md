## A. Login Page
Halaman yang akan langsung muncul saat web live. Defaultnya adalah opsi untuk login sebagai customer (Role). Terdapat dua opsi pula per role. Yaitu Sign-in (Daftar) dan Log-in (Masuk) (Khusus untuk Customer dan Tenant saja). Defaultnya adalah Opsi Sign-in. Jika telah Log-in, lalu keluar dari web selama lebih dari 60 menit, User akan diminta untuk login kembali.

### 1. Customer
Daftar pakai nama, email, password. email harus unik per akun. Tekan tombol submit untuk masuk. Jika opsi log-in, maka user hanya perlu ngetik email dan password saja lalu tekan tombol submit. Kalau nyoba sign-in pakai email yang sudah terpakai atau yang tidak ada, kasih pesan "E-mail ini sudah terpakai atau invalid". Kalau nyoba log-in dengan password salah, kasih pesan "Password atau E-mail salah".

### 2. Tenant
Klik opsi Tenant, terus daftarin pakai nama tenant dan email. Pendaftaran tenant akan diajukan ke Admin terlebih dahulu untuk disetujui, lalu admin akan mengirimkan Tenant ID dari tenant via email. Jika pilih opsi log-in, user harus mengetik Tenant ID, E-mail, dan password.

### 3. Display
Klik opsi Display, Web akan langsung move ke UI TV Display. Saat masuk TV Display, Akan ada tombol di kanan atas untuk kembali ke halaman login.

### 4. Admin
Admin login hanya tersedia untuk satu akun role `ADMIN` yang diprovisikan secara aman. Pendaftaran Admin publik tidak tersedia. Untuk menampilkan opsi Admin, dari halaman Log-In klik opsi Customer, klik opsi Log-In sebanyak 7 kali, lalu klik opsi Customer sebanyak 4 kali. Setelah tombol berubah menjadi `Submit?`, Admin mengisi email dan password akun terdaftar, lalu klik `Submit?` sebanyak 3 kali hingga opsi Admin muncul. Rangkaian klik ini hanya menampilkan UI; bukan autentikasi atau otorisasi dan tidak boleh melewati pemeriksaan backend. Setelah opsi Admin dipilih, backend memverifikasi kredensial dan role `ADMIN`, lalu mengirim OTP ke email terdaftar. OTP berlaku 1 menit, hanya dapat digunakan sekali, dan diverifikasi di backend. OTP tidak dapat diubah dari dashboard. Jika OTP salah atau kedaluwarsa, batalkan challenge verifikasi, hapus sesi percobaan, dan kembalikan halaman ke login default. Batasi percobaan dan pengiriman ulang OTP.

## B. Display Page
Display page akan menampilkan pesanan yang diproses / Processed (Kiri) dan pesanan yang bisa diambil / Ready (Kanan). Pesanan Ready hanya ditampilkan selama 5 menit sejak statusnya berubah, tanpa mengubah status order yang tersimpan. Format display adalah Kode Tenant dan 3 digit nomor pesanan (contoh `GC001`). Di bagian atas setiap kolom tampilkan 3 tiket unggulan: Processed terbaru berdasarkan waktu mulai diproses dan Ready terbaru berdasarkan waktu berubah menjadi Ready. Semua tiket aktif lainnya ditampilkan dalam grid ringkas di bawahnya; layout menargetkan sekitar 20 tiket tambahan terlihat sekaligus, dan area tersebut dapat di-scroll bila jumlahnya melebihi ruang yang tersedia.

## C. Tenant Page
Setelah berhasil masuk dengan akun `TENANT` yang berstatus `ACTIVE` dan memiliki profil `Tenant` terdaftar, Tenant diarahkan secara default ke halaman **Orders** (`/tenant/orders`). Pada bagian header portal Tenant terdapat tombol/slider status operasional toko (**Buka** / **Tutup**) beserta indikator jam operasional kantin (07:00–19:00 WIB). Dalam mode jadwal normal, kantin hanya menerima pesanan pada pukul 07:00–19:00 WIB dan setiap Tenant mengatur status tokonya sendiri. Admin dapat mengesampingkan jadwal dan status semua Tenant dengan mode **Paksa Buka Semua** atau **Paksa Tutup Semua**; pilihan status Tenant tetap tersimpan dan berlaku kembali saat Admin memilih mode **Jadwal Normal**. Reset nomor antrean pada pukul 19:00 WIB tetap berjalan. Dari navigasi utama Tenant, pengguna dapat berpindah ke tiga menu berikut:

### 1. Menu
Tenant dapat menambahkan menu makanan atau minuman baru dengan menekan tombol **+ Tambah Menu Baru** ("Add Menu"). Di bawahnya ditampilkan seluruh daftar menu milik Tenant yang bersangkutan (terisolasi per Tenant), lengkap dengan pencarian/filter, badge kategori global, rincian opsi tambahan (add-on), status ketersediaan, serta tombol edit (ikon pensil) dan hapus pada setiap item menu.
- **Field Wajib & Opsional:** Tenant wajib mengisi **Nama Menu** dan **Harga** (format bilangan bulat / integer positif), sedangkan **Deskripsi** dan **Kategori Global** bersifat opsional (kategori global diambil dari daftar kategori yang dikelola Admin).
- **Opsi Tambahan (Add-On):** Tenant dapat menambahkan satu atau lebih grup add-on pada setiap menu (misalnya grup `"Gula"` atau `"Level Pedas"`), masing-masing berisi daftar opsi (misalnya `"Less"`, `"Normal"`, `"More"`) beserta tambahan harga dalam format integer (default `0`, misalnya `More: +Rp 5.000`).
- **Kontrol Ketersediaan:** Untuk setiap menu maupun masing-masing opsi tambahannya, Tenant dapat mengubah status ketersediaan (**Tersedia** / **Habis**) secara langsung baik saat mengedit maupun melalui tombol cepat **Set Habis / Set Tersedia**.

### 2. Orders
Tab **Orders** (`/tenant/orders`) terbuka secara default saat Tenant berhasil login dan diperbarui secara berkala. Halaman ini hanya menampilkan pesanan milik Tenant terkait yang sudah dibayar atau diproses (`Ordered`, `Processed`, `Ready`, dan `Canceled`), sehingga pesanan yang masih berstatus `Pending` (belum menyelesaikan simulasi pembayaran QRIS) tidak muncul di halaman ini.
- **Detail Nota Customer:** Jika salah satu baris atau kartu pesanan ditekan, sistem membuka modal **Nota Customer** yang menampilkan detail menu, jumlah, opsi add-on yang dipilih, catatan pesanan (notes), total harga, serta riwayat perubahan status.
- **Transisi Status & Pembuatan Nomor Antrean:**
  - **`Ordered` → `Processed`:** Saat Tenant menekan **Proses Pesanan**, sistem menjalankan transaksi atomik untuk menghasilkan nomor antrean harian unik berformat `<Prefix Tenant><3 Digit Nomor>` (contoh: `GC001` hingga `GC999`), mencatat riwayat status, dan menampilkan tiket pesanan pada kolom **Processed** di TV Display. Nomor antrean otomatis direset kembali ke `001` pada pergantian hari operasional setelah jam tutup kantin (19:00 WIB).
  - **`Processed` → `Ready`:** Saat Tenant menekan **Tandai Ready**, nomor antrean berpindah ke kolom **Ready** di TV Display dan memicu notifikasi popup pada halaman Customer yang otomatis tertutup dalam 5 detik.
  - **`Ordered` / `Processed` → `Canceled`:** Tenant wajib mengisi teks alasan pembatalan sebelum mengonfirmasi pembatalan. Sistem menyimpan alasan pembatalan pada riwayat pesanan dan mengirim notifikasi pembatalan ke halaman dan e-mail Customer (alur pengembalian dana / refund belum diimplementasikan).

### 3. Financial Summary
Tab **Financial Summary** (`/tenant/finance`) menampilkan rekapitulasi transaksi dan pemasukan harian milik Tenant pada tanggal tertentu. Secara default halaman menampilkan data hari ini, dan Tenant dapat mengubah tanggal laporan menggunakan filter dropdown **Tanggal Hari** (`1–31`), **Bulan** (`Januari–Desember`), serta input **Tahun** (integer 4 digit).
- **Format Tabel Rincian:** Tabel menampilkan kolom **ID** (menampilkan 3 digit suffix nomor antrean seperti `001`, atau `-` jika belum memiliki nomor antrean), **Pesanan** (nama menu beserta add-on jika ada), **Jumlah** (kuantitas item yang dipesan), **Harga** (jumlah dikalikan harga satuan termasuk add-on), dan **Harga Total** (akumulasi total harga untuk seluruh item dengan ID pesanan yang sama).
- **Relasi Tampilan & Perhitungan:** Kolom **ID** dan **Harga Total** berelasi *one-to-many* terhadap baris-baris item pesanan di dalamnya dengan urutan tampilan yang tetap terjaga berdasarkan waktu transaksi. Pesanan berstatus `Pending` dan `Canceled` tidak dihitung ke dalam total pemasukan berhasil.

## D. Customer
 Di bagian atas akan tampil nama customer yang bisa ditekan untuk diubah. Jika kantin sedang tutup, otomatis tampilkan "Kantin sedang tutup, tunggu hingga jam 07:00!". Jika sedang buka, Customer bisa navigate ke beberapa hal berikut:

### 1. Buy
Buy akan terbuka secara default ketika customer berhasil login. Didalam "Buy", Akan ada opsi semua tenant. Ada fitur pencarian untuk mencari nama tenant tertentu. Pilih salah satu tenant untuk order makanan / minuman dari tenant tersebut, web akan menampilkan overlay berupa menu full dari tenant tersebut. Ada opsi "X" untuk batalkan order. Di masing-masing menu, tampilkan Nama, Harga (Di samping nama), tombol "+" dan "-" untuk jumlah order, Total harga dibawah, serta Tombol "Submit Order" Di bawah Total Harga. Untuk setiap menu dengan Add-On (Opsi Tambahan), Beri Overlay yang kedua kalinya setiap kali tombol "+" ditekan pada menu yang bersangkutan. Overlay kedua ini adalah bagian dimana Customer bisa menambahkan atau memilih opsi. Opsi-opsi yang ada tidak harus dicentang, sehingga jika customer mengurangi order dengan menu ber-opsi, Menu ber-opsi terakhir yang ditambahkan adalah yang dihapus. Customer juga bisa mengetik notes (Catatan pesanan) untuk tiap order dan itu juga akan tampil pada . Akan ada tombol submit yang posisinya fix walaupun menu discroll. Ketika Customer memiliki setidaknya satu menu yang dipesan, Tombol submit akan memunculkan overlay QRIS (Dummy) yang expired dalam 5 menit dan pesanan akan berstatus "Pending". Pertahankan Sesi QRIS Tersebut jika Customer keluar dari web (Jangan diload ulang jika dibuka kembali). Beri opsi cancel dibawah QRIS jika Customer ingin membatalkan pesanan (Ini akan otomatis mengubah status menjadi "Canceled"). Jika pembayaran berhasil, Tutup sesi QRIS dan kembali ke "Buy" dengan popup "Pembayaran Berhasil, Cek detail di 'History'!" dan ubah status pesanan menjadi "Ordered". Popup bertahan selama 5 menit sebelum ditutup otomatis (Atau customer bisa tekan dimana saja untuk menutup popup). Karena segala jenis transaksi hanyalah dummy, setelah QRIS muncul, beri tombol "Simulasikan Payment". Ini berarti jika customer ingin order dalam beberapa tenant sekaligus, CUstomer harus berpindah pindah order. Setelah pembayaran berhasil dan status diubah menjadi "Processed", Kirimkan Nota ke E-mail Customer Dengan Format Nama tenant diatas, ID Order dibawahnya, lalu detail order dengan masing-masing harga disampingnya dilanjutkan dengan catatan pesanan (notes) di akhir nota. Di bagian paling bawah Nota juga berilah total harga keseluruhan. Setiap kali status order berubah (Menjadi "Processed", "Ready", "Canceled"), Berilah popup yang bertahan selama 5 detik dan bisa dihapus dengan menekan popup.

### 2. History
Tampilkan Keseluruhan Order Customer yang pernah dilakukan. Dengan format Jam dan Tanggal Lengkap Berhasil dipesan, lalu dibawahnya nama tenant beserta ID Order dibagian kanan, serta Status Order di bagian samping tanggal dan jam lengkap. Jika pesanan belum diubah statusnya menjadi "Processed" atau jika pesanan "Canceled" karena customer membatalkan pembayarannya, isi bagian ID Order dengan "-". Jika Box ini ditekan, Maka Nota akan muncul.

## E. Admin
Admin Page (`/admin`) hanya dapat diakses oleh akun dengan role `ADMIN` setelah melewati verifikasi kredensial dan OTP e-mail. Akun Admin dibuat secara aman melalui skrip provisioning backend (`npm run admin:provision`), bukan melalui pendaftaran publik. Setelah berhasil login, Admin dapat menggunakan navigasi berikut:

### 1. Dashboard
Halaman **Dashboard Ringkasan** (`/admin/dashboard`) menampilkan ringkasan operasional kantin secara real-time, meliputi jumlah pengajuan Tenant berstatus `PENDING`, jumlah Tenant aktif dan yang sedang buka, jumlah Customer aktif, jumlah Kategori Global, distribusi pesanan hari ini per status (`Pending`, `Ordered`, `Processed`, `Ready`, `Canceled`), total transaksi dan omzet simulasi hari ini, akumulasi omzet seluruh waktu lintas Tenant, serta daftar aktivitas audit Admin terbaru. Kontrol operasional menyediakan tiga mode: **Jadwal Normal** (07:00–19:00 dan status buka/tutup per Tenant), **Paksa Buka Semua** (semua Tenant aktif dapat menerima order tanpa terpengaruh jam maupun pilihan buka/tutupnya), dan **Paksa Tutup Semua** (tidak ada Tenant menerima pesanan). Perubahan mode dicatat di Audit Log dan langsung diberlakukan oleh backend. Data dashboard diperbarui otomatis setiap 4 detik (disertai tombol muat ulang manual) tanpa perlu me-reload halaman.

### 2. Tenant Applications
Tampilkan daftar pendaftaran Tenant dengan pencarian, filter status, dan pagination. Admin dapat membuka detail pengajuan lalu memilih:
- **Approve:** Buat akun Tenant dan Tenant ID unik yang terhubung dengan email pendaftar, lalu kirimkan hasil persetujuan, Tenant ID, dan tautan satu kali untuk mengatur password melalui email. Simpan token hanya dalam bentuk hash dan batasi masa berlakunya.
- **Reject:** Wajib mengisi alasan penolakan. Sistem mengirimkan pemberitahuan beserta alasan ke email pendaftar.

Setiap keputusan hanya dapat diproses satu kali. Jika pengiriman email gagal, Admin dapat mengirim ulang notifikasi atau tautan setup. Tenant login menggunakan Tenant ID, email, dan password; OTP hanya diwajibkan untuk Admin.

### 3. Tenant Management
Tampilkan daftar Tenant dengan pencarian berdasarkan nama, Tenant ID, atau email, filter status, dan pagination. Admin dapat mengubah nama/deskripsi profil dan Tenant ID; Tenant ID harus tetap unik dan setiap perubahan dicatat pada audit log. Prefix antrean tidak dapat diubah dari pengelolaan profil agar tiket yang sudah tercatat tetap konsisten. Admin juga dapat menangguhkan atau mengaktifkan kembali akun Tenant. Tenant yang ditangguhkan tidak dapat login atau menerima pesanan.

### 4. Account Management
Tampilkan daftar akun Customer dan Tenant dengan pencarian nama/email/Tenant ID, filter role/status, dan pagination. Admin dapat menangguhkan atau mengaktifkan kembali akun serta memulai reset password melalui tautan satu kali yang kedaluwarsa. Password baru tidak ditampilkan atau dikirim sebagai teks biasa melalui email; akun Admin tidak dikelola melalui fitur ini.

### 5. Category Management
Halaman **Kategori Global** (`/admin/categories`) memungkinkan Admin menambah, mengubah nama, dan menghapus kategori global yang digunakan pada menu seluruh Tenant. Setiap penambahan maupun perubahan nama divalidasi di backend agar tidak kosong dan tidak duplikat (case-insensitive). Kategori yang masih terhubung dengan menu tidak dapat dihapus sebelum relasinya ditangani, dan seluruh perubahan kategori tercatat secara otomatis ke dalam `AdminAuditLog`.

### 6. Order & Transaction Monitoring
Tampilkan pesanan dari semua Tenant dengan pencarian dan filter berdasarkan Tenant, tanggal, dan status. Admin dapat membuka nota untuk melihat detail item, opsi tambahan, notes, jumlah, harga, status, dan riwayat perubahan status. Halaman ini bersifat pemantauan; perubahan status pesanan tetap dilakukan melalui alur Customer atau Tenant yang berwenang.

Pembatalan oleh Tenant harus menampilkan alasan pembatalan. Refund belum diimplementasikan, sehingga dashboard hanya menampilkan status transaksi dan tidak mengklaim bahwa dana telah dikembalikan.

### 7. Financial Summary
Tampilkan ringkasan transaksi dan pendapatan simulasi lintas Tenant berdasarkan tanggal WIB yang dipilih, dengan rincian per Tenant dan akses ke daftar pesanan penyusunnya. Hanya pesanan yang telah dibayar (`Ordered`, `Processed`, `Ready`) dihitung; `Pending` dan `Canceled` tidak dihitung sebagai transaksi berhasil.

### 8. Audit Log
Catat aktivitas penting Admin, termasuk persetujuan atau penolakan pendaftaran Tenant, perubahan data atau status akun, perubahan kategori, dan tindakan administrasi lainnya. Setiap entri menampilkan aktor, waktu, jenis tindakan, dan objek yang terdampak.

Semua halaman Admin yang mengambil data harus menampilkan state loading, empty, dan error. Endpoint Admin wajib memvalidasi role `ADMIN` di backend; menyembunyikan navigasi Admin di frontend saja tidak cukup.