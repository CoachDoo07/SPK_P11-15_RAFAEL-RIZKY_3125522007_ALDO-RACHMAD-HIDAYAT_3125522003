# Rancangan Antarmuka Halaman (Wireframe Teks & Referensi Tangkapan Layar)

Setiap halaman aplikasi dirancang untuk melayani satu tugas keputusan yang terfokus dan memisahkan lapisan tampilan (EJS) dari mesin perhitungan SAW. Tangkapan layar nyata seluruh halaman tersimpan pada folder [`screenshots/`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots).

---

## 1. Daftar Halaman & Referensi Screenshot

| Rute | Template EJS | Tugas Utama Halaman | Referensi Screenshot |
|---|---|---|---|
| `GET /` | `src/views/dashboard.ejs` | Ringkasan KPI run aktif, grafik distribusi pupuk, tabel riwayat terbaru, & status batasan akademik | [`01_dashboard.png`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots/01_dashboard.png) |
| `GET /rekomendasi/baru` | `src/views/recommendation/form.ejs` | Input kondisi bibit & media (`C1–C4`), pemilihan skenario bobot, serta 6 tombol simulasi demo | [`00_form_input.png`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots/00_form_input.png) |
| `GET /rekomendasi/hasil/:id` | `src/views/recommendation/result.ejs` | Banner Timing Rule, kartu juara & dosis (termasuk 2 pupuk saat Setara), tabel `X`, `R`, `c`, skor & rank, jejak audit `?alt=`, metadata & batasan | [`04_hasil_pilihan_setara_saw.png`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots/04_hasil_pilihan_setara_saw.png), [`05_hasil_tunda.png`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots/05_hasil_tunda.png), [`06_hasil_siram_dahulu.png`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots/06_hasil_siram_dahulu.png), [`07_hasil_ph_asam.png`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots/07_hasil_ph_asam.png) |
| `GET /skenario` | `src/views/scenarios/index.ejs` | Daftar skenario bobot, form buat/salin/ubah bobot skenario (admin), & tabel pembanding seluruh skenario pada 1 kondisi bibit | [`09_skenario.png`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots/09_skenario.png) |
| `GET /riwayat` | `src/views/history/index.ejs` | Tabel seluruh run aktif (`deleted_at IS NULL`), filter status/fase/pencarian, ekspor CSV aman, & soft delete (admin) | [`02_halaman_riwayat.png`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots/02_halaman_riwayat.png) |
| `GET /pengaturan` | `src/views/settings/index.ejs` | Editor bobot kriteria `C1–C4` (validasi real-time `1e-6`), editor 65 sel matriks kecocokan (`1–5`), & tombol reset default | [`03_halaman_pengaturan.png`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots/03_halaman_pengaturan.png) |
| `GET /audit` | `src/views/audit/index.ejs` | Log aktivitas sistem khusus admin (`LOGIN_*`, `BUAT_RUN`, `UBAH_*`, `HAPUS_*`, `MUTASI_DITOLAK`) dengan filter aksi/status/cari | [`10_audit.png`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots/10_audit.png) |
| `GET /login` & `403` | `auth/login.ejs`, `403.ejs` | Autentikasi ber-CSRF untuk peran `admin` atau `viewer` & halaman penolakan akses `HTTP 403` bagi `viewer` | [`08_login.png`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots/08_login.png) |

---

## 2. Wireframe Teks Tiap Halaman Utama

### 2.1 Dashboard (`/` — `dashboard.ejs`)
```text
+-------------------------------------------------------------------------+
| [HEADER NAV] Dashboard | + Analisis | Skenario | Riwayat | Pengaturan | [AuditLog*] | [Login/Logout] |
+-------------------------------------------------------------------------+
| [ALERT BANNER] Flash message sukses/error (jika ada)                    |
| [HERO] Judul Proyek + Tombol [+ Analisis Baru] + [Bandingkan Skenario]  |
+-------------------+-------------------+-------------------+-------------+
| Total Run Aktif   | Rekomendasi Layak | Status Tunda      | Alternatif  |
+-------------------+-------------------+-------------------+-------------+
| [Grafik Chart.js: Frekuensi Pupuk Top 1] | [Ringkasan 4 Kriteria & Bobot]|
+-------------------------------------------------------------------------+
| [Tabel 5 Riwayat Terbaru (deleted_at IS NULL)] + Link ke /hasil/:id     |
| [Kotak Disclaimer Akademik: Bobot & Matriks Awal, Flag verified]        |
+-------------------------------------------------------------------------+
```

