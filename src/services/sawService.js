const db = require('../config/database');

// Ambang batas selisih skor preferensi untuk status rekomendasi setara
const EQUIVALENCE_THRESHOLD = process.env.EQUIVALENCE_THRESHOLD ? parseFloat(process.env.EQUIVALENCE_THRESHOLD) : 0.05;

/**
 * Service Perhitungan SPK Metode SAW (Simple Additive Weighting)
 * 
 * Tahapan SAW:
 * 1. Penyusunan Matriks Keputusan (X) berdasarkan nilai kecocokan skala 1 - 5.
 * 2. Penentuan Nilai Maksimum (Benefit) atau Minimum (Cost) untuk setiap kriteria.
 * 3. Normalisasi Matriks Keputusan (R):
 *    - Kriteria Benefit : r_ij = x_ij / max(x_j)
 *    - Kriteria Cost    : r_ij = min(x_j) / x_ij
 * 4. Perhitungan Nilai Preferensi / Skor Akhir (V): V_i = sum(w_j * r_ij)
 *    (Penjumlahan dilakukan tanpa pembulatan awal agar presisi matematis terjaga).
 * 5. Perangkingan alternatif dari nilai preferensi tertinggi ke terendah.
 * 6. Pengecekan Pilihan Setara: jika |V_1 - V_2| < EQUIVALENCE_THRESHOLD (default 0.05).
 * 
 * Catatan Arsitektur & Agronomi (Kriteria C4 / terlalu_basah):
 * Sebanyak 5 baris data matriks kecocokan untuk C4 dengan subkriteria 'terlalu_basah'
 * tetap dipertahankan di basis data demi kelengkapan relasi matriks kecocokan (5 alternatif x seluruh subkriteria).
 * Namun dalam alur sistem, baris tersebut tidak pernah diproses oleh SawService.calculate()
 * karena aturan kelayakan waktu (Timing Suitability) langsung menetapkan status TUNDA
 * dan menghentikan proses sebelum perhitungan SAW demi mencegah pencucian hara (leaching).
 */
class SawService {
  static get EQUIVALENCE_THRESHOLD() {
    return EQUIVALENCE_THRESHOLD;
  }

  /**
   * Mengambil data kriteria dan bobot dari database
   */
  static getCriteria() {
    return db.prepare('SELECT * FROM criteria ORDER BY code ASC').all();
  }

  /**
   * Mengambil data seluruh alternatif pupuk
   */
  static getFertilizers() {
    return db.prepare('SELECT * FROM fertilizers ORDER BY code ASC').all();
  }

  /**
   * Mengambil nilai kecocokan spesifik untuk pupuk dan subkriteria tertentu.
   * Melempar error jika baris matriks tidak ditemukan (Point 6).
   */
  static getSuitabilityScore(criteriaCode, subcriteriaCode, fertilizerCode) {
    const row = db.prepare(`
      SELECT score, rationale 
      FROM suitability_matrix 
      WHERE criteria_code = ? AND subcriteria_code = ? AND fertilizer_code = ?
    `).get(criteriaCode, subcriteriaCode, fertilizerCode);

    if (!row) {
      throw new Error(`Data nilai kecocokan tidak ditemukan untuk kriteria '${criteriaCode}', subkriteria '${subcriteriaCode}', pupuk '${fertilizerCode}'.`);
    }

    return { score: row.score, rationale: row.rationale };
  }

