# Sistem Pendukung Keputusan Pemilihan Jenis Pupuk Bibit Kelapa Sawit Menggunakan Metode SAW

Aplikasi web Sistem Pendukung Keputusan (SPK) untuk membantu petugas pembibitan (*nursery*) kelapa sawit menentukan jenis pupuk paling tepat, mengevaluasi kelayakan waktu pemupukan, membandingkan skenario pembobotan, menelusuri audit perhitungan per alternatif, dan menyajikan panduan dosis indikatif berdasarkan kondisi visual bibit serta media tanam.

Proyek ini dikembangkan untuk memenuhi tugas mata kuliah **Sistem Pendukung Keputusan (SPK)** (Pertemuan 11–15).

---

## 👥 Identitas Kelompok Mahasiswa *(Pembagian Peran Usulan)*

| No | Nama Lengkap | NRP | Peran *(Usulan)* |
|:--:|:---|:---:|:---|
| 1 | **Rafael Rizky Luga Tanjung** | `3125522007` | Mesin SAW Murni, Validasi Domain, & Pengujian |
| 2 | **Aldo Rachmat Hidayat** | `3125522003` | Basis Data SQLite, Skenario & AuditLog, & Antarmuka UI/UX |

---

## 🌿 Alur Keputusan & Kemampuan Sistem

Sistem menyelesaikan keputusan pemupukan bibit dengan pendekatan berlapis:
1. **Pengecekan Kelayakan Waktu (*Timing Rule*)**:
   - **TUNDA**: Bila media terlalu basah (`terlalu_basah`), algoritma SAW **tidak dijalankan** dan tabel peringkat tidak ditampilkan untuk mencegah pencucian hara (*leaching*).
   - **SIRAM DAHULU** / **LAYAK**: Algoritma SAW dijalankan penuh untuk membentuk peringkat pupuk.
2. **Mesin SAW Murni Terisolasi (`src/services/saw/`, `VERSI_MESIN = 1.0.0`)**:
   - Mendukung kriteria *Benefit* ($x_{ij} / \max_k x_{kj}$) dan *Cost* ($\min_k x_{kj} / x_{ij}$) secara terpisah dengan presisi penuh IEEE-754 (pembulatan 4 desimal hanya pada tampilan EJS).
   - Menegakkan validasi domain `V01–V08` (toleransi jumlah bobot `WEIGHT_TOLERANCE = 1e-6`, penolakan bobot negatif, arah valid, kode unik, deteksi pasangan sel kosong spesifik, rentang nilai terhingga `1–5`, pencegah bagi nol `cost > 0`, minimal 2 alternatif, dan snapshot imutabel per run).
   - Menetapkan aturan *tie* (`TIE_TOLERANCE = 1e-9`) memakai peringkat kompetisi (`1, 2, 2, 4` + peringatan *"Skor sama"*) secara terpisah dari aturan **Pilihan Setara** (`|V1 - V2| < EQUIVALENCE_THRESHOLD`, default `0.05` pada presisi penuh).
3. **Skenario Bobot & Penelusuran Audit (`/skenario`, `/audit`, & `?alt=`)**:
   - Menyediakan skenario *Bobot Dasar* (`SCN-DASAR`: `35/25/20/20`) dan 4 skenario sensitivitas (`SCN-C1..C4`), pembuat/penyalin/editor bobot skenario (admin), serta simulasi perbandingan semua skenario secara bersamaan tanpa mengubah riwayat run lama.
   - Halaman hasil memuat **Jejak Audit & Metadata Eksekusi Run** (`?alt=A1..A5`) untuk merekonstruksi nilai awal `x`, referensi `min/max`, normalisasi `r`, bobot `w`, kontribusi `c = r × w`, skor presisi penuh, versi mesin, pelaku, skenario, dan waktu proses.
   - Riwayat memakai **soft delete** (`deleted_at`, `deleted_by`) agar bukti run historis tidak hilang secara fisik di basis data SQLite.
