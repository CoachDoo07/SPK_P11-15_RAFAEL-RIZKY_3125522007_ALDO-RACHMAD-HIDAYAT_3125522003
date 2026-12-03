# Panduan Pengguna Aplikasi SPK Pupuk Bibit Sawit (Metode SAW)

Panduan ini menjelaskan cara mengoperasikan prototipe aplikasi berbasis web dari penyiapan skenario hingga pembacaan hasil rekomendasi, penelusuran jejak audit, dan pemulihan kesalahan masukan.

---

## 1. Peran Pengguna & Cara Login

| Peran | Username / Password Demo | Hak Akses Utama |
|---|---|---|
| **Pengguna Publik / Petugas Nursery** | *(Tanpa login)* | Menghitung rekomendasi baru, melihat dashboard, melihat hasil & jejak audit `?alt=`, membandingkan skenario, melihat riwayat, mengekspor CSV. |
| **Viewer / Auditor** (`viewer`) | `viewer` / `viewer123` | Sama dengan pengguna publik (mode baca-saja terautentikasi); seluruh tombol mutasi dinonaktifkan dan rute perubahan dibalas `HTTP 403`. |
| **Admin / Pengawas Nursery** (`admin`) | `admin` / `admin123` | Mengubah bobot kriteria, mengubah sel matriks kecocokan (`1–5`), mereset default, membuat/menyalin/mengubah bobot skenario, melakukan soft delete riwayat, serta membuka halaman `/audit`. |

> **Catatan Keamanan Login**: Percobaan login gagal sebanyak **5 kali** berturut-turut untuk kombinasi IP & username yang sama memicu kunci sementara (`HTTP 429`) selama 15 menit dan dicatat ke AuditLog.

---

## 2. Alur Penggunaan Utama

### A. Menjalankan Analisis Rekomendasi Baru
1. Buka menu **+ Analisis** (`/rekomendasi/baru`).
2. Isi **Kode Batch** (atau biarkan terisi otomatis berformat `BS-YYYY-NNN`), **Varietas**, serta pilih **Skenario Bobot** (bawaan: *Bobot Aktif Pengaturan* atau `SCN-DASAR` / skenario sensitivitas lain).
3. Pilih kondisi lapangan untuk empat kriteria (`C1 Kondisi Daun`, `C2 Fase Bibit`, `C3 pH Media`, `C4 Kelembapan Media`), atau klik salah satu dari **6 tombol preset simulasi**.
4. Klik **Hitung Rekomendasi Pupuk**.

### B. Membaca Halaman Hasil Rekomendasi
1. **Perhatikan Banner Kelayakan Waktu Terlebih Dahulu**:
   - **LAYAK (Hijau)**: Aplikasi langsung menjalankan SAW dan menampilkan peringkat pupuk serta dosis.
   - **SIRAM DAHULU (Kuning)**: Lakukan penyiraman air bersih 30–60 menit agar media lembap sebelum menabur pupuk hasil ranking SAW.
   - **TUNDA PEMUPUKAN (Merah)**: Bila media `terlalu_basah`, mesin SAW **tidak dijalankan** dan tabel peringkat sengaja tidak ditampilkan untuk mencegah pencucian hara (*leaching*).
2. **Periksa Peringatan Pilihan Setara & Skor Sama (Tie)**:
   - Jika selisih skor presisi penuh Peringkat 1 dan 2 `< 0,05`, muncul banner **Pilihan Setara** beserta dosis lengkap **Pupuk Kedua** sebagai alternatif substitusi stok.
   - Jika selisih antaralternatif `<= 1e-9`, muncul **Peringatan Mesin SAW: Skor sama (tie)** dan peringkat ditetapkan dengan pola kompetisi (mis. `1, 2, 2, 4`).
3. **Verifikasi Status Agronomi (`verified`)**:
   - Hanya kombinasi **NPK Majemuk** pada fase **Main Nursery Awal** kondisi **pH Optimal** yang memiliki badge *Terverifikasi Literatur (Kasno & Anggria, 2016)* (`verified: true`). Dosis lainnya ditandai *Rancangan Awal / Disesuaikan pH* (`verified: false`).

