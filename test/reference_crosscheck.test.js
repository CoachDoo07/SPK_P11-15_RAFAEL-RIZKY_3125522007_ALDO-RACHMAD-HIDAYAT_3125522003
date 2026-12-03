process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const assert = require('assert');
const db = require('../src/config/database');
const { seedDatabase } = require('../src/config/seed');
seedDatabase(true);

const SawService = require('../src/services/sawService');
const DosageService = require('../src/services/dosageService');
const ScenarioService = require('../src/services/scenarioService');
const { computeSaw, WEIGHT_TOLERANCE } = require('../src/services/saw');
const { referenceComputeSaw } = require('../scripts/reference_saw');

console.log('=== MEMULAI PENGUJIAN CROSS-CHECK ENGINE VS REFERENCE_SAW.JS & ATURAN PROYEK ===\n');

// -------------------------------------------------------------
// 1. Cross-check Dataset Acuan P12 (4 skenario bobot x 4 alternatif = 16 pasang)
// -------------------------------------------------------------
console.log('1. [TC-06a] Cross-check Dataset Acuan P12 (4 skenario x 4 alt = 16 baris)...');
const p12BaseCriteria = [
  { code: 'Harga', name: 'Harga', direction: 'cost', weight: 0.30 },
  { code: 'Kualitas', name: 'Kualitas', direction: 'benefit', weight: 0.30 },
  { code: 'Ketepatan', name: 'Ketepatan', direction: 'benefit', weight: 0.25 },
  { code: 'Layanan', name: 'Layanan', direction: 'benefit', weight: 0.15 }
];
const p12Alts = ['A1', 'A2', 'A3', 'A4'].map(c => ({ code: c, name: c }));
const p12Vals = {
  A1: { Harga: 95, Kualitas: 82, Ketepatan: 90, Layanan: 78 },
  A2: { Harga: 105, Kualitas: 90, Ketepatan: 88, Layanan: 85 },
  A3: { Harga: 88, Kualitas: 78, Ketepatan: 80, Layanan: 75 },
  A4: { Harga: 100, Kualitas: 86, Ketepatan: 92, Layanan: 82 }
};
const p12Weights = [
  { Harga: 0.30, Kualitas: 0.30, Ketepatan: 0.25, Layanan: 0.15 },
  { Harga: 0.40, Kualitas: 0.25, Ketepatan: 0.22, Layanan: 0.13 },
  { Harga: 0.20, Kualitas: 0.40, Ketepatan: 0.25, Layanan: 0.15 },
  { Harga: 0.30, Kualitas: 0.30, Ketepatan: 0.10, Layanan: 0.30 }
];

let p12MaxDiff = 0;
let p12Comparisons = 0;
for (const wMap of p12Weights) {
  const criteria = p12BaseCriteria.map(c => ({ ...c, weight: wMap[c.code] }));
  const appRes = computeSaw({ criteria, alternatives: p12Alts, values: p12Vals });
  const refRes = referenceComputeSaw({ criteria, alternatives: p12Alts, values: p12Vals });

  for (const alt of p12Alts) {
    const diff = Math.abs(appRes.scores[alt.code] - refRes.scores[alt.code]);
    if (diff > p12MaxDiff) p12MaxDiff = diff;
    p12Comparisons++;
    assert.ok(diff <= 1e-6, `Selisih skor P12 ${alt.code} melebihi 1e-6: ${diff}`);

    const appRank = appRes.ranking.find(r => r.code === alt.code).rank;
    const refRank = refRes.ranking.find(r => r.code === alt.code).rank;
    assert.strictEqual(appRank, refRank, `Rank ${alt.code} berbeda antara computeSaw dan reference_saw`);
  }
}
console.log(`   ✓ ${p12Comparisons} perbandingan P12 lulus semua (maxDiff = ${p12MaxDiff}, 0 beda rank)`);

