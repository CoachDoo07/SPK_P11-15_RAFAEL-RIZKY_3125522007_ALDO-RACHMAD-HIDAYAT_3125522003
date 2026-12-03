process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';

const assert = require('assert');
const { seedDatabase } = require('../src/config/seed');
seedDatabase(true);

const DosageService = require('../src/services/dosageService');

console.log('=== MEMULAI PENGUJIAN UNIT ATURAN DOSIS (DOSAGE SERVICE) ===\n');

// 1. Pengujian Timing Check
console.log('1. Pengujian Aturan Kelayakan Waktu (Timing Check):');
const tunda = DosageService.checkTimingSuitability('terlalu_basah');
assert.strictEqual(tunda.status, 'TUNDA');
assert.strictEqual(tunda.allowRanking, false);
assert.ok(tunda.actionGuidance.includes('Tunda'));

const siram = DosageService.checkTimingSuitability('rendah');
assert.strictEqual(siram.status, 'SIRAM_DAHULU');
assert.strictEqual(siram.allowRanking, true);
assert.ok(siram.actionGuidance.includes('penyiraman'));

const layak = DosageService.checkTimingSuitability('optimal');
assert.strictEqual(layak.status, 'LAYAK');
assert.strictEqual(layak.allowRanking, true);
console.log('   ✓ Status TUNDA, SIRAM_DAHULU, dan LAYAK sesuai spesifikasi');

// 2. Pengujian Aturan Dosis NPK Main Nursery Awal (Literatur Kasno & Anggria, 2016)
console.log('\n2. Pengujian Dosis NPK Main Nursery Awal (Satu-satunya yang verified=true):');
const npkOpt = DosageService.determineDosage({
  fertilizerCode: 'A2',
  fertilizerName: 'NPK Majemuk',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'optimal'
});
assert.strictEqual(npkOpt.fertilizerCode, 'A2');
assert.strictEqual(npkOpt.fertilizerName, 'NPK Majemuk');
assert.strictEqual(npkOpt.verified, true, 'NPK main nursery awal harus verified: true sesuai Kasno & Anggria (2016)');
assert.ok(npkOpt.amount.includes('5 - 6 gram'), 'Takaran harus 5-6 g/bibit');
assert.strictEqual(npkOpt.phAdjustment, null);
assert.strictEqual(npkOpt.adjustedFrom, null);
console.log('   ✓ Dosis NPK Main Nursery Awal: verified=true, 5-6 gram/bibit');

// 3. Pengujian Penyesuaian pH Asam pada Urea dan Tanpa Penyesuaian pada NPK/pH Basa
console.log('\n3. Pengujian Penyesuaian pH Media pada Urea dan NPK:');
const ureaAsam = DosageService.determineDosage({
  fertilizerCode: 'A1',
  fertilizerName: 'Urea',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'asam'
});
assert.strictEqual(ureaAsam.level, 'Rendah (Disesuaikan karena pH Asam)');
assert.strictEqual(ureaAsam.adjustedFrom, 'Sedang (Optimum Vegetatif)');
assert.ok(ureaAsam.amount.includes('Batas bawah'));
assert.ok(ureaAsam.phAdjustment.includes('pH media masam'));
assert.strictEqual(ureaAsam.verified, false);

const npkAsam = DosageService.determineDosage({
  fertilizerCode: 'A2',
  fertilizerName: 'NPK Majemuk',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'asam'
});
// NPK tidak bereaksi masam, sehingga dosis tidak diturunkan
assert.strictEqual(npkAsam.level, 'Sedang (Optimum Vegetatif)');
assert.strictEqual(npkAsam.adjustedFrom, null);
assert.strictEqual(npkAsam.phAdjustment, null);
assert.strictEqual(npkAsam.verified, false, 'Setelah kondisi pH tidak optimal, verified harus false');

const npkBasa = DosageService.determineDosage({
  fertilizerCode: 'A2',
  fertilizerName: 'NPK Majemuk',
  growthPhase: 'main_nursery_awal',
  mediaPh: 'basa'
});
// Pada pH basa tidak ada penurunan dosis massal tanpa dasar
assert.strictEqual(npkBasa.level, 'Sedang (Optimum Vegetatif)');
assert.strictEqual(npkBasa.adjustedFrom, null);
assert.strictEqual(npkBasa.phAdjustment, null);
console.log('   ✓ Penyesuaian pH asam hanya diterapkan pada pupuk bereaksi asam (Urea), NPK tidak diubah dan verified=false');

