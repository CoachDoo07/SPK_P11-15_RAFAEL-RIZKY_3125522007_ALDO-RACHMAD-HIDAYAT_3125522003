const path = require('path');
const ExcelJS = require('exceljs');
const { computeSaw } = require('../src/services/saw');
const {
  STYLES,
  applyStyle,
  addSheetBanner,
  addSectionHeader,
  addTableHeader,
  estimateRowHeight,
  setColWidths,
  countWords
} = require('./xlsx_helper');

const OUTPUT_FILE = path.join(
  __dirname,
  '..',
  'SPK13_RAFAEL RIZKY_3125522007_ALDO RACHMAD HIDAYAT_3125522003.xlsx'
);

async function buildSpk13() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Rafael Rizky Luga Tanjung & Aldo Rachmat Hidayat';
  wb.created = new Date();

  // Hitung dataset acuan P12 langsung dari mesin computeSaw() agar pembandingan nyata
  const p12Criteria = [
    { code: 'Harga', name: 'Harga (juta Rp)', direction: 'cost', weight: 0.30, unit: 'juta Rp' },
    { code: 'Kualitas', name: 'Kualitas', direction: 'benefit', weight: 0.30, unit: 'skor' },
    { code: 'Ketepatan', name: 'Ketepatan (%)', direction: 'benefit', weight: 0.25, unit: '%' },
    { code: 'Layanan', name: 'Layanan', direction: 'benefit', weight: 0.15, unit: 'skor' }
  ];
  const p12Alts = [
    { code: 'A1', name: 'Alternatif A1' },
    { code: 'A2', name: 'Alternatif A2' },
    { code: 'A3', name: 'Alternatif A3' },
    { code: 'A4', name: 'Alternatif A4' }
  ];
  const p12Values = {
    A1: { Harga: 95, Kualitas: 82, Ketepatan: 90, Layanan: 78 },
    A2: { Harga: 105, Kualitas: 90, Ketepatan: 88, Layanan: 85 },
    A3: { Harga: 88, Kualitas: 78, Ketepatan: 80, Layanan: 75 },
    A4: { Harga: 100, Kualitas: 86, Ketepatan: 92, Layanan: 82 }
  };
  const sawP12 = computeSaw({ criteria: p12Criteria, alternatives: p12Alts, values: p12Values });

  // =========================================================================
  // SHEET 1: 39_Kebutuhan_Sistem
  // =========================================================================
  const ws39 = wb.addWorksheet('39_Kebutuhan_Sistem');
  const w39 = [14, 28, 42, 34, 34];
  setColWidths(ws39, w39);
  addSheetBanner(
    ws39,
    'Kebutuhan Sistem - SPK Pemilihan Jenis Pupuk Bibit Kelapa Sawit (SAW)',
    'Rancangan P13: pemangku kepentingan, kebutuhan fungsional (F01-F06), dan kebutuhan nonfungsional terukur.'
  );

  addSectionHeader(ws39, 4, 'A. Aktor dan Kebutuhan Keputusan');
  addTableHeader(ws39, 5, ['Kode', 'Pengguna / Aktor', 'Kebutuhan Keputusan', 'Tindakan di Aplikasi', 'Bukti yang Diterima']);
  const actors = [
    ['ACT-01', 'Admin / Petugas Pengawas', 'Menjaga parameter model, bobot, matriks, dan riwayat tetap valid.', 'Login admin, kelola bobot C1-C4, edit matriks 1-5, buat skenario, arsipkan run.', 'Status validasi V01-V08 & log audit mutasi.'],
    ['ACT-02', 'Analis / Petugas Nursery', 'Menilai kelayakan waktu pemupukan dan menentukan pupuk serta dosis.', 'Input kondisi daun, fase, pH, kelembapan; pilih skenario; jalankan SAW & bandingkan.', 'Status timing, tabel r, c, V, rank, dan panduan dosis.'],
    ['ACT-03', 'Pengambil Keputusan Nursery', 'Memilih pupuk terbaik atau alternatif setara secara bertanggung jawab.', 'Tinjau peringkat, selisih pilihan setara (< 0,05), catatan pH, serta batasan.', 'Rekomendasi kondisional dan status verified dosis.'],
    ['ACT-04', 'Viewer / Auditor / Dosen', 'Memeriksa ketepatan rumus model dan jejak keputusan tanpa mengubah data.', 'Login viewer / akses publik lihat-saja, telusuri detail 1 alternatif & ekspor CSV.', 'Jejak perhitungan presisi penuh & penolakan mutasi (403/redirect).']
  ];
  actors.forEach((row, idx) => {
    const r = 6 + idx;
    row.forEach((val, c) => {
      const cell = ws39.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 0 ? STYLES.cellCenterBold : STYLES.cellLeft);
    });
    ws39.getRow(r).height = estimateRowHeight(row, w39);
  });

  addSectionHeader(ws39, 11, 'B. Kebutuhan Fungsional MVP (F01 - F06)');
  addTableHeader(ws39, 12, ['Kode', 'Fungsi Inti', 'Cakupan Fitur Aplikasi SPK Pupuk Sawit', 'Aturan Penerimaan', 'Bukti Uji Terkait']);
  const functionals = [
    ['F01', 'Mengelola proyek keputusan', 'Satu proyek tetap: Pemilihan Jenis Pupuk Bibit Kelapa Sawit (Pre-Nursery & Main Nursery) beserta varietas/kode batch per run.', 'Identitas batch (unik, <= 40 karakter), varietas, tujuan proyek, dan status tersimpan di database.', 'Form analisis baru & daftar riwayat.'],
    ['F02', 'Mengelola kriteria & bobot', 'Kriteria C1 (Kondisi Daun 0,35), C2 (Fase 0,25), C3 (pH 0,20), C4 (Kelembapan 0,20) dengan arah benefit/cost.', 'Arah hanya benefit/cost (V02); bobot >= 0; jumlah bobot = 1 dalam toleransi 1e-6 (V01).', 'Halaman Pengaturan & validasi server.'],
    ['F03', 'Mengelola alternatif & nilai', 'Lima alternatif pupuk (A1 Urea, A2 NPK, A3 SP-36, A4 KCl, A5 POC) dengan matriks kecocokan 65 sel (skala 1-5).', 'Kode alternatif unik (V03); seluruh pasangan (alt, krit) terisi angka bulat 1-5 (V04-V05).', 'Editor matriks kecocokan & validator domain.'],
    ['F04', 'Menjalankan perhitungan SAW', 'Mengecek timing rule lebih dulu (TUNDA blokir SAW; SIRAM_DAHULU & LAYAK hitung SAW), lalu computeSaw() presisi penuh + dosis.', 'Normalisasi r (benefit x/max, cost min/x), c = r*w, V = sum(c), tie <= 1e-9, setara < 0,05.', 'Unit test computeSaw() & perbandingan Excel.'],
    ['F05', 'Menyimpan & membandingkan skenario', 'Menyimpan skenario bobot (Bobot Dasar + sensitivitas), memilih skenario saat hitung, dan membandingkan semua skenario.', 'Setiap skenario punya bobot sendiri; mengubah bobot skenario tidak menimpa run lama (V08).', 'Halaman /skenario & 2 run ID berbeda.'],
    ['F06', 'Menampilkan, menjelaskan, mengekspor', 'Halaman hasil dengan transparansi matriks X, R, W*R, penelusuran 1 alternatif, cetak PDF, dan ekspor CSV aman.', 'Setiap peringkat dapat ditelusuri sampai nilai awal x_ij, rumus, bobot, versi mesin, dan waktu.', 'Halaman /rekomendasi/hasil/:id & CSV aman.']
  ];
  functionals.forEach((row, idx) => {
    const r = 13 + idx;
    row.forEach((val, c) => {
      const cell = ws39.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 0 ? STYLES.cellCenterBold : STYLES.cellLeft);
    });
    ws39.getRow(r).height = estimateRowHeight(row, w39);
  });

  addSectionHeader(ws39, 20, 'C. Kebutuhan Nonfungsional (Mutu Terukur)');
  addTableHeader(ws39, 21, ['Kode', 'Aspek Mutu', 'Kebutuhan yang Dapat Diuji', 'Target / Batas Ukur', 'Bukti Uji yang Diterima']);
  const nfrs = [
    ['NFR-01', 'Akurasi', 'Skor SAW dan peringkat pada mesin murni computeSaw() sama dengan rumus acuan Excel.', 'Selisih skor <= 0,000001 (1e-6) dan rank identik.', 'Tabel perbandingan Excel P12 & crosscheck semua skenario.'],
    ['NFR-02', 'Ketertelusuran', 'Setiap run merekam input, bobot skenario, matriks r, kontribusi c, skor presisi penuh, versi mesin, pengguna, dan waktu.', '100% run non-TUNDA dapat direkonstruksi hingga nilai awal x_ij.', 'Snapshot calculation_json & tampilan detail audit A4/alternatif.'],
    ['NFR-03', 'Kemudahan pakai', 'Pesan validasi menunjuk tepat ke sumber masalah (kode kriteria, pasangan alt-krit kosong, bobot negatif).', 'Tidak ada flash generik pada error domain; pengguna langsung tahu sel/kolom salah.', 'Uji jalur gagal V01-V07 & observasi pengguna (TC-07).'],
    ['NFR-04', 'Keamanan akses', 'Memisahkan peran admin (mutasi bobot/matriks/skenario/arsip) dan viewer/publik (lihat saja), plus CSRF & scrypt.', 'Seluruh mutasi oleh viewer/anonim ditolak dan dicatat di AuditLog.', 'Uji izin 2 peran + rate limiter + safeJson + sanitasi CSV.'],
    ['NFR-05', 'Kinerja', 'Perhitungan SAW 5 alternatif x 4 kriteria (dan perbandingan seluruh skenario) berjalan cepat pada SQLite lokal.', 'Waktu respons perhitungan terukur pada perangkat uji tanpa jeda.', 'Pencatatan durasi uji otomatis & respons endpoint.'],
    ['NFR-06', 'Pemeliharaan', 'Rumus SAW terisolasi di src/services/saw/ tanpa ketergantungan db, req, res, atau template EJS.', 'computeSaw() dapat diuji unit secara mandiri tanpa server maupun database.', 'Suite unit test src/services/saw/ (saw_pure.test.js).']
  ];
  nfrs.forEach((row, idx) => {
    const r = 22 + idx;
    row.forEach((val, c) => {
      const cell = ws39.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 0 ? STYLES.cellCenterBold : STYLES.cellLeft);
    });
    ws39.getRow(r).height = estimateRowHeight(row, w39);
  });

  // =========================================================================
  // SHEET 2: 40_Kamus_Data
  // =========================================================================
  const ws40 = wb.addWorksheet('40_Kamus_Data');
  const w40 = [20, 22, 16, 18, 38, 34];
  setColWidths(ws40, w40);
  addSheetBanner(
    ws40,
    'Model Data Logis dan Kamus Data Aplikasi SPK (P13)',
    'Pemetaan entitas P13 ke tabel SQLite (node:sqlite), kunci integritas, relasi, dan aturan bisnis.'
  );

  addSectionHeader(ws40, 4, 'A. Ringkasan Entitas Model Data & Pemetaan Aplikasi');
  addTableHeader(ws40, 5, ['Entitas P13', 'Tabel Fisik Aplikasi', 'Kunci Utama', 'Relasi Utama', 'Keterangan Implementasi', 'Status di P13-P14']);
  const entities = [
    ['Project', '(Proyek Tetap)', 'project_id = 1', 'Memiliki Criterion, Alternative, Scenario', 'Satu proyek tetap: Pemilihan Jenis Pupuk Bibit Kelapa Sawit.', 'Tersedia (konsep tetap)'],
    ['Criterion', 'criteria', 'id / code (UNIQUE)', 'Milik Project; dipakai Evaluation & ScenarioWeight', 'Menyimpan C1-C4, nama, bobot aktif, type (benefit/cost).', 'Sudah ada (C1-C4)'],
    ['Alternative', 'fertilizers', 'id / code (UNIQUE)', 'Milik Project; memiliki banyak Evaluation', 'Menyimpan A1 (Urea) s.d. A5 (POC), kategori, kandungan.', 'Sudah ada (A1-A5)'],
    ['Evaluation', 'suitability_matrix', 'id; UNIQUE(criteria,sub,fert)', 'Mengacu ke Criterion & Alternative', '65 baris kecocokan x_ij skala 1-5 per subkriteria input.', 'Sudah ada (65 sel)'],
    ['Scenario', 'scenarios', 'id / code (UNIQUE)', 'Milik Project; memiliki ScenarioWeight & Run', 'Menyimpan skenario bobot (Bobot Dasar & sensitivitas).', 'Ditambah di Tahap 2'],
    ['ScenarioWeight', 'scenario_weights', 'id; UNIQUE(scenario_id,crit)', 'FK ke scenarios & criteria', 'Menyimpan bobot tiap kriteria per skenario; sum = 1.', 'Ditambah di Tahap 2'],
    ['CalculationRun', 'recommendations', 'id; batch_code (UNIQUE)', 'Mengacu ke Scenario; soft delete', 'Menyimpan input, timing, top/second presisi penuh, metadata run.', 'Diperluas di Tahap 2'],
    ['Result', 'calculation_json (snapshot)', 'index/altCode dalam run', 'Tertanam (immutable) dalam CalculationRun', 'Snapshot nilai x_ij, references, r, c, V, rank, warnings.', 'Diperluas di Tahap 1-2'],
    ['AuditLog', 'audit_logs', 'id (log_id)', 'Mencatat aksi User & mutasi ditolak', 'Jejak pengguna, aksi, entitas, detail, status, waktu.', 'Ditambah di Tahap 2'],
    ['User', 'users', 'id / username (UNIQUE)', 'Menghasilkan Run & AuditLog', 'Autentikasi scrypt; minimal 2 peran: admin & viewer.', 'Diperluas di Tahap 2'],
    ['AppSequence', 'app_sequences', 'name (PK)', 'Pendukung penomoran batch', 'Menjaga kode batch BS-YYYY-NNN unik walau diarsip.', 'Sudah ada']
  ];
  entities.forEach((row, idx) => {
    const r = 6 + idx;
    row.forEach((val, c) => {
      const cell = ws40.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 0 ? STYLES.cellLeftBold : STYLES.cellLeft);
    });
    ws40.getRow(r).height = estimateRowHeight(row, w40);
  });

  addSectionHeader(ws40, 18, 'B. Kamus Atribut Kunci dan Aturan Integritas');
  addTableHeader(ws40, 19, ['Entitas / Tabel', 'Nama Atribut', 'Tipe Data', 'Kunci / Indeks', 'Aturan Validasi & Integritas', 'Sumber Data']);
  const attrs = [
    ['criteria', 'code, name, weight, type', 'TEXT, REAL, TEXT', 'PK: id; UQ: code', 'type hanya benefit/cost (V02); weight in [0,1]; sum = 1 tol 1e-6 (V01).', 'Seed / Admin Pengaturan'],
    ['fertilizers', 'code, name, category, nutrient_content', 'TEXT NOT NULL', 'PK: id; UQ: code', 'code unik dalam proyek (V03); minimal 2 alternatif saat hitung (V07).', 'Seed master pupuk'],
    ['suitability_matrix', 'criteria_code, subcriteria_code, fertilizer_code, score', 'TEXT, INTEGER', 'PK: id; UQ: (3 kolom)', 'score INTEGER CHECK(score >= 1 AND score <= 5) (V05).', 'Seed / Admin Pengaturan'],
    ['scenarios', 'id, name, description, is_default, created_by', 'INTEGER, TEXT', 'PK: id; UQ: name', 'Mengubah satu skenario tidak mengubah skenario lain maupun run lama.', 'Seed / Admin Skenario'],
    ['scenario_weights', 'scenario_id, criteria_code, weight', 'INTEGER, TEXT, REAL', 'FK: scenario_id, criteria_code', 'weight in [0,1]; jumlah per scenario_id = 1 dalam 1e-6 (V01).', 'Seed / Admin Skenario'],
    ['recommendations', 'batch_code, timing_status, top_score, second_score, engine_version, run_by, scenario_id, calculation_json, deleted_at', 'TEXT, REAL, INTEGER, DATETIME', 'PK: id; UQ: batch_code; FK: scenario_id', 'top_score & second_score presisi penuh; snapshot immutable (V08); soft delete pakai deleted_at & deleted_by.', 'Form Analisis & computeSaw'],
    ['audit_logs', 'id, username, role, action, target_type, target_id, status, detail, created_at', 'INTEGER, TEXT, DATETIME', 'PK: id', 'Append-only: mencatat mutasi sukses maupun percobaan mutasi yang ditolak.', 'Middleware & Controller'],
    ['users', 'id, username, password, name, role', 'INTEGER, TEXT', 'PK: id; UQ: username', 'password hash crypto.scrypt (salt:hash); role: admin atau viewer.', 'Seed / Login']
  ];
  attrs.forEach((row, idx) => {
    const r = 20 + idx;
    row.forEach((val, c) => {
      const cell = ws40.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 0 ? STYLES.cellLeftBold : STYLES.cellLeft);
    });
    ws40.getRow(r).height = estimateRowHeight(row, w40);
  });

  // =========================================================================
  // SHEET 3: 41_Alur_Proses
  // =========================================================================
  const ws41 = wb.addWorksheet('41_Alur_Proses');
  const w41 = [14, 24, 34, 42, 34];
  setColWidths(ws41, w41);
  addSheetBanner(
    ws41,
    'Alur Proses Utama, Validasi V01-V08, dan Alur Gagal',
    'Alur input -> cek timing -> validasi domain -> computeSaw() presisi penuh -> snapshot run & dosis.'
  );

  addSectionHeader(ws41, 4, 'A. Alur Proses Utama (Langkah 1 - 7)');
  addTableHeader(ws41, 5, ['Tahap', 'Nama Proses', 'Masukan', 'Proses & Keputusan Sistem', 'Keluaran']);
  const mainFlow = [
    ['Langkah 1', 'Inisialisasi Proyek', 'Konfigurasi proyek sawit', 'Memuat proyek tetap pemilihan pupuk bibit kelapa sawit, C1-C4, A1-A5.', 'Proyek aktif siap pakai.'],
    ['Langkah 2', 'Kelola Kriteria & Bobot', 'Bobot C1-C4 & arah', 'Validasi V01 (jumlah bobot = 1 tol 1e-6, non-negatif) & V02 (benefit/cost).', 'Model kriteria valid tersimpan.'],
    ['Langkah 3', 'Kelola Alternatif & Matriks', 'Nilai kecocokan 1-5 & alasan', 'Validasi V03 (kode unik), V04 (kelengkapan sel), V05 (integer 1-5).', 'Matriks keputusan 65 sel siap pakai.'],
    ['Langkah 4', 'Pilih Kondisi & Skenario', 'Batch, varietas, C1-C4, skenario', 'Validasi whitelist subkriteria, panjang teks <= 40, batch unik, CSRF, rate limit.', 'Snapshot input & skenario terpilih.'],
    ['Langkah 5', 'Cek Timing & Hitung SAW', 'Kelembapan media + matriks + bobot', 'Jika terlalu_basah -> TUNDA (SAW TIDAK dijalankan). Jika rendah/optimal -> computeSaw().', 'Status waktu, r, c, V, rank, warnings.'],
    ['Langkah 6', 'Tinjau Hasil & Dosis', 'Skor presisi penuh & ranking', 'Cek tie (<= 1e-9 -> rank sama + warning), pilihan setara (< 0,05 -> 2 dosis), pH.', 'Rekomendasi kondisional & jejak audit.'],
    ['Langkah 7', 'Simpan Snapshot & Ekspor', 'Hasil perhitungan & metadata', 'Simpan run baru ke recommendations (tanpa menimpa lama), catat AuditLog, ekspor CSV/PDF.', 'Bukti run permanen & CSV bebas formula injection.']
  ];
  mainFlow.forEach((row, idx) => {
    const r = 6 + idx;
    row.forEach((val, c) => {
      const cell = ws41.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 0 ? STYLES.cellCenterBold : STYLES.cellLeft);
    });
    ws41.getRow(r).height = estimateRowHeight(row, w41);
  });

  addSectionHeader(ws41, 15, 'B. Aturan Validasi Bisnis & Alur Gagal (V01 - V08 + Keamanan)');
  addTableHeader(ws41, 16, ['Kode', 'Aturan Bisnis', 'Kondisi Pemicu Gagal', 'Respons Aplikasi / Domain', 'Dampak terhadap Database']);
  const rules = [
    ['V01', 'Jumlah bobot = 1 (tol 1e-6) & >= 0', 'Total != 1 di luar 1e-6, atau ada bobot negatif / > 1 / NaN.', 'Tolak sebelum simpan dan saat hitung; tampilkan total saat ini & selisih.', 'Tidak ada perubahan bobot / tidak ada run baru.'],
    ['V02', 'Arah hanya benefit atau cost', 'Kriteria bernilai arah selain benefit/cost.', 'Tolak di validator domain dengan menyebut kode kriteria bermasalah.', 'Perhitungan dihentikan.'],
    ['V03', 'Kode alternatif unik', 'Terdapat dua alternatif dengan kode identik (mis. A2).', 'Tolak dengan pesan kode duplikat yang spesifik.', 'Perhitungan / penyimpanan ditolak.'],
    ['V04', 'Nilai lengkap tiap pasangan', 'Minimal satu pasangan (altCode, critCode) kosong/undefined.', 'Kumpulkan & tampilkan semua pasangan kosong (mis. A3-C1), bukan flash generik.', 'Perhitungan dihentikan.'],
    ['V05', 'Nilai terhingga dalam rentang', 'Nilai teks, NaN, Infinity, atau di luar rentang (1-5 untuk proyek).', 'Tolak dengan menyebut pasangan sel dan rentang yang diizinkan.', 'Perhitungan dihentikan.'],
    ['V06', 'Nilai cost > 0 (cegah bagi nol)', 'Kriteria cost bernilai 0 atau negatif (atau max benefit <= 0).', 'Tolak sebelum normalisasi dengan pesan pencegahan pembagian nol.', 'Perhitungan dihentikan.'],
    ['V07', 'Minimal 2 alternatif', 'Daftar alternatif hanya berisi 0 atau 1 item.', 'Tahan proses dan beri pesan minimal 2 alternatif diperlukan.', 'Perhitungan dihentikan.'],
    ['V08', 'Snapshot input & run immutable', 'Edit bobot/matriks atau pembuatan run baru.', 'Buat baris run baru dengan snapshot calculation_json utuh; jangan timpa run lama.', 'Riwayat run lama tetap terjaga; hapus pakai soft delete.'],
    ['RULE-W', 'Timing Rule TUNDA', 'Kelembapan media = terlalu_basah.', 'Hentikan sebelum SAW (saw = null), sembunyikan tabel ranking, sarankan drainase.', 'Run tercatat sebagai TUNDA tanpa skor SAW.'],
    ['AUTH', 'RBAC, CSRF & Rate Limit', 'Viewer/anonim mencoba mutasi atau token CSRF tidak cocok.', 'Tolak mutasi (redirect/403/429) dan catat percobaan ke AuditLog.', 'Data master & riwayat aman dari mutasi ilegal.']
  ];
  rules.forEach((row, idx) => {
    const r = 17 + idx;
    row.forEach((val, c) => {
      const cell = ws41.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 0 ? STYLES.cellCenterBold : STYLES.cellLeft);
    });
    ws41.getRow(r).height = estimateRowHeight(row, w41);
  });

  // =========================================================================
  // SHEET 4: Rancangan_Halaman
  // =========================================================================
  const wsPage = wb.addWorksheet('Rancangan_Halaman');
  const wPage = [24, 24, 38, 34, 34];
  setColWidths(wsPage, wPage);
  addSheetBanner(
    wsPage,
    'Rancangan Halaman dan Wireframe Fungsional (P13)',
    'Setiap halaman memiliki satu tugas utama, validasi input terkait kolom, dan pemisahan hak akses peran.'
  );

  addSectionHeader(wsPage, 4, 'A. Peta Halaman Aplikasi');
  addTableHeader(wsPage, 5, ['Halaman & Rute', 'Peran Akses', 'Komponen Utama', 'Validasi & Batasan', 'Keluaran Halaman']);
  const pages = [
    ['Dashboard (/)', 'Publik / Viewer / Admin', '4 kartu KPI (total run, pupuk terfavorit, status waktu, 4 kriteria), 2 grafik Chart.js, bobot aktif, 5 run terakhir.', 'Mengabaikan run soft-deleted; JSON grafik disanitasi safeJson().', 'Ringkasan status keputusan & pintasan aksi.'],
    ['Form Input (/rekomendasi/baru)', 'Publik / Viewer / Admin', '6 preset simulasi demo, kode batch otomatis, varietas, pilihan C1-C4, pemilih skenario bobot, banner feedback kelembapan.', 'Whitelist subkriteria, batch unik <= 40 char, CSRF, rate limit 30 req/mnt.', 'Redirect ke hasil run baru (atau error V01-V07 terarah).'],
    ['Pengaturan (/pengaturan)', 'Lihat: Semua; Ubah: Admin', 'Editor bobot C1-C4 dengan indikator live (tol 1e-6), tombol reset default, tabel matriks 65 sel + modal edit.', 'V01-V02 (tol 1e-6, non-negatif), V05 (integer 1-5), requireAdmin + CSRF.', 'Bobot/matriks terbarui & tercatat di AuditLog.'],
    ['Skenario (/skenario)', 'Lihat: Semua; Ubah: Admin', 'Daftar skenario bobot (Dasar & sensitivitas), form buat/salin/ubah bobot skenario, panel "Bandingkan Skenario".', 'V01-V02 per skenario; ubah satu skenario tidak mengubah skenario lain / run lama.', 'Tabel perbandingan pemenang & perubahan rank antarskenario.'],
    ['Hasil & Detail (/rekomendasi/hasil/:id)', 'Publik / Viewer / Admin', 'Banner waktu (TUNDA/SIRAM/LAYAK), pemenang + pilihan setara + panduan dosis, tabel X/R/W*R, penelusuran 1 alternatif, metadata run.', 'Jika TUNDA sembunyikan tabel SAW; tampilkan warning tie, status verified dosis, dan batasan.', 'Laporan siap cetak PDF & jejak hitung dapat diaudit.'],
    ['Riwayat (/riwayat)', 'Lihat/CSV: Semua; Hapus: Admin', 'Filter status/fase/pencarian, tabel run aktif, ekspor CSV aman, tombol arsipkan (soft delete).', 'Sanitasi CSV (=, +, -, @, \\t), soft delete pakai deleted_at/deleted_by.', 'Daftar histori tersaring & berkas CSV aman.'],
    ['Log Audit (/audit)', 'Admin saja', 'Tabel kronologis AuditLog (waktu, pengguna, peran, aksi, status sukses/ditolak, detail).', 'Proteksi requireAdmin; mutasi ditolak wajib tercatat.', 'Jejak audit keamanan & perubahan parameter.']
  ];
  pages.forEach((row, idx) => {
    const r = 6 + idx;
    row.forEach((val, c) => {
      const cell = wsPage.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 0 ? STYLES.cellLeftBold : STYLES.cellLeft);
    });
    wsPage.getRow(r).height = estimateRowHeight(row, wPage);
  });

  addSectionHeader(wsPage, 14, 'B. Wireframe Teks Alur Layar Utama');
  addTableHeader(wsPage, 15, ['Halaman', 'Blok Tata Letak (Atas ke Bawah)', 'Elemen Interaktif & Umpan Balik', 'Catatan Kegunaan', 'Acuan Implementasi']);
  const wireframes = [
    ['Dashboard', '[Navbar] -> [Hero Banner + CTA Analisis/Demo] -> [4 KPI Cards] -> [Grafik Pupuk | Grafik Fase | Bobot Aktif] -> [Tabel 5 Run Terakhir]', 'Klik CTA ke /rekomendasi/baru; klik Detail SAW ke /rekomendasi/hasil/:id.', 'Memberi gambaran cepat kondisi pembibitan tanpa mengubah data.', 'src/views/dashboard.ejs'],
    ['Form Input', '[Navbar] -> [6 Tombol Preset Demo] -> [Kartu Identitas Batch & Skenario] -> [Kartu C1..C4] -> [Banner Peringatan Kelembapan] -> [Tombol Hitung]', 'Memilih kelembapan langsung menampilkan banner hijau/kuning/merah sebelum submit.', 'Mengurangi kesalahan petugas saat kondisi jenuh air (TUNDA).', 'src/views/recommendation/form.ejs'],
    ['Skenario', '[Navbar] -> [Tabel Daftar Skenario & Bobot] -> [Form Tambah/Edit Bobot (Admin)] -> [Panel Bandingkan Semua Skenario]', 'Pilih 1 kondisi bibit -> jalankan semua skenario -> lihat tabel pemenang & pergeseran rank.', 'Memudahkan analisis sensitivitas bobot secara langsung di web.', 'Ditambah di Tahap 2'],
    ['Hasil & Detail Hitung', '[Header + Cetak PDF] -> [Banner Status Waktu] -> [Banner Pilihan Setara / Tie Warning] -> [Kartu Pemenang + Dosis] -> [Matriks X, R, W*R] -> [Panel Audit 1 Alternatif + Metadata Run]', 'Dropdown/pemilih alternatif menampilkan x_ij, referensi max/min, r_ij, w_j, kontribusi c_ij, skor presisi penuh.', 'Satu skor alternatif dapat diaudit langsung di halaman hasil.', 'src/views/recommendation/result.ejs']
  ];
  wireframes.forEach((row, idx) => {
    const r = 16 + idx;
    row.forEach((val, c) => {
      const cell = wsPage.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 0 ? STYLES.cellLeftBold : STYLES.cellLeft);
    });
    wsPage.getRow(r).height = estimateRowHeight(row, wPage);
  });

  // =========================================================================
  // SHEET 5: 42_Uji_Desain
  // =========================================================================
  const ws42 = wb.addWorksheet('42_Uji_Desain');
  const w42 = [10, 16, 24, 42, 42, 26];
  setColWidths(ws42, w42);
  addSheetBanner(
    ws42,
    'Rancangan Kasus Uji Desain (P13)',
    'Minimal 8 kasus uji berasal dari aturan bisnis P13 termasuk uji pembanding Excel (T01-T10).'
  );

  addTableHeader(ws42, 4, ['ID Uji', 'Kebutuhan / Aturan', 'Fokus Pengujian', 'Kondisi & Data Uji', 'Hasil yang Diharapkan', 'Bukti yang Diperiksa']);
  const designTests = [
    ['T01', 'F02 / V01', 'Bobot tidak berjumlah 1', 'Ubah bobot menjadi 0,30; 0,30; 0,20; 0,15 (total = 0,95).', 'Perhitungan & penyimpanan ditolak; total bermasalah (0,95) dan toleransi 1e-6 ditandai.', 'Pesan error V01 pada form/mesin.'],
    ['T02', 'F03 / V03', 'Kode alternatif duplikat', 'Masukkan dua alternatif memakai kode yang sama (mis. A2).', 'Penyimpanan/perhitungan ditolak dengan pesan menunjuk kode duplikat A2.', 'Pesan error V03 menunjuk A2.'],
    ['T03', 'F03 / V04-V05', 'Nilai kosong / luar rentang', 'Kosongkan sel A3-C1 atau masukkan nilai 6 / NaN / teks.', 'Pasangan sel bermasalah (A3-C1) disebutkan spesifik; tidak memakai flash generik.', 'Pesan error V04/V05 spesifik.'],
    ['T04', 'F04 / V02, V06', 'Arah cost vs benefit & cegah nol', 'Uji Harga (cost) memakai min/x dan Kualitas (benefit) x/max; uji Harga = 0.', 'Cost memakai min/x; nilai cost = 0 ditolak sebelum pembagian (V06).', 'Hasil normalisasi & error V06.'],
    ['T05', 'F04 / NFR-01', 'Regresi dataset acuan P12', 'Jalankan dataset P12 dengan bobot dasar 0,30 / 0,30 / 0,25 / 0,15.', 'Skor A4 = 0,945372549 (rank 1), selisih terhadap Excel <= 0,000001.', 'Tabel perbandingan di Jejak_Hitung.'],
    ['T06', 'F05 / V08', 'Skenario diubah, run lama utuh', 'Jalankan run 1, ubah bobot skenario baru, jalankan run 2.', 'Run 1 tetap dapat dibuka dengan skor & bobot awalnya; run 2 tercatat dengan ID baru.', 'Dua run berbeda di DB & hasil.'],
    ['T07', 'F04 / Tie Rule', 'Skor identik (tie <= 1e-9)', 'Dua alternatif memiliki profil nilai identik atau selisih <= 1e-9.', 'Keduanya mendapat rank sama (1,2,2,4) dan warning "skor sama" muncul.', 'Ranking & banner warning hasil.'],
    ['T08', 'NFR-04 / Auth', 'Kontrol akses dua peran', 'Pengguna viewer/anonim mencoba ubah bobot, matriks, skenario, atau hapus run.', 'Semua mutasi ditolak (redirect/403) dan percobaan tercatat di AuditLog.', 'Baris AuditLog berstatus ditolak.'],
    ['T09', 'Aturan Waktu', 'TUNDA vs SIRAM_DAHULU', 'Uji kelembapan terlalu_basah (TUNDA) dan rendah (SIRAM_DAHULU).', 'TUNDA tidak menjalankan SAW (saw = null); SIRAM_DAHULU tetap menjalankan SAW.', 'Halaman hasil & calculation_json.'],
    ['T10', 'F04 / Setara', 'Pilihan setara (< 0,05)', 'Uji defisiensi N/P dengan selisih peringkat 1 dan 2 bernilai 0,02 (< 0,05).', 'Status Pilihan Setara aktif dan panduan dosis kedua pupuk ditampilkan.', 'Banner Pilihan Setara & 2 dosis.']
  ];
  designTests.forEach((row, idx) => {
    const r = 5 + idx;
    row.forEach((val, c) => {
      const cell = ws42.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 0 ? STYLES.cellCenterBold : STYLES.cellLeft);
    });
    ws42.getRow(r).height = estimateRowHeight(row, w42);
  });

  // =========================================================================
  // SHEET 6: Jejak_Hitung
  // =========================================================================
  const wsJH = wb.addWorksheet('Jejak_Hitung');
  const wJH = [24, 16, 16, 16, 16, 18, 18, 18];
  setColWidths(wsJH, wJH);
  addSheetBanner(
    wsJH,
    'Jejak Perhitungan SAW - Audit A4 (Dataset Acuan P12)',
    'Sel biru = input dataset P12. Sel rumus Excel menghitung referensi, r, c, V, rank, dan selisih terhadap computeSaw().'
  );

  addSectionHeader(wsJH, 4, 'A. Data Masukan, Arah Atribut, dan Bobot Dasar (Dataset Acuan P12)');
  addTableHeader(wsJH, 5, ['Alternatif', 'Harga (juta Rp)', 'Kualitas', 'Ketepatan (%)', 'Layanan', 'Keterangan']);
  const rawRows = [
    ['A1', 95, 82, 90, 78, 'Data simulasi pemasok A1'],
    ['A2', 105, 90, 88, 85, 'Data simulasi pemasok A2'],
    ['A3', 88, 78, 80, 75, 'Data simulasi pemasok A3'],
    ['A4', 100, 86, 92, 82, 'Data simulasi pemasok A4 (target audit)']
  ];
  rawRows.forEach((row, idx) => {
    const r = 6 + idx;
    wsJH.getCell(r, 1).value = row[0];
    applyStyle(wsJH.getCell(r, 1), STYLES.cellCenterBold);
    for (let c = 1; c <= 4; c++) {
      const cell = wsJH.getCell(r, c + 1);
      cell.value = row[c];
      applyStyle(cell, STYLES.inputBlue, '0');
    }
    wsJH.getCell(r, 6).value = row[5];
    applyStyle(wsJH.getCell(r, 6), STYLES.cellLeft);
    wsJH.getRow(r).height = 20;
  });

  // Row 10: Arah
  wsJH.getCell(10, 1).value = 'Arah atribut';
  applyStyle(wsJH.getCell(10, 1), STYLES.cellLeftBold);
  ['cost', 'benefit', 'benefit', 'benefit'].forEach((dir, idx) => {
    const cell = wsJH.getCell(10, idx + 2);
    cell.value = dir;
    applyStyle(cell, STYLES.inputBlue);
  });
  wsJH.getCell(10, 6).value = 'V02: hanya benefit atau cost';
  applyStyle(wsJH.getCell(10, 6), STYLES.cellLeft);
  wsJH.getRow(10).height = 20;

  // Row 11: Bobot dasar
  wsJH.getCell(11, 1).value = 'Bobot dasar (w)';
  applyStyle(wsJH.getCell(11, 1), STYLES.cellLeftBold);
  [0.30, 0.30, 0.25, 0.15].forEach((w, idx) => {
    const cell = wsJH.getCell(11, idx + 2);
    cell.value = w;
    applyStyle(cell, STYLES.inputBlue, '0.00');
  });
  wsJH.getCell(11, 6).value = 'Bobot H-K-T-L dasar';
  applyStyle(wsJH.getCell(11, 6), STYLES.cellLeft);
  wsJH.getRow(11).height = 20;

  // Row 12: Jumlah bobot
  wsJH.getCell(12, 1).value = 'Jumlah bobot';
  applyStyle(wsJH.getCell(12, 1), STYLES.cellLeftBold);
  wsJH.getCell(12, 2).value = { formula: 'SUM(B11:E11)', result: 1 };
  applyStyle(wsJH.getCell(12, 2), STYLES.totalRow, '0.000000');
  wsJH.getCell(12, 3).value = { formula: 'IF(ABS(B12-1)<=0.000001,"VALID (V01)","INVALID")', result: 'VALID (V01)' };
  applyStyle(wsJH.getCell(12, 3), STYLES.okGreen);
  wsJH.getRow(12).height = 20;

  // Section B: Referensi & Normalisasi R
  addSectionHeader(wsJH, 14, 'B. Referensi (Cost = min, Benefit = max) & Matriks Ternormalisasi (R)');
  wsJH.getCell(15, 1).value = 'Referensi (min / max)';
  applyStyle(wsJH.getCell(15, 1), STYLES.totalRow);
  const cols = ['B', 'C', 'D', 'E'];
  cols.forEach((col, idx) => {
    const critCode = p12Criteria[idx].code;
    const cell = wsJH.getCell(15, idx + 2);
    cell.value = {
      formula: `IF(${col}10="cost",MIN(${col}6:${col}9),MAX(${col}6:${col}9))`,
      result: sawP12.references[critCode]
    };
    applyStyle(cell, STYLES.totalRow, '0');
  });
  wsJH.getRow(15).height = 20;

  addTableHeader(wsJH, 17, ['Alternatif', 'r Harga (min/x)', 'r Kualitas (x/max)', 'r Ketepatan (x/max)', 'r Layanan (x/max)']);
  p12Alts.forEach((alt, rIdx) => {
    const r = 18 + rIdx;
    const rawRow = 6 + rIdx;
    wsJH.getCell(r, 1).value = { formula: `A${rawRow}`, result: alt.code };
    applyStyle(wsJH.getCell(r, 1), STYLES.cellCenterBold);
    cols.forEach((col, cIdx) => {
      const critCode = p12Criteria[cIdx].code;
      const cell = wsJH.getCell(r, cIdx + 2);
      cell.value = {
        formula: `IF(${col}$10="cost",${col}$15/${col}${rawRow},${col}${rawRow}/${col}$15)`,
        result: sawP12.normalized[alt.code][critCode]
      };
      applyStyle(cell, STYLES.cellCenter, '0.000000');
    });
    wsJH.getRow(r).height = 20;
  });

  // Section C: Kontribusi & Skor V & Rank
  addSectionHeader(wsJH, 23, 'C. Kontribusi (c = r x w), Skor Akhir (V), dan Perbandingan computeSaw()');
  addTableHeader(wsJH, 24, ['Alternatif', 'c Harga', 'c Kualitas', 'c Ketepatan', 'c Layanan', 'Skor Excel (V)', 'Rank Excel', 'Skor computeSaw()']);
  p12Alts.forEach((alt, rIdx) => {
    const r = 25 + rIdx;
    const normRow = 18 + rIdx;
    wsJH.getCell(r, 1).value = { formula: `A${normRow}`, result: alt.code };
    applyStyle(wsJH.getCell(r, 1), STYLES.cellCenterBold);

    cols.forEach((col, cIdx) => {
      const critCode = p12Criteria[cIdx].code;
      const cell = wsJH.getCell(r, cIdx + 2);
      cell.value = {
        formula: `${col}${normRow}*${col}$11`,
        result: sawP12.contributions[alt.code][critCode]
      };
      applyStyle(cell, STYLES.cellCenter, '0.000000');
    });

    const scoreCell = wsJH.getCell(r, 6);
    scoreCell.value = { formula: `SUM(B${r}:E${r})`, result: sawP12.scores[alt.code] };
    applyStyle(scoreCell, STYLES.cellCenterBold, '0.000000000');

    const rankObj = sawP12.ranking.find(x => x.code === alt.code);
    const rankCell = wsJH.getCell(r, 7);
    rankCell.value = { formula: `RANK(F${r},F$25:F$28,0)`, result: rankObj.rank };
    applyStyle(rankCell, STYLES.cellCenterBold, '0');

    const engineCell = wsJH.getCell(r, 8);
    engineCell.value = sawP12.scores[alt.code];
    applyStyle(engineCell, STYLES.cellCenter, '0.000000000');

    wsJH.getRow(r).height = 20;
  });

  // Baris selisih A1-A4 (rows 30-33)
  addSectionHeader(wsJH, 30, 'D. Ringkasan Selisih Excel vs Mesin SAW Murni (Toleransi <= 0,000001)');
  addTableHeader(wsJH, 31, ['Alternatif', 'Skor Excel', 'Skor computeSaw()', 'Selisih Absolut', 'Rank Excel', 'Rank Mesin', 'Status Akurasi']);
  p12Alts.forEach((alt, idx) => {
    const r = 32 + idx;
    const srcRow = 25 + idx;
    const rankObj = sawP12.ranking.find(x => x.code === alt.code);

    wsJH.getCell(r, 1).value = { formula: `A${srcRow}`, result: alt.code };
    applyStyle(wsJH.getCell(r, 1), STYLES.cellCenterBold);

    wsJH.getCell(r, 2).value = { formula: `F${srcRow}`, result: sawP12.scores[alt.code] };
    applyStyle(wsJH.getCell(r, 2), STYLES.cellCenter, '0.000000000');

    wsJH.getCell(r, 3).value = { formula: `H${srcRow}`, result: sawP12.scores[alt.code] };
    applyStyle(wsJH.getCell(r, 3), STYLES.cellCenter, '0.000000000');

    wsJH.getCell(r, 4).value = { formula: `ABS(B${r}-C${r})`, result: 0 };
    applyStyle(wsJH.getCell(r, 4), STYLES.cellCenter, '0.000000000');

    wsJH.getCell(r, 5).value = { formula: `G${srcRow}`, result: rankObj.rank };
    applyStyle(wsJH.getCell(r, 5), STYLES.cellCenter, '0');

    wsJH.getCell(r, 6).value = rankObj.rank;
    applyStyle(wsJH.getCell(r, 6), STYLES.cellCenter, '0');

    wsJH.getCell(r, 7).value = { formula: `IF(AND(D${r}<=0.000001,E${r}=F${r}),"LULUS","CEK")`, result: 'LULUS' };
    applyStyle(wsJH.getCell(r, 7), STYLES.okGreen);

    wsJH.getRow(r).height = 20;
  });

  // Section E: Jejak Audit Terinci A4 (rows 37-43)
  addSectionHeader(wsJH, 37, 'E. Jejak Perhitungan Terinci Alternatif A4 (Nilai Awal sampai Skor & Rank)');
  addTableHeader(wsJH, 38, ['Kriteria', 'Nilai A4 (x)', 'Arah', 'Referensi', 'Normalisasi (r)', 'Bobot (w)', 'Kontribusi (c = r*w)']);
  p12Criteria.forEach((crit, idx) => {
    const r = 39 + idx;
    const col = cols[idx];
    wsJH.getCell(r, 1).value = crit.code;
    applyStyle(wsJH.getCell(r, 1), STYLES.cellLeftBold);

    wsJH.getCell(r, 2).value = { formula: `${col}9`, result: p12Values.A4[crit.code] };
    applyStyle(wsJH.getCell(r, 2), STYLES.cellCenter, '0');

    wsJH.getCell(r, 3).value = { formula: `${col}10`, result: crit.direction };
    applyStyle(wsJH.getCell(r, 3), STYLES.cellCenter);

    wsJH.getCell(r, 4).value = { formula: `${col}15`, result: sawP12.references[crit.code] };
    applyStyle(wsJH.getCell(r, 4), STYLES.cellCenter, '0');

    wsJH.getCell(r, 5).value = { formula: `${col}21`, result: sawP12.normalized.A4[crit.code] };
    applyStyle(wsJH.getCell(r, 5), STYLES.cellCenter, '0.000');

    wsJH.getCell(r, 6).value = { formula: `${col}11`, result: crit.weight };
    applyStyle(wsJH.getCell(r, 6), STYLES.cellCenter, '0.00');

    wsJH.getCell(r, 7).value = { formula: `${col}28`, result: sawP12.contributions.A4[crit.code] };
    applyStyle(wsJH.getCell(r, 7), STYLES.cellCenter, '0.000');

    wsJH.getRow(r).height = 20;
  });

  wsJH.getCell(43, 1).value = 'Total Skor SAW A4 (presisi penuh)';
  applyStyle(wsJH.getCell(43, 1), STYLES.totalRow);
  wsJH.getCell(43, 7).value = { formula: 'SUM(G39:G42)', result: sawP12.scores.A4 };
  applyStyle(wsJH.getCell(43, 7), STYLES.totalRow, '0.000000000');
  wsJH.getCell(43, 8).value = { formula: '"Peringkat "&G28', result: 'Peringkat 1' };
  applyStyle(wsJH.getCell(43, 8), STYLES.okGreen);
  wsJH.getRow(43).height = 22;

  // =========================================================================
  // SHEET 7: 05_Narasi_Kasus (buat sebelum 12_Validasi agar kita hitung kata eksak)
  // =========================================================================
  const ws05 = wb.addWorksheet('05_Narasi_Kasus');
  const w05 = [30, 115];
  setColWidths(ws05, w05);
  addSheetBanner(
    ws05,
    'Narasi Perancangan Aplikasi SPK (P13) - Bahan Buku',
    'Narasi 600-800 kata (dihitung otomatis di 12_Validasi) serta tabel ringkas terhubung ke sheet rancangan.'
  );

  addSectionHeader(ws05, 4, 'A. Narasi Bahan Buku (Perancangan Sistem)');
  addTableHeader(ws05, 5, ['Bagian', 'Isi Naskah (600 - 800 Kata)']);

  const narasiParts = [
    [
      '1. Tujuan dan Pemangku Kepentingan',
      'Perancangan aplikasi Sistem Pendukung Keputusan (SPK) Pemilihan Jenis Pupuk Bibit Kelapa Sawit berangkat dari keputusan operasional di pembibitan (nursery) untuk menentukan pupuk yang tepat sekaligus mengevaluasi kelayakan waktu dan takaran dosisnya. Empat pemangku kepentingan utama dilayani secara eksplisit. Pertama, admin atau petugas pengawas menjaga keutuhan parameter bobot kriteria, matriks kecocokan, skenario, serta arsip data. Kedua, analis atau petugas nursery memasukkan kondisi daun, fase bibit, tingkat pH, dan kelembapan media untuk menjalankan pemodelan serta membandingkan skenario bobot. Ketiga, pengambil keputusan meninjau peringkat pupuk beserta alternatif setara sebelum memberi perlakuan pada polybag. Keempat, auditor atau dosen menelusuri setiap skor hingga nilai awal, rumus normalisasi, bobot, versi mesin, dan waktu proses.'
    ],
    [
      '2. Ruang Lingkup Fungsional dan Mutu',
      'Kebutuhan fungsional dibatasi pada enam fungsi inti (F01 hingga F06) agar prototipe tetap fokus pada ketepatan dan ketertelusuran model. Fungsi F01 mengelola identitas batch dan varietas pada satu proyek tetap pemilihan pupuk bibit sawit. Fungsi F02 mengatur kriteria dan bobot dengan validasi arah benefit-cost serta jumlah bobot tepat satu dalam toleransi satu per sejuta. Fungsi F03 menjaga keunikan kode lima alternatif pupuk (Urea, NPK Majemuk, SP-36, KCl, dan POC) serta kelengkapan enam puluh lima sel kecocokan skala satu sampai lima. Fungsi F04 mengeksekusi aturan kelayakan waktu sebelum metode Simple Additive Weighting (SAW), sementara F05 menyimpan skenario bobot secara terpisah dan F06 menyajikan rincian perhitungan serta ekspor CSV aman. Mutu aplikasi diukur melalui akurasi terhadap Excel dengan selisih maksimal satu per sejuta, ketertelusuran penuh, pesan kesalahan yang menunjuk langsung sumber masalah, serta pemisahan hak akses minimal dua peran yaitu admin dan lihat-saja.'
    ],
    [
      '3. Model Data Logis dan Pemetaan Aplikasi',
      'Struktur data dirancang mengikuti jejak keputusan agar bukti perhitungan lama tidak pernah tertimpa. Pada model logis P13, entitas Project dipetakan menjadi satu proyek tetap pemilihan pupuk bibit sawit, Criterion pada tabel criteria, Alternative pada tabel fertilizers, dan Evaluation pada tabel suitability_matrix. Satu eksekusi model direkam pada tabel recommendations sebagai CalculationRun bersama snapshot hasil lengkap di kolom calculation_json. Untuk memenuhi tuntutan perancangan P13, skema diperluas secara non-destruktif dengan tabel scenarios dan scenario_weights guna memisahkan bobot tiap skenario, tabel audit_logs untuk mencatat perubahan parameter maupun percobaan mutasi yang ditolak, metadata run berupa versi mesin dan pelaksana, serta penanda soft delete agar riwayat keputusan tidak hilang permanen.'
    ],
    [
      '4. Arsitektur Lapisan dan Aturan Bisnis',
      'Arsitektur perangkat lunak memisahkan empat tanggung jawab secara tegas: lapisan antarmuka (template EJS dan skrip simulasi), layanan aplikasi dan pengendali rute (controller serta middleware otentikasi, CSRF, dan pembatas laju permintaan), domain keputusan (mesin murni SAW pada src/services/saw/ beserta layanan agronomi dosageService), dan akses data SQLite. Pemisahan ini memastikan rumus SAW bebas dari query basis data maupun objek permintaan HTTP sehingga mudah diuji unit secara mandiri. Sebelum perhitungan SAW berjalan, aturan kelayakan waktu memeriksa kelembapan media: kondisi terlalu basah memicu status TUNDA dan menghentikan perhitungan SAW demi mencegah pencucian hara, sedangkan kondisi kering memberi status SIRAM DAHULU dan tetap menjalankan pemeringkatan. Di lapisan domain, delapan aturan bisnis (V01 hingga V08) memeriksa jumlah bobot, arah atribut, keunikan kode, kelengkapan setiap pasangan alternatif-kriteria, keterbatasan nilai angka dalam rentang, pencegahan pembagi nol pada kriteria cost, syarat minimal dua alternatif, serta penyimpanan snapshot baru tanpa menimpa run sebelumnya.'
    ],
    [
      '5. Rancangan Halaman dan Jejak Hitung',
      'Setiap halaman dirancang untuk satu tugas utama: Dashboard menampilkan ringkasan indikator dan lima run terakhir, Form Analisis menyediakan enam preset simulasi dan umpan balik kelembapan langsung, Pengaturan mengelola bobot dan matriks kecocokan, Skenario membandingkan sensitivitas antarbobot, Riwayat menampung pencarian dan ekspor CSV aman, sedangkan halaman Hasil memaparkan jejak audit matematis langkah demi langkah. Ketepatan alur audit diuji menggunakan dataset acuan P12 untuk menelusuri alternatif A4. Dengan harga 100 (cost, min 88), kualitas 86 (max 90), ketepatan 92 (max 92), dan layanan 82 (max 85) pada bobot 0,30; 0,30; 0,25; dan 0,15, normalisasi menghasilkan 0,880; 0,956; 1,000; dan 0,965 serta kontribusi 0,264; 0,287; 0,250; dan 0,145 yang menjumlah ke skor 0,945372549 di peringkat pertama.'
    ],
    [
      '6. Uji Desain dan Batasan Awal',
      'Sepuluh skenario uji rancangan (T01 hingga T10) disusun langsung dari aturan bisnis dan kebutuhan nonfungsional, meliputi penolakan bobot tidak sama dengan satu, kode alternatif duplikat, sel kosong atau di luar rentang, uji arah cost versus benefit termasuk pembagi nol, regresi dataset acuan P12, keutuhan run lama saat skenario diubah, aturan tie pada selisih kurang atau sama dengan 1e-9, kontrol akses dua peran, aturan waktu TUNDA, serta pilihan setara pada selisih di bawah 0,05. Sebagai kejujuran akademik, rancangan awal ini menegaskan bahwa bobot awal dan nilai matriks kecocokan masih berstatus rancangan simulasi sebelum divalidasi pakar agronomi, sementara rujukan dosis literatur Kasno dan Anggria (2016) hanya berlaku terverifikasi untuk NPK pada fase main nursery awal.'
    ]
  ];

  let totalNarasiWords = 0;
  narasiParts.forEach((row, idx) => {
    const r = 6 + idx;
    totalNarasiWords += countWords(row[1]);
    ws05.getCell(r, 1).value = row[0];
    applyStyle(ws05.getCell(r, 1), STYLES.cellLeftBold);
    ws05.getCell(r, 2).value = row[1];
    applyStyle(ws05.getCell(r, 2), STYLES.cellLeft);
    ws05.getRow(r).height = estimateRowHeight(row, w05);
  });

  if (totalNarasiWords < 600 || totalNarasiWords > 800) {
    throw new Error(`Jumlah kata narasi P13 harus 600-800, aktual: ${totalNarasiWords}`);
  }
  console.log('SPK13 jumlah kata narasi P13:', totalNarasiWords);

  // Tabel ringkas B (terhubung ke sheet 40)
  addSectionHeader(ws05, 13, 'B. Tabel Ringkas Model Data P13 (Terhubung ke 40_Kamus_Data)');
  addTableHeader(ws05, 14, ['Entitas', 'Pemetaan Tabel, Kunci, dan Peran']);
  for (let i = 0; i < 5; i++) {
    const srcRow = 6 + i;
    const r = 15 + i;
    ws05.getCell(r, 1).value = { formula: `'40_Kamus_Data'!A${srcRow}`, result: entities[i][0] };
    applyStyle(ws05.getCell(r, 1), STYLES.cellLeftBold);
    ws05.getCell(r, 2).value = {
      formula: `'40_Kamus_Data'!B${srcRow}&" | Kunci: "&'40_Kamus_Data'!C${srcRow}&" | "&'40_Kamus_Data'!E${srcRow}`,
      result: `${entities[i][1]} | Kunci: ${entities[i][2]} | ${entities[i][4]}`
    };
    applyStyle(ws05.getCell(r, 2), STYLES.cellLeft);
    ws05.getRow(r).height = 24;
  }

  // Tabel ringkas C (terhubung ke Jejak_Hitung)
  addSectionHeader(ws05, 21, 'C. Tabel Ringkas Jejak Hitung A4 (Terhubung ke Jejak_Hitung)');
  addTableHeader(ws05, 22, ['Kriteria', 'Nilai Awal, Referensi, Normalisasi, dan Kontribusi A4']);
  p12Criteria.forEach((crit, idx) => {
    const jhRow = 39 + idx;
    const r = 23 + idx;
    ws05.getCell(r, 1).value = { formula: `'Jejak_Hitung'!A${jhRow}`, result: crit.code };
    applyStyle(ws05.getCell(r, 1), STYLES.cellLeftBold);
    ws05.getCell(r, 2).value = {
      formula: `"Nilai A4: "&'Jejak_Hitung'!B${jhRow}&" ("&'Jejak_Hitung'!C${jhRow}&") | Ref: "&'Jejak_Hitung'!D${jhRow}&" | r = "&TEXT('Jejak_Hitung'!E${jhRow},"0.000")&" | w = "&TEXT('Jejak_Hitung'!F${jhRow},"0.00")&" | Kontribusi = "&TEXT('Jejak_Hitung'!G${jhRow},"0.000")`,
      result: `Nilai A4: ${p12Values.A4[crit.code]} (${crit.direction}) | Ref: ${sawP12.references[crit.code]} | r = ${sawP12.normalized.A4[crit.code].toFixed(3)} | w = ${crit.weight.toFixed(2)} | Kontribusi = ${sawP12.contributions.A4[crit.code].toFixed(3)}`
    };
    applyStyle(ws05.getCell(r, 2), STYLES.cellLeft);
    ws05.getRow(r).height = 22;
  });

  ws05.getCell(27, 1).value = 'Hasil Akhir A4';
  applyStyle(ws05.getCell(27, 1), STYLES.totalRow);
  ws05.getCell(27, 2).value = {
    formula: `"Skor SAW A4 = "&TEXT('Jejak_Hitung'!G43,"0.000000000")&" ("&'Jejak_Hitung'!H43&")"`,
    result: `Skor SAW A4 = ${sawP12.scores.A4.toFixed(9)} (Peringkat 1)`
  };
  applyStyle(ws05.getCell(27, 2), STYLES.totalRow);
  ws05.getRow(27).height = 22;

  // =========================================================================
  // SHEET 8: 12_Validasi
  // =========================================================================
  const ws12 = wb.addWorksheet('12_Validasi');
  const w12 = [6, 58, 30, 32, 16];
  setColWidths(ws12, w12);
  addSheetBanner(
    ws12,
    'Validasi dan Audit Workbook P13',
    'Status OK = lolos. Seluruh pemeriksaan terhubung rumus ke sheet rancangan, jejak hitung, dan narasi P13.'
  );

  addTableHeader(ws12, 4, ['No', 'Pemeriksaan', 'Hasil Workbook', 'Target / Pembanding', 'Status']);

  const wordCountFormula = [6, 7, 8, 9, 10, 11]
    .map(r => `(LEN(TRIM('05_Narasi_Kasus'!B${r}))-LEN(SUBSTITUTE(TRIM('05_Narasi_Kasus'!B${r})," ",""))+1)`)
    .join('+');

  const validations = [
    [1, 'Jumlah kebutuhan fungsional inti (F01-F06)', { formula: `COUNTA('39_Kebutuhan_Sistem'!A13:A18)`, result: 6 }, 6, `IF(C5=D5,"OK","CEK")`],
    [2, 'Jumlah aspek kebutuhan nonfungsional terukur >= 6', { formula: `COUNTA('39_Kebutuhan_Sistem'!A22:A27)`, result: 6 }, 6, `IF(C6>=D6,"OK","CEK")`],
    [3, 'Jumlah entitas model data >= 9 (termasuk Scenario, Weight, AuditLog)', { formula: `COUNTA('40_Kamus_Data'!A6:A16)`, result: 11 }, 9, `IF(C7>=D7,"OK","CEK")`],
    [4, 'Jumlah aturan validasi bisnis & alur gagal (V01-V08 + Auth/Timing)', { formula: `COUNTA('41_Alur_Proses'!A17:A26)`, result: 10 }, 8, `IF(C8>=D8,"OK","CEK")`],
    [5, 'Jumlah kasus uji desain (minimal 8 kasus termasuk Excel)', { formula: `COUNTA('42_Uji_Desain'!A5:A14)`, result: 10 }, 8, `IF(C9>=D9,"OK","CEK")`],
    [6, 'Jumlah bobot dasar pada Jejak_Hitung = 1', { formula: `'Jejak_Hitung'!B12`, result: 1 }, 1, `IF(ABS(C10-D10)<=0.000001,"OK","CEK")`],
    [7, 'Referensi Harga (cost = min) = 88', { formula: `'Jejak_Hitung'!B15`, result: 88 }, 88, `IF(ABS(C11-D11)<0.000001,"OK","CEK")`],
    [8, 'Referensi Kualitas, Ketepatan, Layanan (benefit = max)', { formula: `'Jejak_Hitung'!C15&", "&'Jejak_Hitung'!D15&", "&'Jejak_Hitung'!E15`, result: '90, 92, 85' }, '90, 92, 85', `IF(C12=D12,"OK","CEK")`],
    [9, 'Cek manual normalisasi Harga A4 = 88 / 100', { formula: `88/100`, result: 0.88 }, { formula: `'Jejak_Hitung'!B21`, result: 0.88 }, `IF(ABS(C13-D13)<0.000001,"OK","CEK")`],
    [10, 'Cek manual normalisasi Kualitas A4 = 86 / 90', { formula: `86/90`, result: 86 / 90 }, { formula: `'Jejak_Hitung'!C21`, result: 86 / 90 }, `IF(ABS(C14-D14)<0.000001,"OK","CEK")`],
    [11, 'Cek manual skor SAW A4 = 0,3*88/100 + 0,3*86/90 + 0,25*92/92 + 0,15*82/85', { formula: `0.3*(88/100)+0.3*(86/90)+0.25*(92/92)+0.15*(82/85)`, result: sawP12.scores.A4 }, { formula: `'Jejak_Hitung'!G43`, result: sawP12.scores.A4 }, `IF(ABS(C15-D15)<0.000001,"OK","CEK")`],
    [12, 'Selisih maksimum Excel vs computeSaw() (A1-A4) <= 0,000001', { formula: `MAX('Jejak_Hitung'!D32:D35)`, result: 0 }, 0.000001, `IF(C16<=D16,"OK","CEK")`],
    [13, 'Jumlah kata narasi bahan buku P13 (target 600 - 800)', { formula: wordCountFormula, result: totalNarasiWords }, '600 - 800', `IF(AND(C17>=600,C17<=800),"OK","CEK")`]
  ];

  validations.forEach((v, idx) => {
    const r = 5 + idx;
    ws12.getCell(r, 1).value = v[0];
    applyStyle(ws12.getCell(r, 1), STYLES.cellCenter);

    ws12.getCell(r, 2).value = v[1];
    applyStyle(ws12.getCell(r, 2), STYLES.cellLeft);

    ws12.getCell(r, 3).value = v[2];
    const numFmt = typeof v[2] === 'object' && typeof v[2].result === 'number' && !Number.isInteger(v[2].result) ? '0.000000000' : null;
    applyStyle(ws12.getCell(r, 3), STYLES.cellCenter, numFmt);

    ws12.getCell(r, 4).value = v[3];
    const numFmtD = typeof v[3] === 'object' && typeof v[3].result === 'number' && !Number.isInteger(v[3].result) ? '0.000000000' : null;
    applyStyle(ws12.getCell(r, 4), typeof v[3] === 'object' ? STYLES.cellCenter : STYLES.inputBlue, numFmtD);

    ws12.getCell(r, 5).value = { formula: v[4], result: 'OK' };
    applyStyle(ws12.getCell(r, 5), STYLES.okGreen);

    ws12.getRow(r).height = 22;
  });

  ws12.getCell(19, 2).value = 'Status keseluruhan validasi workbook P13';
  applyStyle(ws12.getCell(19, 2), STYLES.totalRow);
  ws12.getCell(19, 5).value = { formula: `IF(COUNTIF(E5:E17,"CEK")=0,"SEMUA OK","ADA YANG DICEK")`, result: 'SEMUA OK' };
  applyStyle(ws12.getCell(19, 5), STYLES.okGreen);
  ws12.getRow(19).height = 24;

  await wb.xlsx.writeFile(OUTPUT_FILE);
  console.log('Berhasil menulis workbook:', OUTPUT_FILE);
}

buildSpk13().catch(err => {
  console.error(err);
  process.exit(1);
});