4. **Panduan Dosis & Penyesuaian pH (`DosageService`)**:
   - Memberikan takaran indikatif per bibit, interval aplikasi, dan penyesuaian dosis ke batas bawah bila pH media `asam` khusus pupuk bereaksi masam (`Urea`).

---

## ⚠️ Batasan Akademik & Ruang Lingkup Sistem

Sebagai kejujuran ilmiah, pengguna dan penguji wajib memperhatikan batasan eksplisit berikut:
1. **Data Simulasi & Kalibrasi**: Bobot default ($C_1 = 0.35, C_2 = 0.25, C_3 = 0.20, C_4 = 0.20$), 4 skenario sensitivitas awal, dan `65` sel matriks kecocokan skala `1–5` merupakan **data simulasi rancangan awal yang belum tervalidasi literatur maupun uji lapangan perkebunan**.
2. **Sifat Dosis Indikatif & Flag `verified`**:
   - Rujukan *Kasno & Anggria (2016)* hanya memverifikasi klaim bahwa **NPK Majemuk (11-7-12)** dengan dosis **5–6 gram/pohon** merupakan dosis optimum pembibitan pada **Main Nursery Awal** kondisi **pH Optimal** (`verified: true`; dengan catatan diskrepansi definisi umur sistem 4–7 bulan vs riset umur 3 bulan).
   - Seluruh aturan dosis selain kondisi di atas (Pre-Nursery, Main Nursery Lanjut, Urea, SP-36, KCl, POC, dan dosis pH asam) berstatus **angka indikatif rancangan awal (`verified: false`)** dan wajib dikalibrasi terhadap SOP kebun sebelum aplikasi nyata.
3. **Satu Metode Keputusan**: Sistem hanya mengimplementasikan **satu metode SPK (SAW)**.
4. **Fitur di Luar Lingkup (Belum Tersedia)**: Belum tersedia metode kedua pembanding (seperti AHP/TOPSIS), integrasi sensor IoT atau sistem eksternal, notifikasi otomatis, alur persetujuan berjenjang, maupun rekomendasi berbasis AI.

---

## 🛠️ Tech Stack & Keamanan

- **Runtime & Backend**: Node.js (`>= 22.5.0`) + Express.js `5`
- **Database**: SQLite via native `node:sqlite` (`DatabaseSync`) dengan skema migrasi non-destruktif (`ensureColumnExists`)
- **Template Engine & UI**: EJS + Tailwind CSS (CDN) + FontAwesome 6 (CDN) + Chart.js (CDN)
- **Keamanan & RBAC**:
  - **Otorisasi Dua Peran**: `admin` (mutasi & audit) vs `viewer` / anonim (baca-saja; percobaan mutasi atau akses `/audit` oleh `viewer` dibalas `HTTP 403` dan dicatat ke `audit_logs`).
  - **Hashing Password**: `crypto.scrypt` + random salt + `crypto.timingSafeEqual`.
  - **Proteksi CSRF, XSS, & CSV**: Token `_csrf` berbasis sesi, helper `safeJson()`, sanitasi sel CSV terhadap formula injection (`=`, `+`, `-`, `@`, `\t`), serta *rate limiter* login (`HTTP 429` pada kegagalan ke-6) & endpoint rekomendasi (`30/menit`).

---

## 📁 Struktur Direktori Proyek