// 4. Pengujian Pre-Nursery Konsistensi Konsentrasi & Angka Dosis (Point 17)
console.log('\n4. Pengujian Konsistensi Konsentrasi Larutan Pre-Nursery:');
const npkPre = DosageService.determineDosage({
  fertilizerCode: 'A2',
  growthPhase: 'pre_nursery',
  mediaPh: 'optimal'
});
assert.strictEqual(npkPre.verified, false, 'Pre-nursery berstatus verified: false (rancangan awal)');
assert.ok(npkPre.amount.includes('0.2%'), 'Harus konsisten konsentrasi larutan 0.2%');
assert.ok(npkPre.amount.includes('0.2 - 0.3 g NPK/bibit'), 'Harus konsisten setara 0.2 - 0.3 g NPK/bibit');

const ureaPre = DosageService.determineDosage({
  fertilizerCode: 'A1',
  growthPhase: 'pre_nursery',
  mediaPh: 'optimal'
});
assert.strictEqual(ureaPre.verified, false);
assert.ok(ureaPre.amount.includes('0.1% - 0.2%'));
assert.ok(ureaPre.amount.includes('0.1 - 0.2 g Urea/bibit'));
console.log('   ✓ Takaran pre-nursery NPK & Urea konsisten antara konsentrasi dan gram per bibit');

// 5. Pengujian Status verified: false pada Pupuk & Fase Lainnya (Point 16)
console.log('\n5. Pengujian Flag verified: false pada Aturan Rancangan Awal:');
const sp36 = DosageService.determineDosage({ fertilizerCode: 'A3', growthPhase: 'main_nursery_awal', mediaPh: 'optimal' });
const kcl = DosageService.determineDosage({ fertilizerCode: 'A4', growthPhase: 'main_nursery_lanjut', mediaPh: 'optimal' });
const poc = DosageService.determineDosage({ fertilizerCode: 'A5', growthPhase: 'main_nursery_awal', mediaPh: 'optimal' });

assert.strictEqual(sp36.verified, false);
assert.strictEqual(kcl.verified, false);
assert.strictEqual(poc.verified, false);
console.log('   ✓ SP-36, KCl, dan POC terkonfirmasi berstatus verified: false (rancangan awal)');

// 6. Pengujian Catatan Pupuk Pengasam pada pH Asam:
console.log('\n6. Pengujian Catatan Pupuk Pengasam pada pH Asam:');
assert.ok(!sp36.agronomicNotes.toLowerCase().includes('pengasam'), 'SP-36 tidak boleh diklaim sebagai pupuk pengasam');
assert.ok(ureaAsam.phAdjustment.includes('reaksi Urea'), 'phAdjustment harus menjelaskan reaksi asam Urea');
console.log('   ✓ SP-36 bersih dari klaim pupuk pengasam tanah dan Urea teridentifikasi tepat');

// 7. Pengujian Penyesuaian pH pada POC (Pupuk Organik Cair)
console.log('\n7. Pengujian Penyesuaian pH pada POC:');
const pocAsam = DosageService.determineDosage({
  fertilizerCode: 'A5',
  growthPhase: 'main_nursery_lanjut',
  mediaPh: 'asam'
});
// POC bukan pupuk pengasam tanah, sehingga dosis tidak diturunkan
assert.strictEqual(pocAsam.level, 'Tinggi / Standar Lanjut');
assert.strictEqual(pocAsam.adjustedFrom, null);
assert.strictEqual(pocAsam.phAdjustment, null);
console.log('   ✓ POC tidak diturunkan dosisnya pada media masam');

// 8. Pengujian Penolakan Kode Pupuk atau Fase Tidak Dikenal (Hapus Fallback Diam-diam)
console.log('\n8. Pengujian Penolakan Kode Pupuk dan Fase Tidak Dikenal:');
assert.throws(() => {
  DosageService.determineDosage({
    fertilizerCode: 'UNKNOWN_99',
    fertilizerName: 'Pupuk Misterius',
    growthPhase: 'main_nursery_awal',
    mediaPh: 'optimal'
  });
}, /Kode pupuk 'UNKNOWN_99' tidak dikenal/, 'Harus melempar error saat kode pupuk tidak dikenal');

assert.throws(() => {
  DosageService.determineDosage({
    fertilizerCode: 'A1',
    growthPhase: 'fase_tidak_valid',
    mediaPh: 'optimal'
  });
}, /Fase bibit 'fase_tidak_valid' tidak dikenal/, 'Harus melempar error saat fase bibit tidak dikenal');
console.log('   ✓ Kode pupuk dan fase tidak dikenal berhasil melempar Error yang jelas tanpa fallback diam-diam');

console.log('\n=== SEMUA 8 PENGUJIAN DOSAGE SERVICE BERHASIL 100%! ===\n');
