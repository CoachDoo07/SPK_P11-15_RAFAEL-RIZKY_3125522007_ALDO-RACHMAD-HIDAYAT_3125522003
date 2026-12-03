/**
 * Implementasi SAW independen dan naif untuk pembanding (crosscheck) mesin utama.
 * ATURAN KETAT: File ini TIDAK BOLEH mengimpor modul apa pun dari folder src/.
 */

function referenceComputeSaw({ criteria, alternatives, values }) {
  if (!Array.isArray(criteria) || criteria.length === 0) {
    throw new Error('Kriteria tidak boleh kosong.');
  }
  if (!Array.isArray(alternatives) || alternatives.length < 2) {
    throw new Error('Minimal 2 alternatif diperlukan.');
  }

  let weightSum = 0;
  for (let i = 0; i < criteria.length; i++) {
    const c = criteria[i];
    const w = c.weight;
    if (typeof w !== 'number' || !Number.isFinite(w) || w < 0) {
      throw new Error(`Bobot kriteria ${c.code} tidak valid.`);
    }
    if (c.direction !== 'benefit' && c.direction !== 'cost') {
      throw new Error(`Arah kriteria ${c.code} harus benefit atau cost.`);
    }
    weightSum += w;
  }
  if (Math.abs(weightSum - 1) > 1e-6) {
    throw new Error(`Total bobot harus 1 (aktual: ${weightSum}).`);
  }

  // 1. Cari referensi max (benefit) dan min (cost) per kriteria secara naif
  const references = {};
  for (let j = 0; j < criteria.length; j++) {
    const crit = criteria[j];
    let extreme = crit.direction === 'cost' ? Infinity : -Infinity;
    for (let i = 0; i < alternatives.length; i++) {
      const alt = alternatives[i];
      const val = values[alt.code] && values[alt.code][crit.code];
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        throw new Error(`Nilai tidak valid pada (${alt.code}, ${crit.code}).`);
      }
      if (crit.direction === 'cost' && val <= 0) {
        throw new Error(`Nilai cost <= 0 pada (${alt.code}, ${crit.code}).`);
      }
      if (crit.direction === 'cost') {
        if (val < extreme) extreme = val;
      } else {
        if (val > extreme) extreme = val;
      }
    }
    if (crit.direction === 'benefit' && extreme <= 0) {
      throw new Error(`Nilai maksimum benefit <= 0 pada kriteria ${crit.code}.`);
    }
    references[crit.code] = extreme;
  }

  // 2. Normalisasi & kontribusi & skor total V
  const normalized = {};
  const contributions = {};
  const scores = {};
  const list = [];

  for (let i = 0; i < alternatives.length; i++) {
    const alt = alternatives[i];
    normalized[alt.code] = {};
    contributions[alt.code] = {};
    let total = 0;

    for (let j = 0; j < criteria.length; j++) {
      const crit = criteria[j];
      const x = values[alt.code][crit.code];
      const ref = references[crit.code];
      const r = crit.direction === 'cost' ? ref / x : x / ref;
      const c = r * crit.weight;
      normalized[alt.code][crit.code] = r;
      contributions[alt.code][crit.code] = c;
      total += c;
    }

    scores[alt.code] = total;
    list.push({ code: alt.code, name: alt.name, score: total, idx: i });
  }

  // 3. Pengurutan menurun & competition ranking dengan toleransi tie 1e-9
  list.sort((a, b) => {
    const diff = b.score - a.score;
    if (Math.abs(diff) <= 1e-9) return a.idx - b.idx;
    return diff;
  });

  let anchor = list[0].score;
  list[0].rank = 1;
  for (let i = 1; i < list.length; i++) {
    if (Math.abs(anchor - list[i].score) <= 1e-9) {
      list[i].rank = list[i - 1].rank;
    } else {
      list[i].rank = i + 1;
      anchor = list[i].score;
    }
  }

  const ranking = list.map(item => ({
    code: item.code,
    name: item.name,
    score: item.score,
    rank: item.rank
  }));

  return {
    references,
    normalized,
    contributions,
    scores,
    ranking
  };
}

if (require.main === module) {
  const sample = referenceComputeSaw({
    criteria: [
      { code: 'Harga', direction: 'cost', weight: 0.30 },
      { code: 'Kualitas', direction: 'benefit', weight: 0.30 },
      { code: 'Ketepatan', direction: 'benefit', weight: 0.25 },
      { code: 'Layanan', direction: 'benefit', weight: 0.15 }
    ],
    alternatives: [
      { code: 'A1', name: 'A1' },
      { code: 'A2', name: 'A2' },
      { code: 'A3', name: 'A3' },
      { code: 'A4', name: 'A4' }
    ],
    values: {
      A1: { Harga: 95, Kualitas: 82, Ketepatan: 90, Layanan: 78 },
      A2: { Harga: 105, Kualitas: 90, Ketepatan: 88, Layanan: 85 },
      A3: { Harga: 88, Kualitas: 78, Ketepatan: 80, Layanan: 75 },
      A4: { Harga: 100, Kualitas: 86, Ketepatan: 92, Layanan: 82 }
    }
  });
  console.log('Reference SAW P12:', sample.ranking);
}

module.exports = { referenceComputeSaw };