```text
.
├── package.json                               # Dependensi & skrip npm test / start / seed
├── server.js                                  # Entry point listener HTTP
├── .env.example                               # Contoh variabel lingkungan
├── README.md                                  # Dokumentasi utama proyek
├── SPK11..SPK15_*.xlsx                        # Workbook eviden P11–P15
├── data/
│   └── spk_sawit.db                           # Basis data SQLite (dibuat otomatis, tidak di-commit)
├── docs/                                      # Dokumentasi P13–P15 (39–42, panduan, demo, log, naskah)
│   ├── 39_Kebutuhan_Sistem.md
│   ├── 40_Kamus_Data.md
│   ├── 41_Alur_Proses.md
│   ├── 42_Uji_Desain.md
│   ├── rancangan_halaman.md
│   ├── panduan_pengguna.md
│   ├── skenario_demo.md
│   ├── sensitivitas_proyek.md
│   ├── log_cacat.md
│   ├── log_perubahan.md
│   └── naskah/                                # Bahan naskah buku (perancangan, implementasi, studi kasus)
├── scripts/
│   ├── reference_saw.js                       # Implementasi referensi SAW independen (tanpa impor src/)
│   ├── build_spk13_xlsx.js                    # Pembangkit workbook P13
│   ├── build_eviden_xlsx.js                   # Pembangkit workbook P14 (141 baris rumus Excel)
│   ├── build_spk15_xlsx.js                    # Pembangkit workbook P15 (uji, cacat, evaluasi, kesiapan UAS)
│   ├── run_p15_sensitivity.js                 # Skrip analisis sensitivitas 6 demo x 5 skenario bobot
│   ├── capture_screenshots.js                 # Skrip tangkapan layar aplikasi (Headless Chrome CDP)
│   └── xlsx_helper.js                         # Utilitas format seragam workbook
├── screenshots/                               # Tangkapan layar halaman aplikasi (`00_`..`10_`)
├── src/
│   ├── app.js                                 # Konfigurasi Express 5, CSP, session, router
│   ├── config/
│   │   ├── database.js                        # Skema 9 tabel SQLite & migrasi non-destruktif
│   │   └── seed.js                            # Seeder awal (admin, viewer, 65 sel matriks, 5 skenario, 5 run sampel)
│   ├── controllers/
│   │   ├── dashboardController.js             # KPI, statistik aktif (deleted_at IS NULL)
│   │   ├── recommendationController.js        # Input form, resolusi skenario, hasil & jejak audit ?alt=
│   │   ├── scenarioController.js              # Daftar, buat/salin, ubah bobot, & bandingkan skenario
│   │   ├── historyController.js               # Filter riwayat aktif, soft delete, & ekspor CSV
│   │   ├── settingsController.js              # Pengaturan bobot (toleransi 1e-6), matriks, & reset default
│   │   ├── auditController.js                 # Tampilan log audit sistem (khusus admin)
│   │   └── authController.js                  # Autentikasi peran admin/viewer & audit login
│   ├── services/
│   │   ├── saw/
│   │   │   ├── constants.js                   # VERSI_MESIN, WEIGHT_TOLERANCE=1e-6, TIE_TOLERANCE=1e-9
│   │   │   ├── validator.js                   # SawValidationError & aturan domain V01–V07
│   │   │   ├── engine.js                      # Fungsi murni computeSaw() tanpa akses DB/HTTP
│   │   │   └── index.js                       # Ekspor modul mesin SAW murni
│   │   ├── sawService.js                      # Adapter tipis SQLite ke computeSaw()
│   │   ├── dosageService.js                   # Aturan waktu (TUNDA/SIRAM_DAHULU/LAYAK) & dosis
│   │   ├── scenarioService.js                 # Manajemen skenario bobot & compareAll()
│   │   └── auditService.js                    # Pencatatan & pembacaan audit_logs
│   ├── middleware/
│   │   └── authMiddleware.js                  # requireAdmin, verifyCsrf, safeJson, rate limiter
│   ├── utils/
│   │   └── authUtil.js                        # Hashing crypto.scrypt & timingSafeEqual
│   ├── routes/                                # index, recommendation, scenario, history, settings, audit, auth
│   ├── views/                                 # Template EJS (termasuk scenarios/, audit/, dan 403.ejs)
│   └── public/
│       ├── css/custom.css
│       └── js/simulation.js                   # 6 preset simulasi demo interaktif
└── test/
    ├── saw.test.js                            # 7 uji integrasi SawService & aturan dosis proyek
    ├── dosage.test.js                         # 8 uji unit DosageService & flag verified
    ├── audit.test.js                          # 14 uji audit keamanan, XSS, CSV, & rate limit
    ├── saw_pure.test.js                       # 6 kelompok uji mesin SAW murni (P12, cost/benefit, tie, V01-V07)
    ├── reference_crosscheck.test.js           # Cross-check 1.816 skor vs reference_saw.js & aturan proyek
    ├── scenario_audit.test.js                 # Uji HTTP imutabilitas run, audit ?alt=, RBAC 403, soft delete
    └── e2e.test.js                            # 10 uji alur HTTP end-to-end utama
```

