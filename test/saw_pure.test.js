const assert = require('assert');
const {
  VERSI_MESIN,
  WEIGHT_TOLERANCE,
  TIE_TOLERANCE,
  getEquivalenceThreshold,
  SawValidationError,
  validateCriteriaAndWeights,
  computeSaw
} = require('../src/services/saw');

console.log('=== MEMULAI PENGUJIAN MESIN SAW MURNI (P15: UNIT & BATAS DOMAIN) ===\n');

// Dataset Acuan P12 (tanpa database)
const p12CriteriaBase = [
  { code: 'Harga', name: 'Harga Pupuk', direction: 'cost', weight: 0.30 },
  { code: 'Kualitas', name: 'Kualitas Hara', direction: 'benefit', weight: 0.30 },
  { code: 'Ketepatan', name: 'Ketepatan Pasok', direction: 'benefit', weight: 0.25 },
  { code: 'Layanan', name: 'Layanan Pemasok', direction: 'benefit', weight: 0.15 }
];

const p12Alternatives = [
  { code: 'A1', name: 'Alternatif 1' },
  { code: 'A2', name: 'Alternatif 2' },
  { code: 'A3', name: 'Alternatif 3' },
  { code: 'A4', name: 'Alternatif 4' }
];

const p12Values = {
  A1: { Harga: 95, Kualitas: 82, Ketepatan: 90, Layanan: 78 },
  A2: { Harga: 105, Kualitas: 90, Ketepatan: 88, Layanan: 85 },
  A3: { Harga: 88, Kualitas: 78, Ketepatan: 80, Layanan: 75 },
  A4: { Harga: 100, Kualitas: 86, Ketepatan: 92, Layanan: 82 }
};

function withWeights(wMap) {
  return p12CriteriaBase.map(c => ({ ...c, weight: wMap[c.code] }));
}

// -------------------------------------------------------------
// TC-03: Dataset Acuan P12 (skor, rank, referensi, jejak A4, 4 skenario sensitivitas)
// -------------------------------------------------------------
console.log('1. [TC-03] Pengujian Dataset Acuan P12 & Jejak A4...');
assert.strictEqual(VERSI_MESIN, '1.0.0');
assert.strictEqual(WEIGHT_TOLERANCE, 1e-6);
assert.strictEqual(TIE_TOLERANCE, 1e-9);
assert.strictEqual(getEquivalenceThreshold(), 0.05);

const resP12 = computeSaw({
  criteria: p12CriteriaBase,
  alternatives: p12Alternatives,
  values: p12Values
});

assert.deepStrictEqual(resP12.references, {
  Harga: 88,
  Kualitas: 90,
  Ketepatan: 92,
  Layanan: 85
});

const expectedDocScores = {
  A1: 0.933440346,
  A2: 0.940559006,
  A3: 0.909744246,
  A4: 0.945372549
};
for (const [code, docVal] of Object.entries(expectedDocScores)) {
  const diff = Math.abs(resP12.scores[code] - docVal);
  assert.ok(diff <= 1e-6, `Skor ${code} melampaui toleransi 1e-6 terhadap P12: diff=${diff}`);
}

assert.deepStrictEqual(
  resP12.ranking.map(r => `${r.code}:${r.rank}`),
  ['A4:1', 'A2:2', 'A1:3', 'A3:4']
);

// Jejak A4: 88/100=0.880 -> 0.264; 86/90 -> ...; 92/92=1.0 -> 0.250; 82/85 -> ...
assert.strictEqual(resP12.normalized.A4.Harga, 88 / 100);
assert.strictEqual(resP12.contributions.A4.Harga, (88 / 100) * 0.30);
assert.strictEqual(resP12.normalized.A4.Kualitas, 86 / 90);
assert.strictEqual(resP12.contributions.A4.Kualitas, (86 / 90) * 0.30);
assert.strictEqual(resP12.normalized.A4.Ketepatan, 92 / 92);
assert.strictEqual(resP12.contributions.A4.Ketepatan, 0.25);
assert.strictEqual(resP12.normalized.A4.Layanan, 82 / 85);
assert.strictEqual(resP12.contributions.A4.Layanan, (82 / 85) * 0.15);

const sumA4 = Object.values(resP12.contributions.A4).reduce((s, v) => s + v, 0);
assert.ok(Math.abs(sumA4 - resP12.scores.A4) < 1e-12);
console.log('   ✓ Skor, rank, referensi (88, 90, 92, 85), dan jejak A4 sesuai presisi penuh');

