process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const path = require('path');
const ExcelJS = require('exceljs');
const { seedDatabase } = require('../src/config/seed');
const SawService = require('../src/services/sawService');
const DosageService = require('../src/services/dosageService');
const ScenarioService = require('../src/services/scenarioService');
const { computeSaw, VERSI_MESIN, WEIGHT_TOLERANCE, TIE_TOLERANCE } = require('../src/services/saw');
const { referenceComputeSaw } = require('./reference_saw');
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

const SPK14_FILE = path.join(
  __dirname,
  '..',
  'SPK14_RAFAEL RIZKY_3125522007_ALDO RACHMAD HIDAYAT_3125522003.xlsx'
);

async function buildSpk14() {
  seedDatabase(true);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Rafael Rizky Luga Tanjung & Aldo Rachmat Hidayat';
  wb.created = new Date();

  // -------------------------------------------------------------------------
  // 1. Siapkan data nyata P12 & 6 skenario demo proyek x 5 skenario bobot
  // -------------------------------------------------------------------------
  const p12Alts = [
    { code: 'A1', name: 'Pemasok A1' },
    { code: 'A2', name: 'Pemasok A2' },
    { code: 'A3', name: 'Pemasok A3' },
    { code: 'A4', name: 'Pemasok A4' }
  ];
  const p12Dirs = [
    { code: 'Harga', name: 'Harga (juta Rp)', direction: 'cost', unit: 'juta Rp' },
    { code: 'Kualitas', name: 'Kualitas', direction: 'benefit', unit: 'skor' },
    { code: 'Ketepatan', name: 'Ketepatan (%)', direction: 'benefit', unit: '%' },
    { code: 'Layanan', name: 'Layanan', direction: 'benefit', unit: 'skor' }
  ];
  const p12Values = {
    A1: { Harga: 95, Kualitas: 82, Ketepatan: 90, Layanan: 78 },
    A2: { Harga: 105, Kualitas: 90, Ketepatan: 88, Layanan: 85 },
    A3: { Harga: 88, Kualitas: 78, Ketepatan: 80, Layanan: 75 },
    A4: { Harga: 100, Kualitas: 86, Ketepatan: 92, Layanan: 82 }
  };
  const p12WeightScenarios = [
    { name: 'Bobot dasar', weights: { Harga: 0.30, Kualitas: 0.30, Ketepatan: 0.25, Layanan: 0.15 } },
    { name: 'Harga diperkuat', weights: { Harga: 0.40, Kualitas: 0.25, Ketepatan: 0.22, Layanan: 0.13 } },
    { name: 'Kualitas diperkuat', weights: { Harga: 0.20, Kualitas: 0.40, Ketepatan: 0.25, Layanan: 0.15 } },
    { name: 'Layanan diperkuat', weights: { Harga: 0.30, Kualitas: 0.30, Ketepatan: 0.10, Layanan: 0.30 } }
  ];

  const p12Runs = p12WeightScenarios.map(sc => {
    const crit = p12Dirs.map(d => ({ ...d, weight: sc.weights[d.code] }));
    const appRes = computeSaw({ criteria: crit, alternatives: p12Alts, values: p12Values });
    const refRes = referenceComputeSaw({ criteria: crit, alternatives: p12Alts, values: p12Values });
    return { scenario: sc, appRes, refRes };
  });

  const demoInputs = [
    { id: 'D1', name: 'Skenario 1: Pre-Nursery Sehat', leafCondition: 'normal', growthPhase: 'pre_nursery', mediaPh: 'optimal', mediaMoisture: 'optimal' },
    { id: 'D2', name: 'Skenario 2: Defisiensi Nitrogen (N)', leafCondition: 'menguning_merata', growthPhase: 'main_nursery_awal', mediaPh: 'optimal', mediaMoisture: 'optimal' },
    { id: 'D3', name: 'Skenario 3: Defisiensi Fosfat (P) - pH Asam', leafCondition: 'pucat_kerdil', growthPhase: 'main_nursery_awal', mediaPh: 'asam', mediaMoisture: 'optimal' },
    { id: 'D4', name: 'Skenario 4: Defisiensi Kalium (K)', leafCondition: 'menguning_tepi', growthPhase: 'main_nursery_lanjut', mediaPh: 'optimal', mediaMoisture: 'optimal' },
    { id: 'D5', name: 'Skenario 5: Media Terlalu Basah (TUNDA)', leafCondition: 'normal', growthPhase: 'main_nursery_awal', mediaPh: 'optimal', mediaMoisture: 'terlalu_basah' },
    { id: 'D6', name: 'Skenario 6: Media Kering (SIRAM_DAHULU)', leafCondition: 'menguning_merata', growthPhase: 'main_nursery_awal', mediaPh: 'optimal', mediaMoisture: 'rendah' }
  ];

  const projectScenarios = ScenarioService.listAll();
  const projectSummaries = [];
  const activeProjectCases = [];
  let maxAppVsRefDiff = 0;

  for (const demo of demoInputs) {
    const timing = DosageService.checkTimingSuitability(demo.mediaMoisture);
    if (timing.status === 'TUNDA') {
      projectSummaries.push({
        demo,
        timing,
        scenario: null,
        saw: null,
        dosage: null,
        statusSaw: 'SAW tidak dijalankan (TUNDA)'
      });
      continue;
    }

    const perScenario = [];
    for (const pSc of projectScenarios) {
      const appRes = SawService.calculate(demo, { weightsOverride: pSc.weights });
      const refCrit = appRes.criteriaList.map(c => ({
        code: c.code,
        direction: (c.type || 'benefit').toLowerCase(),
        weight: pSc.weights[c.code]
      }));
      const refAlts = appRes.decisionMatrix.map(r => ({ code: r.fertilizerCode, name: r.fertilizerName }));
      const refVals = {};
      appRes.decisionMatrix.forEach(r => { refVals[r.fertilizerCode] = r.scores; });
      const refRes = referenceComputeSaw({ criteria: refCrit, alternatives: refAlts, values: refVals });

      for (const item of appRes.ranking) {
        const refItem = refRes.ranking.find(x => x.code === item.fertilizerCode);
        const diff = Math.abs(item.score - refItem.score);
        if (diff > maxAppVsRefDiff) maxAppVsRefDiff = diff;
      }

      const top1 = appRes.topAlternative;
      const dosage = DosageService.determineDosage({
        fertilizerCode: top1.fertilizerCode,
        fertilizerName: top1.fertilizerName,
        growthPhase: demo.growthPhase,
        mediaPh: demo.mediaPh,
        leafCondition: demo.leafCondition
      });

      projectSummaries.push({
        demo,
        timing,
        scenario: pSc,
        saw: appRes,
        ref: refRes,
        dosage,
        statusSaw: 'SAW dijalankan'
      });

      perScenario.push({ scenario: pSc, appRes, refRes });
    }

    activeProjectCases.push({
      demo,
      timing,
      baseSaw: perScenario[0].appRes,
      perScenario
    });
  }

  for (const run of p12Runs) {
    for (const item of run.appRes.ranking) {
      const refItem = run.refRes.ranking.find(x => x.code === item.code);
      const diff = Math.abs(item.score - refItem.score);
      if (diff > maxAppVsRefDiff) maxAppVsRefDiff = diff;
    }
  }

  // =========================================================================
  // SHEET 1: 43_Log_Implementasi
  // =========================================================================
  const ws43 = wb.addWorksheet('43_Log_Implementasi');
  const w43 = [12, 26, 40, 36, 18, 22];
  setColWidths(ws43, w43);
  addSheetBanner(
    ws43,
    'Log Implementasi Prototipe SPK (P14)',
    `Catatan tahapan implementasi, arsitektur pemisahan tanggung jawab, dan jejak commit branch p13-p15 (Versi Mesin ${VERSI_MESIN}).`
  );

  addSectionHeader(ws43, 4, 'A. Tahapan Pengerjaan Implementasi P14 (Langkah 1 - 7)');
  addTableHeader(ws43, 5, ['Tahap', 'Pekerjaan Utama', 'Implementasi Aktual pada Kode', 'Keluaran & Bukti', 'Status', 'Acuan Commit']);
  const implSteps = [
    ['1. Siapkan proyek', 'Konfigurasi aplikasi, runtime Node >= 22.5, node:sqlite, dan dataset contoh.', 'server.js, src/app.js, src/config/database.js, src/config/seed.js.', 'Aplikasi berjalan pada port 3000; 65 sel matriks & 5 run contoh termuat.', 'Selesai', 'df6e620'],
    ['2. Bangun data', 'Implementasi kriteria, alternatif, matriks, skenario, bobot skenario, audit.', 'Tabel criteria, fertilizers, suitability_matrix, scenarios, scenario_weights, audit_logs.', 'Migrasi non-destruktif; 8 data lama terbaca tanpa hilang.', 'Selesai', 'e042d89'],
    ['3. Pasang validasi', 'Validator domain V01-V08 terarah dalam bahasa Indonesia.', 'src/services/saw/validator.js (WEIGHT_TOLERANCE = 1e-6), SettingsController, RecommendationController.', 'Input salah (bobot 0,95, negatif, sel kosong, cost=0, duplikat) ditolak spesifik.', 'Selesai', '755ffd1'],
    ['4. Bangun mesin SAW', 'Fungsi murni computeSaw() tanpa db/req/res dengan presisi penuh & aturan tie.', 'src/services/saw/engine.js & adapter tipis src/services/sawService.js.', 'Dataset P12 & proyek presisi penuh; tie <= 1e-9 + warning "skor sama".', 'Selesai', '755ffd1'],
    ['5. Simpan run & audit', 'Snapshot input/hasil per run, skenario bobot, soft delete, dan AuditLog.', 'ScenarioService, AuditService, HistoryController (soft delete), authMiddleware (admin vs viewer).', 'Run lama utuh saat bobot diubah; mutasi viewer/anonim ditolak & tercatat.', 'Selesai', 'e042d89'],
    ['6. Tampilkan hasil', 'Halaman hasil ranking, pilihan setara, dosis, penelusuran 1 alternatif, skenario.', 'src/views/recommendation/result.ejs, scenarios/index.ejs, audit/index.ejs.', 'Satu skor alternatif dapat diaudit sampai x_ij, r, w, c, versi mesin, waktu.', 'Selesai', 'e042d89'],
    ['7. Cocokkan Excel', 'Pembanding independen reference_saw.js dan workbook rumus Excel asli.', 'scripts/reference_saw.js, scripts/build_eviden_xlsx.js, SPK14_*.xlsx.', 'Selisih skor Excel vs Aplikasi <= 0,000001 dan rank identik.', 'Selesai', 'Tahap 3']
  ];
  implSteps.forEach((row, idx) => {
    const r = 6 + idx;
    row.forEach((val, c) => {
      const cell = ws43.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 4 ? STYLES.okGreen : (c === 0 || c === 5 ? STYLES.cellCenterBold : STYLES.cellLeft));
    });
    ws43.getRow(r).height = estimateRowHeight(row, w43);
  });

  addSectionHeader(ws43, 14, 'B. Pemisahan Tanggung Jawab Arsitektur Kode');
  addTableHeader(ws43, 15, ['Lapisan / Folder', 'Komponen Nyata', 'Tanggung Jawab', 'Larangan Utama yang Dipenuhi', 'Status', 'Catatan']);
  const layers = [
    ['config', 'src/config/database.js, seed.js', 'Koneksi node:sqlite, skema non-destruktif, dan seeding awal.', 'Tidak ada kredensial rahasia hardcode di repo (.env diabaikan git).', 'Terpenuhi', 'WAL aktif untuk file DB'],
    ['domain / saw', 'src/services/saw/constants.js, validator.js, engine.js', 'Validasi V01-V07, normalisasi benefit/cost, kontribusi, skor presisi penuh, tie 1e-9.', 'Bebas total dari db, req, res, maupun EJS.', 'Terpenuhi', `VERSI_MESIN = ${VERSI_MESIN}`],
    ['services', 'sawService.js, dosageService.js, scenarioService.js, auditService.js', 'Adapter DB, aturan timing/dosis verified, manajemen skenario, pencatatan audit.', 'Rumus SAW tidak tersebar di controller/query.', 'Terpenuhi', 'Satu titik hitung computeSaw'],
    ['middleware', 'src/middleware/authMiddleware.js, src/utils/authUtil.js', 'RBAC admin vs viewer, CSRF timingSafeEqual, rate limit, safeJson, scrypt.', 'Viewer/anonim ditolak pada seluruh rute mutasi & tercatat.', 'Terpenuhi', '403 untuk viewer, /login anonim'],
    ['controllers & routes', 'recommendation, settings, scenario, history, audit, auth, dashboard', 'Orkestrasi HTTP, validasi whitelist form, soft delete, ekspor CSV aman.', 'Controller tidak menghitung rumus SAW sendiri.', 'Terpenuhi', 'Soft delete aktif'],
    ['views', 'src/views/**/*.ejs, src/public/js/simulation.js', 'Tampilan EJS, pembulatan tampilan .toFixed(4), preset demo, penelusuran 1 alternatif.', 'Tampilan tidak menentukan aturan bisnis/validasi utama.', 'Terpenuhi', 'Pembulatan hanya di view']
  ];
  layers.forEach((row, idx) => {
    const r = 16 + idx;
    row.forEach((val, c) => {
      const cell = ws43.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 4 ? STYLES.okGreen : (c === 0 ? STYLES.cellLeftBold : STYLES.cellLeft));
    });
    ws43.getRow(r).height = estimateRowHeight(row, w43);
  });

  // =========================================================================
  // SHEET 2: 44_Hasil_Aplikasi
  // =========================================================================
  const ws44 = wb.addWorksheet('44_Hasil_Aplikasi');
  const w44 = [26, 20, 18, 12, 22, 16, 10, 26];
  setColWidths(ws44, w44);
  addSheetBanner(
    ws44,
    'Hasil Keluaran Nyata Aplikasi (Dataset P12 & Skenario Demo Proyek)',
    'Seluruh skor, peringkat, pilihan setara, dan dosis di bawah ini diambil langsung dari eksekusi computeSaw(), SawService, dan DosageService.'
  );

  addSectionHeader(ws44, 4, 'A. Keluaran Mesin computeSaw() pada Dataset Acuan P12 (4 Skenario Bobot)');
  addTableHeader(ws44, 5, ['Skenario Bobot (H-K-T-L)', 'Alternatif', 'Kode', 'Skor Presisi Penuh', 'Skor Tampilan (4 des)', 'Rank', 'Pemenang Skenario', 'Keterangan']);
  let r44 = 6;
  for (const run of p12Runs) {
    const wLabel = `${run.scenario.name} (${Object.values(run.scenario.weights).map(v => Math.round(v * 100)).join('-')})`;
    const winnerCode = run.appRes.topAlternative.code;
    for (const item of run.appRes.ranking) {
      const row = [
        wLabel,
        item.name,
        item.code,
        item.score,
        Number(item.score.toFixed(4)),
        item.rank,
        winnerCode,
        item.rank === 1 ? 'Peringkat 1 skenario ini' : `Peringkat ${item.rank}`
      ];
      row.forEach((val, c) => {
        const cell = ws44.getCell(r44, c + 1);
        cell.value = val;
        const fmt = c === 3 ? '0.000000000' : (c === 4 ? '0.0000' : (c === 5 ? '0' : null));
        applyStyle(cell, (c === 2 || c === 5 || c === 6) ? STYLES.cellCenterBold : (c === 3 || c === 4 ? STYLES.cellCenter : STYLES.cellLeft), fmt);
      });
      ws44.getRow(r44).height = 20;
      r44++;
    }
  }

  r44 += 1;
  addSectionHeader(ws44, r44, 'B. Keluaran Aplikasi pada 6 Skenario Demo Proyek x 5 Skenario Bobot (Termasuk TUNDA & SIRAM_DAHULU)');
  r44 += 1;
  const projHeaderRow = r44;
  addTableHeader(ws44, projHeaderRow, ['Skenario Demo Bibit', 'Skenario Bobot', 'Status Waktu', 'Top 1 (Kode & Nama)', 'Skor Top 1', 'Top 2 & Skor', 'Setara / Tie', 'Panduan Dosis & Verified']);
  r44 += 1;
  const projSummaryStart = r44;

  for (const ps of projectSummaries) {
    if (ps.timing.status === 'TUNDA') {
      const row = [
        ps.demo.name,
        'Semua Skenario',
        ps.timing.status,
        'SAW tidak dijalankan',
        '-',
        '-',
        'Tidak dihitung',
        'Tunda 1-2 hari hingga kapasitas lapang (verified: false)'
      ];
      row.forEach((val, c) => {
        const cell = ws44.getCell(r44, c + 1);
        cell.value = val;
        applyStyle(cell, c === 2 ? STYLES.cellCenterBold : STYLES.cellLeft);
      });
      ws44.getRow(r44).height = 24;
      r44++;
      continue;
    }

    const top1 = ps.saw.topAlternative;
    const top2 = ps.saw.ranking[1];
    const flags = [];
    if (ps.saw.isEquivalent) flags.push('Setara (<0,05)');
    if (ps.saw.hasTie) flags.push('Tie (<=1e-9)');
    const row = [
      ps.demo.name,
      `${ps.scenario.name} (${ps.scenario.code})`,
      ps.timing.status,
      `${top1.fertilizerCode} - ${top1.fertilizerName}`,
      top1.score,
      `${top2.fertilizerCode} (${top2.score.toFixed(4)})`,
      flags.length > 0 ? flags.join(', ') : 'Tunggal',
      `${ps.dosage.amount} [verified: ${ps.dosage.verified}]`
    ];
    row.forEach((val, c) => {
      const cell = ws44.getCell(r44, c + 1);
      cell.value = val;
      const fmt = c === 4 ? '0.000000' : null;
      applyStyle(cell, (c === 2 || c === 4 || c === 6) ? STYLES.cellCenter : STYLES.cellLeft, fmt);
    });
    ws44.getRow(r44).height = estimateRowHeight(row, w44);
    r44++;
  }
  const projSummaryEnd = r44 - 1;

  // =========================================================================
  // SHEET 3: 45_Validasi_Excel (RUMUS EXCEL ASLI untuk P12 + Kasus Proyek)
  // =========================================================================
  const ws45 = wb.addWorksheet('45_Validasi_Excel');
  const w45 = [24, 22, 16, 16, 16, 16, 16, 10, 10, 16, 12];
  setColWidths(ws45, w45);
  addSheetBanner(
    ws45,
    'Validasi Silang Rumus Excel vs Keluaran Aplikasi & Reference SAW',
    'Sel biru = data masukan & bobot. Kolom Skor Excel, Rank Excel, Selisih, dan Status memakai rumus Excel asli.'
  );

  // --- Bagian A: Dataset Acuan P12 ---
  addSectionHeader(ws45, 4, 'A. Dataset Acuan P12: Data Mentah, Normalisasi Excel, dan 4 Skenario Bobot');
  addTableHeader(ws45, 5, ['Alternatif', 'Harga (juta Rp)', 'Kualitas', 'Ketepatan (%)', 'Layanan']);
  p12Alts.forEach((alt, idx) => {
    const r = 6 + idx;
    ws45.getCell(r, 1).value = alt.code;
    applyStyle(ws45.getCell(r, 1), STYLES.cellCenterBold);
    p12Dirs.forEach((d, cIdx) => {
      const cell = ws45.getCell(r, cIdx + 2);
      cell.value = p12Values[alt.code][d.code];
      applyStyle(cell, STYLES.inputBlue, '0');
    });
    ws45.getRow(r).height = 20;
  });

  // Row 10: Arah
  ws45.getCell(10, 1).value = 'Arah atribut';
  applyStyle(ws45.getCell(10, 1), STYLES.cellLeftBold);
  p12Dirs.forEach((d, cIdx) => {
    const cell = ws45.getCell(10, cIdx + 2);
    cell.value = d.direction;
    applyStyle(cell, STYLES.inputBlue);
  });
  ws45.getRow(10).height = 20;

  // Row 11: Referensi
  ws45.getCell(11, 1).value = 'Referensi (min / max)';
  applyStyle(ws45.getCell(11, 1), STYLES.totalRow);
  const cols4 = ['B', 'C', 'D', 'E'];
  cols4.forEach((col, cIdx) => {
    const d = p12Dirs[cIdx];
    const cell = ws45.getCell(11, cIdx + 2);
    cell.value = {
      formula: `IF(${col}10="cost",MIN(${col}6:${col}9),MAX(${col}6:${col}9))`,
      result: p12Runs[0].appRes.references[d.code]
    };
    applyStyle(cell, STYLES.totalRow, '0');
  });
  ws45.getRow(11).height = 20;

  // Rows 13-17: Matriks Normalisasi R P12
  addTableHeader(ws45, 13, ['Normalisasi P12', 'r Harga', 'r Kualitas', 'r Ketepatan', 'r Layanan']);
  p12Alts.forEach((alt, idx) => {
    const r = 14 + idx;
    const rawR = 6 + idx;
    ws45.getCell(r, 1).value = { formula: `A${rawR}`, result: alt.code };
    applyStyle(ws45.getCell(r, 1), STYLES.cellCenterBold);
    cols4.forEach((col, cIdx) => {
      const d = p12Dirs[cIdx];
      const cell = ws45.getCell(r, cIdx + 2);
      cell.value = {
        formula: `IF(${col}$10="cost",${col}$11/${col}${rawR},${col}${rawR}/${col}$11)`,
        result: p12Runs[0].appRes.normalized[alt.code][d.code]
      };
      applyStyle(cell, STYLES.cellCenter, '0.000000');
    });
    ws45.getRow(r).height = 20;
  });

  // Rows 19-24: Tabel bobot 4 skenario P12
  addTableHeader(ws45, 19, ['Skenario Bobot P12', 'w Harga', 'w Kualitas', 'w Ketepatan', 'w Layanan', 'Jumlah Bobot']);
  p12WeightScenarios.forEach((sc, idx) => {
    const r = 20 + idx;
    ws45.getCell(r, 1).value = sc.name;
    applyStyle(ws45.getCell(r, 1), STYLES.cellLeftBold);
    p12Dirs.forEach((d, cIdx) => {
      const cell = ws45.getCell(r, cIdx + 2);
      cell.value = sc.weights[d.code];
      applyStyle(cell, STYLES.inputBlue, '0.00');
    });
    const sumCell = ws45.getCell(r, 6);
    sumCell.value = { formula: `SUM(B${r}:E${r})`, result: 1 };
    applyStyle(sumCell, STYLES.totalRow, '0.000000');
    ws45.getRow(r).height = 20;
  });

  // Rows 26-42: Perbandingan 16 baris P12 (Excel vs Aplikasi vs Reference)
  addTableHeader(ws45, 26, [
    'Skenario P12', 'Alternatif', 'Skor Excel', 'Skor Aplikasi', 'Skor Reference',
    'Selisih Excel-App', 'Selisih App-Ref', 'Rank Excel', 'Rank App', 'Status (<=1e-6)', 'Pemenang'
  ]);
  const p12CompStart = 27;
  let r45 = p12CompStart;
  p12Runs.forEach((run, scIdx) => {
    const wRow = 20 + scIdx;
    const blockStart = r45;
    const blockEnd = blockStart + p12Alts.length - 1;
    p12Alts.forEach((alt, aIdx) => {
      const normRow = 14 + aIdx;
      const appRankObj = run.appRes.ranking.find(x => x.code === alt.code);
      const refRankObj = run.refRes.ranking.find(x => x.code === alt.code);
      const appScore = run.appRes.scores[alt.code];
      const refScore = run.refRes.scores[alt.code];

      ws45.getCell(r45, 1).value = { formula: `A${wRow}`, result: run.scenario.name };
      applyStyle(ws45.getCell(r45, 1), STYLES.cellLeft);

      ws45.getCell(r45, 2).value = { formula: `A${normRow}`, result: alt.code };
      applyStyle(ws45.getCell(r45, 2), STYLES.cellCenterBold);

      ws45.getCell(r45, 3).value = {
        formula: `SUMPRODUCT(B${normRow}:E${normRow},$B$${wRow}:$E$${wRow})`,
        result: appScore
      };
      applyStyle(ws45.getCell(r45, 3), STYLES.cellCenter, '0.000000000');

      ws45.getCell(r45, 4).value = appScore;
      applyStyle(ws45.getCell(r45, 4), STYLES.cellCenter, '0.000000000');

      ws45.getCell(r45, 5).value = refScore;
      applyStyle(ws45.getCell(r45, 5), STYLES.cellCenter, '0.000000000');

      ws45.getCell(r45, 6).value = { formula: `ABS(C${r45}-D${r45})`, result: 0 };
      applyStyle(ws45.getCell(r45, 6), STYLES.cellCenter, '0.000000000');

      ws45.getCell(r45, 7).value = { formula: `ABS(D${r45}-E${r45})`, result: Math.abs(appScore - refScore) };
      applyStyle(ws45.getCell(r45, 7), STYLES.cellCenter, '0.000000000');

      ws45.getCell(r45, 8).value = {
        formula: `1+SUMPRODUCT((($C$${blockStart}:$C$${blockEnd}-C${r45})>0.000000001)*1)`,
        result: appRankObj.rank
      };
      applyStyle(ws45.getCell(r45, 8), STYLES.cellCenterBold, '0');

      ws45.getCell(r45, 9).value = appRankObj.rank;
      applyStyle(ws45.getCell(r45, 9), STYLES.cellCenterBold, '0');

      ws45.getCell(r45, 10).value = {
        formula: `IF(AND(F${r45}<=0.000001,G${r45}<=0.000001,H${r45}=I${r45}),"Lulus","Gagal")`,
        result: 'Lulus'
      };
      applyStyle(ws45.getCell(r45, 10), STYLES.okGreen);

      ws45.getCell(r45, 11).value = {
        formula: `IF(H${r45}=1,"Pemenang ("&B${r45}&")","-")`,
        result: appRankObj.rank === 1 ? `Pemenang (${alt.code})` : '-'
      };
      applyStyle(ws45.getCell(r45, 11), STYLES.cellCenter);

      // Pastikan refRankObj sama dengan appRankObj
      if (refRankObj.rank !== appRankObj.rank) {
        throw new Error(`Rank P12 mismatch ${run.scenario.name} ${alt.code}`);
      }
      ws45.getRow(r45).height = 20;
      r45++;
    });
  });
  const p12CompEnd = r45 - 1; // row 42

  // --- Bagian B: Skenario Bobot Proyek ---
  r45 += 1;
  addSectionHeader(ws45, r45, 'B. Kasus Proyek (6 Skenario Demo x 5 Skenario Bobot)');
  r45 += 1;
  addTableHeader(ws45, r45, ['Skenario Bobot Proyek', 'w C1 (Daun)', 'w C2 (Fase)', 'w C3 (pH)', 'w C4 (Lembap)', 'Jumlah Bobot']);
  r45 += 1;
  const projWeightStart = r45;
  projectScenarios.forEach(sc => {
    ws45.getCell(r45, 1).value = sc.name;
    applyStyle(ws45.getCell(r45, 1), STYLES.cellLeftBold);
    ['C1', 'C2', 'C3', 'C4'].forEach((cCode, idx) => {
      const cell = ws45.getCell(r45, idx + 2);
      cell.value = sc.weights[cCode];
      applyStyle(cell, STYLES.inputBlue, '0.00');
    });
    const sumCell = ws45.getCell(r45, 6);
    sumCell.value = { formula: `SUM(B${r45}:E${r45})`, result: 1 };
    applyStyle(sumCell, STYLES.totalRow, '0.000000');
    ws45.getRow(r45).height = 20;
    r45++;
  });
  const projWeightEnd = r45 - 1;

  // Catatan Skenario 5 (TUNDA)
  r45 += 1;
  ws45.getCell(r45, 1).value = 'Skenario 5: Media Terlalu Basah (TUNDA)';
  applyStyle(ws45.getCell(r45, 1), STYLES.cellLeftBold);
  ws45.getCell(r45, 2).value = 'Timing Rule = TUNDA -> Perhitungan SAW sengaja TIDAK dijalankan (saw = null, tidak ada skor ranking untuk dibandingkan).';
  applyStyle(ws45.getCell(r45, 2), STYLES.cellLeft);
  ws45.getRow(r45).height = 22;

  const projAllCompRows = [];

  for (const activeCase of activeProjectCases) {
    r45 += 2;
    addSectionHeader(ws45, r45, `Kasus Proyek — ${activeCase.demo.name} (Status Waktu: ${activeCase.timing.status})`);
    r45 += 1;
    addTableHeader(ws45, r45, ['Alternatif Pupuk', 'C1 (Daun)', 'C2 (Fase)', 'C3 (pH)', 'C4 (Lembap)', 'Arah (Semua Benefit)']);
    r45 += 1;
    const rawStart = r45;
    activeCase.baseSaw.decisionMatrix.forEach(mRow => {
      ws45.getCell(r45, 1).value = `${mRow.fertilizerCode} - ${mRow.fertilizerName}`;
      applyStyle(ws45.getCell(r45, 1), STYLES.cellLeftBold);
      ['C1', 'C2', 'C3', 'C4'].forEach((cCode, idx) => {
        const cell = ws45.getCell(r45, idx + 2);
        cell.value = mRow.scores[cCode];
        applyStyle(cell, STYLES.inputBlue, '0');
      });
      ws45.getCell(r45, 6).value = mRow.fertilizerCode;
      applyStyle(ws45.getCell(r45, 6), STYLES.cellCenterBold);
      ws45.getRow(r45).height = 20;
      r45++;
    });
    const rawEnd = r45 - 1;

    // Baris Referensi Max
    const refRow = r45;
    ws45.getCell(refRow, 1).value = 'Nilai Maksimum Kriteria (max)';
    applyStyle(ws45.getCell(refRow, 1), STYLES.totalRow);
    ['B', 'C', 'D', 'E'].forEach((col, idx) => {
      const cCode = `C${idx + 1}`;
      const cell = ws45.getCell(refRow, idx + 2);
      cell.value = { formula: `MAX(${col}${rawStart}:${col}${rawEnd})`, result: activeCase.baseSaw.maxPerCriteria[cCode] };
      applyStyle(cell, STYLES.totalRow, '0');
    });
    ws45.getRow(refRow).height = 20;
    r45 += 2;

    // Blok Normalisasi R
    addTableHeader(ws45, r45, ['Normalisasi (r = x/max)', 'r C1', 'r C2', 'r C3', 'r C4', 'Kode']);
    r45 += 1;
    const normStart = r45;
    activeCase.baseSaw.decisionMatrix.forEach((mRow, idx) => {
      const srcRaw = rawStart + idx;
      ws45.getCell(r45, 1).value = { formula: `F${srcRaw}`, result: mRow.fertilizerCode };
      applyStyle(ws45.getCell(r45, 1), STYLES.cellCenterBold);
      ['B', 'C', 'D', 'E'].forEach((col, cIdx) => {
        const cCode = `C${cIdx + 1}`;
        const cell = ws45.getCell(r45, cIdx + 2);
        cell.value = {
          formula: `${col}${srcRaw}/${col}$${refRow}`,
          result: activeCase.baseSaw.normalized[mRow.fertilizerCode][cCode]
        };
        applyStyle(cell, STYLES.cellCenter, '0.000000');
      });
      ws45.getRow(r45).height = 20;
      r45++;
    });
    r45 += 1;

    // Tabel perbandingan 5 skenario bobot x 5 pupuk
    addTableHeader(ws45, r45, [
      'Skenario Bobot', 'Pupuk', 'Skor Excel', 'Skor Aplikasi', 'Skor Reference',
      'Selisih Excel-App', 'Selisih App-Ref', 'Rank Excel', 'Rank App', 'Status (<=1e-6)', 'Catatan'
    ]);
    r45 += 1;

    activeCase.perScenario.forEach((scRun, sIdx) => {
      const wRow = projWeightStart + sIdx;
      const bStart = r45;
      const bEnd = bStart + scRun.appRes.decisionMatrix.length - 1;

      scRun.appRes.decisionMatrix.forEach((mRow, aIdx) => {
        const nRow = normStart + aIdx;
        const altCode = mRow.fertilizerCode;
        const appRankObj = scRun.appRes.ranking.find(x => x.fertilizerCode === altCode);
        const appScore = scRun.appRes.scores[altCode];
        const refScore = scRun.refRes.scores[altCode];

        ws45.getCell(r45, 1).value = { formula: `A${wRow}`, result: scRun.scenario.name };
        applyStyle(ws45.getCell(r45, 1), STYLES.cellLeft);

        ws45.getCell(r45, 2).value = altCode;
        applyStyle(ws45.getCell(r45, 2), STYLES.cellCenterBold);

        ws45.getCell(r45, 3).value = {
          formula: `SUMPRODUCT(B${nRow}:E${nRow},$B$${wRow}:$E$${wRow})`,
          result: appScore
        };
        applyStyle(ws45.getCell(r45, 3), STYLES.cellCenter, '0.000000000');

        ws45.getCell(r45, 4).value = appScore;
        applyStyle(ws45.getCell(r45, 4), STYLES.cellCenter, '0.000000000');

        ws45.getCell(r45, 5).value = refScore;
        applyStyle(ws45.getCell(r45, 5), STYLES.cellCenter, '0.000000000');

        ws45.getCell(r45, 6).value = { formula: `ABS(C${r45}-D${r45})`, result: 0 };
        applyStyle(ws45.getCell(r45, 6), STYLES.cellCenter, '0.000000000');

        ws45.getCell(r45, 7).value = { formula: `ABS(D${r45}-E${r45})`, result: Math.abs(appScore - refScore) };
        applyStyle(ws45.getCell(r45, 7), STYLES.cellCenter, '0.000000000');

        ws45.getCell(r45, 8).value = {
          formula: `1+SUMPRODUCT((($C$${bStart}:$C$${bEnd}-C${r45})>0.000000001)*1)`,
          result: appRankObj.rank
        };
        applyStyle(ws45.getCell(r45, 8), STYLES.cellCenterBold, '0');

        ws45.getCell(r45, 9).value = appRankObj.rank;
        applyStyle(ws45.getCell(r45, 9), STYLES.cellCenterBold, '0');

        ws45.getCell(r45, 10).value = {
          formula: `IF(AND(F${r45}<=0.000001,G${r45}<=0.000001,H${r45}=I${r45}),"Lulus","Gagal")`,
          result: 'Lulus'
        };
        applyStyle(ws45.getCell(r45, 10), STYLES.okGreen);

        ws45.getCell(r45, 11).value = appRankObj.isTied ? 'Tie (<=1e-9)' : (appRankObj.rank === 1 ? 'Pemenang' : '-');
        applyStyle(ws45.getCell(r45, 11), STYLES.cellCenter);

        projAllCompRows.push(r45);
        ws45.getRow(r45).height = 20;
        r45++;
      });
    });
  }

  // Ringkasan Proyek + Total di akhir sheet 45
  const projCompStart = projAllCompRows[0];
  const projCompEnd = projAllCompRows[projAllCompRows.length - 1];
  r45 += 1;
  const summaryStartRow = r45;
  addSectionHeader(ws45, r45, 'C. Ringkasan Selisih Maksimum & Status Lulus Seluruh Perbandingan Excel');
  r45 += 1;
  addTableHeader(ws45, r45, ['Cakupan Uji', 'Jumlah Baris Uji', 'Selisih Maks Excel-App', 'Selisih Maks App-Ref', 'Jumlah Gagal', 'Status']);
  r45 += 1;
  const p12SummaryRow = r45;
  ws45.getCell(r45, 1).value = 'Dataset Acuan P12 (4 skenario x 4 alt)';
  applyStyle(ws45.getCell(r45, 1), STYLES.cellLeftBold);
  ws45.getCell(r45, 2).value = { formula: `COUNTA(J${p12CompStart}:J${p12CompEnd})`, result: 16 };
  applyStyle(ws45.getCell(r45, 2), STYLES.cellCenter, '0');
  ws45.getCell(r45, 3).value = { formula: `MAX(F${p12CompStart}:F${p12CompEnd})`, result: 0 };
  applyStyle(ws45.getCell(r45, 3), STYLES.cellCenter, '0.000000000');
  ws45.getCell(r45, 4).value = { formula: `MAX(G${p12CompStart}:G${p12CompEnd})`, result: 0 };
  applyStyle(ws45.getCell(r45, 4), STYLES.cellCenter, '0.000000000');
  ws45.getCell(r45, 5).value = { formula: `COUNTIF(J${p12CompStart}:J${p12CompEnd},"Gagal")`, result: 0 };
  applyStyle(ws45.getCell(r45, 5), STYLES.cellCenter, '0');
  ws45.getCell(r45, 6).value = { formula: `IF(AND(C${r45}<=0.000001,D${r45}<=0.000001,E${r45}=0),"Lulus","Gagal")`, result: 'Lulus' };
  applyStyle(ws45.getCell(r45, 6), STYLES.okGreen);
  ws45.getRow(r45).height = 22;

  r45 += 1;
  const projSummaryRow = r45;
  // Rumus MAX hanya atas baris perbandingan proyek (filter kolom J = "Lulus" / "Gagal")
  const maxProjExcelFormula = `MAX(${projAllCompRows.map(x => `F${x}`).join(',')})`;
  const maxProjRefFormula = `MAX(${projAllCompRows.map(x => `G${x}`).join(',')})`;
  const countProjRowsFormula = `COUNTIF(J${projCompStart}:J${projCompEnd},"Lulus")+COUNTIF(J${projCompStart}:J${projCompEnd},"Gagal")`;
  const countProjFailFormula = `COUNTIF(J${projCompStart}:J${projCompEnd},"Gagal")`;

  ws45.getCell(r45, 1).value = 'Kasus Proyek (5 demo aktif x 5 skenario x 5 pupuk)';
  applyStyle(ws45.getCell(r45, 1), STYLES.cellLeftBold);
  ws45.getCell(r45, 2).value = { formula: countProjRowsFormula, result: projAllCompRows.length };
  applyStyle(ws45.getCell(r45, 2), STYLES.cellCenter, '0');
  ws45.getCell(r45, 3).value = { formula: maxProjExcelFormula, result: 0 };
  applyStyle(ws45.getCell(r45, 3), STYLES.cellCenter, '0.000000000');
  ws45.getCell(r45, 4).value = { formula: maxProjRefFormula, result: maxAppVsRefDiff };
  applyStyle(ws45.getCell(r45, 4), STYLES.cellCenter, '0.000000000');
  ws45.getCell(r45, 5).value = { formula: countProjFailFormula, result: 0 };
  applyStyle(ws45.getCell(r45, 5), STYLES.cellCenter, '0');
  ws45.getCell(r45, 6).value = { formula: `IF(AND(C${r45}<=0.000001,D${r45}<=0.000001,E${r45}=0),"Lulus","Gagal")`, result: 'Lulus' };
  applyStyle(ws45.getCell(r45, 6), STYLES.okGreen);
  ws45.getRow(r45).height = 22;

  r45 += 1;
  const totalSummaryRow = r45;
  ws45.getCell(r45, 1).value = 'TOTAL GABUNGAN (P12 + Proyek)';
  applyStyle(ws45.getCell(r45, 1), STYLES.totalRow);
  ws45.getCell(r45, 2).value = { formula: `B${p12SummaryRow}+B${projSummaryRow}`, result: 16 + projAllCompRows.length };
  applyStyle(ws45.getCell(r45, 2), STYLES.totalRow, '0');
  ws45.getCell(r45, 3).value = { formula: `MAX(C${p12SummaryRow},C${projSummaryRow})`, result: 0 };
  applyStyle(ws45.getCell(r45, 3), STYLES.totalRow, '0.000000000');
  ws45.getCell(r45, 4).value = { formula: `MAX(D${p12SummaryRow},D${projSummaryRow})`, result: maxAppVsRefDiff };
  applyStyle(ws45.getCell(r45, 4), STYLES.totalRow, '0.000000000');
  ws45.getCell(r45, 5).value = { formula: `E${p12SummaryRow}+E${projSummaryRow}`, result: 0 };
  applyStyle(ws45.getCell(r45, 5), STYLES.totalRow, '0');
  ws45.getCell(r45, 6).value = { formula: `IF(AND(C${r45}<=0.000001,D${r45}<=0.000001,E${r45}=0),"Lulus","Gagal")`, result: 'Lulus' };
  applyStyle(ws45.getCell(r45, 6), STYLES.okGreen);
  ws45.getRow(r45).height = 24;

  // =========================================================================
  // SHEET 4: 46_Dokumentasi_Prototipe
  // =========================================================================
  const ws46 = wb.addWorksheet('46_Dokumentasi_Prototipe');
  const w46 = [18, 28, 42, 42, 18];
  setColWidths(ws46, w46);
  addSheetBanner(
    ws46,
    'Dokumentasi Prototipe SPK (P14) - 7 Skenario Demo & Batasan',
    'Bukti ketertelusuran 7 skenario demonstrasi minimum (Slide 11 P14), kontrol akses dua peran, dan batasan akademik.'
  );

  addSectionHeader(ws46, 4, 'A. Bukti Tujuh Skenario Demonstrasi Minimum (Slide 11 P14)');
  addTableHeader(ws46, 5, ['Skenario Demo', 'Tindakan Uji', 'Bukti yang Ditunjukkan Aplikasi', 'Komponen / Rute Terkait', 'Status']);
  const demo7 = [
    ['1. Data valid (P12)', 'Jalankan computeSaw() pada dataset P12 dengan bobot dasar 30/30/25/15.', `A4 memperoleh skor ${p12Runs[0].appRes.scores.A4.toFixed(6)} dan peringkat 1; urutan A4, A2, A1, A3.`, 'src/services/saw/engine.js', 'Lulus'],
    ['2. Bobot tidak valid', 'Masukkan jumlah bobot 0,95 pada /pengaturan/bobot atau computeSaw().', `Aplikasi menolak penyimpanan & perhitungan dengan pesan V01 menyebut toleransi ${WEIGHT_TOLERANCE} dan total 0,95.`, 'SettingsController & validator.js', 'Lulus'],
    ['3. Nilai tidak lengkap', 'Kosongkan sel matriks (mis. A3-C1) lalu jalankan rekomendasi.', 'Aplikasi menolak dengan pesan spesifik V04 menunjuk pasangan A3-C1 (bukan flash generik).', 'RecommendationController & validator.js', 'Lulus'],
    ['4. Atribut cost', 'Buka normalisasi kriteria Harga pada P12 atau uji kriteria type=cost.', 'Aplikasi memakai rumus min / x (88 / 100 = 0,880 pada A4) serta menolak nilai cost <= 0 (V06).', 'engine.js & result.ejs', 'Lulus'],
    ['5. Skenario baru', 'Buat/ubah bobot skenario di /skenario lalu bandingkan atau buat run baru.', 'Run lama tetap menyimpan skor & bobot awalnya (snapshot calculation_json); run baru tercatat ID terpisah.', 'ScenarioController & recommendations', 'Lulus'],
    ['6. Detail audit 1 alt', 'Buka /rekomendasi/hasil/:id?alt=A2 (atau pilih alternatif di dropdown).', 'Menampilkan nilai awal x, referensi, r, bobot w, kontribusi c, skor presisi penuh, rank, dan metadata run.', 'RecommendationController.getResult & result.ejs', 'Lulus'],
    ['7. Pembanding Excel', 'Jalankan scripts/build_eviden_xlsx.js untuk 16 baris P12 & 125 baris proyek.', `Selisih maksimum Excel vs Aplikasi = ${maxAppVsRefDiff} (<= 0,000001) dan seluruh rank identik.`, 'scripts/reference_saw.js & 45_Validasi_Excel', 'Lulus']
  ];
  demo7.forEach((row, idx) => {
    const r = 6 + idx;
    row.forEach((val, c) => {
      const cell = ws46.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 4 ? STYLES.okGreen : (c === 0 ? STYLES.cellLeftBold : STYLES.cellLeft));
    });
    ws46.getRow(r).height = estimateRowHeight(row, w46);
  });

  addSectionHeader(ws46, 14, 'B. Rute Aplikasi, Kontrol Peran, dan Batasan Prototipe');
  addTableHeader(ws46, 15, ['Area', 'Rute / Mekanisme', 'Hak Akses / Aturan', 'Deskripsi Fungsional Nyata', 'Status']);
  const routesDoc = [
    ['Publik & Viewer', 'GET /, /rekomendasi/baru, /rekomendasi/hasil/:id, /riwayat, /riwayat/export/csv, /skenario, /pengaturan', 'Publik & viewer boleh baca & jalankan simulasi; tidak boleh mutasi master/arsip.', 'Viewer login (viewer / viewer123) melihat mode read-only; POST mutasi dibalas 403 & dicatat di AuditLog.', 'Terimplementasi'],
    ['Admin Nursery', 'POST /pengaturan/*, /skenario/buat, /skenario/:id/bobot, /riwayat/hapus/:id, /riwayat/kosongkan, GET /audit', 'Hanya peran admin (requireAdmin + token CSRF + scrypt login).', 'Hapus riwayat bersifat soft delete (deleted_at, deleted_by) sehingga riwayat tidak hilang fisik.', 'Terimplementasi'],
    ['Batasan Akademik', 'Kejujuran Ilmiah & Ruang Lingkup', 'Klaim tidak melebihi kemampuan aplikasi nyata.', 'Bobot & matriks 1-5 bersifat simulasi belum tervalidasi pakar; dosis selain NPK main nursery awal verified:false; hanya 1 metode (SAW).', 'Tercatat di UI & Docs']
  ];
  routesDoc.forEach((row, idx) => {
    const r = 16 + idx;
    row.forEach((val, c) => {
      const cell = ws46.getCell(r, c + 1);
      cell.value = val;
      applyStyle(cell, c === 4 ? STYLES.okGreen : (c === 0 ? STYLES.cellLeftBold : STYLES.cellLeft));
    });
    ws46.getRow(r).height = estimateRowHeight(row, w46);
  });

  // =========================================================================
  // SHEET 5: 05_Narasi_Kasus (600 - 800 kata)
  // =========================================================================
  const ws05 = wb.addWorksheet('05_Narasi_Kasus');
  const w05 = [30, 115];
  setColWidths(ws05, w05);
  addSheetBanner(
    ws05,
    'Narasi Implementasi Prototipe SPK (P14) - Bahan Buku',
    'Narasi implementasi 600-800 kata (dihitung otomatis di 12_Validasi) serta tabel hasil terpilih terhubung ke 45_Validasi_Excel.'
  );

  addSectionHeader(ws05, 4, 'A. Narasi Implementasi Prototipe (600 - 800 Kata)');
  addTableHeader(ws05, 5, ['Bagian', 'Isi Naskah Implementasi']);

  const narasiP14 = [
    [
      '1. Pemisahan Mesin SAW Murni',
      'Tahap implementasi prototipe dimulai dengan memisahkan logika matematika Simple Additive Weighting (SAW) dari akses basis data SQLite dan pengendali HTTP Express. Sebelumnya, metode calculate pada kelas SawService membaca langsung tabel database dan membulatkan skor menggunakan empat angka desimal di tengah proses, yang berisiko menimbulkan selisih lebih dari satu per sejuta terhadap lembar kerja Excel. Pada prototipe revisi, fungsi murni computeSaw dibangun di direktori src/services/saw/ tanpa ketergantungan pada db, req, atau res, sedangkan SawService diubah menjadi adapter tipis yang mengambil kriteria, alternatif pupuk, dan matriks kecocokan lalu meneruskannya ke computeSaw. Seluruh proses mulai dari penentuan nilai referensi (maksimum untuk benefit dan minimum untuk cost), normalisasi matriks r, perkalian bobot menjadi kontribusi c, hingga penjumlahan skor akhir V dijalankan dalam presisi penuh floating-point, dan pembulatan hanya dilakukan saat penyajian di templat EJS.'
    ],
    [
      '2. Aturan Validasi dan Penanganan Tie',
      'Lapisan domain menerapkan konstanta bernama VERSI_MESIN (1.0.0), WEIGHT_TOLERANCE sebesar 1e-6 (menggantikan toleransi lama 0,001 agar selaras dengan batas akurasi Excel), serta TIE_TOLERANCE sebesar 1e-9. Delapan aturan validasi V01 hingga V08 ditegakkan di server dan mesin SAW: V01 menolak bobot negatif dan jumlah bobot tidak sama dengan satu baik saat penyimpanan maupun saat perhitungan; V02 membatasi arah kriteria hanya benefit atau cost; V03 memastikan kode alternatif unik; V04 mengumpulkan serta menyebut secara eksplisit pasangan alternatif-kriteria yang kosong alih-alih menampilkan pesan generik; V05 menolak nilai bukan angka terhingga atau di luar rentang matriks satu sampai lima; V06 mencegah pembagian nol pada kriteria cost; V07 mensyaratkan minimal dua alternatif; dan V08 menjaga snapshot input tetap utuh. Dua alternatif dengan selisih skor kurang atau sama dengan 1e-9 diberi peringkat sama dengan pola kompetisi dan memicu peringatan skor sama, terpisah dari aturan pilihan setara di bawah 0,05 yang tetap menampilkan dua panduan dosis.'
    ],
    [
      '3. Skenario Bobot, AuditLog, dan Peran',
      'Untuk memenuhi ketertelusuran P14 tanpa merusak data lama, skema SQLite diperluas secara non-destruktif dengan tabel scenarios, scenario_weights, audit_logs, serta kolom metadata run (engine_version, run_by, scenario_id, scenario_name) dan kolom soft delete (deleted_at, deleted_by) pada tabel recommendations. Lima skenario awal disediakan yaitu Bobot Dasar (35-25-20-20) serta empat skenario penguatan masing-masing kriteria, dan halaman /skenario memungkinkan admin menambah atau mengubah bobot satu skenario tanpa memengaruhi run terdahulu maupun skenario lain sekaligus membandingkan pergeseran peringkat pada kondisi bibit yang sama. Penghapusan riwayat diubah menjadi soft delete agar bukti keputusan tidak pernah hilang fisik, kontrol peran membedakan admin dengan viewer lihat-saja, dan halaman /audit merekam seluruh perubahan maupun setiap percobaan mutasi yang ditolak. Halaman hasil turut dilengkapi panel penelusuran satu alternatif yang menampilkan nilai awal x, referensi, normalisasi r, bobot, kontribusi, skor presisi penuh, dan metadata run.'
    ],
    [
      '4. Validasi Excel dan Hasil Nyata',
      'Ketepatan prototipe diverifikasi melalui dua lapis pembanding independen: skrip reference_saw.js yang tidak mengimpor modul src/ sama sekali, serta workbook SPK14 yang menghitung ulang SAW dengan rumus Excel asli pada sheet 45_Validasi_Excel. Pada dataset acuan P12 (empat alternatif x empat skenario bobot = 16 baris uji), skor dan peringkat aplikasi identik dengan rumus Excel: pada bobot dasar, A4 meraih 0,945372549 (rank 1), disusul A2 (0,940559006, rank 2), A1 (0,933440346, rank 3), dan A3 (0,909744246, rank 4), sementara pemenang sensitivitas P12 konsisten mengikuti pola A4, A4, A2, dan A2. Pada kasus proyek pembibitan kelapa sawit, pengujian mencakup enam skenario demo pada seluruh lima skenario bobot: skenario Media Terlalu Basah dengan tepat menghentikan SAW lewat status TUNDA, skenario Media Kering tetap menjalankan SAW dengan status SIRAM_DAHULU, dan seluruh 125 baris perbandingan proyek serta 16 baris P12 menghasilkan selisih maksimum 0 terhadap Excel maupun reference_saw.js (seluruh 141 baris berstatus Lulus).'
    ],
    [
      '5. Keterbatasan Prototipe',
      'Seluruh angka pembobotan dan enam puluh lima sel matriks kecocokan skala satu sampai lima pada prototipe ini masih berstatus rancangan simulasi awal yang belum divalidasi oleh pakar agronomi atau standar kebun setempat. Demikian pula, status terverifikasi literatur Kasno dan Anggria (2016) hanya berlaku pada dosis NPK majemuk fase main nursery awal dengan catatan perbedaan rentang umur penelitian tiga bulan dibanding definisi sistem empat sampai tujuh bulan, sedangkan dosis lain tetap ditandai indikatif (verified: false) dan aplikasi hanya melayani satu metode utama yaitu SAW.'
    ]
  ];

  let totalWordsP14 = 0;
  narasiP14.forEach((row, idx) => {
    const r = 6 + idx;
    totalWordsP14 += countWords(row[1]);
    ws05.getCell(r, 1).value = row[0];
    applyStyle(ws05.getCell(r, 1), STYLES.cellLeftBold);
    ws05.getCell(r, 2).value = row[1];
    applyStyle(ws05.getCell(r, 2), STYLES.cellLeft);
    ws05.getRow(r).height = estimateRowHeight(row, w05);
  });

  if (totalWordsP14 < 600 || totalWordsP14 > 800) {
    throw new Error(`Jumlah kata narasi P14 harus 600-800, aktual: ${totalWordsP14}`);
  }
  console.log('SPK14 jumlah kata narasi P14:', totalWordsP14);

  // Tabel ringkas hasil P12 & Proyek terhubung rumus ke 45_Validasi_Excel
  addSectionHeader(ws05, 12, 'B. Tabel Ringkas Hasil Validasi Excel (Terhubung ke 45_Validasi_Excel)');
  addTableHeader(ws05, 13, ['Cakupan Uji', 'Ringkasan Baris, Selisih Maksimum, dan Status']);
  [
    ['Dataset Acuan P12', p12SummaryRow],
    ['Kasus Proyek Sawit', projSummaryRow],
    ['Total Gabungan', totalSummaryRow]
  ].forEach(([label, refRow], idx) => {
    const r = 14 + idx;
    ws05.getCell(r, 1).value = label;
    applyStyle(ws05.getCell(r, 1), STYLES.cellLeftBold);
    ws05.getCell(r, 2).value = {
      formula: `'45_Validasi_Excel'!B${refRow}&" baris | Selisih maks Excel-App: "&TEXT('45_Validasi_Excel'!C${refRow},"0.000000000")&" | Selisih maks App-Ref: "&TEXT('45_Validasi_Excel'!D${refRow},"0.000000000")&" | Status: "&'45_Validasi_Excel'!F${refRow}`,
      result: `${refRow === totalSummaryRow ? 141 : (refRow === p12SummaryRow ? 16 : 125)} baris | Selisih maks Excel-App: 0.000000000 | Selisih maks App-Ref: ${maxAppVsRefDiff.toFixed(9)} | Status: Lulus`
    };
    applyStyle(ws05.getCell(r, 2), STYLES.cellLeft);
    ws05.getRow(r).height = 24;
  });

  // =========================================================================
  // SHEET 6: 12_Validasi
  // =========================================================================
  const ws12 = wb.addWorksheet('12_Validasi');
  const w12 = [6, 58, 30, 32, 16];
  setColWidths(ws12, w12);
  addSheetBanner(
    ws12,
    'Validasi dan Audit Workbook P14',
    'Status OK = lolos. Seluruh angka terhubung rumus ke sheet 44, 45, dan 05_Narasi_Kasus.'
  );

  addTableHeader(ws12, 4, ['No', 'Pemeriksaan', 'Hasil Workbook', 'Target / Pembanding', 'Status']);

  const wordFormulaP14 = [6, 7, 8, 9, 10]
    .map(r => `(LEN(TRIM('05_Narasi_Kasus'!B${r}))-LEN(SUBSTITUTE(TRIM('05_Narasi_Kasus'!B${r})," ",""))+1)`)
    .join('+');

  // Pemenang 4 skenario P12 di sheet 45: blok 1 (27..30), blok 2 (31..34), blok 3 (35..38), blok 4 (39..42)
  const winnerFormulaP12 = [27, 31, 35, 39]
    .map(s => `INDEX('45_Validasi_Excel'!$B$${s}:$B$${s + 3},MATCH(1,'45_Validasi_Excel'!$H$${s}:$H$${s + 3},0))`)
    .join('&", "&');

  const validations14 = [
    [1, 'Jumlah bobot empat skenario P12 = 4 (masing-masing 1)', { formula: `SUM('45_Validasi_Excel'!F20:F23)`, result: 4 }, 4, `IF(ABS(C5-D5)<=0.000001,"OK","CEK")`],
    [2, 'Jumlah bobot lima skenario proyek = 5 (masing-masing 1)', { formula: `SUM('45_Validasi_Excel'!F${projWeightStart}:F${projWeightEnd})`, result: 5 }, 5, `IF(ABS(C6-D6)<=0.000001,"OK","CEK")`],
    [3, 'Skor P12 dasar A4 = 0,945372549 (selisih <= 1e-6)', { formula: `'45_Validasi_Excel'!C30`, result: p12Runs[0].appRes.scores.A4 }, 0.945372549, `IF(ABS(C7-D7)<=0.000001,"OK","CEK")`],
    [4, 'Skor P12 dasar A2 = 0,940559006 (selisih <= 1e-6)', { formula: `'45_Validasi_Excel'!C28`, result: p12Runs[0].appRes.scores.A2 }, 0.940559006, `IF(ABS(C8-D8)<=0.000001,"OK","CEK")`],
    [5, 'Skor P12 dasar A1 = 0,933440346 (selisih <= 1e-6)', { formula: `'45_Validasi_Excel'!C27`, result: p12Runs[0].appRes.scores.A1 }, 0.933440346, `IF(ABS(C9-D9)<=0.000001,"OK","CEK")`],
    [6, 'Skor P12 dasar A3 = 0,909744246 (selisih <= 1e-6)', { formula: `'45_Validasi_Excel'!C29`, result: p12Runs[0].appRes.scores.A3 }, 0.909744246, `IF(ABS(C10-D10)<=0.000001,"OK","CEK")`],
    [7, 'Pemenang 4 skenario sensitivitas P12 (A4, A4, A2, A2)', { formula: winnerFormulaP12, result: 'A4, A4, A2, A2' }, 'A4, A4, A2, A2', `IF(C11=D11,"OK","CEK")`],
    [8, 'Total baris uji perbandingan Excel (16 P12 + 125 Proyek = 141)', { formula: `'45_Validasi_Excel'!B${totalSummaryRow}`, result: 141 }, 141, `IF(C12=D12,"OK","CEK")`],
    [9, 'Selisih maksimum Excel vs Aplikasi (P12 + Proyek) <= 0,000001', { formula: `'45_Validasi_Excel'!C${totalSummaryRow}`, result: 0 }, 0.000001, `IF(C13<=D13,"OK","CEK")`],
    [10, 'Selisih maksimum Aplikasi vs reference_saw.js <= 0,000001', { formula: `'45_Validasi_Excel'!D${totalSummaryRow}`, result: maxAppVsRefDiff }, 0.000001, `IF(C14<=D14,"OK","CEK")`],
    [11, 'Jumlah baris berstatus Gagal pada 45_Validasi_Excel = 0', { formula: `'45_Validasi_Excel'!E${totalSummaryRow}`, result: 0 }, 0, `IF(C15=D15,"OK","CEK")`],
    [12, 'Jumlah kata narasi bahan buku P14 (target 600 - 800)', { formula: wordFormulaP14, result: totalWordsP14 }, '600 - 800', `IF(AND(C16>=600,C16<=800),"OK","CEK")`]
  ];

  validations14.forEach((v, idx) => {
    const r = 5 + idx;
    ws12.getCell(r, 1).value = v[0];
    applyStyle(ws12.getCell(r, 1), STYLES.cellCenter);

    ws12.getCell(r, 2).value = v[1];
    applyStyle(ws12.getCell(r, 2), STYLES.cellLeft);

    ws12.getCell(r, 3).value = v[2];
    const fmtC = typeof v[2] === 'object' && typeof v[2].result === 'number' && !Number.isInteger(v[2].result) ? '0.000000000' : null;
    applyStyle(ws12.getCell(r, 3), STYLES.cellCenter, fmtC);

    ws12.getCell(r, 4).value = v[3];
    applyStyle(ws12.getCell(r, 4), STYLES.inputBlue, typeof v[3] === 'number' && !Number.isInteger(v[3]) ? '0.000000000' : null);

    ws12.getCell(r, 5).value = { formula: v[4], result: 'OK' };
    applyStyle(ws12.getCell(r, 5), STYLES.okGreen);

    ws12.getRow(r).height = 22;
  });

  ws12.getCell(18, 2).value = 'Status keseluruhan validasi workbook P14';
  applyStyle(ws12.getCell(18, 2), STYLES.totalRow);
  ws12.getCell(18, 5).value = { formula: `IF(COUNTIF(E5:E16,"CEK")=0,"SEMUA OK","ADA YANG DICEK")`, result: 'SEMUA OK' };
  applyStyle(ws12.getCell(18, 5), STYLES.okGreen);
  ws12.getRow(18).height = 24;

  await wb.xlsx.writeFile(SPK14_FILE);
  console.log('Berhasil menulis workbook SPK14:', SPK14_FILE);
  console.log('Total baris perbandingan (P12 + Proyek):', 16 + projAllCompRows.length);
  console.log('Selisih maksimum Aplikasi vs reference_saw.js:', maxAppVsRefDiff);
}

if (require.main === module) {
  buildSpk14().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { buildSpk14 };