  /**
   * Eksekusi Perhitungan SAW Lengkap
   * @param {object} inputConditions - { leafCondition, growthPhase, mediaPh, mediaMoisture }
   * @returns {object} hasil perhitungan SAW lengkap
   */
  static calculate(inputConditions) {
    const { leafCondition, growthPhase, mediaPh, mediaMoisture } = inputConditions;

    const criteriaList = this.getCriteria();
    const fertilizers = this.getFertilizers();

    // Mapping kriteria ke subkriteria yang dipilih pengguna
    const selectedSubcriteria = {
      C1: leafCondition,
      C2: growthPhase,
      C3: mediaPh,
      C4: mediaMoisture
    };

    // 1. Matriks Keputusan (X) & Penentuan Batas Ekstrem (Max / Min)
    const decisionMatrix = [];
    const maxPerCriteria = {};
    const minPerCriteria = {};

    for (const crit of criteriaList) {
      maxPerCriteria[crit.code] = 0;
      minPerCriteria[crit.code] = Infinity;
    }

    for (const fert of fertilizers) {
      const rowScores = {};
      const rowRationales = {};

      for (const crit of criteriaList) {
        const subCode = selectedSubcriteria[crit.code];
        const { score, rationale } = this.getSuitabilityScore(crit.code, subCode, fert.code);
        rowScores[crit.code] = score;
        rowRationales[crit.code] = rationale;

        if (score > maxPerCriteria[crit.code]) {
          maxPerCriteria[crit.code] = score;
        }
        if (score < minPerCriteria[crit.code]) {
          minPerCriteria[crit.code] = score;
        }
      }

      decisionMatrix.push({
        fertilizerCode: fert.code,
        fertilizerName: fert.name,
        category: fert.category,
        nutrientContent: fert.nutrient_content,
        scores: rowScores,
        rationales: rowRationales
      });
    }

    // 2. Normalisasi Matriks (R)
    // Sesuai kriteria:
    // - Benefit: r_ij = x_ij / max(x_j)
    // - Cost   : r_ij = min(x_j) / x_ij
    const normalizedMatrix = [];
    const rawNormalized = [];

    for (const row of decisionMatrix) {
      const normValues = {};
      const rawRowNorm = {};

      for (const crit of criteriaList) {
        const isCost = (crit.type || '').toLowerCase() === 'cost';
        let normVal;

        if (isCost) {
          const minVal = minPerCriteria[crit.code] !== Infinity ? minPerCriteria[crit.code] : 1;
          normVal = minVal / (row.scores[crit.code] || 1);
        } else {
          const maxVal = maxPerCriteria[crit.code] || 1;
          normVal = row.scores[crit.code] / maxVal;
        }

        rawRowNorm[crit.code] = normVal;
        // Pembulatan hanya untuk kebutuhan display tampilan tabel
        normValues[crit.code] = Number(normVal.toFixed(4));
      }

      rawNormalized.push({
        fertilizerCode: row.fertilizerCode,
        values: rawRowNorm
      });

      normalizedMatrix.push({
        fertilizerCode: row.fertilizerCode,
        fertilizerName: row.fertilizerName,
        values: normValues
      });
    }

    // 3. Matriks Terbobot & Perhitungan Nilai Preferensi (V)
    // V_i = sum(w_j * r_ij)
    // Menjumlahkan nilai murni unrounded agar tidak terjadi deviasi akumulasi pembulatan
    const weights = {};
    criteriaList.forEach(c => { weights[c.code] = c.weight; });

    const weightedMatrix = [];
    const ranking = [];

    for (let i = 0; i < normalizedMatrix.length; i++) {
      const normRow = normalizedMatrix[i];
      const rawNormRow = rawNormalized[i];
      let finalScore = 0;
      const weightedRow = {};

      for (const crit of criteriaList) {
        const w = weights[crit.code];
        const rawR = rawNormRow.values[crit.code];
        const weightedVal = w * rawR;
        weightedRow[crit.code] = Number(weightedVal.toFixed(4));
        finalScore += weightedVal;
      }

      const fertDetail = fertilizers.find(f => f.code === normRow.fertilizerCode);

      weightedMatrix.push({
        fertilizerCode: normRow.fertilizerCode,
        fertilizerName: normRow.fertilizerName,
        values: weightedRow
      });

      ranking.push({
        fertilizerCode: normRow.fertilizerCode,
        fertilizerName: normRow.fertilizerName,
        category: fertDetail ? fertDetail.category : '',
        nutrientContent: fertDetail ? fertDetail.nutrient_content : '',
        score: Number(finalScore.toFixed(4)),
        scorePercent: Number((finalScore * 100).toFixed(2))
      });
    }

    // Urutkan ranking dari skor tertinggi ke terendah
    ranking.sort((a, b) => b.score - a.score);

    // Tambahkan nomor peringkat
    ranking.forEach((item, index) => {
      item.rank = index + 1;
    });

    // 4. Pengecekan Pilihan Setara (Tie-Breaking Rule)
    let isEquivalent = false;
    let equivalenceDetails = null;

    if (ranking.length >= 2) {
      const top1 = ranking[0];
      const top2 = ranking[1];
      const diff = Number(Math.abs(top1.score - top2.score).toFixed(4));

      if (diff < EQUIVALENCE_THRESHOLD) {
        isEquivalent = true;
        equivalenceDetails = {
          fertilizer1: top1,
          fertilizer2: top2,
          difference: diff,
          threshold: EQUIVALENCE_THRESHOLD,
          message: `Rekomendasi Setara: Alternatif ${top1.fertilizerName} (Skor: ${top1.score}) dan ${top2.fertilizerName} (Skor: ${top2.score}) memiliki selisih nilai sangat tipis (${diff} < ${EQUIVALENCE_THRESHOLD}). Keduanya berstatus setara dan dapat dipilih sesuai ketersediaan stok di gudang pembibitan.`
        };
      }
    }

    return {
      criteriaList,
      weights,
      selectedSubcriteria,
      decisionMatrix,
      maxPerCriteria,
      minPerCriteria,
      normalizedMatrix,
      weightedMatrix,
      ranking,
      topAlternative: ranking[0],
      isEquivalent,
      equivalenceDetails
    };
  }
}

module.exports = SawService;
