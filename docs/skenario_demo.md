# Skenario Demonstrasi Resmi (7 Langkah Tetap + Data Cadangan)

Dokumen ini menjadi panduan eksekusi demo langsung saat pemeriksaan P14–P15 dan UAS dengan urutan 7 langkah tetap agar hasil dapat diperbandingkan dan diaudit.

---

## Persiapan Sebelum Demo
1. Pastikan aplikasi berjalan melalui `npm start` pada `http://localhost:3000`.
2. Siapkan dua tab browser atau dua profil sesi: satu tab **Admin** (login `admin / admin123`), satu tab **Pengamat/Publik** (atau `viewer / viewer123`), serta buka workbook **`SPK14_...xlsx`** dan **`SPK15_...xlsx`** sebagai eviden silang.

---

## Urutan Demo 7 Langkah Tetap

### Langkah 1 — Data Valid (Skor & Peringkat Akurat)
- **Tindakan UI**: Buka `/rekomendasi/baru`, klik tombol preset **2. Defisiensi N** (`menguning_merata`, `main_nursery_awal`, `optimal`, `optimal`), pilih skenario **`Bobot Dasar (35/25/20/20)`**, lalu klik **Hitung Rekomendasi Pupuk**.
- **Verifikasi Lapisan Mesin (Dataset Acuan P12)**: Jalankan `node scripts/reference_saw.js` atau `node test/saw_pure.test.js` untuk membuktikan dataset P12 dengan bobot `30/30/25/15` menghasilkan `A4 = 0.9453725490196079` (rank 1), `A2 = 0.94055900621118` (rank 2), `A1 = 0.9334403463902723` (rank 3), `A3 = 0.9097442455242967` (rank 4).
- **Hasil yang Diharapkan di UI**: Status **LAYAK**, Rank 1 **Urea (0.9500)** & Rank 2 **NPK Majemuk (0.9300)** dengan badge **Pilihan Setara** (`Δ = 0.0200 < 0.05`) beserta dua panduan dosis lengkap.

### Langkah 2 — Bobot Tidak Valid (`0,95` & Negatif)
- **Tindakan UI**: Login sebagai **Admin**, buka `/pengaturan`, ubah bobot `C1 = 0.30, C2 = 0.25, C3 = 0.20, C4 = 0.20` (jumlah `0.95`), lalu tekan **Simpan Bobot**. Uji juga memasukkan bobot negatif (atau amati `TC-01` & `TC-09` di `node test/saw_pure.test.js`).
- **Hasil yang Diharapkan**: Aplikasi menolak penyimpanan pada toleransi `1e-6`, menampilkan pesan `V01: Total bobot kriteria harus bernilai tepat 1... (0.95)`, bobot lama di DB tidak berubah, dan percobaan ditolak tercatat di `/audit` (`UBAH_BOBOT`, `DITOLAK`).

### Langkah 3 — Nilai Tidak Lengkap (`V04`) & Jalur Tunda (`TUNDA`)
- **Tindakan UI (Aturan TUNDA)**: Pada `/rekomendasi/baru`, klik preset **5. Uji Rule Waktu: Hujan Lebat** (`terlalu_basah`) -> hasil **TUNDA PEMUPUKAN** (banner merah), perhitungan SAW **tidak dijalankan**.
- **Verifikasi `V04` Nilai Tidak Lengkap**: Jalankan uji otomatis `node test/scenario_audit.test.js` (§5) atau `node test/saw_pure.test.js` (§6) yang mengosongkan sel `A3-C1` / `A2-Ketepatan`.
- **Hasil yang Diharapkan**: Aplikasi memunculkan pesan domain spesifik `V04: Nilai evaluasi belum lengkap untuk pasangan alternatif-kriteria: A3-C1` tanpa flash generik.

### Langkah 4 — Atribut `Cost` vs `Benefit`
- **Verifikasi Mesin SAW**: Tunjukkan hasil uji **TC-15** pada `test/saw_pure.test.js` (`Harga` bertipe `cost`, referensi `min = 88`, normalisasi `A4 = 88/100 = 0.8800`) serta Poin 7 pada `test/saw.test.js` (`min(x)/x` pada kriteria `cost` `C3` sementara).
- **Hasil yang Diharapkan**: Kriteria bertipe `cost` memakai rumus `min / x` (nilai terkecil memperoleh `r = 1.0`) dan kriteria `benefit` memakai `x / max` tanpa terbalik.

