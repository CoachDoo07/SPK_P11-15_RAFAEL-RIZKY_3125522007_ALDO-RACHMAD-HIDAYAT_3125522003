process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const assert = require('assert');
const db = require('../src/config/database');
const { seedDatabase } = require('../src/config/seed');
seedDatabase(true);

const DosageService = require('../src/services/dosageService');
const SawService = require('../src/services/sawService');

console.log('=== MEMULAI PENGUJIAN METODE SAW & ATURAN DOSIS ===\n');

// 1. Uji Timing Check
console.log('1. Pengujian Pengecekan Kelayakan Waktu:');
const tundaCheck = DosageService.checkTimingSuitability('terlalu_basah');
assert.strictEqual(tundaCheck.status, 'TUNDA');
assert.strictEqual(tundaCheck.allowRanking, false);
console.log('   ✓ Kelembapan "terlalu_basah" berhasil menghasilkan status TUNDA');

const siramCheck = DosageService.checkTimingSuitability('rendah');
assert.strictEqual(siramCheck.status, 'SIRAM_DAHULU');
assert.strictEqual(siramCheck.allowRanking, true);
console.log('   ✓ Kelembapan "rendah" berhasil menghasilkan status SIRAM_DAHULU');

const layakCheck = DosageService.checkTimingSuitability('optimal');
assert.strictEqual(layakCheck.status, 'LAYAK');
assert.strictEqual(layakCheck.allowRanking, true);
console.log('   ✓ Kelembapan "optimal" berhasil menghasilkan status LAYAK');

// 2. Uji Penentuan Dosis & Pengaruh pH (Point 4)
console.log('\n2. Pengujian Penentuan Dosis & Pengaruh pH Media:');
const dosisAwal = DosageService.determineDosage({
  fertilizerCode: 'A2',
  fertilizerName: 'NPK Majemuk',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'optimal',
  leafCondition: 'normal'
});
assert.ok(dosisAwal.amount.includes('5 - 6 gram'), 'Dosis NPK main nursery awal harus mencakup 5-6 g sesuai Kasno & Anggria (2016)');
assert.strictEqual(dosisAwal.phAdjustment, null);
assert.strictEqual(dosisAwal.adjustedFrom, null);
console.log(`   ✓ Dosis NPK Main Nursery Awal terverifikasi: ${dosisAwal.amount}`);

const dosisAsamUrea = DosageService.determineDosage({
  fertilizerCode: 'A1',
  fertilizerName: 'Urea',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'asam',
  leafCondition: 'normal'
});
assert.strictEqual(dosisAsamUrea.level, 'Rendah (Disesuaikan karena pH Asam)');
assert.strictEqual(dosisAsamUrea.adjustedFrom, 'Sedang (Optimum Vegetatif)');
assert.ok(dosisAsamUrea.phAdjustment && dosisAsamUrea.phAdjustment.includes('pH media masam'), 'Harus menyertakan penjelasan penyesuaian pH asam');
assert.ok(dosisAsamUrea.amount.includes('Batas bawah'), 'Harus menyertakan batas bawah takaran pada pH asam');
console.log(`   ✓ Penyesuaian dosis karena pH asam terverifikasi pada Urea: ${dosisAsamUrea.level} (${dosisAsamUrea.amount})`);

// 3. Uji Perhitungan SAW (Skenario Defisiensi Nitrogen & Pilihan Setara)
console.log('\n3. Pengujian Perhitungan SAW - Skenario Defisiensi N:');
const sawN = SawService.calculate({
  leafCondition: 'menguning_merata',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'optimal',
  mediaMoisture: 'optimal'
});

assert.strictEqual(sawN.ranking.length, 5, 'Jumlah alternatif pupuk harus 5');
const topCodes = [sawN.ranking[0].fertilizerCode, sawN.ranking[1].fertilizerCode];
assert.ok(topCodes.includes('A1') && topCodes.includes('A2'), 'Top 2 untuk defisiensi N harus Urea dan NPK');
console.log(`   ✓ Peringkat 1: ${sawN.ranking[0].fertilizerName} (${sawN.ranking[0].score})`);
console.log(`   ✓ Peringkat 2: ${sawN.ranking[1].fertilizerName} (${sawN.ranking[1].score})`);
console.log(`   ✓ Selisih skor: ${Math.abs(sawN.ranking[0].score - sawN.ranking[1].score).toFixed(4)} (< 0.05) -> Pilihan Setara: ${sawN.isEquivalent}`);
assert.strictEqual(sawN.isEquivalent, true, 'Selisih < 0.05 harus memicu status pilihan setara');

// 4. Uji Perhitungan SAW (Skenario Defisiensi Kalium)
console.log('\n4. Pengujian Perhitungan SAW - Skenario Defisiensi K:');
const sawK = SawService.calculate({
  leafCondition: 'menguning_tepi',
  growthPhase: 'main_nursery_lanjut',
  mediaPh: 'optimal',
  mediaMoisture: 'optimal'
});
assert.strictEqual(sawK.ranking[0].fertilizerCode, 'A4', 'Untuk menguning di tepi, KCl harus berada di peringkat 1');
assert.strictEqual(sawK.ranking[0].score, 1.0);
console.log(`   ✓ Peringkat 1: ${sawK.ranking[0].fertilizerName} dengan skor ${sawK.ranking[0].score}`);

