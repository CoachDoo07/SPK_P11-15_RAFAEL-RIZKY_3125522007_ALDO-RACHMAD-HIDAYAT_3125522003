const {
  VERSI_MESIN,
  WEIGHT_TOLERANCE,
  TIE_TOLERANCE,
  getEquivalenceThreshold
} = require('./constants');
const { validateSawInput } = require('./validator');

/**
 * Fungsi murni perhitungan metode Simple Additive Weighting (SAW).
 * Seluruh operasi dilakukan dalam presisi penuh floating-point IEEE-754 tanpa pembulatan internal.
 *
 * @param {object} params
 * @param {Array<{code: string, name?: string, direction: 'benefit'|'cost', weight: number, unit?: string}>} params.criteria
 * @param {Array<{code: string, name: string}>} params.alternatives
 * @param {Record<string, Record<string, number>>} params.values - Matriks nilai x_ij: values[altCode][critCode]
 * @param {object} [params.valueRange] - Opsional batas rentang { min, max }
 * @param {number} [params.weightTolerance] - Opsional toleransi bobot (default WEIGHT_TOLERANCE = 1e-6)
 * @param {number} [params.tieTolerance] - Opsional toleransi skor sama (default TIE_TOLERANCE = 1e-9)
 * @param {number} [params.equivalenceThreshold] - Opsional ambang pilihan setara (default EQUIVALENCE_THRESHOLD = 0.05)
 * @returns {object} hasil perhitungan lengkap dalam presisi penuh
 */
