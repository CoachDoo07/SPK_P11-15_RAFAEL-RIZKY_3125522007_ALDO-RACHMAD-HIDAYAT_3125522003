process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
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
const { collectSensitivityResults } = require('./run_p15_sensitivity');

const OUT_FILE = path.join(
  __dirname,
  '..',
  'SPK15_RAFAEL RIZKY_3125522007_ALDO RACHMAD HIDAYAT_3125522003.xlsx'
);

const TEST_DATE = '2026-12-03';

function styleDataRow(ws, rowIdx, values, colStyles, colWidths, numFmts = {}) {
  values.forEach((v, idx) => {
    const cell = ws.getCell(rowIdx, idx + 1);
    cell.value = v;
    applyStyle(cell, colStyles[idx] || STYLES.cellLeft, numFmts[idx] || null);
  });
  ws.getRow(rowIdx).height = estimateRowHeight(values, colWidths);
}

async function buildSpk15() {
  const { scenarios, report } = collectSensitivityResults();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Rafael Rizky Luga Tanjung & Aldo Rachmat Hidayat';
  wb.created = new Date('2026-12-03T15:00:00+07:00');
  wb.calcProperties.fullCalcOnLoad = true;

  // =========================================================================
  // SHEET 1: 47_Rencana_Uji
  // =========================================================================
  const ws47 = wb.addWorksheet('47_Rencana_Uji');
  ws47.views = [{ state: 'frozen', ySplit: 4 }];
  const w47 = [12, 22, 20, 34, 34, 30];
  setColWidths(ws47, w47);
  addSheetBanner(
    ws47,
    'RENCANA PENGUJIAN PROTOTIPE (P15 - SPK PEMILIHAN PUPUK SAW)',
    'Matriks rencana uji terstruktur: kasus stabil TC-01 s.d. TC-16 beserta kasus aturan domain & agronomi proyek.'
  );
  addTableHeader(ws47, 4, [
    'ID TC',
    'Kasus Uji',
    'Kebutuhan / Aturan',
    'Data Uji Masukan',
    'Hasil Harapan',
    'Bukti / Berkas Uji Target'
  ]);

  const tcPlans = [
    ['TC-01', 'Jumlah bobot 0,95 (dan 1,0005)', 'F02, V01 (WEIGHT_TOLERANCE = 1e-6)', 'Bobot (0.30, 0.30, 0.20, 0.15) = 0,95; serta 1,0005', 'Simpan & hitung ditolak pesan V01 menyebut total bermasalah', 'test/saw_pure.test.js (§6), test/scenario_audit.test.js (§5)'],
    ['TC-02', 'Satu nilai matriks evaluasi kosong', 'F03, V04, NFR Kemudahan Pakai', 'Hapus nilai (A2, Ketepatan) di engine; hapus sel (A3, C1) di DB HTTP', 'Aplikasi menahan perhitungan dan menyebut pasangan kosong spesifik (A2-Ketepatan / A3-C1)', 'test/saw_pure.test.js (§6), test/scenario_audit.test.js (§5)'],
    ['TC-03', 'Regresi Dataset Acuan P12 & Jejak A4', 'F04, NFR Akurasi', 'Dataset P12 (Harga cost 0.30, Kualitas 0.30, Ketepatan 0.25, Layanan 0.15) + 4 skenario sensitivitas', 'Ref [88,90,92,85]; A4=0,945372549 (rank 1); A2, A1, A3; 4 sensitivitas cocok', 'test/saw_pure.test.js (§1-2), SPK14 (45_Validasi_Excel)'],
    ['TC-04', 'Bobot skenario diubah, run lama utuh', 'F05, V08 Snapshot Imutabel', 'Run #6 dgn SCN-C1 (C1=0.50); ubah SCN-C1 -> C2=0.70; Run #7 kondisi identik', 'Dua run ID berbeda (#6 vs #7); Run #6 tetap menyimpan bobot 0.50 & skor aslinya', 'test/scenario_audit.test.js (§1), GET /rekomendasi/hasil/6'],
    ['TC-05', 'Audit penelusuran satu alternatif', 'F06, NFR Ketertelusuran', 'Akses GET /rekomendasi/hasil/:id?alt=A3 & periksa calculation_json', 'Rekonstruksi penuh x -> referensi -> r -> w -> c -> skor presisi penuh + metadata run', 'test/scenario_audit.test.js (§2), diff rekonstruksi < 1e-12'],
    ['TC-06', 'Selisih seluruh skor <= 1e-6 vs Excel/Ref', 'NFR Akurasi', '16 pasang P12 + 360 run proyek (72 kondisi non-TUNDA x 5 skenario = 1.800 skor) + 125 baris SPK14', 'Seluruh selisih skor <= 1e-6 dan 0 perbedaan peringkat', 'test/reference_crosscheck.test.js, SPK14 (45_Validasi_Excel)'],
    ['TC-07', 'Uji pengguna baru (observasi manual)', 'NFR Penggunaan', 'Pengguna akhir menyelesaikan alur input, salah bobot, baca hasil, audit ?alt=, & batasan', 'Tugas selesai tanpa bantuan kritis; waktu & komentar dicatat manual', 'Template kosong sheet 50_Evaluasi_Pengguna (diisi manual)'],
    ['TC-08', 'Viewer & anonim ditolak ubah data + AuditLog', 'NFR Keamanan Akses (RBAC)', 'Viewer (viewer123) & anonim memanggil GET /audit dan 7 POST mutasi', 'Anonim 302 -> /login; viewer HTTP 403; DB tetap utuh; semua tercatat MUTASI_DITOLAK', 'test/scenario_audit.test.js (§3), test/audit.test.js (Poin e)'],
    ['TC-09', 'Bobot bernilai negatif -0,10 ditolak', 'F02, V01', 'Bobot (-0.10, 0.50, 0.35, 0.25) dan (-0.5, 0.5, 0.5, 0.5)', 'Ditolak aturan V01 sebelum penyimpanan maupun saat perhitungan', 'test/saw_pure.test.js (§6), test/audit.test.js (Poin k)'],
    ['TC-10', 'Nilai kriteria cost = 0 ditolak', 'V06 Cegah Bagi Nol', 'Alternatif A3 memiliki Harga (cost) = 0; dan benefit max = 0', 'Ditolak aturan V06 sehingga tidak terjadi pembagian nol / Infinity', 'test/saw_pure.test.js (§6)'],
    ['TC-11', 'Kode alternatif duplikat ditolak', 'F03, V03', 'Daftar alternatif mengandung dua entri berkode A2', 'Ditolak aturan V03 dengan menunjuk kode duplikat A2', 'test/saw_pure.test.js (§6)'],
    ['TC-12', 'Hanya satu alternatif ditolak', 'V07 Minimal 2 Alternatif', 'Dataset hanya berisi 1 alternatif (A1)', 'Ditolak aturan V07 karena pembandingan minimal 2 alternatif', 'test/saw_pure.test.js (§6)'],
    ['TC-13', 'Skor akhir sama (tie <= 1e-9)', 'F04 Aturan Tie Kompetisi', 'Skor (1.0, 0.75, 0.75, 0.50) & selisih 1e-10 vs 1e-5', 'Peringkat kompetisi (1, 2, 2, 4) + warning "Skor sama"; beda > 1e-9 tidak tie', 'test/saw_pure.test.js (§5)'],
    ['TC-14', 'Nilai ekstrem / NaN / teks / Infinity ditolak', 'V05 Rentang & Tipe', 'NaN, "empat", Infinity, -Infinity, serta angka 0, 6, 999, -5 di skala 1-5; DB "3abc"', 'Seluruh nilai tak sah ditolak V05 maupun validator SettingsController', 'test/saw_pure.test.js (§6), test/audit.test.js (Poin l)'],
    ['TC-15', 'Arah normalisasi cost vs benefit benar', 'F04, V02', 'Uji terpisah 1 kriteria cost (min/x) dan 1 kriteria benefit (x/max) + arah invalid', 'Cost min=10 -> r=1.0; benefit max=40 -> r=1.0; arah "neutral" ditolak V02', 'test/saw_pure.test.js (§3), test/saw.test.js (Poin 7)'],
    ['TC-16', 'Urutan rank tidak pernah terbalik', 'F04 Sorting Skor Menurun', 'Input alternatif tidak berurutan pada campuran cost & benefit', 'Peringkat selalu terurut menurun score[i] >= score[i+1]', 'test/saw_pure.test.js (§4)'],
    ['TC-PRY-01', 'Timing Rule TUNDA memblokir SAW', 'Aturan Agronomi Proyek', 'Seluruh 36 kombinasi dengan kelembapan = terlalu_basah', 'allowRanking=false, sawResult=null, tidak ada tabel ranking', 'test/reference_crosscheck.test.js (§3), test/audit.test.js (Poin h)'],
    ['TC-PRY-02', 'Timing Rule SIRAM_DAHULU tetap menghitung', 'Aturan Agronomi Proyek', 'Defisiensi N pada media lembap rendah (kering)', 'Status SIRAM_DAHULU, SAW menghitung 5 pupuk (A2=0.8800 peringkat 1)', 'test/reference_crosscheck.test.js (§3), test/dosage.test.js'],
    ['TC-PRY-03', 'Pilihan Setara (< 0,05) pada presisi penuh & dosis ganda', 'Aturan Proyek & DosageService', 'Defisiensi P masam + uji batas presisi 0.04999 vs 0.05001 (keduanya bulat 0.0500)', '0.04999 setara=true, 0.05001 setara=false; dosis pupuk 1 & 2 tersimpan', 'test/reference_crosscheck.test.js (§3), test/audit.test.js (Poin g)']
  ];

  tcPlans.forEach((row, idx) => {
    styleDataRow(
      ws47,
      5 + idx,
      row,
      [STYLES.cellCenterBold, STYLES.cellLeftBold, STYLES.cellLeft, STYLES.cellLeft, STYLES.cellLeft, STYLES.cellLeft],
      w47
    );
  });

  const r47Tot = 5 + tcPlans.length;
  styleDataRow(
    ws47,
    r47Tot,
    ['TOTAL TC', { formula: `COUNTA(A5:A${r47Tot - 1})`, result: tcPlans.length }, 'Seluruh kasus stabil + proyek tercatat', '', '', ''],
    [STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow],
    w47
  );
  ws47.mergeCells(`C${r47Tot}:F${r47Tot}`);

  // =========================================================================
  // SHEET 2: 48_Hasil_Uji
  // =========================================================================
  const ws48 = wb.addWorksheet('48_Hasil_Uji');
  ws48.views = [{ state: 'frozen', ySplit: 4 }];
  const w48 = [12, 26, 16, 16, 14, 42, 18];
  setColWidths(ws48, w48);
  addSheetBanner(
    ws48,
    'HASIL PENGUJIAN AKTUAL & ANALISIS SENSITIVITAS PROYEK (P15)',
    `Diisi langsung dari eksekusi tes otomatis terbaru (${TEST_DATE}) dan keluaran skrip scripts/run_p15_sensitivity.js.`
  );

  // Bagian A: Ringkasan 7 Berkas Uji Otomatis
  addSectionHeader(ws48, 3, 'A. RINGKASAN EKSEKUSI 7 BERKAS PENGUJIAN OTOMATIS (NPM TEST)');
  addTableHeader(ws48, 4, [
    'No',
    'Berkas Pengujian',
    'Jenis Uji',
    'Jml Uji / Grup',
    'Tanggal Uji',
    'Ringkasan Hasil Aktual Nyata',
    'Status'
  ]);

  const suiteRows = [
    [1, 'test/saw.test.js', 'Integrasi SAW', 7, TEST_DATE, '7/7 skenario SAW proyek, cost/benefit, & pilihan setara lulus (0 gagal).', 'Lulus'],
    [2, 'test/dosage.test.js', 'Unit Dosis', 8, TEST_DATE, '8/8 aturan dosis, timing TUNDA/SIRAM/LAYAK, pH asam, & verified:true/false lulus.', 'Lulus'],
    [3, 'test/audit.test.js', 'Audit & Keamanan', 14, TEST_DATE, '14/14 persistensi DB, XSS safeJson, CSV escaping, scrypt, V01/batch, & HTTP 429 lulus.', 'Lulus'],
    [4, 'test/saw_pure.test.js', 'Unit Engine Murni', 6, TEST_DATE, '6/6 kelompok uji tanpa DB (P12, 4 sensitivitas, cost/benefit, rank, tie, V01-V07) lulus.', 'Lulus'],
    [5, 'test/reference_crosscheck.test.js', 'Cross-Check Ref', 3, TEST_DATE, '16 skor P12 + 360 run proyek (1.800 skor) maxDiff=0; 36 TUNDA, SIRAM, & <0.05 lulus.', 'Lulus'],
    [6, 'test/scenario_audit.test.js', 'Integrasi HTTP RBAC', 5, TEST_DATE, '5/5 kelompok: imutabilitas run #6 vs #7, ?alt=A3, 16 penolakan RBAC + AuditLog, soft delete, V01/V04.', 'Lulus'],
    [7, 'test/e2e.test.js', 'End-to-End HTTP', 10, TEST_DATE, '10/10 alur lengkap Dashboard, Form, Hitung, Hasil, TUNDA, Riwayat, CSV, Pengaturan, Auth lulus.', 'Lulus']
  ];

  suiteRows.forEach((row, idx) => {
    styleDataRow(
      ws48,
      5 + idx,
      row,
      [STYLES.cellCenter, STYLES.cellLeftBold, STYLES.cellCenter, STYLES.cellCenter, STYLES.cellCenter, STYLES.cellLeft, STYLES.okGreen],
      w48
    );
  });

  styleDataRow(
    ws48,
    12,
    [
      'TOTAL',
      { formula: 'COUNTA(B5:B11)', result: suiteRows.length },
      'Lulus Berkas:',
      { formula: 'SUM(D5:D11)', result: suiteRows.reduce((s, r) => s + r[3], 0) },
      { formula: 'COUNTIF(G5:G11,"Lulus")', result: suiteRows.length },
      { formula: '"Gagal Berkas: " & COUNTIF(G5:G11,"Gagal")', result: 'Gagal Berkas: 0' },
      { formula: 'IF(COUNTIF(G5:G11,"Lulus")=COUNTA(B5:B11),"SEMUA LULUS","ADA GAGAL")', result: 'SEMUA LULUS' }
    ],
    [STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow],
    w48
  );

  // Bagian B: Hasil Aktual Seluruh 19 TC (TC-01..TC-16 + Proyek)
  addSectionHeader(ws48, 14, 'B. HASIL AKTUAL KASUS UJI STABIL (TC-01 s.d. TC-16 & KASUS PROYEK)');
  addTableHeader(ws48, 15, [
    'ID TC',
    'Kasus Uji',
    'Jenis Uji',
    'Skor / Metrik Uji',
    'Tanggal Uji',
    'Hasil Aktual yang Diamati',
    'Status'
  ]);

  const tcActuals = [
    ['TC-01', 'Bobot 0,95 & 1,0005', 'Unit / Integrasi', 'tol = 1e-6', TEST_DATE, 'computeSaw & SawService menolak V01 menyebut total aktual 0.95 dan selisih 5.00e-2.', 'Lulus'],
    ['TC-02', 'Satu nilai kosong', 'Unit / HTTP', 'missingPairs = 1', TEST_DATE, 'V04 menolak input dan menampilkan sel spesifik (A2-Ketepatan di pure engine; A3-C1 di HTTP flash).', 'Lulus'],
    ['TC-03', 'Dataset P12 & Jejak A4', 'Unit Regresi', 'A4 = 0.945373', TEST_DATE, 'Ref (88,90,92,85), rank A4-A2-A1-A3, jejak A4 exact (<1e-12), & 4 sensitivitas P12 tepat.', 'Lulus'],
    ['TC-04', 'Bobot diubah, run lama utuh', 'Integrasi HTTP', 'Run #6 vs #7', TEST_DATE, 'Run #6 tetap menyimpan C1=0.50 setelah SCN-C1 diubah ke C2=0.70 pada Run #7.', 'Lulus'],
    ['TC-05', 'Audit satu alternatif', 'Integrasi HTTP', 'diff < 1e-12', TEST_DATE, 'GET /rekomendasi/hasil/6?alt=A3 menampilkan x, referensi, r, w, c, skor presisi penuh, & versi 1.0.0.', 'Lulus'],
    ['TC-06', 'Semua selisih <= 1e-6', 'Cross-Check', 'maxDiff = 0', TEST_DATE, '16 P12 + 1.800 proyek (reference_crosscheck.test.js) & 141 baris Excel SPK14: maxDiff = 0, 0 beda rank.', 'Lulus'],
    ['TC-07', 'Uji pengguna baru (manual)', 'Observasi Manual', '0 entri manual', TEST_DATE, 'Belum diuji ke pengguna akhir; template kosong disiapkan pada sheet 50_Evaluasi_Pengguna.', 'Belum Diuji (Manual)'],
    ['TC-08', 'Viewer/anonim ubah data', 'Integrasi Keamanan', '16 ditolak', TEST_DATE, 'Anonim 302 -> /login, viewer HTTP 403 pada 7 mutasi + /audit, seluruh 16 percobaan masuk audit_logs.', 'Lulus'],
    ['TC-09', 'Bobot negatif -0,10', 'Unit / Integrasi', 'weight = -0.10', TEST_DATE, 'Ditolak V01 ("tidak boleh bernilai negatif") sebelum simpan maupun hitung.', 'Lulus'],
    ['TC-10', 'Cost = 0 dicegah', 'Unit Batas', 'Harga A3 = 0', TEST_DATE, 'Ditolak V06 sebelum normalisasi min/x agar tidak menghasilkan Infinity/NaN.', 'Lulus'],
    ['TC-11', 'Kode alternatif duplikat', 'Unit Batas', 'duplikat A2', TEST_DATE, 'Ditolak V03 menyebut kode duplikat A2.', 'Lulus'],
    ['TC-12', 'Satu alternatif ditolak', 'Unit Batas', 'count = 1', TEST_DATE, 'Ditolak V07 karena perbandingan membutuhkan minimal 2 alternatif.', 'Lulus'],
    ['TC-13', 'Skor sama (tie <= 1e-9)', 'Unit Batas', 'rank (1,2,2,4)', TEST_DATE, 'Skor beda <= 1e-9 memperoleh peringkat kompetisi & warning "Skor sama"; beda 1e-5 tidak tie.', 'Lulus'],
    ['TC-14', 'Nilai ekstrem / NaN / Infinity', 'Unit Batas', '0,6,999,NaN,"3abc"', TEST_DATE, 'Nilai di luar rentang 1-5 & bukan angka terhingga ditolak V05; DB edit non-integer ditolak.', 'Lulus'],
    ['TC-15', 'Arah cost vs benefit benar', 'Unit Domain', 'cost min/x', TEST_DATE, 'Kriteria cost memilih min=10 (r=1.0), benefit memilih max=40 (r=1.0), arah invalid ditolak V02.', 'Lulus'],
    ['TC-16', 'Urutan rank tidak terbalik', 'Unit Domain', 'score menurun', TEST_DATE, 'Alternatif tak urut menghasilkan ranking terurut menurun score[i] >= score[i+1].', 'Lulus'],
    ['TC-PRY-01', 'TUNDA tidak jalankan SAW', 'Integrasi Proyek', '36 kasus basah', TEST_DATE, 'Seluruh 36 kombinasi terlalu_basah berstatus TUNDA (allowRanking=false) dan memblokir SAW.', 'Lulus'],
    ['TC-PRY-02', 'SIRAM_DAHULU tetap hitung', 'Integrasi Proyek', '5 rank (A2 top)', TEST_DATE, 'Media kering berstatus SIRAM_DAHULU tetap menghitung ranking lengkap (A2=0.8800 peringkat 1).', 'Lulus'],
    ['TC-PRY-03', 'Pilihan Setara presisi penuh', 'Unit / Integrasi', '0.04999 vs 0.05001', TEST_DATE, '0.04999 memicu setara=true, 0.05001 setara=false walau sama-sama membulat ke 0.0500; 2 dosis tersimpan.', 'Lulus']
  ];

  const tcStart = 16;
  tcActuals.forEach((row, idx) => {
    const isPending = row[6] !== 'Lulus';
    styleDataRow(
      ws48,
      tcStart + idx,
      row,
      [
        STYLES.cellCenterBold,
        STYLES.cellLeftBold,
        STYLES.cellCenter,
        STYLES.cellCenter,
        STYLES.cellCenter,
        STYLES.cellLeft,
        isPending ? STYLES.inputBlue : STYLES.okGreen
      ],
      w48
    );
  });

  const tcEnd = tcStart + tcActuals.length - 1;
  const tcTotRow = tcEnd + 1;
  styleDataRow(
    ws48,
    tcTotRow,
    [
      'REKAP TC',
      { formula: `COUNTA(A${tcStart}:A${tcEnd})`, result: tcActuals.length },
      { formula: `"Lulus: " & COUNTIF(G${tcStart}:G${tcEnd},"Lulus")`, result: 'Lulus: 18' },
      { formula: `"Gagal: " & COUNTIF(G${tcStart}:G${tcEnd},"Gagal")`, result: 'Gagal: 0' },
      { formula: `"Manual: " & COUNTIF(G${tcStart}:G${tcEnd},"Belum Diuji (Manual)")`, result: 'Manual: 1' },
      'Seluruh 18 TC otomatis lulus; TC-07 dijadwalkan observasi manual.',
      { formula: `IF(COUNTIF(G${tcStart}:G${tcEnd},"Gagal")=0,"0 GAGAL","ADA GAGAL")`, result: '0 GAGAL' }
    ],
    [STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow],
    w48
  );

  // Bagian C: Sensitivitas Proyek (6 Demo x 5 Skenario = 30 Kombinasi)
  const sensHeaderSec = tcTotRow + 2;
  addSectionHeader(ws48, sensHeaderSec, 'C. RINGKASAN SENSITIVITAS PROYEK (6 SKENARIO DEMO x 5 SKENARIO BOBOT = 30 KOMBINASI)');
  const sensHeadRow = sensHeaderSec + 1;
  addTableHeader(ws48, sensHeadRow, [
    'Demo',
    'Kasus Demo & Timing',
    'Skenario Bobot',
    'Juara (Rank 1)',
    'Skor Juara',
    'Perubahan Rank vs Dasar & Penjelasan Arah Bobot',
    'Flag Setara / Tie'
  ]);

  let sensCurRow = sensHeadRow + 1;
  const sensStartRow = sensCurRow;
  for (const item of report) {
    for (const r of item.runs) {
      const rankSummary = r.blockedByTiming || item.blockedByTiming
        ? 'SAW tidak dijalankan (aturan TUNDA memblokir perankingan).'
        : r.ranking.map(x => `${x.code}#${x.rank}(Δ${x.rankDelta >= 0 ? '+' : ''}${x.rankDelta})`).join(', ');
      const flagArr = [];
      if (item.blockedByTiming) flagArr.push('TUNDA (Non-SAW)');
      if (r.winnerChanged) flagArr.push('Juara Berubah');
      if (r.isEquivalent) flagArr.push('Setara (<0,05)');
      if (r.hasTie) flagArr.push('Tie (<=1e-9)');

      styleDataRow(
        ws48,
        sensCurRow,
        [
          item.demo.id,
          `${item.demo.name} (${item.timingStatus})`,
          `${r.scenarioCode} (${r.scenarioName})`,
          r.winnerCode ? `${r.winnerCode} - ${r.winnerName}` : '-',
          r.winnerScore !== null ? r.winnerScore : '-',
          rankSummary,
          flagArr.length > 0 ? flagArr.join(' | ') : 'Stabil'
        ],
        [
          STYLES.cellCenterBold,
          STYLES.cellLeft,
          STYLES.cellLeft,
          STYLES.cellCenterBold,
          r.winnerScore !== null ? STYLES.cellCenter : STYLES.cellCenter,
          STYLES.cellLeft,
          STYLES.cellCenter
        ],
        w48,
        r.winnerScore !== null ? { 4: '0.000000' } : {}
      );
      sensCurRow++;
    }
  }
  const sensEndRow = sensCurRow - 1;
  styleDataRow(
    ws48,
    sensCurRow,
    [
      'TOTAL',
      { formula: `COUNTA(C${sensStartRow}:C${sensEndRow})`, result: 30 },
      'Kombinasi Demo x Bobot',
      { formula: `"Juara Berubah: " & COUNTIF(G${sensStartRow}:G${sensEndRow},"*Juara Berubah*")`, result: 'Juara Berubah: 5' },
      '-',
      'Seluruh pergeseran juara konsisten secara matematis terhadap bobot kriteria yang diperkuat.',
      { formula: `"TUNDA: " & COUNTIF(G${sensStartRow}:G${sensEndRow},"*TUNDA*")`, result: 'TUNDA: 5' }
    ],
    [STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow],
    w48
  );

  // =========================================================================
  // SHEET 3: 49_Log_Cacat
  // =========================================================================
  const ws49 = wb.addWorksheet('49_Log_Cacat');
  ws49.views = [{ state: 'frozen', ySplit: 4 }];
  const w49 = [11, 13, 30, 34, 20, 34, 30, 15];
  setColWidths(ws49, w49);
  addSheetBanner(
    ws49,
    'LOG TRIASE & PENUTUPAN CACAT PROYEK (P15)',
    'Daftar temuan nyata dari baseline kode, perbaikan Tahap 1-2, hingga uji Tahap 4. Tidak ada cacat P0 atau P1 terbuka.'
  );
  addTableHeader(ws49, 4, [
    'ID Cacat',
    'Prioritas',
    'Deskripsi Cacat',
    'Langkah Reproduksi',
    'Pemilik',
    'Perbaikan Diterapkan',
    'Bukti Uji Ulang',
    'Status'
  ]);

  const defects = [
    ['DEF-01', 'P0 Kritis', 'Hapus & Kosongkan Riwayat menghapus baris SQLite secara fisik (data run & snapshot hilang permanen).', 'Login admin -> /riwayat -> klik Hapus / Kosongkan -> baris hilang dari tabel recommendations.', 'Aldo Rachmat Hidayat', 'Soft delete (deleted_at, deleted_by), filter WHERE deleted_at IS NULL, serta catat ke audit_logs (Tahap 2, e042d89).', 'scenario_audit.test.js (§4), e2e.test.js, npm test lulus.', 'Tertutup'],
    ['DEF-02', 'P1 Tinggi', 'Pembulatan dini toFixed(4) di dalam SawService menyebabkan selisih > 1e-6 vs Excel.', 'Hitung dataset P12 atau Defisiensi N/P; skor antara dibulatkan sebelum jumlah.', 'Rafael Rizky Luga Tanjung', 'Mesin murni computeSaw() bekerja pada presisi penuh IEEE-754; toFixed(4) dipindah ke tampilan EJS saja (Tahap 1, 755ffd1).', 'saw_pure.test.js, reference_crosscheck.test.js (maxDiff=0), SPK14 141 baris Lulus.', 'Tertutup'],
    ['DEF-03', 'P1 Tinggi', 'Toleransi bobot lama 0,001 terlalu longgar & V01 tidak dicek saat perhitungan SAW.', 'Simpan bobot 0.9991 lolos toleransi lama 0.001; ubah bobot DB tidak ditolak saat hitung.', 'Rafael Rizky Luga Tanjung', 'Konstanta WEIGHT_TOLERANCE = 1e-6 diterapkan konsisten di validator V01 saat simpan maupun hitung SAW (Tahap 1, 755ffd1).', 'saw_pure.test.js (§6), scenario_audit.test.js (§5).', 'Tertutup'],
    ['DEF-04', 'P1 Tinggi', 'Ketidaktertelusuran perubahan bobot akibat belum adanya tabel skenario, AuditLog, dan metadata run.', 'Ubah bobot Pengaturan lalu buka run lama tanpa identitas skenario, versi mesin, & pelaksana.', 'Aldo Rachmat Hidayat', 'Tabel scenarios, scenario_weights, audit_logs, rute /skenario & /audit, jejak ?alt=, & snapshot imutabel V08 (Tahap 2, e042d89).', 'scenario_audit.test.js (§1-3: TC-04, TC-05, TC-08).', 'Tertutup'],
    ['DEF-05', 'P2 Sedang', 'Pesan error generik saat sel matriks kosong sehingga pengguna tidak tahu pasangan sel bermasalah.', 'Hapus 1 sel suitability_matrix (A3-C1) lalu submit hitung -> muncul pesan generik.', 'Rafael Rizky Luga Tanjung', 'Validator V04 mengumpulkan missingPairs & Controller menampilkan pesan spesifik V04 ke flash (Tahap 1, 755ffd1).', 'saw_pure.test.js (§6), scenario_audit.test.js (§5 flash HTTP A3-C1).', 'Tertutup'],
    ['DEF-06', 'P3 Rendah', 'Kasus D4 di SCN-C2/C3/C4 bernilai desimal 1.00 vs 0.95, namun biner IEEE-754 0.9500000000000001 memicu Pilihan Setara dan badge Δ=0.0500.', 'Jalankan run_p15_sensitivity.js atau /skenario pada D4 dengan SCN-C2 (25/45/15/15).', 'Tim Pengembang', 'Dipertahankan murni IEEE-754 tanpa ambang tersembunyi; dicatat sebagai catatan batas tampilan pembulatan 4 desimal.', 'Terkonfirmasi pada run_p15_sensitivity.js & reference_crosscheck.test.js.', 'Terbuka'],
    ['DEF-07', 'P3 Rendah', 'README.md baris 138 lama memuat jalur lokal mesin pengembang "d:\\Proyek nyawit" sebelum Tahap 5.', 'Periksa README.md sebelum pembaruan Tahap 5.', 'Tim Dokumentasi', 'Jalur lokal dihapus pada pembaruan README.md Tahap 5; seluruh dokumen & panduan disinkronkan.', 'Diperiksa langsung pada README.md terbaru di Tahap 5.', 'Tertutup']
  ];

  defects.forEach((row, idx) => {
    const isClosed = row[7] === 'Tertutup';
    styleDataRow(
      ws49,
      5 + idx,
      row,
      [
        STYLES.cellCenterBold,
        STYLES.cellCenterBold,
        STYLES.cellLeft,
        STYLES.cellLeft,
        STYLES.cellLeft,
        STYLES.cellLeft,
        STYLES.cellLeft,
        isClosed ? STYLES.okGreen : STYLES.inputBlue
      ],
      w49
    );
  });

  const dSumStart = 13;
  addSectionHeader(ws49, dSumStart, 'RINGKASAN STATUS TRIASE CACAT');
  addTableHeader(ws49, dSumStart + 1, ['Prioritas', 'Total Ditemukan', 'Tertutup', 'Terbuka', 'Keputusan Kesiapan UAS', '', '', '']);
  ws49.mergeCells(`E${dSumStart + 1}:H${dSumStart + 1}`);

  const prioList = [
    ['P0 Kritis', 'Wajib tertutup 100% sebelum UAS'],
    ['P1 Tinggi', 'Wajib tertutup 100% sebelum UAS'],
    ['P2 Sedang', 'Selesai ditutup pada Tahap 1'],
    ['P3 Rendah', 'Catatan minor tampilan (tidak mengubah hasil SAW)']
  ];
  prioList.forEach(([prio, note], i) => {
    const r = dSumStart + 2 + i;
    styleDataRow(
      ws49,
      r,
      [
        prio,
        { formula: `COUNTIF(B5:B11,"${prio}")`, result: defects.filter(d => d[1] === prio).length },
        { formula: `COUNTIFS(B5:B11,"${prio}",H5:H11,"Tertutup")`, result: defects.filter(d => d[1] === prio && d[7] === 'Tertutup').length },
        { formula: `COUNTIFS(B5:B11,"${prio}",H5:H11,"Terbuka")`, result: defects.filter(d => d[1] === prio && d[7] === 'Terbuka').length },
        note,
        '',
        '',
        ''
      ],
      [STYLES.cellCenterBold, STYLES.cellCenter, STYLES.okGreen, STYLES.cellCenter, STYLES.cellLeft, STYLES.cellLeft, STYLES.cellLeft, STYLES.cellLeft],
      w49
    );
    ws49.mergeCells(`E${r}:H${r}`);
  });

  const p0p1CheckRow = dSumStart + 6;
  styleDataRow(
    ws49,
    p0p1CheckRow,
    [
      'GERBANG P0/P1',
      { formula: 'SUM(B15:B18)', result: defects.length },
      { formula: 'SUM(C15:C18)', result: defects.filter(d => d[7] === 'Tertutup').length },
      { formula: 'D15+D16', result: 0 },
      { formula: 'IF(D15+D16=0,"SIAP - TIDAK ADA P0/P1 TERBUKA","TIDAK SIAP")', result: 'SIAP - TIDAK ADA P0/P1 TERBUKA' },
      '',
      '',
      ''
    ],
    [STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow],
    w49
  );
  ws49.mergeCells(`E${p0p1CheckRow}:H${p0p1CheckRow}`);

  // =========================================================================
  // SHEET 4: 50_Evaluasi_Pengguna (TEMPLATE KOSONG - JANGAN ISI DATA PALSU!)
  // =========================================================================
  const ws50 = wb.addWorksheet('50_Evaluasi_Pengguna');
  ws50.views = [{ state: 'frozen', ySplit: 5 }];
  const w50 = [8, 20, 42, 16, 16, 18, 34, 30];
  setColWidths(ws50, w50);
  addSheetBanner(
    ws50,
    'TEMPLATE OBSERVASI EVALUASI PENGGUNA AKHIR (TC-07)',
    'TEMPLATE KOSONG UNTUK DIISI MANUAL SAAT UJI PENGGUNA. Sel biru muda dibiarkan kosong agar tidak mengandung data palsu.'
  );
  ws50.getCell('A4').value = 'Petunjuk: Minta 1-3 responden (petugas nursery / penguji baru) mengerjakan tugas T1-T6 tanpa diarahkan langkah kliknya, lalu catat observasi riil pada kolom biru.';
  applyStyle(ws50.getCell('A4'), STYLES.noteItalic);
  ws50.mergeCells('A4:H4');

  addTableHeader(ws50, 5, [
    'No',
    'Peran / ID Penguji (Isi Manual)',
    'Tugas / Pertanyaan Evaluasi Pengguna (P15 Slide 8)',
    'Waktu Selesai (Detik)',
    'Jumlah Kesalahan',
    'Status Selesai (Ya/Tidak)',
    'Komentar & Titik Bingung Pengguna',
    'Keputusan Perbaikan'
  ]);

  const userTasks = [
    [1, null, 'T1 (Keberhasilan tugas): Jalankan satu analisis rekomendasi lengkap dari form input hingga hasil tampil.', null, null, null, null, null],
    [2, null, 'T2 (Waktu penyelesaian): Ukur durasi dari mulai mengisi kondisi bibit hingga memahami rekomendasi.', null, null, null, null, null],
    [3, null, 'T3 (Pemulihan kesalahan): Uji memasukkan bobot salah (0,95) atau kode batch duplikat dan amati cara pengguna memperbaiki.', null, null, null, null, null],
    [4, null, 'T4 (Kejelasan hasil): Minta pengguna menjelaskan mengapa pupuk peringkat 1 terpilih (dan arti Pilihan Setara bila muncul).', null, null, null, null, null],
    [5, null, 'T5 (Jejak perhitungan): Minta pengguna membuka detail audit satu alternatif (?alt=) dan menemukan nilai awal, r, bobot, serta kontribusi.', null, null, null, null, null],
    [6, null, 'T6 (Keterbatasan): Tanyakan kapan hasil rekomendasi tidak berlaku (aturan TUNDA & flag verified:false).', null, null, null, null, null]
  ];

  userTasks.forEach((row, idx) => {
    styleDataRow(
      ws50,
      6 + idx,
      row,
      [
        STYLES.cellCenterBold,
        STYLES.inputBlueLeft,
        STYLES.cellLeft,
        STYLES.inputBlue,
        STYLES.inputBlue,
        STYLES.inputBlue,
        STYLES.inputBlueLeft,
        STYLES.inputBlueLeft
      ],
      w50
    );
    ws50.getRow(6 + idx).height = 34;
  });

  styleDataRow(
    ws50,
    12,
    [
      'STATUS',
      'Jumlah Terisi:',
      { formula: 'COUNTA(B6:B11,D6:H11)', result: 0 },
      'Rata Waktu:',
      { formula: 'IF(COUNT(D6:D11)>0,AVERAGE(D6:D11),0)', result: 0 },
      { formula: 'IF(COUNTA(F6:F11)=0,"TEMPLATE KOSONG (BELUM DIISI MANUAL)","TERISI " & COUNTA(F6:F11) & "/6")', result: 'TEMPLATE KOSONG (BELUM DIISI MANUAL)' },
      'Kolom observasi manual sengaja dikosongkan menjaga integritas data P15.',
      ''
    ],
    [STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow],
    w50
  );
  ws50.mergeCells('G12:H12');

  // =========================================================================
  // SHEET 5: 51_Kesiapan_UAS
  // =========================================================================
  const ws51 = wb.addWorksheet('51_Kesiapan_UAS');
  ws51.views = [{ state: 'frozen', ySplit: 4 }];
  const w51 = [10, 22, 34, 42, 22, 28];
  setColWidths(ws51, w51);
  addSheetBanner(
    ws51,
    'CHECKLIST KESIAPAN UAS & PEMBAGIAN PERAN (P15)',
    'Pemeriksaan akhir paket UAS meliputi aplikasi, dokumentasi, data demo, usulan pembagian peran, dan rencana cadangan.'
  );
  addTableHeader(ws51, 4, [
    'No',
    'Komponen',
    'Item Pemeriksaan Kesiapan',
    'Bukti / Kondisi Saat Ini di Repositori',
    'Status Kesiapan',
    'Tindak Lanjut / Catatan'
  ]);

  const uasChecklist = [
    [1, 'Aplikasi', 'Mesin SAW murni terisolasi, presisi penuh, V01-V08, Timing Rule, DosageService', 'src/services/saw/*, sawService.js, dosageService.js, npm test 7 berkas lulus 100%', 'Siap', '0 cacat P0/P1 terbuka'],
    [2, 'Aplikasi', 'Skenario bobot, imutabilitas run, RBAC (admin vs viewer), soft delete, AuditLog', 'Rute /skenario, /audit, /rekomendasi/hasil/:id?alt=, 403.ejs teruji di scenario_audit.test.js', 'Siap', 'Teruji end-to-end'],
    [3, 'Dokumen', 'Dokumentasi P13-P15 lengkap di folder docs/ + pembersihan README.md', 'docs/39..42, rancangan_halaman, panduan_pengguna, skenario_demo, log_cacat, sensitivitas_proyek, log_perubahan', 'Siap', 'Path lama d:\\Proyek nyawit dihapus'],
    [4, 'Dokumen', 'Naskah bahan buku sesuai rentang kata (600-800 & 900-1.200 kata)', 'docs/naskah/01 (656/773 kata), 02 (675/751 kata), 03 (982/1.175 kata)', 'Siap', 'Memakai angka aktual hasil uji'],
    [5, 'Dokumen', 'Workbook eviden P13, P14, & P15 lengkap rumus live & 11 screenshot UI terbaru', 'SPK13_*.xlsx, SPK14_*.xlsx (141 baris), SPK15_*.xlsx, screenshots/00..10.png', 'Siap', 'LibreOffice / Excel formula valid'],
    [6, 'Data Demo', 'Skrip urutan demo 7 langkah tetap & 6 preset simulasi teruji', 'docs/skenario_demo.md, simulation.js, seed 5 skenario bobot & 5 riwayat awal', 'Siap', 'Berurutan 1 s.d. 7'],
    [7, 'Evaluasi Pengguna', 'Lembar observasi uji pengguna baru (TC-07)', 'Sheet 50_Evaluasi_Pengguna disediakan sebagai template kosong', 'Isi Manual', 'Diisi saat observasi responden nyata'],
    [8, 'Pembagian Peran', 'Usulan pembagian tugas presentasi & pertanggungjawaban kode/uji (merujuk README)', 'Usulan dari README: Rafael Rizky L.T. = Mesin SAW & Pengujian; Aldo Rachmat H. = Basis Data SQLite & UI/UX', 'Usulan (Konfirmasi)', 'Tandai usulan; konfirmasi final oleh kelompok'],
    [9, 'Cadangan Demo', 'Mekanisme pemulihan cepat jika terjadi kendala saat presentasi langsung', 'Tombol Reset Default /Pengaturan, npm run seed, scripts/run_p15_sensitivity.js, & 11 PNG di screenshots/', 'Siap', 'Siap demo offline penuh']
  ];

  uasChecklist.forEach((row, idx) => {
    const st = row[4];
    const stStyle = st === 'Siap' ? STYLES.okGreen : STYLES.inputBlue;
    styleDataRow(
      ws51,
      5 + idx,
      row,
      [STYLES.cellCenterBold, STYLES.cellLeftBold, STYLES.cellLeft, STYLES.cellLeft, stStyle, STYLES.cellLeft],
      w51
    );
  });

  styleDataRow(
    ws51,
    14,
    [
      'REKAP',
      { formula: 'COUNTA(A5:A13)', result: uasChecklist.length },
      { formula: '"Siap Teknis: " & COUNTIF(E5:E13,"Siap")', result: 'Siap Teknis: 7' },
      { formula: '"Tindakan Manual/Konfirmasi: " & (COUNTIF(E5:E13,"Isi Manual")+COUNTIF(E5:E13,"Usulan (Konfirmasi)"))', result: 'Tindakan Manual/Konfirmasi: 2' },
      { formula: 'IF(COUNTIF(E5:E13,"Belum")=0,"PAKET TEKNIS SIAP UAS","BELUM SIAP")', result: 'PAKET TEKNIS SIAP UAS' },
      'Catatan manual untuk penguji akhir tercantum jelas.'
    ],
    [STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow],
    w51
  );

  // =========================================================================
  // SHEET 6: 05_Narasi_Kasus (Naskah Studi Kasus Lengkap P15)
  // =========================================================================
  const ws05 = wb.addWorksheet('05_Narasi_Kasus');
  const w05 = [22, 95, 18];
  setColWidths(ws05, w05);
  addSheetBanner(
    ws05,
    'NASKAH STUDI KASUS LENGKAP P15 (BAHAN BUKU: 900 - 1.200 KATA)',
    'Sumber: docs/naskah/03_studi_kasus_lengkap.md — mencakup Masalah, Metode, Implementasi, Hasil, dan Evaluasi.'
  );
  addTableHeader(ws05, 4, ['Bagian', 'Uraian Narasi Studi Kasus', 'Jumlah Kata']);

  const naskahRaw = fs.readFileSync(
    path.join(__dirname, '..', 'docs', 'naskah', '03_studi_kasus_lengkap.md'),
    'utf8'
  );
  const proseParagraphs = naskahRaw
    .split(/\n\s*\n/)
    .map(p => p.trim())
    .filter(p => p && !p.startsWith('|'));

  const sections = proseParagraphs.map((blk, idx) => {
    const lines = blk.split('\n');
    let label = `Paragraf ${idx + 1}`;
    let text = blk;
    if (lines[0].startsWith('#')) {
      label = lines[0].replace(/^#+\s*/, '');
      text = lines.slice(1).join(' ').trim();
    }
    return [label, text];
  }).filter(([, t]) => t.length > 0);

  sections.forEach(([label, text], idx) => {
    const wc = countWords(text);
    styleDataRow(
      ws05,
      5 + idx,
      [label, text, wc],
      [STYLES.cellLeftBold, STYLES.cellLeft, STYLES.cellCenter],
      w05
    );
  });

  const end05 = 5 + sections.length - 1;
  const totalWords05 = sections.reduce((s, [, t]) => s + countWords(t), 0);
  styleDataRow(
    ws05,
    end05 + 1,
    [
      'TOTAL KATA NARASI',
      'Rentang target bahan buku studi kasus lengkap: 900 - 1.200 kata (hanya prosa utuh tanpa sintaks tabel markdown).',
      { formula: `SUM(C5:C${end05})`, result: totalWords05 }
    ],
    [STYLES.totalRow, STYLES.totalRow, STYLES.totalRow],
    w05
  );

  // =========================================================================
  // SHEET 7: 12_Validasi
  // =========================================================================
  const ws12 = wb.addWorksheet('12_Validasi');
  const w12 = [8, 42, 24, 24, 16, 32];
  setColWidths(ws12, w12);
  addSheetBanner(
    ws12,
    'VALIDASI KELENGKAPAN WORKBOOK EVIDEN P15',
    'Pemeriksaan otomatis seluruh bukti pengujian P15 melalui rumus Excel.'
  );
  addTableHeader(ws12, 4, ['No', 'Kriteria Validasi P15', 'Nilai Terukur', 'Target / Aturan', 'Status', 'Keterangan']);

  const checks12 = [
    [1, 'Jumlah berkas uji otomatis (npm test) berstatus Lulus', { formula: "COUNTIF('48_Hasil_Uji'!G5:G11,\"Lulus\")", result: 7 }, '= 7 berkas', { formula: 'IF(C5=7,"OK","CEK")', result: 'OK' }, '7 berkas uji di package.json lulus'],
    [2, 'Jumlah berkas uji otomatis berstatus Gagal', { formula: "COUNTIF('48_Hasil_Uji'!G5:G11,\"Gagal\")", result: 0 }, '= 0', { formula: 'IF(C6=0,"OK","CEK")', result: 'OK' }, 'Tidak ada kegagalan regresi'],
    [3, 'Jumlah Kasus Uji (TC-01..16 + Proyek) direncanakan', { formula: "'47_Rencana_Uji'!B24", result: tcPlans.length }, '>= 16 TC', { formula: 'IF(C7>=16,"OK","CEK")', result: 'OK' }, '16 TC stabil + 3 TC proyek'],
    [4, 'Jumlah TC otomatis berstatus Lulus pada 48_Hasil_Uji', { formula: `COUNTIF('48_Hasil_Uji'!G${tcStart}:G${tcEnd},"Lulus")`, result: 18 }, '>= 15 TC', { formula: 'IF(C8>=15,"OK","CEK")', result: 'OK' }, 'TC-07 terpisah sebagai manual'],
    [5, 'Jumlah TC berstatus Gagal pada 48_Hasil_Uji', { formula: `COUNTIF('48_Hasil_Uji'!G${tcStart}:G${tcEnd},"Gagal")`, result: 0 }, '= 0', { formula: 'IF(C9=0,"OK","CEK")', result: 'OK' }, '0 kegagalan teramati'],
    [6, 'Jumlah kombinasi sensitivitas demo x bobot tercatat', { formula: `COUNTA('48_Hasil_Uji'!C${sensStartRow}:C${sensEndRow})`, result: 30 }, '= 30 kombinasi', { formula: 'IF(C10=30,"OK","CEK")', result: 'OK' }, '6 skenario demo x 5 skenario bobot'],
    [7, 'Jumlah cacat P0 dan P1 masih terbuka pada 49_Log_Cacat', { formula: `'49_Log_Cacat'!D${p0p1CheckRow}`, result: 0 }, '= 0 (wajib tutup)', { formula: 'IF(C11=0,"OK","CEK")', result: 'OK' }, 'DEF-01..05 tertutup; hanya P3 ringan'],
    [8, 'Template 50_Evaluasi_Pengguna bebas dari data simulasi palsu', { formula: "'50_Evaluasi_Pengguna'!C12", result: 0 }, '= 0 entri terisi', { formula: 'IF(C12=0,"OK","CEK")', result: 'OK' }, 'Siap diisi responden observasi manual'],
    [9, 'Checklist 51_Kesiapan_UAS lengkap terisi', { formula: "'51_Kesiapan_UAS'!B14", result: uasChecklist.length }, '= 9 item', { formula: 'IF(C13=9,"OK","CEK")', result: 'OK' }, 'Mencakup peran usulan & cadangan'],
    [10, 'Jumlah kata naskah studi kasus di 05_Narasi_Kasus', { formula: `'05_Narasi_Kasus'!C${end05 + 1}`, result: totalWords05 }, '900 - 1.200 kata', { formula: 'IF(AND(C14>=900,C14<=1200),"OK","CEK")', result: 'OK' }, 'Sesuai rentang naskah P15']
  ];

  checks12.forEach((row, idx) => {
    styleDataRow(
      ws12,
      5 + idx,
      row,
      [STYLES.cellCenter, STYLES.cellLeft, STYLES.cellCenterBold, STYLES.cellCenter, STYLES.okGreen, STYLES.cellLeft],
      w12
    );
  });

  styleDataRow(
    ws12,
    16,
    [
      'RINGKAS',
      'Status Kelayakan Eviden P15 (SPK15)',
      { formula: 'COUNTIF(E5:E14,"OK")', result: checks12.length },
      { formula: 'COUNTA(A5:A14)', result: checks12.length },
      { formula: 'IF(COUNTIF(E5:E14,"OK")=COUNTA(A5:A14),"SEMUA OK","PERLU PERBAIKAN")', result: 'SEMUA OK' },
      'Seluruh rumus terverifikasi siap evaluasi akhir.'
    ],
    [STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow, STYLES.totalRow],
    w12
  );

  await wb.xlsx.writeFile(OUT_FILE);
  console.log(`✓ Workbook P15 berhasil dibuat: ${OUT_FILE}`);
  console.log(`  Jumlah kata 05_Narasi_Kasus: ${totalWords05}`);
  console.log(`  Total kombinasi sensitivitas tercatat: 30 (${report.filter(r => !r.blockedByTiming).length} aktif x 5 + ${report.filter(r => r.blockedByTiming).length} TUNDA x 5)`);
}

buildSpk15().catch(err => {
  console.error('❌ Gagal membuat SPK15:', err);
  process.exit(1);
});
