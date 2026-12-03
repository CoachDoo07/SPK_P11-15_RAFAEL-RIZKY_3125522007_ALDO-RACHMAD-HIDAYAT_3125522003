# Log Perubahan Kode & Pengujian (P13–P15)

Catatan setiap perubahan desain, implementasi, serta penyesuaian tes lama beserta alasan teknisnya.

---

## Tahap 1 — Mesin SAW Murni (P14)

### 1. Pemisahan Mesin SAW Murni dan Presisi Penuh
- **Perubahan**:
  - Menambahkan modul murni `src/services/saw/` (`constants.js`, `validator.js`, `engine.js`, `index.js`) dengan fungsi `computeSaw({ criteria, alternatives, values })` tanpa dependensi ke `db`, `req`, atau `res`.
  - Mengubah `src/services/sawService.js` (`SawService.calculate`) menjadi adapter tipis yang mengambil kriteria, alternatif, dan matriks kecocokan dari SQLite lalu memanggil `computeSaw`.
  - Menghapus pembulatan `Number(...toFixed(4))` di dalam `SawService.calculate()` pada `normalizedMatrix`, `weightedMatrix`, `ranking[].score`, dan `equivalenceDetails.difference`. Pembulatan kini hanya dilakukan pada layer tampilan (EJS).
  - Menetapkan konstanta `VERSI_MESIN = '1.0.0'`, `WEIGHT_TOLERANCE = 1e-6`, dan `TIE_TOLERANCE = 1e-9`.
- **Alasan `WEIGHT_TOLERANCE = 1e-6` (sebelumnya `0.001`)**:
  - Toleransi lama `0.001` di `SettingsController` dan `settings/index.ejs` memungkinkan input bobot dengan selisih hingga `0.0009` (mis. `0.9991`) lolos validasi, yang dapat menggeser skor akhir SAW melebihi ambang ketelitian pembandingan Excel (`0,000001` / `1e-6`).
  - Menyamakan toleransi bobot menjadi `1e-6` di mesin maupun halaman Pengaturan menjaga konsistensi akurasi `<= 1e-6` sambil tetap menoleransi galat representasi biner floating-point IEEE-754 pada bilangan desimal wajar.
- **Aturan Tie vs Pilihan Setara**:
  - Aturan tie (`TIE_TOLERANCE = 1e-9`): jika selisih dua skor `<= 1e-9`, keduanya diberi peringkat yang sama (pola `1, 2, 2, 4`) dan menghasilkan peringatan `"Skor sama (tie)..."` di `warnings` serta badge di halaman hasil.
  - Aturan Pilihan Setara (`EQUIVALENCE_THRESHOLD = 0.05`): tetap dipertahankan dan kini dihitung dari skor presisi penuh (`|V1 - V2| < EQUIVALENCE_THRESHOLD`).
- **Validasi Domain V01–V08**:
  - V01 (jumlah bobot = 1 dalam `1e-6`, bobot `[0, 1]`, tidak negatif — dicek saat simpan bobot maupun saat hitung), V02 (arah hanya `benefit`/`cost`), V03 (kode alternatif unik), V04 (kelengkapan setiap pasangan alternatif-kriteria dengan daftar sel yang kosong), V05 (angka terhingga & berada di rentang matriks `1-5`, tolak `NaN`/teks/`Infinity`), V06 (nilai `cost > 0` dan `max benefit > 0`), V07 (minimal 2 alternatif), V08 (setiap run menyimpan snapshot penuh dan tidak menimpa run lama).
  - `RecommendationController.postCalculate()` meneruskan pesan spesifik `SawValidationError` ke flash error alih-alih pesan generik `"Gagal melakukan perhitungan rekomendasi."`.