function computeSaw({
  criteria,
  alternatives,
  values,
  valueRange = null,
  weightTolerance = WEIGHT_TOLERANCE,
  tieTolerance = TIE_TOLERANCE,
  equivalenceThreshold = getEquivalenceThreshold()
}) {
  const validated = validateSawInput({
    criteria,
    alternatives,
    values,
    valueRange,
    weightTolerance
  });

  const cleanCriteria = validated.criteria;
  const cleanAlternatives = validated.alternatives;
  const cleanValues = validated.values;

  // 1. Hitung nilai referensi tiap kriteria (benefit = max, cost = min)
  const references = {};
  const referenceDetails = {};
  const maxPerCriteria = {};
  const minPerCriteria = {};

  for (const crit of cleanCriteria) {
    const colValues = cleanAlternatives.map(alt => cleanValues[alt.code][crit.code]);
    const maxVal = Math.max(...colValues);
    const minVal = Math.min(...colValues);
    const refVal = crit.direction === 'cost' ? minVal : maxVal;

    maxPerCriteria[crit.code] = maxVal;
    minPerCriteria[crit.code] = minVal;
    references[crit.code] = refVal;
    referenceDetails[crit.code] = {
      code: crit.code,
      direction: crit.direction,
      referenceType: crit.direction === 'cost' ? 'min' : 'max',
      value: refVal,
      max: maxVal,
      min: minVal
    };
  }

  // 2. Matriks normalisasi r (benefit: r = x/max, cost: r = min/x) dalam presisi penuh
  const normalized = {};
  for (const alt of cleanAlternatives) {
    normalized[alt.code] = {};
    for (const crit of cleanCriteria) {
      const x = cleanValues[alt.code][crit.code];
      const ref = references[crit.code];
      normalized[alt.code][crit.code] = crit.direction === 'cost' ? ref / x : x / ref;
    }
  }

  // 3. Matriks kontribusi c = r * w dan skor akhir V = sum(c) dalam presisi penuh
  const contributions = {};
  const scores = {};
  const unsortedRanking = [];

  cleanAlternatives.forEach((alt, inputIndex) => {
    contributions[alt.code] = {};
    let totalScore = 0;

    for (const crit of cleanCriteria) {
      const c = normalized[alt.code][crit.code] * crit.weight;
      contributions[alt.code][crit.code] = c;
      totalScore += c;
    }

    scores[alt.code] = totalScore;
    unsortedRanking.push({
      ...alt,
      code: alt.code,
      name: alt.name,
      score: totalScore,
      scorePercent: totalScore * 100,
      rank: 0,
      isTied: false,
      tiedWith: [],
      _inputIndex: inputIndex
    });
  });

  // 4. Pengurutan menurun berdasarkan skor; pertahankan urutan input bila selisih dalam TIE_TOLERANCE
  const ranking = [...unsortedRanking].sort((a, b) => {
    const diff = b.score - a.score;
    if (Math.abs(diff) <= tieTolerance) {
      return a._inputIndex - b._inputIndex;
    }
    return diff;
  });

  // 5. Penentuan rank dengan aturan tie (selisih <= 1e-9 -> rank sama, mis. 1, 2, 2, 4)
  let groupAnchorScore = ranking[0].score;
  ranking[0].rank = 1;

  for (let i = 1; i < ranking.length; i++) {
    if (Math.abs(groupAnchorScore - ranking[i].score) <= tieTolerance) {
      ranking[i].rank = ranking[i - 1].rank;
    } else {
      ranking[i].rank = i + 1;
      groupAnchorScore = ranking[i].score;
    }
  }

  // Deteksi kelompok tie & bangun warning "skor sama"
  const rankGroups = new Map();
  for (const item of ranking) {
    if (!rankGroups.has(item.rank)) {
      rankGroups.set(item.rank, []);
    }
    rankGroups.get(item.rank).push(item);
  }

  const warnings = [];
  const tiedGroups = [];
  let hasTie = false;

  for (const [rankNum, groupItems] of rankGroups.entries()) {
    if (groupItems.length > 1) {
      hasTie = true;
      const groupCodes = groupItems.map(item => item.code);
      tiedGroups.push({
        rank: rankNum,
        codes: groupCodes,
        score: groupItems[0].score
      });

      for (const item of groupItems) {
        item.isTied = true;
        item.tiedWith = groupCodes.filter(c => c !== item.code);
      }

      const labels = groupItems.map(item => `${item.code} (${item.name})`).join(', ');
      warnings.push(
        `Skor sama (tie) pada peringkat ${rankNum}: ${labels} memiliki selisih skor <= ${tieTolerance}. Aturan peringkat sama (${rankNum}) diterapkan.`
      );
    }
  }

  // Bersihkan field internal _inputIndex
  for (const item of ranking) {
    delete item._inputIndex;
  }

  // 6. Pengecekan Pilihan Setara (< equivalenceThreshold, default 0.05) dari skor presisi penuh
  let isEquivalent = false;
  let equivalenceDetails = null;

  if (ranking.length >= 2) {
    const top1 = ranking[0];
    const top2 = ranking[1];
    const diff = Math.abs(top1.score - top2.score);

    if (diff < equivalenceThreshold) {
      isEquivalent = true;
      equivalenceDetails = {
        alternative1: top1,
        alternative2: top2,
        difference: diff,
        threshold: equivalenceThreshold,
        message: `Rekomendasi Setara: Alternatif ${top1.name} (Skor: ${top1.score.toFixed(4)}) dan ${top2.name} (Skor: ${top2.score.toFixed(4)}) memiliki selisih nilai sangat tipis (${diff.toFixed(4)} < ${equivalenceThreshold}). Keduanya berstatus setara dan dapat dipilih sesuai ketersediaan stok di gudang pembibitan.`
      };
    }
  }

  const weights = {};
  for (const crit of cleanCriteria) {
    weights[crit.code] = crit.weight;
  }

  return {
    engineVersion: VERSI_MESIN,
    weightTolerance,
    tieTolerance,
    equivalenceThreshold,
    criteria: cleanCriteria,
    alternatives: cleanAlternatives,
    weights,
    values: cleanValues,
    references,
    referenceDetails,
    maxPerCriteria,
    minPerCriteria,
    normalized,
    contributions,
    scores,
    ranking,
    topAlternative: ranking[0],
    hasTie,
    tiedGroups,
    isEquivalent,
    equivalenceDetails,
    warnings
  };
}

module.exports = {
  computeSaw
};
