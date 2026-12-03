const {
  WEIGHT_TOLERANCE,
  MIN_ALTERNATIVES,
  ALLOWED_DIRECTIONS,
  DEFAULT_FALLBACK_MAX
} = require('./constants');

/**
 * Error validasi domain SAW dengan kode aturan (V01-V07) dan pesan terarah.
 */
class SawValidationError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'SawValidationError';
    this.code = code;
    this.details = details;
    this.isDomainError = true;
  }
}

/**
 * Menentukan rentang nilai valid untuk suatu kriteria.
 */
function resolveCriterionRange(criterion, globalValueRange) {
  if (globalValueRange && typeof globalValueRange === 'object') {
    const min = Number.isFinite(globalValueRange.min) ? globalValueRange.min : 0;
    const max = Number.isFinite(globalValueRange.max) ? globalValueRange.max : DEFAULT_FALLBACK_MAX;
    return { min, max, explicit: true };
  }

  if (criterion && (Number.isFinite(criterion.min) || Number.isFinite(criterion.max))) {
    const min = Number.isFinite(criterion.min) ? criterion.min : 0;
    const max = Number.isFinite(criterion.max) ? criterion.max : DEFAULT_FALLBACK_MAX;
    return { min, max, explicit: true };
  }

  if (criterion && typeof criterion.unit === 'string' && /(?:^|\b)1\s*-\s*5(?:\b|$)/i.test(criterion.unit)) {
    return { min: 1, max: 5, explicit: true };
  }

  return { min: 0, max: DEFAULT_FALLBACK_MAX, explicit: false };
}

/**
 * Validasi daftar kriteria dan bobot (V01 & V02).
 * Dapat dipanggil terpisah oleh halaman Pengaturan/Skenario sebelum menyimpan bobot.
 */
function validateCriteriaAndWeights(criteria, options = {}) {
  const tolerance = Number.isFinite(options.weightTolerance) ? options.weightTolerance : WEIGHT_TOLERANCE;

  if (!Array.isArray(criteria) || criteria.length === 0) {
    throw new SawValidationError('V01', 'V01: Daftar kriteria tidak boleh kosong.');
  }

  const seenCritCodes = new Set();
  const normalizedCriteria = [];
  let totalWeight = 0;

  for (const rawCrit of criteria) {
    if (!rawCrit || typeof rawCrit.code !== 'string' || !rawCrit.code.trim()) {
      throw new SawValidationError('V02', 'V02: Setiap kriteria wajib memiliki kode yang valid.');
    }

    const code = rawCrit.code.trim();
    if (seenCritCodes.has(code)) {
      throw new SawValidationError('V02', `V02: Kode kriteria duplikat ditemukan: '${code}'.`, { code });
    }
    seenCritCodes.add(code);

    const rawDir = rawCrit.direction !== undefined ? rawCrit.direction : rawCrit.type;
    const direction = typeof rawDir === 'string' ? rawDir.trim().toLowerCase() : '';
    if (!ALLOWED_DIRECTIONS.includes(direction)) {
      throw new SawValidationError(
        'V02',
        `V02: Arah kriteria '${code}' tidak valid ('${rawDir}'). Arah hanya boleh 'benefit' atau 'cost'.`,
        { code, direction: rawDir }
      );
    }

    const weight = rawCrit.weight;
    if (typeof weight !== 'number' || !Number.isFinite(weight)) {
      throw new SawValidationError(
        'V01',
        `V01: Nilai bobot kriteria '${code}' harus berupa angka terhingga yang valid (ditemukan: ${weight}).`,
        { code, weight }
      );
    }

    if (weight < 0 || weight > 1) {
      throw new SawValidationError(
        'V01',
        `V01: Nilai bobot kriteria '${code}' harus bernilai antara 0 sampai 1 dan tidak boleh bernilai negatif (ditemukan: ${weight}).`,
        { code, weight }
      );
    }

    totalWeight += weight;
    normalizedCriteria.push({
      code,
      name: rawCrit.name ? String(rawCrit.name).trim() : code,
      direction,
      weight,
      unit: rawCrit.unit ? String(rawCrit.unit).trim() : '',
      min: rawCrit.min,
      max: rawCrit.max
    });
  }

  const weightDiff = Math.abs(totalWeight - 1);
  if (weightDiff > tolerance) {
    throw new SawValidationError(
      'V01',
      `V01: Total bobot kriteria harus bernilai tepat 1 dalam toleransi ${tolerance}. Total saat ini: ${Number(totalWeight.toFixed(8))} (selisih ${weightDiff.toExponential(2)}).`,
      { totalWeight, tolerance, difference: weightDiff }
    );
  }

  return { criteria: normalizedCriteria, totalWeight };
}

/**
 * Validasi menyeluruh input mesin SAW (V01-V07).
 */