// -------------------------------------------------------------
// 2. Cross-check menyeluruh SELURUH kombinasi input proyek (C1 x C2 x C3 x C4 non-TUNDA)
//    pada SELURUH skenario bobot DB
// -------------------------------------------------------------
console.log('\n2. [TC-06b] Cross-check seluruh kombinasi non-TUNDA proyek x semua skenario bobot...');
const c1List = db.prepare("SELECT DISTINCT subcriteria_code FROM suitability_matrix WHERE criteria_code = 'C1' ORDER BY subcriteria_code").all().map(r => r.subcriteria_code);
const c2List = db.prepare("SELECT DISTINCT subcriteria_code FROM suitability_matrix WHERE criteria_code = 'C2' ORDER BY subcriteria_code").all().map(r => r.subcriteria_code);
const c3List = db.prepare("SELECT DISTINCT subcriteria_code FROM suitability_matrix WHERE criteria_code = 'C3' ORDER BY subcriteria_code").all().map(r => r.subcriteria_code);
const c4All = db.prepare("SELECT DISTINCT subcriteria_code FROM suitability_matrix WHERE criteria_code = 'C4' ORDER BY subcriteria_code").all().map(r => r.subcriteria_code);
const c4NonTunda = c4All.filter(code => code !== 'terlalu_basah');

const scenarios = ScenarioService.listAll();
const criteriaDb = SawService.getCriteria();
const fertilizersDb = SawService.getFertilizers();

let totalRuns = 0;
let totalScoreRows = 0;
let projMaxDiff = 0;
let tieCount = 0;
let equivCount = 0;

for (const c1 of c1List) {
  for (const c2 of c2List) {
    for (const c3 of c3List) {
      for (const c4 of c4NonTunda) {
        const input = { leafCondition: c1, growthPhase: c2, mediaPh: c3, mediaMoisture: c4 };
        const { values } = SawService.getMatrixValuesForSelection(criteriaDb, fertilizersDb, {
          C1: c1, C2: c2, C3: c3, C4: c4
        });

        for (const scn of scenarios) {
          const appSaw = SawService.calculate(input, { weightsOverride: scn.weights });

          const refCriteria = criteriaDb.map(c => ({
            code: c.code,
            direction: (c.type || 'benefit').toLowerCase(),
            weight: scn.weights[c.code]
          }));
          const refAlts = fertilizersDb.map(f => ({ code: f.code, name: f.name }));
          const refSaw = referenceComputeSaw({ criteria: refCriteria, alternatives: refAlts, values });

          totalRuns++;
          if (appSaw.hasTie) tieCount++;
          if (appSaw.isEquivalent) equivCount++;

          for (const fert of fertilizersDb) {
            const appScore = appSaw.scores[fert.code];
            const refScore = refSaw.scores[fert.code];
            const diff = Math.abs(appScore - refScore);
            if (diff > projMaxDiff) projMaxDiff = diff;
            totalScoreRows++;

            assert.ok(diff <= 1e-6, `Selisih ${c1}/${c2}/${c3}/${c4} [${scn.code}] ${fert.code} = ${diff} > 1e-6`);

            const appRank = appSaw.ranking.find(r => r.fertilizerCode === fert.code).rank;
            const refRank = refSaw.ranking.find(r => r.code === fert.code).rank;
            assert.strictEqual(appRank, refRank, `Beda rank pada ${c1}/${c2}/${c3}/${c4} [${scn.code}] ${fert.code}: app=${appRank}, ref=${refRank}`);

            for (const c of criteriaDb) {
              const rDiff = Math.abs(appSaw.normalized[fert.code][c.code] - refSaw.normalized[fert.code][c.code]);
              const cDiff = Math.abs(appSaw.contributions[fert.code][c.code] - refSaw.contributions[fert.code][c.code]);
              assert.ok(rDiff <= 1e-6 && cDiff <= 1e-6);
            }
          }
        }
      }
    }
  }
}

assert.strictEqual(c1List.length * c2List.length * c3List.length * c4NonTunda.length, 72);
assert.strictEqual(scenarios.length, 5);
assert.strictEqual(totalRuns, 360);
assert.strictEqual(totalScoreRows, 1800);
console.log(`   ✓ 72 kombinasi x 5 skenario = ${totalRuns} run (${totalScoreRows} skor) cocok 100% (maxDiff = ${projMaxDiff}, tie runs = ${tieCount}, setara runs = ${equivCount})`);

