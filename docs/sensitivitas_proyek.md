# Analisis Sensitivitas Bobot Proyek (P15)

Dokumen ini mencatat hasil eksekusi aktual skrip [run_p15_sensitivity.js](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/scripts/run_p15_sensitivity.js) yang menjalankan **6 skenario demo aplikasi × 5 skenario bobot tersimpan** (`30` kombinasi kasus, `25` di antaranya menjalankan SAW dan `5` diblokir aturan `TUNDA`) menggunakan `ScenarioService.compareAll()` dan `SawService.calculate()` di SQLite ter-seed standar.

---

## 1. Definisi Skenario Bobot yang Diuji

| Kode Skenario | Nama Skenario | C1 (Daun) | C2 (Fase) | C3 (pH) | C4 (Kelembapan) | Jumlah |
|---|---|---:|---:|---:|---:|---:|
| `SCN-DASAR` | Bobot Dasar *(acuan)* | 35% (0,35) | 25% (0,25) | 20% (0,20) | 20% (0,20) | 1,00 |
| `SCN-C1` | C1 Daun Diperkuat | 50% (0,50) | 20% (0,20) | 15% (0,15) | 15% (0,15) | 1,00 |
| `SCN-C2` | C2 Fase Diperkuat | 25% (0,25) | 45% (0,45) | 15% (0,15) | 15% (0,15) | 1,00 |
| `SCN-C3` | C3 pH Media Diperkuat | 25% (0,25) | 20% (0,20) | 40% (0,40) | 15% (0,15) | 1,00 |
| `SCN-C4` | C4 Kelembapan Diperkuat | 25% (0,25) | 20% (0,20) | 15% (0,15) | 40% (0,40) | 1,00 |

---

## 2. Ringkasan Hasil Pemenang & Perubahan Peringkat (30 Kombinasi)

