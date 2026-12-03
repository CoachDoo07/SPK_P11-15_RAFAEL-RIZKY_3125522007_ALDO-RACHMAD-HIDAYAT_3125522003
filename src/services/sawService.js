const db = require('../config/database');
const {
  VERSI_MESIN,
  WEIGHT_TOLERANCE,
  TIE_TOLERANCE,
  PROJECT_VALUE_RANGE,
  getEquivalenceThreshold,
  SawValidationError,
  computeSaw
} = require('./saw');

/**
 * Adapter tipis untuk mengambil data dari SQLite dan memanggil mesin murni computeSaw().
 * Logika matematika SAW berada sepenuhnya di src/services/saw/ tanpa akses DB/HTTP.
 */
class SawService {
  static get EQUIVALENCE_THRESHOLD() {
    return getEquivalenceThreshold();
  }

  static get VERSI_MESIN() {
    return VERSI_MESIN;
  }

  static get WEIGHT_TOLERANCE() {
    return WEIGHT_TOLERANCE;
  }

  static get TIE_TOLERANCE() {
    return TIE_TOLERANCE;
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
   * Melempar error jika baris matriks tidak ditemukan.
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
   * Mengambil seluruh sel matriks kecocokan untuk kombinasi subkriteria yang dipilih.
   * Pasangan yang kosong dibiarkan undefined agar divalidasi oleh aturan V04 di mesin SAW.
   */
  static getMatrixValuesForSelection(criteriaList, fertilizers, selectedSubcriteria) {
    const values = {};
    const rationales = {};

    const stmt = db.prepare(`
      SELECT score, rationale
      FROM suitability_matrix
      WHERE criteria_code = ? AND subcriteria_code = ? AND fertilizer_code = ?
    `);

    for (const fert of fertilizers) {
      values[fert.code] = {};
      rationales[fert.code] = {};

      for (const crit of criteriaList) {
        const subCode = selectedSubcriteria[crit.code];
        if (!subCode) {
          continue;
        }
        const row = stmt.get(crit.code, subCode, fert.code);
        if (row) {
          values[fert.code][crit.code] = row.score;
          rationales[fert.code][crit.code] = row.rationale;
        }
      }
    }

    return { values, rationales };
  }

  /**
   * Adapter perhitungan SAW lengkap dari parameter kondisi input pengguna.
   * Seluruh hasil numerik dipertahankan dalam presisi penuh (pembulatan hanya di view EJS).
   * @param {object} inputConditions - { leafCondition, growthPhase, mediaPh, mediaMoisture }
   * @param {object} [options] - { weightsOverride?: Record<string, number> }
   * @returns {object} hasil perhitungan SAW lengkap (kompatibel dengan controller & view)
   */
  static calculate(inputConditions, options = {}) {
    const { leafCondition, growthPhase, mediaPh, mediaMoisture } = inputConditions || {};
    const weightsOverride = options && options.weightsOverride ? options.weightsOverride : null;

    const criteriaList = this.getCriteria();
    const fertilizers = this.getFertilizers();

    const selectedSubcriteria = {
      C1: leafCondition,
      C2: growthPhase,
      C3: mediaPh,
      C4: mediaMoisture
    };

    const { values, rationales } = this.getMatrixValuesForSelection(
      criteriaList,
      fertilizers,
      selectedSubcriteria
    );

    const domainCriteria = criteriaList.map(c => ({
      code: c.code,
      name: c.name,
      direction: (c.type || '').toLowerCase(),
      weight: weightsOverride && Object.prototype.hasOwnProperty.call(weightsOverride, c.code)
        ? weightsOverride[c.code]
        : c.weight,
      unit: 'skala 1-5'
    }));

    const domainAlternatives = fertilizers.map(f => ({
      code: f.code,
      name: f.name,
      category: f.category,
      nutrientContent: f.nutrient_content
    }));

    const sawOutput = computeSaw({
      criteria: domainCriteria,
      alternatives: domainAlternatives,
      values,
      valueRange: PROJECT_VALUE_RANGE
    });

    const decisionMatrix = fertilizers.map(fert => ({
      fertilizerCode: fert.code,
      fertilizerName: fert.name,
      category: fert.category,
      nutrientContent: fert.nutrient_content,
      scores: { ...sawOutput.values[fert.code] },
      rationales: { ...(rationales[fert.code] || {}) }
    }));

    const normalizedMatrix = fertilizers.map(fert => ({
      fertilizerCode: fert.code,
      fertilizerName: fert.name,
      values: { ...sawOutput.normalized[fert.code] }
    }));

    const weightedMatrix = fertilizers.map(fert => ({
      fertilizerCode: fert.code,
      fertilizerName: fert.name,
      values: { ...sawOutput.contributions[fert.code] }
    }));

    const ranking = sawOutput.ranking.map(item => ({
      fertilizerCode: item.code,
      fertilizerName: item.name,
      category: item.category || '',
      nutrientContent: item.nutrientContent || '',
      score: item.score,
      scorePercent: item.scorePercent,
      rank: item.rank,
      isTied: item.isTied,
      tiedWith: item.tiedWith
    }));

    let equivalenceDetails = null;
    if (sawOutput.isEquivalent && ranking.length >= 2) {
      equivalenceDetails = {
        fertilizer1: ranking[0],
        fertilizer2: ranking[1],
        difference: sawOutput.equivalenceDetails.difference,
        threshold: sawOutput.equivalenceThreshold,
        message: sawOutput.equivalenceDetails.message
      };
    }

    return {
      engineVersion: sawOutput.engineVersion,
      criteriaList,
      weights: sawOutput.weights,
      selectedSubcriteria,
      decisionMatrix,
      maxPerCriteria: sawOutput.maxPerCriteria,
      minPerCriteria: sawOutput.minPerCriteria,
      references: sawOutput.references,
      referenceDetails: sawOutput.referenceDetails,
      normalizedMatrix,
      weightedMatrix,
      normalized: sawOutput.normalized,
      contributions: sawOutput.contributions,
      scores: sawOutput.scores,
      ranking,
      topAlternative: ranking[0],
      hasTie: sawOutput.hasTie,
      tiedGroups: sawOutput.tiedGroups,
      isEquivalent: sawOutput.isEquivalent,
      equivalenceDetails,
      warnings: sawOutput.warnings
    };
  }
}

SawService.SawValidationError = SawValidationError;

module.exports = SawService;