// 5. Uji Perhitungan SAW (Skenario Pre-Nursery Normal)
console.log('\n5. Pengujian Perhitungan SAW - Skenario Pre-Nursery Normal:');
const sawPre = SawService.calculate({
  leafCondition: 'normal',
  growthPhase: 'pre_nursery',
  mediaPh: 'optimal',
  mediaMoisture: 'optimal'
});
assert.strictEqual(sawPre.ranking[0].fertilizerCode, 'A5', 'Untuk pre-nursery daun normal, POC harus menjadi peringkat 1');
assert.strictEqual(sawPre.ranking[0].score, 1.0);
console.log(`   ✓ Peringkat 1: ${sawPre.ranking[0].fertilizerName} dengan skor ${sawPre.ranking[0].score}`);

// 6. Uji Perhitungan SAW Ketat (Skenario Defisiensi Fosfat, Point 3)
console.log('\n6. Pengujian Perhitungan SAW Ketat - Skenario Defisiensi P:');
const sawP = SawService.calculate({
  leafCondition: 'pucat_kerdil',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'asam',
  mediaMoisture: 'optimal'
});

assert.strictEqual(sawP.ranking[0].fertilizerCode, 'A2', 'Peringkat 1 harus NPK (A2)');
assert.ok(Math.abs(sawP.ranking[0].score - 0.85) < 1e-9, 'Skor presisi penuh peringkat 1 harus mendekati 0.85');
assert.strictEqual(Number(sawP.ranking[0].score.toFixed(4)), 0.85, 'Skor tampilan bulat peringkat 1 harus 0.85');
assert.strictEqual(sawP.ranking[1].fertilizerCode, 'A3', 'Peringkat 2 harus SP-36 (A3)');
assert.ok(Math.abs(sawP.ranking[1].score - 0.83) < 1e-9, 'Skor presisi penuh peringkat 2 harus mendekati 0.83');
assert.strictEqual(Number(sawP.ranking[1].score.toFixed(4)), 0.83, 'Skor tampilan bulat peringkat 2 harus 0.83');
assert.strictEqual(sawP.isEquivalent, true, 'isEquivalent harus true karena selisih 0.02 < 0.05');
console.log(`   ✓ Peringkat 1: ${sawP.ranking[0].fertilizerName} (${sawP.ranking[0].score.toFixed(4)})`);
console.log(`   ✓ Peringkat 2: ${sawP.ranking[1].fertilizerName} (${sawP.ranking[1].score.toFixed(4)})`);
console.log(`   ✓ Selisih 0.02 (< 0.05) -> isEquivalent: ${sawP.isEquivalent} teruji ketat`);

// 7. Uji Perhitungan Normalisasi Kriteria Cost (min/x) vs Benefit (x/max)
console.log('\n7. Pengujian Kriteria Cost vs Benefit:');
// Ubah kriteria C3 menjadi bertipe 'cost' sementara untuk pengujian
db.prepare("UPDATE criteria SET type = 'cost' WHERE code = 'C3'").run();

const sawCostTest = SawService.calculate({
  leafCondition: 'normal',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'optimal',
  mediaMoisture: 'optimal'
});

// Pada kriteria cost, skor terkecil menghasilkan nilai normalisasi 1.0 (min / min = 1)
const c3Scores = sawCostTest.decisionMatrix.map(row => row.scores.C3);
const minC3 = Math.min(...c3Scores);
for (const row of sawCostTest.decisionMatrix) {
  const normVal = sawCostTest.normalizedMatrix.find(r => r.fertilizerCode === row.fertilizerCode).values.C3;
  const expected = minC3 / row.scores.C3;
  assert.ok(Math.abs(normVal - expected) < 1e-12, `Normalisasi cost presisi penuh untuk skor ${row.scores.C3} harus ${expected}`);
  assert.strictEqual(Number(normVal.toFixed(4)), Number(expected.toFixed(4)), `Normalisasi cost tampilan untuk skor ${row.scores.C3} harus ${expected.toFixed(4)}`);
}
console.log('   ✓ Kriteria cost berhasil dinormalisasi dengan formula min(x)/x');

// Kembalikan kriteria C3 menjadi bertipe 'benefit'
db.prepare("UPDATE criteria SET type = 'benefit' WHERE code = 'C3'").run();
const sawBenefitTest = SawService.calculate({
  leafCondition: 'normal',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'optimal',
  mediaMoisture: 'optimal'
});
const maxC3 = Math.max(...sawBenefitTest.decisionMatrix.map(r => r.scores.C3));
for (const row of sawBenefitTest.decisionMatrix) {
  const normVal = sawBenefitTest.normalizedMatrix.find(r => r.fertilizerCode === row.fertilizerCode).values.C3;
  const expected = row.scores.C3 / maxC3;
  assert.ok(Math.abs(normVal - expected) < 1e-12, `Normalisasi benefit presisi penuh untuk skor ${row.scores.C3} harus ${expected}`);
  assert.strictEqual(Number(normVal.toFixed(4)), Number(expected.toFixed(4)), `Normalisasi benefit tampilan untuk skor ${row.scores.C3} harus ${expected.toFixed(4)}`);
}
console.log('   ✓ Kriteria benefit berhasil dinormalisasi dengan formula x/max(x)');
assert.strictEqual(SawService.EQUIVALENCE_THRESHOLD, 0.05);
console.log('   ✓ EQUIVALENCE_THRESHOLD terdefinisi sebagai konstanta bernama');

console.log('\n=== SEMUA 7 UJI PENGUJIAN METODE SAW DAN ATURAN DOSIS BERHASIL 100%! ===');
