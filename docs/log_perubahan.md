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