console.log('\n2. [TC-03b] Pengujian 4 Skenario Sensitivitas Dataset P12...');
const p12Scenarios = [
  { label: '30-30-25-15', weights: { Harga: 0.30, Kualitas: 0.30, Ketepatan: 0.25, Layanan: 0.15 }, order: ['A4', 'A2', 'A1', 'A3'] },
  { label: '40-25-22-13', weights: { Harga: 0.40, Kualitas: 0.25, Ketepatan: 0.22, Layanan: 0.13 }, order: ['A4', 'A1', 'A2', 'A3'] },
  { label: '20-40-25-15', weights: { Harga: 0.20, Kualitas: 0.40, Ketepatan: 0.25, Layanan: 0.15 }, order: ['A2', 'A4', 'A1', 'A3'] },
  { label: '30-30-10-30', weights: { Harga: 0.30, Kualitas: 0.30, Ketepatan: 0.10, Layanan: 0.30 }, order: ['A2', 'A4', 'A1', 'A3'] }
];

for (const scn of p12Scenarios) {
  const r = computeSaw({
    criteria: withWeights(scn.weights),
    alternatives: p12Alternatives,
    values: p12Values
  });
  assert.deepStrictEqual(
    r.ranking.map(x => x.code),
    scn.order,
    `Urutan skenario ${scn.label} tidak sesuai harapan`
  );
  assert.strictEqual(r.ranking[0].code, scn.order[0]);
}
console.log('   ✓ Ke-4 skenario sensitivitas P12 (H-K-T-L) menghasilkan pemenang & urutan tepat');

// -------------------------------------------------------------
// TC-15 & V02: Uji Arah Cost vs Benefit Terpisah
// -------------------------------------------------------------
console.log('\n3. [TC-15 & V02] Pengujian Arah Cost vs Benefit Terpisah...');
const resCostOnly = computeSaw({
  criteria: [{ code: 'Biaya', direction: 'cost', weight: 1.0 }],
  alternatives: [
    { code: 'P1', name: 'P1' },
    { code: 'P2', name: 'P2' },
    { code: 'P3', name: 'P3' }
  ],
  values: { P1: { Biaya: 40 }, P2: { Biaya: 10 }, P3: { Biaya: 20 } }
});
assert.strictEqual(resCostOnly.references.Biaya, 10);
assert.strictEqual(resCostOnly.normalized.P1.Biaya, 0.25);
assert.strictEqual(resCostOnly.normalized.P2.Biaya, 1.0);
assert.strictEqual(resCostOnly.normalized.P3.Biaya, 0.5);
assert.deepStrictEqual(resCostOnly.ranking.map(x => x.code), ['P2', 'P3', 'P1']);

const resBenefitOnly = computeSaw({
  criteria: [{ code: 'Mutu', direction: 'benefit', weight: 1.0 }],
  alternatives: [
    { code: 'P1', name: 'P1' },
    { code: 'P2', name: 'P2' },
    { code: 'P3', name: 'P3' }
  ],
  values: { P1: { Mutu: 10 }, P2: { Mutu: 40 }, P3: { Mutu: 20 } }
});
assert.strictEqual(resBenefitOnly.references.Mutu, 40);
assert.strictEqual(resBenefitOnly.normalized.P1.Mutu, 0.25);
assert.strictEqual(resBenefitOnly.normalized.P2.Mutu, 1.0);
assert.strictEqual(resBenefitOnly.normalized.P3.Mutu, 0.5);
assert.deepStrictEqual(resBenefitOnly.ranking.map(x => x.code), ['P2', 'P3', 'P1']);

assert.throws(() => {
  computeSaw({
    criteria: [{ code: 'C1', direction: 'neutral', weight: 1.0 }],
    alternatives: [{ code: 'A1', name: 'A1' }, { code: 'A2', name: 'A2' }],
    values: { A1: { C1: 3 }, A2: { C1: 4 } }
  });
}, err => err instanceof SawValidationError && err.code === 'V02');
console.log('   ✓ Arah cost (min/x), benefit (x/max), dan penolakan arah invalid (V02) lulus');