function validateSawInput({ criteria, alternatives, values, valueRange = null, weightTolerance = WEIGHT_TOLERANCE }) {
  // V07: Minimal 2 alternatif
  if (!Array.isArray(alternatives) || alternatives.length < MIN_ALTERNATIVES) {
    const count = Array.isArray(alternatives) ? alternatives.length : 0;
    throw new SawValidationError(
      'V07',
      `V07: Perbandingan SAW memerlukan minimal ${MIN_ALTERNATIVES} alternatif (saat ini hanya tersedia ${count} alternatif).`,
      { count }
    );
  }

  // V03: Kode alternatif unik & valid
  const seenAltCodes = new Set();
  const normalizedAlternatives = [];
  for (const rawAlt of alternatives) {
    if (!rawAlt || typeof rawAlt.code !== 'string' || !rawAlt.code.trim()) {
      throw new SawValidationError('V03', 'V03: Setiap alternatif wajib memiliki kode yang tidak kosong.');
    }
    const code = rawAlt.code.trim();
    if (seenAltCodes.has(code)) {
      throw new SawValidationError(
        'V03',
        `V03: Kode alternatif harus unik dalam satu proyek. Ditemukan kode duplikat: '${code}'.`,
        { duplicateCode: code }
      );
    }
    seenAltCodes.add(code);
    normalizedAlternatives.push({
      ...rawAlt,
      code,
      name: rawAlt.name ? String(rawAlt.name).trim() : code
    });
  }

  // V01 & V02: Kriteria, arah (benefit/cost), bobot >= 0 dan jumlah bobot = 1
  const { criteria: normalizedCriteria, totalWeight } = validateCriteriaAndWeights(criteria, { weightTolerance });

  // V04: Kelengkapan matriks untuk setiap pasangan (alternatif, kriteria)
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw new SawValidationError(
      'V04',
      'V04: Matriks nilai evaluasi tidak valid atau kosong.'
    );
  }

  const missingPairs = [];
  for (const alt of normalizedAlternatives) {
    const altRow = values[alt.code];
    for (const crit of normalizedCriteria) {
      const cellVal = altRow && typeof altRow === 'object' ? altRow[crit.code] : undefined;
      if (cellVal === undefined || cellVal === null || cellVal === '') {
        missingPairs.push(`${alt.code}-${crit.code}`);
      }
    }
  }

  if (missingPairs.length > 0) {
    throw new SawValidationError(
      'V04',
      `V04: Nilai evaluasi belum lengkap untuk pasangan alternatif-kriteria: ${missingPairs.join(', ')}.`,
      { missingPairs }
    );
  }

  // V05 & V06: Angka terhingga dalam rentang, dan nilai cost > 0 (cegah bagi nol)
  const cleanValues = {};
  for (const alt of normalizedAlternatives) {
    cleanValues[alt.code] = {};
    for (const crit of normalizedCriteria) {
      const rawVal = values[alt.code][crit.code];
      if (typeof rawVal !== 'number' || !Number.isFinite(rawVal)) {
        throw new SawValidationError(
          'V05',
          `V05: Nilai pada pasangan (${alt.code}, ${crit.code}) tidak valid ('${String(rawVal)}'). Nilai harus berupa angka terhingga (bukan teks, NaN, atau Infinity).`,
          { alternativeCode: alt.code, criterionCode: crit.code, value: rawVal }
        );
      }

      // V06 diperiksa sebelum batas bawah rentang agar nilai cost <= 0 selalu menghasilkan error V06 yang spesifik
      if (crit.direction === 'cost' && rawVal <= 0) {
        throw new SawValidationError(
          'V06',
          `V06: Nilai kriteria cost '${crit.code}' pada alternatif '${alt.code}' harus lebih besar dari 0 (ditemukan: ${rawVal}) untuk mencegah pembagian nol.`,
          { alternativeCode: alt.code, criterionCode: crit.code, value: rawVal }
        );
      }

      const range = resolveCriterionRange(crit, valueRange);
      if (rawVal < range.min || rawVal > range.max) {
        throw new SawValidationError(
          'V05',
          `V05: Nilai pada pasangan (${alt.code}, ${crit.code}) bernilai ${rawVal}, berada di luar rentang yang disepakati (${range.min} sampai ${range.max}).`,
          { alternativeCode: alt.code, criterionCode: crit.code, value: rawVal, min: range.min, max: range.max }
        );
      }

      cleanValues[alt.code][crit.code] = rawVal;
    }
  }

  // V06 tambahan: pastikan pembagi benefit (max) > 0 untuk mencegah 0/0
  for (const crit of normalizedCriteria) {
    if (crit.direction === 'benefit') {
      const maxVal = Math.max(...normalizedAlternatives.map(alt => cleanValues[alt.code][crit.code]));
      if (maxVal <= 0) {
        throw new SawValidationError(
          'V06',
          `V06: Nilai maksimum kriteria benefit '${crit.code}' harus lebih besar dari 0 (ditemukan: ${maxVal}) untuk mencegah pembagian nol.`,
          { criterionCode: crit.code, maxVal }
        );
      }
    }
  }

  return {
    criteria: normalizedCriteria,
    alternatives: normalizedAlternatives,
    values: cleanValues,
    totalWeight
  };
}

module.exports = {
  SawValidationError,
  validateCriteriaAndWeights,
  validateSawInput
};