### 2. Perubahan Asersi pada Tes Lama
- **[test/saw.test.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/test/saw.test.js)**:
  - *Skenario 6 (Defisiensi P, baris 109–111)*: Sebelumnya memakai `assert.strictEqual(sawP.ranking[0].score, 0.85)` dan `0.83`. Setelah skor dipertahankan dalam presisi penuh IEEE-754 tanpa `toFixed(4)` di engine, nilai presisi penuh `0.35*(4/5) + 0.25*(5/5) + 0.20*(3/5) + 0.20*(5/5)` adalah `0.8500000000000001` dan `0.8300000000000001`. Asersi diubah untuk memverifikasi ketepatan presisi penuh (`Math.abs(score - target) < 1e-9`) sekaligus nilai bulat tampilan (`Number(score.toFixed(4)) === 0.85` / `0.83`).
  - *Skenario 7 (Cost vs Benefit, baris 134–153)*: Sebelumnya membandingkan `normalizedMatrix[].values.C3` dengan `Number((minC3 / x).toFixed(4))` dan `Number((x / maxC3).toFixed(4))`. Karena `normalizedMatrix` kini menyimpan presisi penuh, asersi diubah membandingkan terhadap nilai presisi penuh `minC3 / x` / `x / maxC3` (`< 1e-12`) dan hasil pembulatan tampilan `.toFixed(4)`.
- **[test/audit.test.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/test/audit.test.js)**:
  - *Poin (b) (Sampel riwayat seed BS-2026-001, BS-2026-002, BS-2026-004, baris 68–86)*: Karena kolom `top_score` dan `second_score` pada tabel `recommendations` kini menyimpan skor presisi penuh (`0.9299999999999999`, `0.8500000000000001`, `0.8300000000000001`), asersi `strictEqual` angka bulat diubah menjadi pengecekan presisi penuh (`< 1e-9`) sekaligus kesamaan hasil bulat 4 desimal (`Number(score.toFixed(4))`).

---

## Tahap 2 — Riwayat, Skenario, Audit (P14)

### 1. Skema Non-Destruktif, Skenario Bobot, AuditLog, dan Soft Delete
- **Perubahan**:
  - [src/config/database.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/config/database.js): Menambahkan tabel `scenarios`, `scenario_weights`, `audit_logs`, serta kolom migrasi non-destruktif `engine_version`, `run_by`, `scenario_id`, `scenario_name`, `deleted_at`, `deleted_by` pada `recommendations`.
  - [src/config/seed.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/config/seed.js): Menambahkan seed user demo `viewer` (`viewer / viewer123`) dan 5 skenario bobot awal (`Bobot Dasar` 35/25/20/20 serta 4 skenario penguatan kriteria `SCN-C1`..`SCN-C4`), serta menyimpan metadata run & snapshot penuh pada sampel `recommendations`.
  - [src/services/scenarioService.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/services/scenarioService.js), [src/controllers/scenarioController.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/controllers/scenarioController.js), dan [src/views/scenarios/index.ejs](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/views/scenarios/index.ejs): Halaman `/skenario` untuk daftar skenario, buat/salin/ubah bobot skenario (admin, validasi V01–V02), dan perbandingan pemenang serta perubahan peringkat seluruh skenario pada satu input kondisi.
  - [src/services/auditService.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/services/auditService.js), [src/controllers/auditController.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/controllers/auditController.js), dan [src/views/audit/index.ejs](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/views/audit/index.ejs): Halaman `/audit` khusus admin yang mencatat ubah bobot, ubah matriks, reset default, buat/ubah skenario, pembuatan run, soft delete riwayat, login berhasil/gagal, serta setiap percobaan mutasi atau CSRF yang ditolak.
  - [src/controllers/historyController.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/controllers/historyController.js) dan [src/controllers/dashboardController.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/controllers/dashboardController.js): Mengubah hapus riwayat (`deleteItem` & `clearAll`) menjadi **soft delete** (`deleted_at`, `deleted_by`) agar bukti keputusan tidak pernah hilang secara fisik (mencegah cacat P0 kehilangan data run), serta menyaring `deleted_at IS NULL` dari dashboard, daftar riwayat, dan ekspor CSV.
  - [src/middleware/authMiddleware.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/middleware/authMiddleware.js) & view (`isAdmin`): Memisahkan kontrol peran `admin` dan `viewer` (lihat-saja); seluruh percobaan mutasi oleh `viewer` dibalas `HTTP 403` ([403.ejs](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/views/403.ejs)) dan dicatat di `audit_logs`, sedangkan anonim diarahkan ke `/login` dan dicatat di `audit_logs`.
  - [src/controllers/recommendationController.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/controllers/recommendationController.js), [form.ejs](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/views/recommendation/form.ejs), dan [result.ejs](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/views/recommendation/result.ejs): Menambahkan pilihan skenario di form, snapshot lengkap + metadata run, penelusuran audit satu alternatif (`?alt=A1..A5`), serta kotak batasan & kondisi berlaku hasil.