| Demo | Kondisi & Status Waktu | Skenario | Juara (Rank 1) | Skor Juara | Runner-Up (Rank 2) | Perubahan Rank vs `SCN-DASAR` | Catatan Khusus |
|---|---|---|---|---:|---|---|---|
| **D1** | Pre-Nursery Daun Normal (`LAYAK`) | `SCN-DASAR` | **A5 (POC)** | `1.000000` | A2 (`0.9000`) | Acuan | Tie rank #3 (`A1=A4=0.7100`) |
| D1 | Pre-Nursery Daun Normal (`LAYAK`) | `SCN-C1` | **A5 (POC)** | `1.000000` | A2 (`0.9200`) | Tetap (`Δ0`) | Tie rank #3 (`A1=A4=0.6800`) |
| D1 | Pre-Nursery Daun Normal (`LAYAK`) | `SCN-C2` | **A5 (POC)** | `1.000000` | A2 (`0.8200`) | Tetap (`Δ0`) | Tie rank #3 (`A1=A4=0.6300`) |
| D1 | Pre-Nursery Daun Normal (`LAYAK`) | `SCN-C3` | **A5 (POC)** | `1.000000` | A2 (`0.9200`) | Tetap (`Δ0`) | Tie rank #3 (`A1=A4=0.7800`) |
| D1 | Pre-Nursery Daun Normal (`LAYAK`) | `SCN-C4` | **A5 (POC)** | `1.000000` | A2 (`0.9200`) | Tetap (`Δ0`) | Tie rank #3 (`A1=A4=0.7800`) |
| **D2** | Defisiensi N (`LAYAK`) | `SCN-DASAR` | **A1 (Urea)** | `0.950000` | A2 (`0.9300`) | Acuan | Pilihan Setara (`Δ = 0.0200`) |
| D2 | Defisiensi N (`LAYAK`) | `SCN-C1` | **A1 (Urea)** | `0.960000` | A2 (`0.9000`) | Tetap (`Δ0`) | Gap melebar (`0.0600 >= 0.05`) |
| D2 | Defisiensi N (`LAYAK`) | `SCN-C2` | **A2 (NPK)** | `0.950000` | A1 (`0.9100`) | **Berubah (`A2 +1`, `A1 -1`)** | Pilihan Setara (`Δ = 0.0400`) |
| D2 | Defisiensi N (`LAYAK`) | `SCN-C3` | **A1 (Urea)** | `0.960000` | A2 (`0.9500`) | Tetap (`Δ0`) | Pilihan Setara (`Δ = 0.0100`) |
| D2 | Defisiensi N (`LAYAK`) | `SCN-C4` | **A1 (Urea)** | `0.960000` | A2 (`0.9500`) | Tetap (`Δ0`) | Pilihan Setara (`Δ = 0.0100`) |
| **D3** | Defisiensi P Tanah Masam (`LAYAK`) | `SCN-DASAR` | **A2 (NPK)** | `0.850000` | A3 (`0.8300`) | Acuan | Pilihan Setara (`Δ = 0.0200`) |
| D3 | Defisiensi P Tanah Masam (`LAYAK`) | `SCN-C1` | **A3 (SP-36)** | `0.870000` | A2 (`0.8400`) | **Berubah (`A3 +1`, `A2 -1`)** | Pilihan Setara (`Δ = 0.0300`) |
| D3 | Defisiensi P Tanah Masam (`LAYAK`) | `SCN-C2` | **A2 (NPK)** | `0.890000` | A3 (`0.8200`) | Tetap (`Δ0`) | Gap melebar (`0.0700 >= 0.05`) |
| D3 | Defisiensi P Tanah Masam (`LAYAK`) | `SCN-C3` | **A5 (POC)** | `0.860000` | A2 (`0.7900`) | **Berubah (`A5 +2`, `A2 -1`, `A3 -1`, `A4 +1`, `A1 -1`)** | Tidak setara (`Δ = 0.0700`) |
| D3 | Defisiensi P Tanah Masam (`LAYAK`) | `SCN-C4` | **A2 (NPK)** | `0.890000` | A3 (`0.8700`) | Tetap (`Δ0`) | Pilihan Setara (`Δ = 0.0200`) |
| **D4** | Defisiensi K (`LAYAK`) | `SCN-DASAR` | **A4 (KCl)** | `1.000000` | A2 (`0.9300`) | Acuan | Tidak setara (`Δ = 0.0700`) |
| D4 | Defisiensi K (`LAYAK`) | `SCN-C1` | **A4 (KCl)** | `1.000000` | A2 (`0.9000`) | Tetap (`Δ0`) | Tidak setara (`Δ = 0.1000`) |
| D4 | Defisiensi K (`LAYAK`) | `SCN-C2` | **A4 (KCl)** | `1.000000` | A2 (`0.9500`) | Tetap (`Δ0`) | Catatan IEEE-754 (`0.9500000000000001`)* |
| D4 | Defisiensi K (`LAYAK`) | `SCN-C3` | **A4 (KCl)** | `1.000000` | A2 (`0.9500`) | Tetap (`Δ0`) | Catatan IEEE-754 (`0.9500000000000001`)* |
| D4 | Defisiensi K (`LAYAK`) | `SCN-C4` | **A4 (KCl)** | `1.000000` | A2 (`0.9500`) | Tetap (`Δ0`) | Catatan IEEE-754 (`0.9500000000000001`)* |
| **D5** | Media Terlalu Basah (`TUNDA`) | `SCN-DASAR..C4` | *(Tidak dihitung)* | `-` | `-` | Tidak dijalankan (5/5 skenario) | Aturan `TUNDA` memblokir SAW |
| **D6** | Media Kering (`SIRAM_DAHULU`) | `SCN-DASAR` | **A2 (NPK)** | `0.880000` | A1 (`0.8500`) | Acuan | Pilihan Setara (`Δ = 0.0300`) |
| D6 | Media Kering (`SIRAM_DAHULU`) | `SCN-C1` | **A1 (Urea)** | `0.885000` | A2 (`0.8625`) | **Berubah (`A1 +1`, `A2 -1`)** | Pilihan Setara (`Δ = 0.0225`) |
| D6 | Media Kering (`SIRAM_DAHULU`) | `SCN-C2` | **A2 (NPK)** | `0.912500` | A1 (`0.8350`) | Tetap (`Δ0`) | Tidak setara (`Δ = 0.0775`) |
| D6 | Media Kering (`SIRAM_DAHULU`) | `SCN-C3` | **A2 (NPK)** | `0.912500` | A1 (`0.8850`) | Tetap (`Δ0` juara; `A4 +1`, `A3 -1`) | Pilihan Setara (`Δ = 0.0275`) |
| D6 | Media Kering (`SIRAM_DAHULU`) | `SCN-C4` | **A5 (POC)** | `0.860000` | A2 (`0.8500`) | **Berubah (`A5 +2`, `A2 -1`, `A1 -1`)** | Pilihan Setara (`Δ = 0.0100`) |

*\*Catatan IEEE-754 pada D4 (`SCN-C2`, `SCN-C3`, `SCN-C4`): secara aljabar desimal skor `A2` adalah `0.25×(4/5) + 0.45×1 + 0.15×1 + 0.15×1 = 0.95`, namun pada aritmetika floating-point IEEE-754 bernilai `0.9500000000000001`, sehingga `1.0 - 0.9500000000000001 = 0.04999999999999993 < 0.05` dan memicu badge Pilihan Setara (tercatat di `DEF-06`).*

