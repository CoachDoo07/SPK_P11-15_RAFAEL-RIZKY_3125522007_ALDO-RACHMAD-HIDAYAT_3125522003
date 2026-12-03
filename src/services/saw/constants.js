/**
 * Konstanta domain mesin perhitungan SAW (Simple Additive Weighting).
 * Tidak memiliki dependensi terhadap database, HTTP request, atau view.
 */

const VERSI_MESIN = '1.0.0';

/**
 * Toleransi penjumlahan bobot kriteria terhadap nilai tepat 1.0.
 * Ditetapkan 1e-6 (sebelumnya 0.001 di SettingsController) agar selaras dengan
 * batas akurasi pembandingan terhadap Excel (0,000001) sekaligus menoleransi
 * galat representasi floating-point IEEE-754 pada input desimal wajar.
 */
const WEIGHT_TOLERANCE = 1e-6;

/**
 * Toleransi penyamaan skor akhir (tie) antar alternatif.
 * Dua skor dengan |V_a - V_b| <= 1e-9 dianggap identik dan memperoleh rank yang sama.
 */
const TIE_TOLERANCE = 1e-9;

/**
 * Ambang batas selisih skor untuk "Pilihan Setara" (dapat dioverride via env).
 */
function getEquivalenceThreshold() {
  if (process.env.EQUIVALENCE_THRESHOLD !== undefined && process.env.EQUIVALENCE_THRESHOLD !== '') {
    const parsed = parseFloat(process.env.EQUIVALENCE_THRESHOLD);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return 0.05;
}

const EQUIVALENCE_THRESHOLD = getEquivalenceThreshold();

const MIN_ALTERNATIVES = 2;
const ALLOWED_DIRECTIONS = ['benefit', 'cost'];
const PROJECT_VALUE_RANGE = { min: 1, max: 5 };
const DEFAULT_FALLBACK_MAX = 1e6;

module.exports = {
  VERSI_MESIN,
  WEIGHT_TOLERANCE,
  TIE_TOLERANCE,
  EQUIVALENCE_THRESHOLD,
  getEquivalenceThreshold,
  MIN_ALTERNATIVES,
  ALLOWED_DIRECTIONS,
  PROJECT_VALUE_RANGE,
  DEFAULT_FALLBACK_MAX
};