---

## ⚡ Panduan Instalasi & Menjalankan Aplikasi

Pastikan **Node.js `>= 22.5.0`** telah terpasang (karena aplikasi memakai modul bawaan `node:sqlite`).

### 1. Masuk ke Direktori Root Proyek
Buka terminal pada folder root repositori proyek ini (folder yang memuat `package.json`).

### 2. Konfigurasi Lingkungan (`.env`)
Salin berkas `.env.example` menjadi `.env`:
```bash
cp .env.example .env
```
Contoh isi `.env`:
```env
PORT=3000
SESSION_SECRET=ganti_dengan_string_acak_panjang_yang_aman
DB_PATH=data/spk_sawit.db
```

### 3. Instal Dependensi
```bash
npm install
```

### 4. Jalankan Pengujian Otomatis (`npm test`)
```bash
npm test
```
Perintah ini menjalankan seluruh **7 berkas pengujian** (`saw.test.js`, `dosage.test.js`, `audit.test.js`, `saw_pure.test.js`, `reference_crosscheck.test.js`, `scenario_audit.test.js`, `e2e.test.js`) secara terisolasi pada SQLite `:memory:`.

### 5. Jalankan Aplikasi Web
```bash
npm start
```
Akses aplikasi di peramban pada **`http://localhost:3000`**.

---

## 🔑 Kredensial Akun Demo

| Peran | Username | Password | Kegunaan |
|---|---|---|---|
| **Admin / Pengawas** | `admin` | `admin123` | Mengelola bobot, matriks, skenario, soft delete riwayat, & membuka `/audit`. |
| **Viewer / Auditor** | `viewer` | `viewer123` | Akun mode lihat-saja untuk verifikasi pembatasan akses (`HTTP 403` pada mutasi). |

*(Seluruh password di SQLite tersimpan sebagai hash `crypto.scrypt` ber-salt).*

---

## 🎯 Skenario Demo & Panduan Lengkap

- Panduan operasional lengkap: [`docs/panduan_pengguna.md`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/panduan_pengguna.md)
- Skrip demo resmi 7 langkah tetap & data cadangan: [`docs/skenario_demo.md`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/skenario_demo.md)
- Hasil uji sensitivitas 6 preset demo × 5 skenario bobot (`SCN-DASAR`, `SCN-C1..C4`): [`docs/sensitivitas_proyek.md`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/sensitivitas_proyek.md)

---

## 📚 Daftar Pustaka

1. **Kasno, A., & Anggria, L. (2016)**. *Peningkatan Pertumbuhan Kelapa Sawit di Pembibitan dengan Pemupukan NPK*. Jurnal Littri, 22(3), 107-114.
2. **Siregar, S. W., Wijaya, D. P., Danianti, D., & Pramuntadi, A. (2025)**. *Sistem Pendukung Keputusan dalam Menentukan Kualitas Bibit Kelapa Sawit Menggunakan Metode SAW*. JRAMI, 6(3), 704-713.
3. **As-Siddiqi, M. H., Auliasari, K., & Prasetya, R. P. (2022)**. *Pembangunan Sistem Rekomendasi Jenis Pupuk pada Tanaman Sawit Menggunakan Metode AHP*. JATI, 6(2), 957-964.
4. **Ayu, F., & Mustofa, A. (2021)**. *Perancangan Aplikasi Penentuan Dosis Pemupukan Kelapa Sawit Menggunakan Metode SAW Berbasis Android*. ITJRD, 5(2), 147-157.
5. **Sitohang, H., Himmah, E. F., & Zulkarnain, D. (2026)**. *Sistem Pendukung Keputusan Penentuan Pupuk pada Tanaman Kelapa Sawit Menggunakan Metode Simple Additive Weighting (SAW) Berbasis Web*. JUSIBI, 8(1), 22-30.
