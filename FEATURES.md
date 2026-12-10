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
Display page akan menampilkan pesanan yang diproses / Processed (Kiri) dan pesanan yang bisa diambil / Ready (Kanan). Pesanan yang bisa diambil memiliki timeout jika 5 menit tidak diubah statusnya menjadi "Ready" melalui page tenant terkait. Format display hanyalah Kode Tenant - 3 digit pesanan (Contoh: Tenant Gold Chick memiliki kode "GC" sehingga pesanan bisa start dari "GC001" hingga "GC999"). Display Processed dan Ready memiliki section khusus masing-masing dibagian atas yang akan menampilkan 3 Order ID. Untuk Display Processed, Top 3 yang tampil adalah Order ID yang Paling baru ditambahkan. Untuk Display Ready, Top 3 yang tampil adalah Order ID yang paling akhir diubah statusnya menjadi Ready.

## C. Tenant Page
Setelah berhasil masuk, Tenant bisa mengubah apakah stan dibuka atau sedang tutup (Slider "Buka" / "Tutup", secara default akan tutup di jam 7 malam hingga 7 pagi dan TIDAK DAPAT DIUBAH MENJADI "Buka" PADA JAM TSB), lalu bisa navigate ke beberapa opsi berikut:

### 1. Menu
Tenant bisa menambahkan menu makanan baru / minuman baru dengan menekan tombol "Add Menu". Setiap makanan / minuman bisa memiliki opsi (Contoh: Bagian "Gula" Terdapat opsi "Less", "Normal", "More"). Dibawah tombol tersebut akan tampil semua menu yang pernah dibuat oleh tenant. Akan ada tombol edit berbentuk seperti pensil pada masing-masing menu untuk mengedit menu yang dipilih. Setiap menu yang dibuat, tenant WAJIB mengisi isian "Nama Menu", "Harga (Format Integer)". Sementara isian seperti "Tambahkan Opsi Menu" (Untuk bagian seperti Gula: Less, Normal, More) dan Deskripsi itu tidak perlu. Bagian "Tambahkan Opsi Menu" akan berisi "Kategori" (Contoh: Gula), "Opsi" (Contoh: Less, Normal, More), dan "Harga" (Default ke 0, tapi jika opsi menu perlu tambahan biaya maka tenant bisa mengisi harganya seperti contoh "More: +Rp5.000. Formatnya juga integer). Untuk masing-masing menu serta opsinya, tenant bisa mengedit apakah menu atau opsi tambahannya available atau tidak.

### 2. Orders
Orders akan terbuka secara default ketika berhasil login sebagai Tenant. Tenant bisa membuka tab orders untuk mengupdate status order tiap IDnya. Jika salah satu baris Order ditekan, akan muncul Nota Customer. Opsi Status Order yang bisa diubah adalah "Ordered", "Processed", "Ready", dan "Canceled". "Ordered" adalah status ketika user berhasil melakukan pembayaran. Jika status masih "Pending", Order tidak akan muncul di Page ini. Jika Tenant mengubah status "Ordered" menjadi "Processed", ID Order akan secara otomatis dibuat oleh sistem (Yang tadi formatnya seperti GC001 itu) dan menampilkan Order tersebut pada display bagian Processed. Jika Tenant mengubah status menjadi "Ready", maka ID Order tersebut akan muncul di display bagian Ready dan mengirimkan notifikasi popup ke Page Customer yang akan otomatis menghilang dalam 5 detik. Jika Tenant mengubah status menjadi "Canceled", Tenant WAJIB mengisi text alasan mengapa order di cancel, lalu sistem akan mengirimkan popup message tersebut ke Page Customer dan E-mail serta me-refund uang customer (Bagian refund ini tidak perlu diimplementasikan dulu). ID Order akan kembali direset menjadi 001 pada jam tutup kantin, yaitu pada jam 7 malam.

### 3. Financial Summary
Bagian ini hanyalah display yang menampilkan data semua pesanan pada hari tertentu. Secara default akan menampilkan hari ini, namun tenant bisa mengubahnya dengan format mengubah dropdown "Tanggal Hari" (1-31), "Bulan" (Januari - Desember), "Tahun" (Bagian ini isi dengan integer dengan panjang 4 karakter). Formatnya tabel dengan row "ID" (Tunjukin suffixnya aja. Contoh GC001 berarti 001 dan seterusnya), "Pesanan" (Tunjukin Nama Menunya), "Jumlah" (Jumlah Menu tsb yang dipesan), "Harga" (Jumlah Menu dikali harga pesanan), "Harga total" (Harga total dari semua pesanan dengan ID yang sama). Ini berarti row "ID" dan "Harga Total" Berelasi One-to-Many dengan row lain di tabel ini, namun penampilan tabel harus sesuai urutan.

## D. Customer
 Di bagian atas akan tampil nama customer yang bisa ditekan untuk diubah. Jika kantin sedang tutup, otomatis tampilkan "Kantin sedang tutup, tunggu hingga jam 07:00!". Jika sedang buka, Customer bisa navigate ke beberapa hal berikut:

### 1. Buy
Buy akan terbuka secara default ketika customer berhasil login. Didalam "Buy", Akan ada opsi semua tenant. Ada fitur pencarian untuk mencari nama tenant tertentu. Pilih salah satu tenant untuk order makanan / minuman dari tenant tersebut, web akan menampilkan overlay berupa menu full dari tenant tersebut. Ada opsi "X" untuk batalkan order. Di masing-masing menu, tampilkan Nama, Harga (Di samping nama), tombol "+" dan "-" untuk jumlah order, Total harga dibawah, serta Tombol "Submit Order" Di bawah Total Harga. Untuk setiap menu dengan Add-On (Opsi Tambahan), Beri Overlay yang kedua kalinya setiap kali tombol "+" ditekan pada menu yang bersangkutan. Overlay kedua ini adalah bagian dimana Customer bisa menambahkan atau memilih opsi. Opsi-opsi yang ada tidak harus dicentang, sehingga jika customer mengurangi order dengan menu ber-opsi, Menu ber-opsi terakhir yang ditambahkan adalah yang dihapus. Customer juga bisa mengetik notes (Catatan pesanan) untuk tiap order dan itu juga akan tampil pada . Akan ada tombol submit yang posisinya fix walaupun menu discroll. Ketika Customer memiliki setidaknya satu menu yang dipesan, Tombol submit akan memunculkan overlay QRIS (Dummy) yang expired dalam 5 menit dan pesanan akan berstatus "Pending". Pertahankan Sesi QRIS Tersebut jika Customer keluar dari web (Jangan diload ulang jika dibuka kembali). Beri opsi cancel dibawah QRIS jika Customer ingin membatalkan pesanan (Ini akan otomatis mengubah status menjadi "Canceled"). Jika pembayaran berhasil, Tutup sesi QRIS dan kembali ke "Buy" dengan popup "Pembayaran Berhasil, Cek detail di 'History'!" dan ubah status pesanan menjadi "Ordered". Popup bertahan selama 5 menit sebelum ditutup otomatis (Atau customer bisa tekan dimana saja untuk menutup popup). Karena segala jenis transaksi hanyalah dummy, setelah QRIS muncul, beri tombol "Simulasikan Payment". Ini berarti jika customer ingin order dalam beberapa tenant sekaligus, CUstomer harus berpindah pindah order. Setelah pembayaran berhasil dan status diubah menjadi "Processed", Kirimkan Nota ke E-mail Customer Dengan Format Nama tenant diatas, ID Order dibawahnya, lalu detail order dengan masing-masing harga disampingnya dilanjutkan dengan catatan pesanan (notes) di akhir nota. Di bagian paling bawah Nota juga berilah total harga keseluruhan. Setiap kali status order berubah (Menjadi "Processed", "Ready", "Canceled"), Berilah popup yang bertahan selama 5 detik dan bisa dihapus dengan menekan popup.

### 2. History
Tampilkan Keseluruhan Order Customer yang pernah dilakukan. Dengan format Jam dan Tanggal Lengkap Berhasil dipesan, lalu dibawahnya nama tenant beserta ID Order dibagian kanan, serta Status Order di bagian samping tanggal dan jam lengkap. Jika pesanan belum diubah statusnya menjadi "Processed" atau jika pesanan "Canceled" karena customer membatalkan pembayarannya, isi bagian ID Order dengan "-". Jika Box ini ditekan, Maka Nota akan muncul.

## E. Admin
Admin Page hanya dapat diakses oleh akun dengan role `ADMIN`. Akun Admin dibuat atau dikonfigurasi secara aman di backend, bukan melalui pendaftaran Customer. Setelah berhasil login, Admin dapat menggunakan navigasi berikut:

### 1. Dashboard
Tampilkan ringkasan operasional kantin, termasuk jumlah pengajuan Tenant yang menunggu persetujuan, jumlah Tenant aktif dan yang sedang buka, serta jumlah pesanan berdasarkan status. Tampilkan juga total transaksi dan pendapatan simulasi untuk hari ini. Data dashboard diperbarui otomatis secara berkala tanpa perlu reload halaman.

### 2. Tenant Applications
Tampilkan daftar pendaftaran Tenant yang menunggu persetujuan, dengan informasi nama Tenant, email, dan waktu pendaftaran. Admin dapat membuka detail pengajuan lalu memilih:
- **Approve:** Buat akun Tenant dan Tenant ID unik yang terhubung dengan email pendaftar, lalu kirimkan hasil persetujuan dan Tenant ID ke email tersebut.
- **Reject:** Wajib mengisi alasan penolakan. Sistem mengirimkan pemberitahuan beserta alasan ke email pendaftar.

Setiap keputusan hanya dapat diproses satu kali. Tenant ID bukan password; saat login, Tenant ID harus cocok dengan email akun dan Tenant tetap harus membuktikan akses ke email melalui OTP.

### 3. Tenant Management
Tampilkan daftar Tenant dengan pencarian berdasarkan nama, Tenant ID, atau email, serta filter berdasarkan status. Admin dapat melihat detail Tenant, mengubah data profil yang diizinkan, dan menangguhkan atau mengaktifkan kembali akun Tenant. Tenant yang ditangguhkan tidak dapat login atau menerima pesanan. Perubahan Tenant ID harus tetap unik dan tercatat pada audit log.

### 4. Account Management
Tampilkan daftar akun Customer dan Tenant dengan pencarian email/nama dan filter role atau status. Admin dapat menangguhkan atau mengaktifkan kembali akun serta memulai proses reset password yang aman. Password baru tidak ditampilkan atau dikirim sebagai teks biasa melalui email.

### 5. Category Management
Admin dapat menambah, mengubah, dan menghapus kategori global yang digunakan pada menu. Kategori yang masih digunakan oleh menu tidak dapat dihapus sebelum relasinya ditangani. Perubahan kategori divalidasi dan disimpan oleh backend.

### 6. Order & Transaction Monitoring
Tampilkan pesanan dari semua Tenant dengan pencarian dan filter berdasarkan Tenant, tanggal, dan status. Admin dapat membuka nota untuk melihat detail item, opsi tambahan, notes, jumlah, harga, status, dan riwayat perubahan status. Halaman ini bersifat pemantauan; perubahan status pesanan tetap dilakukan melalui alur Customer atau Tenant yang berwenang.

Pembatalan oleh Tenant harus menampilkan alasan pembatalan. Refund belum diimplementasikan, sehingga dashboard hanya menampilkan status transaksi dan tidak mengklaim bahwa dana telah dikembalikan.

### 7. Financial Summary
Tampilkan ringkasan transaksi dan pendapatan simulasi lintas Tenant berdasarkan tanggal yang dipilih, dengan rincian per Tenant dan akses ke daftar pesanan penyusunnya. Pesanan yang dibatalkan tidak dihitung sebagai transaksi berhasil. Nilai laporan mengikuti data pembayaran simulasi yang tersimpan di sistem.

### 8. Audit Log
Catat aktivitas penting Admin, termasuk persetujuan atau penolakan pendaftaran Tenant, perubahan data atau status akun, perubahan kategori, dan tindakan administrasi lainnya. Setiap entri menampilkan aktor, waktu, jenis tindakan, dan objek yang terdampak.

Semua halaman Admin yang mengambil data harus menampilkan state loading, empty, dan error. Endpoint Admin wajib memvalidasi role `ADMIN` di backend; menyembunyikan navigasi Admin di frontend saja tidak cukup.