### Langkah 5 — Skenario Baru & Imutabilitas Run Lama (`TC-04`)
- **Tindakan UI**:
  1. Jalankan preset **3. NPK & SP-36 Bersaing** (`pucat_kerdil`, `main_nursery_awal`, `asam`, `optimal`) menggunakan skenario **`SCN-C1 (C1 Daun Diperkuat: 50/20/15/15)`** -> amati **SP-36 (`A3`)** menang (`0.8700`) atas NPK (`0.8400`).
  2. Buka `/skenario`, sebagai Admin salin atau ubah bobot skenario uji (mis. perkuat `C2` menjadi `0.70`, jumlah `1.00`), klik **Simpan Bobot Skenario**.
  3. Jalankan ulang kondisi yang sama memakai skenario baru/diubah tersebut -> amati run baru menghasilkan ID baru dan pemenang **`NPK Majemuk (A2)`**.
  4. Buka kembali run pertama dari `/riwayat`: bobot `0.50` dan pemenang lama `SP-36` tetap utuh (**tidak tertimpa**).
  5. Uji bagian **Bandingkan Semua Skenario** di `/skenario` untuk melihat tabel perbandingan pemenang dan `Δrank` seluruh skenario sekaligus.

### Langkah 6 — Detail Audit Satu Alternatif (`TC-05`) & Kontrol Peran (`TC-08`)
- **Tindakan UI**:
  1. Pada halaman hasil run pertama di Langkah 5, buka blok **Jejak Audit & Metadata Eksekusi Run**.
  2. Pilih **`A3 - SP-36`** lalu klik **Telusuri Alternatif** (`?alt=A3`).
  3. Tunjukkan nilai awal `x`, arah, referensi `max`, normalisasi `r`, bobot `w`, kontribusi `c = r × w`, serta **Skor Akhir Presisi Penuh** (`0.870000...`), versi mesin `1.0.0`, pelaksana, skenario, dan waktu run.
  4. Opsional cepat (`TC-08`): login di tab incognito sebagai **`viewer / viewer123`**, coba buka `/audit` atau tekan simpan di `/pengaturan` -> muncul `HTTP 403`; buka `/audit` di tab Admin untuk memperlihatkan log `MUTASI_DITOLAK`.

### Langkah 7 — Pembanding Excel & Cross-Check Menyeluruh (`TC-06`)
- **Tindakan**:
  1. Buka workbook [`SPK14_RAFAEL RIZKY_3125522007_ALDO RACHMAD HIDAYAT_3125522003.xlsx`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/SPK14_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003.xlsx) sheet **`45_Validasi_Excel`**: tunjukkan bahwa seluruh `141` baris rumus Excel (16 baris Dataset Acuan P12 + 125 baris Kasus Proyek) memiliki selisih `0` dan status **`Lulus`**.
  2. Buka [`SPK15_RAFAEL RIZKY_3125522007_ALDO RACHMAD HIDAYAT_3125522003.xlsx`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/SPK15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003.xlsx) sheet **`48_Hasil_Uji`** & **`49_Log_Cacat`**: tunjukkan rekap pengujian (`maxDiff = 0` pada `1.816` skor `reference_crosscheck.test.js`, `0` cacat `P0/P1` terbuka).

---

## Data Cadangan Demo (Rencana Darurat Jika Terjadi Gangguan saat Presentasi)

| Kondisi Gangguan | Langkah Cadangan Cepat |
|---|---|
| **Data DB berubah/berantakan selama demo** | Login Admin -> `/pengaturan` -> klik **Reset ke Default Rancangan Awal**, atau jalankan `npm run seed` / hapus `data/spk_sawit.db` lalu `npm start` untuk memulihkan `65` sel matriks, `5` skenario bobot, dan `5` sampel `BS-2026-001` s.d. `BS-2026-005`. |
| **Koneksi CDN (Tailwind / FontAwesome) lambat di ruang sidang** | Seluruh HTML, tabel matriks SAW, status waktu, panduan dosis, dan skrip preset lokal (`/js/simulation.js`) tetap berfungsi penuh; bukti visual cadangan juga tersedia pada 11 tangkapan layar di folder `screenshots/`. |
| **Perlu pembuktian cepat seluruh skenario di terminal** | Jalankan `node scripts/run_p15_sensitivity.js` (menjalankan `30` kombinasi demo offline dalam ~1 detik) atau `npm test` (menjalankan `7` berkas tes otomatis pada basis data `:memory:`). |