// -------------------------------------------------------------
// TC-16: Urutan Rank Tidak Terbalik
// -------------------------------------------------------------
console.log('\n4. [TC-16] Pengujian Urutan Rank Tidak Terbalik...');
const resUnordered = computeSaw({
  criteria: [
    { code: 'K1', direction: 'benefit', weight: 0.6 },
    { code: 'K2', direction: 'cost', weight: 0.4 }
  ],
  alternatives: [
    { code: 'ALT_TERBURUK', name: 'Terburuk' },
    { code: 'ALT_MENENGAH_BAWAH', name: 'Menengah Bawah' },
    { code: 'ALT_TERBAIK', name: 'Terbaik' },
    { code: 'ALT_MENENGAH_ATAS', name: 'Menengah Atas' }
  ],
  values: {
    ALT_TERBURUK: { K1: 1, K2: 5 },
    ALT_MENENGAH_BAWAH: { K1: 2, K2: 4 },
    ALT_TERBAIK: { K1: 5, K2: 1 },
    ALT_MENENGAH_ATAS: { K1: 4, K2: 2 }
  }
});
for (let i = 0; i < resUnordered.ranking.length - 1; i++) {
  assert.ok(
    resUnordered.ranking[i].score >= resUnordered.ranking[i + 1].score,
    'Skor ranking harus selalu terurut menurun'
  );
  assert.ok(
    resUnordered.ranking[i].rank <= resUnordered.ranking[i + 1].rank,
    'Nomor rank tidak boleh terbalik'
  );
}
assert.deepStrictEqual(
  resUnordered.ranking.map(r => `${r.code}:${r.rank}`),
  ['ALT_TERBAIK:1', 'ALT_MENENGAH_ATAS:2', 'ALT_MENENGAH_BAWAH:3', 'ALT_TERBURUK:4']
);
console.log('   ✓ Rank selalu menurun terhadap skor (tidak terbalik)');

// -------------------------------------------------------------
// TC-13: Aturan Tie (selisih <= 1e-9 -> rank sama + warning)
// -------------------------------------------------------------
console.log('\n5. [TC-13] Pengujian Aturan Tie & Pemisahan Pilihan Setara...');
const resTieExact = computeSaw({
  criteria: [
    { code: 'C1', direction: 'benefit', weight: 0.5 },
    { code: 'C2', direction: 'benefit', weight: 0.5 }
  ],
  alternatives: [
    { code: 'A1', name: 'Juara Tunggal' },
    { code: 'A2', name: 'Kembar A' },
    { code: 'A3', name: 'Kembar B' },
    { code: 'A4', name: 'Terbawah' }
  ],
  values: {
    A1: { C1: 4, C2: 4 },
    A2: { C1: 3, C2: 3 },
    A3: { C1: 3, C2: 3 },
    A4: { C1: 2, C2: 2 }
  }
});
assert.strictEqual(resTieExact.hasTie, true);
assert.deepStrictEqual(resTieExact.ranking.map(r => r.rank), [1, 2, 2, 4]);
assert.ok(resTieExact.warnings.some(w => /skor sama/i.test(w)));
assert.deepStrictEqual(resTieExact.ranking[1].tiedWith, ['A3']);
assert.deepStrictEqual(resTieExact.ranking[2].tiedWith, ['A2']);

// Beda <= 1e-9 dianggap tie; beda 1e-5 bukan tie
const resNearTie = computeSaw({
  criteria: [{ code: 'C1', direction: 'benefit', weight: 1.0 }],
  alternatives: [
    { code: 'X1', name: 'X1' },
    { code: 'X2', name: 'X2' }
  ],
  values: {
    X1: { C1: 4 },
    X2: { C1: 4 - 1e-10 }
  }
});
assert.strictEqual(resNearTie.hasTie, true);
assert.deepStrictEqual(resNearTie.ranking.map(r => r.rank), [1, 1]);

const resNotTie = computeSaw({
  criteria: [{ code: 'C1', direction: 'benefit', weight: 1.0 }],
  alternatives: [
    { code: 'X1', name: 'X1' },
    { code: 'X2', name: 'X2' }
  ],
  values: {
    X1: { C1: 4 },
    X2: { C1: 3.9999 }
  }
});
assert.strictEqual(resNotTie.hasTie, false);
assert.deepStrictEqual(resNotTie.ranking.map(r => r.rank), [1, 2]);
// Pilihan Setara (< 0.05) harus berlaku pada presisi penuh meskipun tidak tie
assert.strictEqual(resNotTie.isEquivalent, true);
console.log('   ✓ Aturan tie (1, 2, 2, 4 + warning) dan ambang <= 1e-9 terverifikasi');

// -------------------------------------------------------------
// TC-01, TC-09, TC-02, TC-10, TC-11, TC-12, TC-14: Validasi V01-V07
// -------------------------------------------------------------
console.log('\n6. [TC-01, TC-02, TC-09..TC-12, TC-14] Pengujian Validasi V01-V07...');

// TC-01: bobot 0,95
assert.throws(() => {
  computeSaw({
    criteria: withWeights({ Harga: 0.30, Kualitas: 0.30, Ketepatan: 0.20, Layanan: 0.15 }),
    alternatives: p12Alternatives,
    values: p12Values
  });
}, err => err instanceof SawValidationError && err.code === 'V01' && err.message.includes('0.95'));