- **Catatan Kompatibilitas Tes Lama**:
  - Seluruh 4 file tes lama (`saw.test.js`, `dosage.test.js`, `audit.test.js`, `e2e.test.js`) tetap lulus tanpa modifikasi tambahan pada Tahap 2.

## Tahap 3 — Pencocokan Referensi & Workbook Excel Validasi P14

- **Perubahan**:
  - [scripts/reference_saw.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/scripts/reference_saw.js): Implementasi referensi SAW independen (tanpa mengimpor modul `src/`).
  - [scripts/build_eviden_xlsx.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/scripts/build_eviden_xlsx.js) dan [SPK14_RAFAEL RIZKY_3125522007_ALDO RACHMAD HIDAYAT_3125522003.xlsx](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003.xlsx): Workbook eviden P14 dengan `141` baris rumus Excel aktif (16 baris Dataset Acuan P12 + 125 baris Kasus Proyek), seluruhnya berstatus `Lulus` dan selisih maksimum `0` terhadap `reference_saw.js` maupun rumus Excel.

---

## Tahap 4 — Pengujian Lengkap, Sensitivitas Proyek, & Triase Cacat (P15)

### 1. Penambahan Berkas Pengujian Otomatis & Skrip Sensitivitas
- **[test/saw_pure.test.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/test/saw_pure.test.js)**: Pengujian unit mesin SAW murni tanpa DB/HTTP mencakup Dataset Acuan P12 & jejak `A4`, 4 skenario sensitivitas P12 (`TC-03`), pemisahan arah `cost` vs `benefit` (`TC-15`, `V02`), urutan peringkat menurun (`TC-16`), aturan tie `<= 1e-9` dan pemisahannya dari pilihan setara (`TC-13`), serta validasi `V01`–`V07` (`TC-01` bobot `0,95`, `TC-09` bobot negatif `-0,10`, `TC-10` cost `= 0`, `TC-12` satu alternatif, `TC-11` kode duplikat, `TC-02` nilai kosong, `TC-14` NaN/teks/Infinity/ekstrem luar rentang 1–5).
- **[test/reference_crosscheck.test.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/test/reference_crosscheck.test.js)**: Pengujian cross-check `computeSaw()` dan `SawService.calculate()` terhadap `scripts/reference_saw.js` pada 4 skenario P12 (`16` skor) serta seluruh `72` kombinasi input proyek non-`TUNDA` (`C1 × C2 × C3 × C4`) pada `5` skenario bobot DB (`360` run = `1.800` skor & rank, seluruhnya `maxDiff = 0` dalam toleransi `1e-6`), ditambah pengujian proyek: semua `36` kombinasi `TUNDA` tidak menjalankan SAW, `SIRAM_DAHULU` tetap menghitung SAW, dan ambang Pilihan Setara (`< 0,05`) diuji pada presisi penuh.
- **[test/scenario_audit.test.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/test/scenario_audit.test.js)**: Pengujian HTTP integrasi & DB in-memory untuk imutabilitas run lama setelah perubahan bobot skenario (`TC-04`), rekonstruksi audit satu alternatif `?alt=A3` (`TC-05`), penolakan seluruh aksi mutasi oleh `viewer` (`403`) dan `anonim` (`302 -> /login`) beserta pencatatan `MUTASI_DITOLAK` di `audit_logs` (`TC-08`), verifikasi soft delete (`deleted_at`, `deleted_by`) tidak menghapus baris fisik dan menyaring daftar/CSV, serta pengecekan `V01` saat hitung dan pesan spesifik `V04` (`A3-C1`) via form HTTP.
- **[package.json](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/package.json)**: Mendaftarkan seluruh 7 berkas tes ke skrip `"test"` (`saw.test.js`, `dosage.test.js`, `audit.test.js`, `saw_pure.test.js`, `reference_crosscheck.test.js`, `scenario_audit.test.js`, `e2e.test.js`).
- **[scripts/run_p15_sensitivity.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/scripts/run_p15_sensitivity.js)**, **[docs/sensitivitas_proyek.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/sensitivitas_proyek.md)**, dan **[docs/log_cacat.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/log_cacat.md)**: Skrip & dokumentasi lengkap sensitivitas 6 demo × 5 skenario bobot (`30` kombinasi) serta triase cacat `DEF-01` s.d. `DEF-07`.

