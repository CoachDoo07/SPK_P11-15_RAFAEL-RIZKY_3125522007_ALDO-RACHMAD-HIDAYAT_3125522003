# 41. Alur Proses Utama, Alur Gagal, dan Validasi Domain

Dokumen ini menjabarkan alur kendali nyata aplikasi dari penerimaan input HTTP hingga pembentukan snapshot, termasuk penanganan jalur sukses (`LAYAK`, `SIRAM_DAHULU`), jalur tunda (`TUNDA`), jalur gagal validasi (`V01–V08`), serta penolakan keamanan (RBAC & CSRF).

---

## 1. Diagram Alur Keputusan Rekomendasi (`POST /rekomendasi/hitung`)

```mermaid
flowchart TD
  A["Pengguna mengisi form /rekomendasi/baru"] --> B["Cek CSRF token & rate limit (30/menit)"]
  B -->|Gagal CSRF| B1["HTTP 403 + Log CSRF_DITOLAK"]
  B -->|Lolos| C["Validasi keberadaan & whitelist subkriteria C1-C4 dari DB"]
  C -->|Tidak valid / panjang > 40 / batch duplikat| C1["Flash error spesifik -> redirect /rekomendasi/baru"]
  C -->|Valid| D["Resolusi skenario bobot terpilih (atau Bobot Aktif Pengaturan)"]
  D -->|ID skenario invalid| C1
  D -->|OK| E["DosageService.checkTimingSuitability(media_moisture)"]
  E -->|terlalu_basah -> TUNDA| F["JANGAN jalankan SAW; ranking = null; simpan snapshot TUNDA"]
  F --> I["Simpan recommendations + AuditLog BUAT_RUN -> redirect /hasil/:id"]
  E -->|optimal -> LAYAK atau rendah -> SIRAM_DAHULU| G["SawService.calculate() -> ambil matriks DB -> computeSaw()"]
  G -->|Gagal V01..V07| G1["Flash SawValidationError (mis. V01/V04 sel kosong) -> /rekomendasi/baru"]
  G -->|Lulus| H["Cek tie <= 1e-9 + Pilihan Setara < 0,05 + DosageService (pupuk 1 & 2)"]
  H --> I
```

---

## 2. Rincian Alur Sukses

### 2.1 Alur Perhitungan Penuh (`LAYAK` / `SIRAM_DAHULU`)
1. **Input**: Pengguna memasukkan `batch_code` (otomatis `BS-YYYY-NNN` atau kustom `<= 40` char), `variety`, subkriteria `C1` (kondisi daun), `C2` (fase bibit), `C3` (pH media), `C4` (kelembapan media), dan memilih `scenario_id` (`active` atau salah satu ID di tabel `scenarios`).
2. **Timing Check**: Jika `C4 = optimal` (`LAYAK`) atau `C4 = rendah` (`SIRAM_DAHULU`, dengan instruksi siram air bersih 30–60 menit sebelumnya), proses berlanjut ke mesin SAW.
3. **Eksekusi SAW (`computeSaw`)**:
   - Memvalidasi bobot (`V01`: `0 <= w <= 1` dan `|sum - 1| <= 1e-6`), arah (`V02`: hanya `benefit`/`cost`), keunikan alternatif (`V03`), kelengkapan seluruh pasangan alternatif-kriteria (`V04`), rentang angka `1–5` terhingga (`V05`), pembagi non-nol (`V06`), dan minimal 2 alternatif (`V07`).
   - Menentukan referensi kolom: `max` untuk `benefit`, `min` untuk `cost`.
   - Menghitung matriks normalisasi `r` (`x / max` atau `min / x`) dan kontribusi `c = r × w` dalam presisi penuh IEEE-754.
   - Menjumlahkan skor akhir `V_i`, mengurutkan menurun, menetapkan peringkat kompetisi bila `|Δscore| <= 1e-9` (pola `1, 2, 2, 4` + peringatan `Skor sama`), serta mengevaluasi `Pilihan Setara` bila `|V1 - V2| < 0.05`.