### 2.2 Form Analisis Kondisi Bibit (`/rekomendasi/baru` — `form.ejs`)
```text
+-------------------------------------------------------------------------+
| [Tombol Simulasi Cepat]: 1.Pre-Nursery | 2.Def N | 3.Def P | 4.Def K | 5.Basah(Tunda) | 6.Kering |
+-------------------------------------------------------------------------+
| [Input Identitas]: Kode Batch (BS-YYYY-NNN) | Varietas (DxP ...)         |
| [Pemilih Skenario Bobot]: Dropdown (Bobot Aktif Pengaturan / SCN-DASAR / SCN-C1..C4) |
+-------------------------------------------------------------------------+
| [C1 Kondisi Daun]      ( ) Normal  ( ) Menguning Merata  ( ) Pucat ...  |
| [C2 Fase Bibit]        ( ) Pre-nursery  ( ) Main Awal  ( ) Main Lanjut  |
| [C3 pH Media]          ( ) Asam (<5.0)  ( ) Optimal  ( ) Basa (>6.5)    |
| [C4 Kelembapan Media]  ( ) Rendah  ( ) Optimal  ( ) Terlalu Basah       |
|   -> [Banner Peringatan Kelembapan Live saat C4 = Terlalu Basah/Rendah] |
+-------------------------------------------------------------------------+
| [POST /rekomendasi/hitung (_csrf)] [Hitung Rekomendasi Pupuk]           |
+-------------------------------------------------------------------------+
```

### 2.3 Halaman Hasil & Detail Audit (`/rekomendasi/hasil/:id` — `result.ejs`)
```text
+-------------------------------------------------------------------------+
| [Header Batch]: #BS-2026-001 | Varietas | Skenario | [Cetak PDF]        |
| [Banner Status Waktu]: HIJAU LAYAK / KUNING SIRAM DAHULU / MERAH TUNDA  |
| [Banner Pilihan Setara*]: Jika |V1 - V2| < 0,05 -> tampilkan Delta      |
| [Banner Peringatan Mesin SAW*]: Jika tie (<= 1e-9) -> "Skor sama..."   |
+-------------------------------------------------------------------------+
| Jika timing != TUNDA:                                                   |
|  [Kartu Top 1 + Skor 4 Desimal] | [Panduan Dosis 1 + Badge verified]    |
|  [Kartu Pilihan Setara (jika is_equivalent=1) + Dosis Pupuk Kedua]      |
|  [Transparansi SAW]:                                                    |
|   1. Matriks Keputusan X + Baris Referensi (max benefit / min cost)     |
|   2. Matriks Normalisasi R (r_ij) + Baris Bobot W                       |
|   3. Tabel Ranking V_i (Urutan rank, kontribusi c, skor, badge status)  |
|  [Jejak Audit & Metadata Eksekusi Run]:                                 |
|   Badge Metadata: Run ID | Versi Mesin (1.0.0) | Skenario | Pelaksana | Waktu |
|   Form GET ?alt=A1..A5: Tabel X | Arah | Referensi | r | w | c | Alasan |
|   Ringkasan Total Skor Presisi Penuh (IEEE-754) & Peringkat             |
+-------------------------------------------------------------------------+
| [Kotak Batasan & Kondisi Berlaku Hasil]                                 |
+-------------------------------------------------------------------------+
```

### 2.4 Skenario Bobot & Analisis Sensitivitas (`/skenario` — `scenarios/index.ejs`)
```text
+-------------------------------------------------------------------------+
| [Daftar Skenario Bobot]: Kartu SCN-DASAR, SCN-C1..C4 + Editor Bobot*    |
|  (*Editor ubah bobot hanya aktif untuk role 'admin'; validasi V01-V02)  |
| [Form Buat / Salin Skenario Baru*] (Admin saja)                         |
+-------------------------------------------------------------------------+
| [Simulasi Perbandingan Seluruh Skenario pada 1 Kondisi Bibit (GET)]:    |
|  Input: Daun | Fase | pH | Kelembapan -> [Bandingkan Semua Skenario]    |
|  Tabel Hasil: Skenario | Bobot | Juara (Skor) | Δ Rank vs Dasar | Status|
+-------------------------------------------------------------------------+
```

### 2.5 Pengaturan (`/pengaturan`), Riwayat (`/riwayat`), & Audit (`/audit`)
- **Pengaturan**: Panel mode baca-saja untuk publik/`viewer`; untuk `admin`, tampil tombol submit ubah bobot (indikator real-time batas `1e-6`), ubah sel matriks per baris (`1–5` + rationale), dan tombol `Reset Default`.
- **Riwayat**: Filter status waktu, fase bibit, dan kotak cari batch/varietas/pupuk + tombol `Ekspor CSV` + tombol arsip (*soft delete*) khusus `admin`.
- **AuditLog (`/audit`, hanya admin)**: Filter kode aksi, status (`BERHASIL`/`DITOLAK`), dan pencarian bebas untuk meninjau kronologi seluruh aksi & percobaan penolakan akses (`MUTASI_DITOLAK`).