// TC-01b: bobot 1.0005 melewati WEIGHT_TOLERANCE 1e-6 (sebelumnya 0.001)
assert.throws(() => {
  validateCriteriaAndWeights(
    withWeights({ Harga: 0.3005, Kualitas: 0.30, Ketepatan: 0.25, Layanan: 0.15 })
  );
}, err => err instanceof SawValidationError && err.code === 'V01');

// TC-09: bobot negatif -0,10
assert.throws(() => {
  validateCriteriaAndWeights(
    withWeights({ Harga: -0.10, Kualitas: 0.50, Ketepatan: 0.35, Layanan: 0.25 })
  );
}, err => err instanceof SawValidationError && err.code === 'V01' && /negatif/i.test(err.message));

// TC-10: cost = 0 ditolak (V06)
const costZeroValues = JSON.parse(JSON.stringify(p12Values));
costZeroValues.A3.Harga = 0;
assert.throws(() => {
  computeSaw({
    criteria: p12CriteriaBase,
    alternatives: p12Alternatives,
    values: costZeroValues
  });
}, err => err instanceof SawValidationError && err.code === 'V06' && err.message.includes('A3'));

// Benefit max = 0 juga ditolak (V06)
assert.throws(() => {
  computeSaw({
    criteria: [{ code: 'B1', direction: 'benefit', weight: 1.0 }],
    alternatives: [{ code: 'A1', name: 'A1' }, { code: 'A2', name: 'A2' }],
    values: { A1: { B1: 0 }, A2: { B1: 0 } }
  });
}, err => err instanceof SawValidationError && err.code === 'V06');

// TC-12: satu alternatif ditolak (V07)
assert.throws(() => {
  computeSaw({
    criteria: p12CriteriaBase,
    alternatives: [{ code: 'A1', name: 'Tunggal' }],
    values: { A1: p12Values.A1 }
  });
}, err => err instanceof SawValidationError && err.code === 'V07');

// TC-11: kode alternatif duplikat ditolak (V03)
assert.throws(() => {
  computeSaw({
    criteria: p12CriteriaBase,
    alternatives: [
      { code: 'A1', name: 'A1' },
      { code: 'A2', name: 'A2 Pertama' },
      { code: 'A2', name: 'A2 Duplikat' }
    ],
    values: p12Values
  });
}, err => err instanceof SawValidationError && err.code === 'V03' && err.message.includes('A2'));

// TC-02: satu nilai kosong -> daftar sel bermasalah ditunjukkan (V04)
const missingCellValues = JSON.parse(JSON.stringify(p12Values));
delete missingCellValues.A2.Ketepatan;
assert.throws(() => {
  computeSaw({
    criteria: p12CriteriaBase,
    alternatives: p12Alternatives,
    values: missingCellValues
  });
}, err => err instanceof SawValidationError && err.code === 'V04' && err.message.includes('A2-Ketepatan'));

// TC-14: nilai NaN / teks / Infinity / ekstrem di luar rentang (V05)
const invalidTypes = [NaN, 'empat', Infinity, -Infinity];
for (const badVal of invalidTypes) {
  const vCopy = JSON.parse(JSON.stringify(p12Values));
  vCopy.A1.Kualitas = badVal;
  assert.throws(() => {
    computeSaw({
      criteria: p12CriteriaBase,
      alternatives: p12Alternatives,
      values: vCopy
    });
  }, err => err instanceof SawValidationError && err.code === 'V05');
}

// Nilai ekstrem di luar rentang matriks proyek 1-5
for (const extremeVal of [0, 6, 999, -5]) {
  assert.throws(() => {
    computeSaw({
      criteria: [
        { code: 'C1', direction: 'benefit', weight: 0.5, unit: 'skala 1-5' },
        { code: 'C2', direction: 'benefit', weight: 0.5, unit: 'skala 1-5' }
      ],
      alternatives: [{ code: 'A1', name: 'A1' }, { code: 'A2', name: 'A2' }],
      values: {
        A1: { C1: extremeVal, C2: 4 },
        A2: { C1: 4, C2: 5 }
      },
      valueRange: { min: 1, max: 5 }
    });
  }, err => err instanceof SawValidationError && err.code === 'V05');
}

console.log('   ✓ V01 (0,95 & -0,10), V03 (duplikat), V04 (kosong), V05 (NaN/teks/ekstrem), V06 (cost=0), V07 (1 alt) seluruhnya ditolak tepat');

console.log('\n============================================================');
console.log('🎉 SEMUA 6 KELOMPOK PENGUJIAN MESIN SAW MURNI LULUS 100%!');
console.log('============================================================');