### C. Menelusuri Jejak Audit Satu Alternatif (`?alt=`)
1. Gulir ke bagian **Jejak Audit & Metadata Eksekusi Run** di halaman hasil.
2. Periksa badge metadata (`Run ID`, `Versi Mesin`, `Skenario`, `Pelaksana`, `Waktu`).
3. Pilih kode pupuk (`A1` s.d. `A5`) pada dropdown *Pilih Alternatif untuk Diaudit*, lalu klik **Telusuri Alternatif** (atau ubah parameter URL `?alt=A3`). Tabel menampilkan nilai awal `x`, arah, referensi `max/min`, normalisasi `r`, bobot `w`, kontribusi `c = r × w`, serta **Skor Akhir Presisi Penuh**.

### D. Mengelola & Membandingkan Skenario Bobot (`/skenario`)
1. Setiap pengguna dapat memilih kondisi bibit di bagian bawah `/skenario` lalu menekan **Bandingkan Semua Skenario** untuk melihat perubahan pemenang dan delta peringkat relatif terhadap `SCN-DASAR`.
2. Admin yang sudah login dapat menyalin/membuat skenario baru serta mengubah bobot masing-masing skenario tanpa pernah menimpa riwayat run sebelumnya.

### E. Mengelola Riwayat, Ekspor CSV, & Log Audit
1. Buka `/riwayat` untuk memfilter daftar run aktif berdasarkan status waktu, fase bibit, atau kata kunci batch/varietas.
2. Klik **Ekspor CSV** untuk mengunduh laporan yang sudah aman dari injeksi rumus spreadsheet (`=`, `+`, `-`, `@`, `\t`).
3. Tombol **Hapus / Kosongkan Riwayat** (khusus admin) menjalankan *soft delete* (`deleted_at`, `deleted_by`) sehingga bukti keputusan historis tetap tersimpan aman di basis data SQLite.
4. Admin dapat membuka `/audit` untuk memeriksa kronologi perubahan data dan percobaan mutasi yang ditolak.

---

## 3. Panduan Pemulihan Kesalahan Masukan

| Pesan Kesalahan / Situasi | Penyebab | Langkah Pemulihan Pengguna |
|---|---|---|
| `V01: Total bobot kriteria harus bernilai tepat 1 dalam toleransi 1e-6...` | Jumlah bobot `C1..C4` bukan `1.000000` (mis. `0,95`) atau ada bobot negatif. | Sesuaikan keempat nilai bobot hingga indikator total di Pengaturan/Skenario tepat `1.0000` (`± 1e-6`) dan seluruh bobot `>= 0`. |
| `V04: Nilai evaluasi belum lengkap untuk pasangan alternatif-kriteria: ...` | Terdapat sel matriks kecocokan (`suitability_matrix`) yang kosong/terhapus. | Login admin -> buka `/pengaturan` -> cari kode pupuk & kriteria yang disebut di pesan (mis. `A3-C1`), atau tekan **Reset ke Default**. |
| `Kode Batch '...' sudah terdaftar dalam sistem.` | Kode batch duplikat pada tabel `recommendations`. | Ganti kode batch dengan nomor baru atau kosongkan agar sistem mengisi `BS-YYYY-NNN` berikutnya. |
| `Akses Ditolak (403)` saat membuka `/audit` atau menekan simpan/hapus | Pengguna sedang login memakai peran `viewer` (lihat-saja). | Logout lalu login kembali memakai akun `admin`. |
| `Pemupukan Ditunda (TUNDA)` tanpa ranking pupuk | Pengguna memilih kelembapan media `terlalu_basah`. | Ini adalah aturan keamanan agronomi; tunggu drainase 1–2 hari hingga kelembapan media kembali `optimal`. |

---

## 4. Batasan Penggunaan Aplikasi

- **Data Simulasi & Kalibrasi**: Bobot default (`35/25/20/20`) dan `65` sel matriks kecocokan skala `1–5` merupakan data simulasi rancangan awal yang belum divalidasi oleh uji lapangan perkebunan resmi.
- **Sifat Dosis Indikatif**: Selain aturan NPK Majemuk Main Nursery Awal (`5–6 g/bibit`, Kasno & Anggria 2016), seluruh panduan dosis berstatus indikatif (`verified: false`) dan wajib dikalibrasi dengan SOP kebun setempat.
- **Ruang Lingkup Metode**: Aplikasi hanya mengimplementasikan satu metode pengambilan keputusan (**SAW**) pada proyek tetap pembibitan sawit dan belum menyediakan metode pembanding lain (AHP/TOPSIS), integrasi sensor IoT, notifikasi otomatis, persetujuan berjenjang, maupun rekomendasi berbasis AI.