4. **Penentuan Dosis**: `DosageService.determineDosage()` menentukan takaran pupuk peringkat 1 (plus peringkat 2 bila setara), menyesuaikan dosis ke batas bawah bila media `asam` khusus pupuk bereaksi masam (`Urea`), dan membubuhkan flag `verified: true` hanya pada `NPK Majemuk` fase `main_nursery_awal` pH `optimal`.
5. **Pembekuan Snapshot (`V08`)**: Sistem menyimpan seluruh payload perhitungan ke `recommendations` (beserta `engine_version`, `run_by`, `scenario_id`, `scenario_name`, serta `top_score` dan `second_score` presisi penuh), mencatat `BUAT_RUN` ke `audit_logs`, lalu mengarahkan ke `/rekomendasi/hasil/:id`.

### 2.2 Alur Skenario & Pembandingan Antarskenario (`/skenario`)
1. Pengguna memilih kombinasi kondisi bibit & media di form pembanding `/skenario`.
2. Jika `C4 = terlalu_basah`, `ScenarioService.compareAll()` mengembalikan `blockedByTiming = true` dan mengosongkan tabel peringkat.
3. Jika layak, `compareAll()` menjalankan `SawService.calculate()` untuk setiap skenario terdaftar memakai `weightsOverride` masing-masing tanpa memodifikasi `criteria` maupun riwayat run, lalu menghitung perubahan peringkat (`Δrank`) relatif terhadap `SCN-DASAR` (*Bobot Dasar*).

### 2.3 Alur Jejak Audit & Soft Delete (`/audit` & `/riwayat`)
1. Pada `/rekomendasi/hasil/:id?alt=A1..A5`, `RecommendationController.buildSingleAlternativeTrace()` mengekstrak satu baris alternatif dari snapshot run tersimpan untuk memperlihatkan seluruh jejak `x_ij -> referensi -> r -> w -> c -> skor presisi penuh -> rank`.
2. Pada `/riwayat`, admin yang menghapus satu entri (`POST /riwayat/hapus/:id`) atau mengosongkan riwayat (`POST /riwayat/kosongkan`) hanya mengisi kolom `deleted_at` dan `deleted_by`; entri tidak lagi muncul di `/riwayat`, `/`, maupun `/riwayat/export/csv`, namun rekaman fisiknya tetap tersimpan utuh di SQLite beserta log audit `HAPUS_RIWAYAT`/`KOSONGKAN_RIWAYAT`.

---

## 3. Alur Gagal, Blokir, & Validasi

| Skenario Gagal | Titik Deteksi | Respons Aplikasi & Pemulihan |
|---|---|---|
| **Kelembapan `terlalu_basah` (`TUNDA`)** | `DosageService.checkTimingSuitability` | SAW **tidak dijalankan** (`sawResult = null`, `top_score = null`), halaman hasil menampilkan banner merah penundaan & instruksi drainase 1–2 hari. |
| **Input form kosong / di luar whitelist / duplikat batch** | `RecommendationController.postCalculate` | Transaksi dibatalkan; pengguna diarahkan kembali ke `/rekomendasi/baru` dengan flash error spesifik. |
| **Jumlah bobot != 1 (`V01`) atau bobot negatif** | `validateCriteriaAndWeights` & `computeSaw` | Ditolak sebelum simpan di `/pengaturan/bobot` dan `/skenario` maupun saat `SawService.calculate()` dipanggil; upaya ditolak dicatat di `audit_logs`. |
| **Sel matriks `suitability_matrix` kosong (`V04`)** | `validateSawInput` di mesin SAW | Memunculkan `SawValidationError('V04')` yang menuliskan seluruh pasangan kosong (mis. `A3-C1`) agar admin segera melengkapi sel terkait di `/pengaturan`. |
| **Cost = 0 / < 2 alternatif / Duplikat / NaN (`V06/V07/V03/V05`)** | `validateSawInput` di mesin SAW | Perhitungan dihentikan pada lapisan domain sebelum pembagian atau perankingan berlangsung. |
| **Akses mutasi atau `/audit` oleh `viewer` / anonim** | `requireAdmin` di `authMiddleware.js` | `viewer` dibalas `HTTP 403` ([403.ejs](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/views/403.ejs)); anonim diarahkan ke `/login`. Seluruhnya dicatat sebagai `MUTASI_DITOLAK` di `audit_logs`. |
| **Brute-force login / spam hitung SAW** | `loginRateLimiter` & `recommendationRateLimiter` | Kegagalan login ke-6 dalam 15 menit dibalas `HTTP 429` + log `LOGIN_DIBLOKIR`; permintaan `/rekomendasi/hitung` > 30 kali/menit per IP dibalas `HTTP 429`. |