---

## 3. Penjelasan Keterkaitan Perubahan Pemenang dengan Arah Bobot (Bukan Cacat)

Dari `25` perhitungan aktif (`D1..D4` dan `D6` × `5` skenario), tercatat **5 kali pergantian pemenang** (`20%` kasus aktif) dan seluruhnya konsisten secara matematis serta selaras dengan preferensi bobot yang dinaikkan:

1. **D1 (Pre-Nursery Daun Normal)** — *Stabil (`A5 / POC` selalu menang `1.0000`)*:
   - Nilai `A5` bernilai `5` pada seluruh kriteria (`C1=5, C2=5, C3=5, C4=5`), sedangkan alternatif kimia (`A1..A4`) berisiko lebih besar pada akar muda fase pre-nursery (`C2 = 2..3`). Menguatkan salah satu bobot mana pun tidak dapat menyalip `1.0000`.
   - Pada seluruh skenario bobot, `A1 (3,2,5,5)` dan `A4 (3,2,5,5)` memiliki skor identik dan tepat mendapat peringkat sama (`#3`, `#3`, lalu peringkat berikutnya `#5`), membuktikan aturan tie berfungsi konsisten.
2. **D2 (Defisiensi N)** — *Pergeseran `A1 (Urea) → A2 (NPK Majemuk)` pada `SCN-C2` (`C2 = 45%`)*:
   - Urea (`A1`) lebih unggul pada kriteria daun menguning merata (`C1: 5 vs 4`), sedangkan NPK (`A2`) lebih unggul pada fase `main_nursery_awal` (`C2: 5 vs 4`).
   - Saat bobot `C2` dinaikkan dari `25%` menjadi `45%` dan `C1` turun ke `25%`, keunggulan fase `A2` mengompensasi keunggulan N `A1`, menaikkan skor `A2` (`0.9500`) melampaui `A1` (`0.9100`). Perubahan ini wajar sesuai prioritas fase pertumbuhan bibit.
3. **D3 (Defisiensi P pada Tanah Masam)** — *Dua pergeseran yang sangat informatif secara agronomi*:
   - **`SCN-C1 (C1 = 50%)` → `A3 (SP-36)` menang (`0.8700` vs `A2 = 0.8400`)**: karena pengguna memprioritaskan kecocokan koreksi gejala daun/kerdil kekurangan Fosfat, SP-36 (`C1 = 5`) wajar menyalip NPK (`C1 = 4`).
   - **`SCN-C3 (C3 pH = 40%)` → `A5 (POC)` menang (`0.8600` vs `A2 = 0.7900`)**: pada media masam (`pH < 5.0`), SP-36 (`C3 = 2`) dan Urea (`C3 = 2`) tertekan serta NPK moderat (`C3 = 3`), sedangkan POC ramah mikroba (`C3 = 5`). Ketika pengambil keputusan memprioritaskan kecocokan pH media (`40%`), POC wajar naik 2 peringkat menjadi pemenang.
4. **D4 (Defisiensi K)** — *Stabil (`A4 / KCl` selalu menang `1.0000`)*:
   - `KCl (A4)` meraih nilai puncak `(5, 5, 5, 5)` pada seluruh kriteria sehingga tidak terpengaruh oleh pergeseran bobot apa pun.
5. **D5 (Media Terlalu Basah)** — *Seluruh 5 skenario bobot diblokir `TUNDA`*:
   - Validitas aturan kelayakan waktu terbukti independen terhadap konfigurasi bobot: kapan pun media jenuh air (`terlalu_basah`), SAW tidak dijalankan demi menghindari pencucian hara.
6. **D6 (Media Kering / `SIRAM_DAHULU`)** — *Pergeseran `A2 (NPK)` ke `A1 (Urea)` di `SCN-C1` dan ke `A5 (POC)` di `SCN-C4`*:
   - Di bawah `SCN-DASAR`, `NPK (0.8800)` mengungguli `Urea (0.8500)` karena Urea di media kering lebih berisiko stres osmotik (`C4: 2 vs 3`).
   - Jika fokus pada gejala daun N diperbesar (`SCN-C1: C1 = 50%`), `A1 (Urea)` naik ke peringkat 1 (`0.8850` vs `0.8625`).
   - Sebaliknya, jika kendala kelembapan media kering diperbesar (`SCN-C4: C4 = 40%`), **`A5 (POC)` (`C4 = 4`, aplikasi siram kocor cair)** naik `+2` peringkat menjadi juara (`0.8600` vs `A2 = 0.8500`), sejalan langsung dengan karakter agronomi media kering.