// -------------------------------------------------------------
// 3. Proyek TC: TUNDA tidak menjalankan SAW, SIRAM_DAHULU tetap menghitung, Pilihan Setara 0,05
// -------------------------------------------------------------
console.log('\n3. [TC-PROYEK] Pengujian TUNDA, SIRAM_DAHULU, dan Presisi Pilihan Setara (< 0,05)...');

// Semua 36 kombinasi dengan C4 = terlalu_basah memicu TUNDA dan memblokir SAW
let tundaChecked = 0;
for (const c1 of c1List) {
  for (const c2 of c2List) {
    for (const c3 of c3List) {
      const timing = DosageService.checkTimingSuitability('terlalu_basah');
      assert.strictEqual(timing.status, 'TUNDA');
      assert.strictEqual(timing.allowRanking, false);
      tundaChecked++;
    }
  }
}
assert.strictEqual(tundaChecked, 36);

const compareTunda = ScenarioService.compareAll({
  leafCondition: 'normal',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'optimal',
  mediaMoisture: 'terlalu_basah'
});
assert.strictEqual(compareTunda.blockedByTiming, true);
assert.deepStrictEqual(compareTunda.results, []);

// SIRAM_DAHULU: allowRanking = true, SAW tetap menghasilkan 5 peringkat
const timingKering = DosageService.checkTimingSuitability('rendah');
assert.strictEqual(timingKering.status, 'SIRAM_DAHULU');
assert.strictEqual(timingKering.allowRanking, true);
const sawKering = SawService.calculate({
  leafCondition: 'menguning_merata',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'optimal',
  mediaMoisture: 'rendah'
});
assert.strictEqual(sawKering.ranking.length, 5);
assert.strictEqual(sawKering.ranking[0].fertilizerCode, 'A2');
assert.ok(Math.abs(sawKering.ranking[0].score - 0.88) < 1e-9);

// Pilihan Setara (< 0.05) memakai presisi penuh (bukan hasil pembulatan 4 desimal)
const sawDefP = SawService.calculate({
  leafCondition: 'pucat_kerdil',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'asam',
  mediaMoisture: 'optimal'
});
assert.strictEqual(sawDefP.ranking[0].fertilizerCode, 'A2');
assert.strictEqual(sawDefP.ranking[1].fertilizerCode, 'A3');
assert.strictEqual(sawDefP.isEquivalent, true);
assert.ok(sawDefP.equivalenceDetails.difference < 0.05);

// Uji batas presisi penuh di sekitar 0.05 (keduanya membulat ke .toFixed(4) = 0.0500)
const eqCrit = [{ code: 'K1', direction: 'benefit', weight: 1.0 }];
const eqAlts = [{ code: 'B1', name: 'B1' }, { code: 'B2', name: 'B2' }];

const eqUnder = computeSaw({
  criteria: eqCrit,
  alternatives: eqAlts,
  values: { B1: { K1: 1.0 }, B2: { K1: 1.0 - 0.04999 } },
  valueRange: { min: 0, max: 5 }
});
assert.strictEqual(Number(eqUnder.equivalenceDetails.difference.toFixed(4)), 0.05);
assert.strictEqual(eqUnder.isEquivalent, true, 'Selisih 0.04999 < 0.05 harus tetap setara pada presisi penuh');

const eqOver = computeSaw({
  criteria: eqCrit,
  alternatives: eqAlts,
  values: { B1: { K1: 1.0 }, B2: { K1: 1.0 - 0.05001 } },
  valueRange: { min: 0, max: 5 }
});
const rawDiffOver = eqOver.ranking[0].score - eqOver.ranking[1].score;
assert.strictEqual(Number(rawDiffOver.toFixed(4)), 0.05);
assert.strictEqual(eqOver.isEquivalent, false, 'Selisih 0.05001 >= 0.05 tidak boleh setara pada presisi penuh');
assert.strictEqual(eqOver.equivalenceDetails, null);
assert.ok(WEIGHT_TOLERANCE === 1e-6);

console.log('   ✓ 36 kondisi TUNDA memblokir SAW, SIRAM_DAHULU tetap menghitung, dan ambang setara < 0,05 memakai presisi penuh');

console.log('\n============================================================');
console.log('🎉 PENGUJIAN CROSS-CHECK & ATURAN PROYEK LULUS 100%!');
console.log('============================================================');