### 2. Pemetaan Nomor Kasus Uji Stabil (TC-01 s.d. TC-16 + TC Proyek)
| ID | Kasus Uji | Berkas / Bukti Uji | Status |
|---|---|---|---|
| **TC-01** | Bobot `0,95` ditolak (`V01`) | `test/saw_pure.test.js` bagian 6 + `test/scenario_audit.test.js` bagian 5 | **Lulus (Otomatis)** |
| **TC-02** | Satu nilai kosong ditolak dengan daftar sel (`V04`) | `test/saw_pure.test.js` bagian 6 (`A2-Ketepatan`) + `test/scenario_audit.test.js` bagian 5 (`A3-C1` HTTP) | **Lulus (Otomatis)** |
| **TC-03** | Dataset P12 (skor, rank, jejak A4, 4 skenario sensitivitas) | `test/saw_pure.test.js` bagian 1 & 2 + `SPK14` sheet `45_Validasi_Excel` | **Lulus (Otomatis)** |
| **TC-04** | Bobot diubah, run lama utuh (dua run ID berbeda) | `test/scenario_audit.test.js` bagian 1 (Run #6 vs #7) | **Lulus (Otomatis)** |
| **TC-05** | Audit satu alternatif (x sampai skor presisi penuh) | `test/scenario_audit.test.js` bagian 2 (`?alt=A3`) | **Lulus (Otomatis)** |
| **TC-06** | Seluruh selisih skor `<= 1e-6` dan rank identik | `test/reference_crosscheck.test.js` (`16` P12 + `1.800` proyek, `maxDiff = 0`) + `SPK14` (`141` baris) | **Lulus (Otomatis)** |
| **TC-07** | Uji pengguna baru (observasi manual) | Template disediakan pada sheet `50_Evaluasi_Pengguna` (Tahap 5; belum diisi data manual) | **Belum Diuji (Manual)** |
| **TC-08** | Viewer/anonim mencoba mengubah data ditolak + `AuditLog` | `test/scenario_audit.test.js` bagian 3 (`16` percobaan mutasi ditolak + `MUTASI_DITOLAK`) | **Lulus (Otomatis)** |
| **TC-09** | Bobot negatif `-0,10` ditolak (`V01`) | `test/saw_pure.test.js` bagian 6 + `test/audit.test.js` Poin (k) | **Lulus (Otomatis)** |
| **TC-10** | Nilai kriteria `cost = 0` ditolak (`V06`) | `test/saw_pure.test.js` bagian 6 | **Lulus (Otomatis)** |
| **TC-11** | Kode alternatif duplikat ditolak (`V03`) | `test/saw_pure.test.js` bagian 6 | **Lulus (Otomatis)** |
| **TC-12** | Dataset hanya satu alternatif ditolak (`V07`) | `test/saw_pure.test.js` bagian 6 | **Lulus (Otomatis)** |
| **TC-13** | Skor sama (tie `<= 1e-9` -> rank `1,2,2,4` + warning) | `test/saw_pure.test.js` bagian 5 | **Lulus (Otomatis)** |
| **TC-14** | Nilai ekstrem / `NaN` / `Infinity` / teks ditolak (`V05`) | `test/saw_pure.test.js` bagian 6 (`0, 6, 999, -5, NaN, Infinity`) | **Lulus (Otomatis)** |
| **TC-15** | Arah `cost` (`min/x`) vs `benefit` (`x/max`) benar | `test/saw_pure.test.js` bagian 3 + `test/saw.test.js` Poin 7 | **Lulus (Otomatis)** |
| **TC-16** | Urutan rank tidak terbalik | `test/saw_pure.test.js` bagian 4 | **Lulus (Otomatis)** |
| **TC-PRY-01** | Aturan `TUNDA` tidak menjalankan SAW | `test/reference_crosscheck.test.js` bagian 3 (`36` kombinasi `TUNDA`) + `test/audit.test.js` Poin (h) | **Lulus (Otomatis)** |
| **TC-PRY-02** | Aturan `SIRAM_DAHULU` tetap menjalankan SAW | `test/reference_crosscheck.test.js` bagian 3 (`A2` rank 1, `5` alternatif) + `test/dosage.test.js` | **Lulus (Otomatis)** |
| **TC-PRY-03** | Pilihan Setara (`< 0,05`) memakai skor presisi penuh | `test/reference_crosscheck.test.js` bagian 3 (`0.04999` vs `0.05001`) + `test/saw.test.js` Poin 6 | **Lulus (Otomatis)** |

### 3. Catatan Tes Lama
- Seluruh 4 berkas tes sebelumnya (`saw.test.js`, `dosage.test.js`, `audit.test.js`, `e2e.test.js`) **tidak diubah** pada Tahap 4 dan tetap lulus 100% dalam rangkaian regresi penuh.

---

## Tahap 5 — Dokumentasi Lengkap, Naskah Buku, Screenshot, & Workbook SPK15 (P13–P15)

- **Dokumentasi Teknis & Panduan ([`docs/`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs))**:
  - [39_Kebutuhan_Sistem.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/39_Kebutuhan_Sistem.md), [40_Kamus_Data.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/40_Kamus_Data.md), [41_Alur_Proses.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/41_Alur_Proses.md), [42_Uji_Desain.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/42_Uji_Desain.md), [rancangan_halaman.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/rancangan_halaman.md), [panduan_pengguna.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/panduan_pengguna.md), dan [skenario_demo.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/skenario_demo.md) disusun berdasarkan implementasi aktual.
- **Naskah Bahan Buku (`docs/naskah/`)**:
  - [01_narasi_perancangan.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/naskah/01_narasi_perancangan.md) (`656` kata prosa / `773` total), [02_narasi_implementasi.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/naskah/02_narasi_implementasi.md) (`675` kata prosa / `751` total), dan [03_studi_kasus_lengkap.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/docs/naskah/03_studi_kasus_lengkap.md) (`982` kata prosa / `1.175` total).
- **Pembaruan [README.md](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/README.md) & Screenshot**: Menghapus path `"d:\Proyek nyawit"` (`DEF-07` tertutup), memutakhirkan [capture_screenshots.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/scripts/capture_screenshots.js) (`:memory:`, tanpa hardcode path lokal), dan memperbarui `11` tangkapan layar di [`screenshots/`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/screenshots) termasuk `09_skenario.png` & `10_audit.png`.
- **Workbook Eviden P15**: [build_spk15_xlsx.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/scripts/build_spk15_xlsx.js) menghasilkan [SPK15_RAFAEL RIZKY_3125522007_ALDO RACHMAD HIDAYAT_3125522003.xlsx](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/SPK15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003.xlsx) berisi sheet `47_Rencana_Uji`, `48_Hasil_Uji`, `49_Log_Cacat`, `50_Evaluasi_Pengguna` (template kosong manual), `51_Kesiapan_UAS`, `05_Narasi_Kasus` (`982` kata), dan `12_Validasi` (`SEMUA OK`).
