# 40. Kamus Data & Pemetaan Model P13 ke SQLite

Dokumen ini mendefinisikan struktur fisik basis data SQLite aktual pada [`src/config/database.js`](file:///D:/Pak%20Hari/SPK_P11-15_RAFAEL%20RIZKY_3125522007_ALDO%20RACHMAD%20HIDAYAT_3125522003/src/config/database.js) beserta pemetaannya ke model data logis P13 (`Project`, `Criterion`, `Alternative`, `Evaluation`, `Scenario`, `ScenarioWeight`, `CalculationRun`, `Result`, `AuditLog`).

---

## 1. Pemetaan Model Logis P13 ke Implementasi Fisik

| Entitas Logis P13 | Representasi di Aplikasi | Keterangan Struktur & Integritas |
|---|---|---|
| **Project** | Proyek tetap tunggal (*Pemilihan Jenis Pupuk Bibit Kelapa Sawit — Metode SAW*) | Ruang lingkup proyek tetap; identitas proyek dan `VERSI_MESIN = '1.0.0'` dikelola sebagai konfigurasi domain. |
| **Criterion** | Tabel `criteria` | Menyimpan kriteria `C1–C4`, arah (`benefit` / `cost`), dan bobot aktif halaman Pengaturan. |
| **Alternative** | Tabel `fertilizers` | Menyimpan alternatif pupuk `A1–A5` (`code` unik), kategori, kandungan hara, & deskripsi agronomi. |
| **Evaluation** | Tabel `suitability_matrix` | Menyimpan nilai kecocokan `x_ij` (`1–5`) berdasarkan `(criteria_code, subcriteria_code, fertilizer_code)`. Saat input kondisi dipilih pengguna, adapter `SawService` membentuk matriks `values[altCode][critCode]`. |
| **Scenario** | Tabel `scenarios` | Menyimpan daftar skenario pembobotan (`SCN-DASAR`, `SCN-C1..C4`, serta skenario baru/salinan admin). |
| **ScenarioWeight** | Tabel `scenario_weights` | Menyimpan bobot tiap kriteria per skenario (`ON DELETE CASCADE`, jumlah bobot per skenario wajib = 1 dalam toleransi `1e-6`). |
| **CalculationRun** | Tabel `recommendations` | Menyimpan satu baris eksekusi keputusan lengkap dengan `engine_version`, `run_by`, `scenario_id`, `scenario_name`, `deleted_at`, `deleted_by`, dan snapshot JSON. |
| **Result** | Kolom ringkasan & `calculation_json` pada `recommendations` | Kolom `top_score`, `second_score` (presisi penuh IEEE-754) plus array `ranking`, `normalized_r`, `contributions_c`, `scores_v`, dan `warnings` terbekukan di `calculation_json`. |
| **AuditLog** | Tabel `audit_logs` | Mencatat login berhasil/gagal/diblokir, ubah bobot/matriks, reset default, buat/ubah skenario, buat run, soft delete riwayat, serta setiap percobaan mutasi atau CSRF yang ditolak. |
| *(Pendukung)* | Tabel `users` & `app_sequences` | Autentikasi berbasis peran (`admin`, `viewer`) & penghitung sekuens nomor batch persisten (`BS-YYYY-NNN`). |

---

## 2. Kamus Tabel Fisik SQLite

### 2.1 Tabel `users`
| Kolom | Tipe SQLite | Batasan / Default | Deskripsi |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID internal pengguna. |
| `username` | `TEXT` | `UNIQUE NOT NULL` | Username login (`admin`, `viewer`). |
| `password` | `TEXT` | `NOT NULL` | Hash `crypto.scrypt` berformat `saltHex:hashHex`. |
| `name` | `TEXT` | `NOT NULL` | Nama tampilan pengguna. |
| `role` | `TEXT` | `DEFAULT 'admin'` | Peran otorisasi (`admin` atau `viewer`). |
| `created_at` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | Waktu pembuatan akun. |

### 2.2 Tabel `criteria` (`Criterion`)
| Kolom | Tipe SQLite | Batasan / Default | Deskripsi |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID internal kriteria. |
| `code` | `TEXT` | `UNIQUE NOT NULL` | Kode kriteria (`C1`, `C2`, `C3`, `C4`). |
| `name` | `TEXT` | `NOT NULL` | Nama kriteria (`Kondisi Daun`, `Fase Bibit`, `pH Media`, `Kelembapan Media`). |
| `weight` | `REAL` | `NOT NULL` | Bobot aktif di halaman Pengaturan; divalidasi `0 <= weight <= 1` dan total `= 1 ± 1e-6` (`V01`). |
| `type` | `TEXT` | `NOT NULL DEFAULT 'benefit'` | Arah normalisasi: hanya `'benefit'` atau `'cost'` (`V02`). |
| `description` | `TEXT` | *(opsional)* | Deskripsi kriteria agronomi. |

### 2.3 Tabel `fertilizers` (`Alternative`)
| Kolom | Tipe SQLite | Batasan / Default | Deskripsi |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID internal alternatif pupuk. |
| `code` | `TEXT` | `UNIQUE NOT NULL` | Kode unik alternatif (`A1`..`A5`, dijaga `V03`). |
| `name` | `TEXT` | `NOT NULL` | Nama pupuk (`Urea`, `NPK Majemuk`, `SP-36`, `KCl`, `POC`). |
| `category` | `TEXT` | `NOT NULL` | Golongan pupuk (Anorganik Tunggal / Majemuk / Organik Hayati). |
| `nutrient_content` | `TEXT` | `NOT NULL` | Komposisi hara utama. |
| `description` | `TEXT` | *(opsional)* | Karakteristik agronomi pupuk. |

### 2.4 Tabel `suitability_matrix` (`Evaluation`)
| Kolom | Tipe SQLite | Batasan / Default | Deskripsi |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID sel matriks (`65` sel bawaan). |
| `criteria_code` | `TEXT` | `NOT NULL` | Kode kriteria pemilik (`C1`..`C4`). |
| `subcriteria_code` | `TEXT` | `NOT NULL` | Kode kondisi subkriteria (mis. `menguning_merata`, `asam`, `rendah`). |
| `subcriteria_name` | `TEXT` | `NOT NULL` | Label subkriteria pada UI form & pengaturan. |
| `fertilizer_code` | `TEXT` | `NOT NULL` | Kode alternatif pupuk (`A1`..`A5`). |
| `score` | `INTEGER` | `NOT NULL CHECK(score >= 1 AND score <= 5)` | Nilai kecocokan `x_ij` bilangan bulat `1–5` (`V05`). |
| `rationale` | `TEXT` | *(opsional, maks 300 karakter saat edit)* | Penjelasan agronomi sel kecocokan. |
| **Indeks Unik** | `UNIQUE(criteria_code, subcriteria_code, fertilizer_code)` | — | Mencegah sel ganda pada pasangan yang sama. |

### 2.5 Tabel `scenarios` (`Scenario`)
| Kolom | Tipe SQLite | Batasan / Default | Deskripsi |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID unik skenario. |
| `code` | `TEXT` | `UNIQUE NOT NULL` | Kode skenario (`SCN-DASAR`, `SCN-C1`..`SCN-C4`, atau `SCN-XX`). |
| `name` | `TEXT` | `UNIQUE NOT NULL` | Nama skenario unik (maks 80 karakter). |
| `description` | `TEXT` | *(opsional, maks 300 karakter)* | Keterangan tujuan analisis skenario. |
| `is_default` | `INTEGER` | `NOT NULL DEFAULT 0` | Penanda skenario baseline (`1` untuk `SCN-DASAR`). |
| `created_by` | `TEXT` | `DEFAULT 'system'` | Pembuat skenario (`system` / username admin). |
| `created_at` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | Waktu pembuatan skenario. |
| `updated_at` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | Waktu pembaruan bobot terakhir. |

### 2.6 Tabel `scenario_weights` (`ScenarioWeight`)
| Kolom | Tipe SQLite | Batasan / Default | Deskripsi |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID baris bobot skenario. |
| `scenario_id` | `INTEGER` | `NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE` | Relasi ke skenario induk. |
| `criteria_code` | `TEXT` | `NOT NULL REFERENCES criteria(code)` | Relasi ke kriteria `C1..C4`. |
| `weight` | `REAL` | `NOT NULL CHECK(weight >= 0 AND weight <= 1)` | Bobot kriteria untuk skenario bersangkutan; jumlah per `scenario_id` dijaga `= 1 ± 1e-6` di domain service. |
| **Indeks Unik** | `UNIQUE(scenario_id, criteria_code)` | — | Satu nilai bobot per pasang `(scenario_id, criteria_code)`. |

### 2.7 Tabel `recommendations` (`CalculationRun` + `Result` Snapshot)
| Kolom | Tipe SQLite | Batasan / Default | Deskripsi |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID unik run (`run_id`). |
| `batch_code` | `TEXT` | `NOT NULL`, `UNIQUE INDEX idx_recommendations_batch_code` | Kode batch unik (`BS-YYYY-NNN` atau input manual maks 40 karakter). |
| `variety` | `TEXT` | `DEFAULT 'DxP Unggul'` | Varietas bibit kelapa sawit (maks 40 karakter). |
| `leaf_condition` | `TEXT` | `NOT NULL` | Input subkriteria `C1` terpilih. |
| `growth_phase` | `TEXT` | `NOT NULL` | Input subkriteria `C2` terpilih. |
| `media_ph` | `TEXT` | `NOT NULL` | Input subkriteria `C3` terpilih. |
| `media_moisture` | `TEXT` | `NOT NULL` | Input subkriteria `C4` terpilih. |
| `timing_status` | `TEXT` | `NOT NULL` | Status waktu: `'LAYAK'`, `'SIRAM_DAHULU'`, atau `'TUNDA'`. |
| `timing_title` | `TEXT` | `NOT NULL` | Judul banner hasil kelayakan waktu. |
| `timing_note` | `TEXT` | `NOT NULL` | Penjelasan ringkas & panduan waktu. |
| `top_fertilizer_code` | `TEXT` | *(nullable saat TUNDA)* | Kode pupuk rank 1. |
| `top_fertilizer_name` | `TEXT` | *(nullable/teks TUNDA)* | Nama pupuk rank 1. |
| `top_score` | `REAL` | *(nullable saat TUNDA)* | Skor akhir SAW rank 1 dalam **presisi penuh** IEEE-754. |
| `is_equivalent` | `INTEGER` | `DEFAULT 0` | `1` bila `|top_score - second_score| < 0.05` (dihitung dari presisi penuh). |
| `second_fertilizer_code` | `TEXT` | *(nullable)* | Kode pupuk rank 2. |
| `second_fertilizer_name` | `TEXT` | *(nullable)* | Nama pupuk rank 2. |
| `second_score` | `REAL` | *(nullable)* | Skor akhir SAW rank 2 dalam **presisi penuh**. |
| `dosage_level`, `dosage_amount`, `application_method`, `agronomic_notes` | `TEXT` | *(nullable saat TUNDA)* | Informasi dosis & panduan aplikasi dari `DosageService`. |
| `calculation_json` | `TEXT` | *(JSON snapshot)* | Snapshot **imutable (`V08`)** memuat `input`, `metadata`, `weights_used`, `values_x`, `references`, `normalized_r`, `contributions_c`, `scores_v`, `ranking`, `warnings`, `timing`, `saw`, `dosage`, `dosageSecond`, `calculatedAt`. |
| `engine_version` | `TEXT` | `DEFAULT '1.0.0'` *(kolom migrasi non-destruktif)* | Versi mesin SAW saat eksekusi (`VERSI_MESIN`). |
| `run_by` | `TEXT` | `DEFAULT 'publik'` *(kolom migrasi non-destruktif)* | Pelaksana run (`admin`, `viewer`, atau `'publik'`). |
| `scenario_id` | `INTEGER` | *(nullable, migrasi non-destruktif)* | ID skenario bila run memakai skenario tertentu (`null` bila memakai Bobot Aktif Pengaturan). |
| `scenario_name` | `TEXT` | `DEFAULT 'Bobot Dasar'` *(migrasi non-destruktif)* | Label nama skenario yang dibekukan pada saat run. |
| `deleted_at` | `DATETIME` | `NULL` *(migrasi non-destruktif)* | Penanda *soft delete*; bila terisi, baris tetap ada secara fisik namun disaring dari daftar, dashboard, & CSV. |
| `deleted_by` | `TEXT` | `NULL` *(migrasi non-destruktif)* | Username admin yang mengarsipkan run. |
| `created_at` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | Timestamp pembuatan baris run. |

### 2.8 Tabel `audit_logs` (`AuditLog`)
| Kolom | Tipe SQLite | Batasan / Default | Deskripsi |
|---|---|---|---|
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | ID log audit. |
| `username` | `TEXT` | `NOT NULL` | Pelaku aksi (`admin`, `viewer`, `anonim`, atau username percobaan login). |
| `role` | `TEXT` | `DEFAULT 'publik'` | Peran sesi saat aksi dilakukan. |
| `action` | `TEXT` | `NOT NULL` | Kode aksi (`LOGIN_BERHASIL`, `LOGIN_GAGAL`, `LOGIN_DIBLOKIR`, `BUAT_RUN`, `UBAH_BOBOT`, `UBAH_MATRIKS`, `RESET_DEFAULT`, `BUAT_SKENARIO`, `SALIN_SKENARIO`, `UBAH_BOBOT_SKENARIO`, `HAPUS_RIWAYAT`, `KOSONGKAN_RIWAYAT`, `MUTASI_DITOLAK`, `CSRF_DITOLAK`). |
| `target_type`, `target_id` | `TEXT` | *(nullable)* | Entitas & ID sasaran (mis. `scenario`, `recommendation`, `route`). |
| `status` | `TEXT` | `NOT NULL DEFAULT 'BERHASIL'` | `'BERHASIL'` atau `'DITOLAK'`. |
| `detail` | `TEXT` | *(maks 1000 karakter)* | Keterangan lengkap perubahan atau alasan penolakan. |
| `ip_address` | `TEXT` | *(nullable)* | Alamat IP permintaan HTTP. |
| `created_at` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | Waktu pencatatan kejadian. |

### 2.9 Tabel `app_sequences`
| Kolom | Tipe SQLite | Batasan / Default | Deskripsi |
|---|---|---|---|
| `name` | `TEXT` | `PRIMARY KEY` | Kunci sekuens (mis. `batch_2026`). |
| `current_val` | `INTEGER` | `NOT NULL DEFAULT 0` | Nomor urut batch tertinggi agar kode otomatis `BS-YYYY-NNN` tidak pernah berulang meskipun ada soft delete. |

---

## 3. Diagram Relasi Konseptual (ER Diagram)

```mermaid
erDiagram
  scenarios ||--|{ scenario_weights : memiliki
  criteria ||--o{ scenario_weights : membobotkan
  criteria ||--|{ suitability_matrix : mengevaluasi
  fertilizers ||--|{ suitability_matrix : dinilai_pada
  scenarios |o--o{ recommendations : menghasilkan_run
  users ||--o{ audit_logs : melakukan_aksi
  users ||--o{ recommendations : mengeksekusi
```

## 4. Aturan Integritas & Migrasi Non-Destruktif
1. **`PRAGMA foreign_keys = ON`** aktif di setiap koneksi DB; penghapusan skenario secara otomatis membersihkan `scenario_weights` tanpa merusak `recommendations` historis (`scenario_id` hanya referensi konteks & snapshot lengkap tetap tersimpan di `calculation_json`).
2. **Migrasi Non-Destruktif**: Saat server dinyalakan pada berkas SQLite versi lama, fungsi `ensureColumnExists()` menambahkan 6 kolom baru ke `recommendations` secara kondisional (`ALTER TABLE ADD COLUMN`) dan `seedDatabase(false)` hanya mengisi data master bila tabel masih kosong sehingga suntingan admin dan run lama tidak tertimpa.
3. **Imutabilitas Run (`V08` & Soft Delete)**: Pengubahan bobot skenario hanya memengaruhi run baru; aksi hapus satu item maupun kosongkan riwayat hanya mengisi `deleted_at` & `deleted_by` tanpa `DELETE FROM recommendations`.
