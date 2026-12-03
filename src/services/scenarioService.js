const db = require('../config/database');
const SawService = require('./sawService');
const DosageService = require('./dosageService');
const { WEIGHT_TOLERANCE, validateCriteriaAndWeights, SawValidationError } = require('./saw');

/**
 * Service manajemen skenario bobot (scenarios & scenario_weights) dan perbandingan antarskenario.
 */
class ScenarioService {
  /**
   * Mengambil seluruh skenario beserta bobot kriteria masing-masing.
   */
  static listAll() {
    const scenarios = db.prepare(`
      SELECT * FROM scenarios
      ORDER BY is_default DESC, id ASC
    `).all();

    const weightsStmt = db.prepare(`
      SELECT sw.criteria_code, sw.weight, c.name as criteria_name, c.type as criteria_type
      FROM scenario_weights sw
      JOIN criteria c ON sw.criteria_code = c.code
      WHERE sw.scenario_id = ?
      ORDER BY sw.criteria_code ASC
    `);

    return scenarios.map(sc => {
      const weightRows = weightsStmt.all(sc.id);
      const weights = {};
      weightRows.forEach(w => {
        weights[w.criteria_code] = w.weight;
      });
      return {
        ...sc,
        weightRows,
        weights
      };
    });
  }

  /**
   * Mengambil satu skenario berdasarkan ID beserta bobotnya.
   */
  static getById(id) {
    const numId = parseInt(id, 10);
    if (!Number.isInteger(numId) || numId <= 0) {
      return null;
    }
    const sc = db.prepare('SELECT * FROM scenarios WHERE id = ?').get(numId);
    if (!sc) {
      return null;
    }

    const weightRows = db.prepare(`
      SELECT sw.criteria_code, sw.weight, c.name as criteria_name, c.type as criteria_type
      FROM scenario_weights sw
      JOIN criteria c ON sw.criteria_code = c.code
      WHERE sw.scenario_id = ?
      ORDER BY sw.criteria_code ASC
    `).all(sc.id);

    const weights = {};
    weightRows.forEach(w => {
      weights[w.criteria_code] = w.weight;
    });

    return {
      ...sc,
      weightRows,
      weights
    };
  }

  /**
   * Mengambil skenario default ("Bobot Dasar").
   */
  static getDefaultScenario() {
    const row = db.prepare('SELECT id FROM scenarios ORDER BY is_default DESC, id ASC LIMIT 1').get();
    return row ? this.getById(row.id) : null;
  }

  /**
   * Membuat skenario baru atau menyalin dari skenario yang sudah ada (validasi V01-V02).
   */
  static createScenario({ code, name, description = '', copyFromId = null, weights = null, createdBy = 'admin' }) {
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName || cleanName.length > 80) {
      throw new SawValidationError('V01', 'Nama skenario wajib diisi (maksimal 80 karakter).');
    }

    const existingName = db.prepare('SELECT id FROM scenarios WHERE LOWER(name) = LOWER(?)').get(cleanName);
    if (existingName) {
      throw new SawValidationError('V01', `Nama skenario '${cleanName}' sudah terdaftar. Gunakan nama lain.`);
    }

    let cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
    if (!cleanCode) {
      const count = db.prepare('SELECT COUNT(*) as cnt FROM scenarios').get().cnt;
      let seq = count + 1;
      cleanCode = `SCN-${String(seq).padStart(2, '0')}`;
      while (db.prepare('SELECT 1 FROM scenarios WHERE code = ?').get(cleanCode)) {
        seq++;
        cleanCode = `SCN-${String(seq).padStart(2, '0')}`;
      }
    }

    const existingCode = db.prepare('SELECT id FROM scenarios WHERE code = ?').get(cleanCode);
    if (existingCode) {
      throw new SawValidationError('V01', `Kode skenario '${cleanCode}' sudah terdaftar.`);
    }

    const criteriaList = db.prepare('SELECT * FROM criteria ORDER BY code ASC').all();
    let targetWeights = {};

    if (weights && typeof weights === 'object' && Object.keys(weights).length > 0) {
      targetWeights = { ...weights };
    } else if (copyFromId) {
      const source = this.getById(copyFromId);
      if (!source) {
        throw new SawValidationError('V01', `Skenario sumber ID '${copyFromId}' tidak ditemukan.`);
      }
      targetWeights = { ...source.weights };
    } else {
      criteriaList.forEach(c => {
        targetWeights[c.code] = c.weight;
      });
    }

    validateCriteriaAndWeights(
      criteriaList.map(c => ({
        code: c.code,
        name: c.name,
        direction: (c.type || 'benefit').toLowerCase(),
        weight: targetWeights[c.code]
      })),
      { weightTolerance: WEIGHT_TOLERANCE }
    );

    const tx = db.transaction(() => {
      const info = db.prepare(`
        INSERT INTO scenarios (code, name, description, is_default, created_by)
        VALUES (?, ?, ?, 0, ?)
      `).run(cleanCode, cleanName, String(description || '').trim().slice(0, 300), createdBy);

      const scenarioId = info.lastInsertRowid;
      const insertW = db.prepare(`
        INSERT INTO scenario_weights (scenario_id, criteria_code, weight)
        VALUES (?, ?, ?)
      `);
      for (const c of criteriaList) {
        insertW.run(scenarioId, c.code, targetWeights[c.code]);
      }
      return scenarioId;
    });

    const newId = tx();
    return this.getById(newId);
  }

  /**
   * Memperbarui bobot satu skenario tanpa mengubah skenario lain maupun run lama.
   */
  static updateWeights(scenarioId, weightMap) {
    const scenario = this.getById(scenarioId);
    if (!scenario) {
      throw new SawValidationError('V01', `Skenario dengan ID '${scenarioId}' tidak ditemukan.`);
    }

    const criteriaList = db.prepare('SELECT * FROM criteria ORDER BY code ASC').all();
    validateCriteriaAndWeights(
      criteriaList.map(c => ({
        code: c.code,
        name: c.name,
        direction: (c.type || 'benefit').toLowerCase(),
        weight: weightMap[c.code]
      })),
      { weightTolerance: WEIGHT_TOLERANCE }
    );

    const tx = db.transaction(() => {
      const upsertStmt = db.prepare(`
        INSERT INTO scenario_weights (scenario_id, criteria_code, weight)
        VALUES (?, ?, ?)
        ON CONFLICT(scenario_id, criteria_code) DO UPDATE SET weight = excluded.weight
      `);
      for (const c of criteriaList) {
        upsertStmt.run(scenario.id, c.code, weightMap[c.code]);
      }
      db.prepare('UPDATE scenarios SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(scenario.id);
    });

    tx();
    return this.getById(scenario.id);
  }

  /**
   * Menjalankan seluruh skenario bobot pada satu kondisi input bibit & media
   * untuk menampilkan pemenang dan perubahan peringkat antarskenario.
   */
  static compareAll(inputConditions) {
    const timing = DosageService.checkTimingSuitability(inputConditions.mediaMoisture);
    const scenarios = this.listAll();

    if (timing.status === 'TUNDA') {
      return {
        input: inputConditions,
        timing,
        scenarios,
        baselineScenario: scenarios[0] || null,
        results: [],
        blockedByTiming: true
      };
    }

    const baselineScenario = scenarios.find(s => s.is_default === 1) || scenarios[0] || null;
    const rawResults = scenarios.map(sc => {
      const saw = SawService.calculate(inputConditions, { weightsOverride: sc.weights });
      return {
        scenario: sc,
        saw,
        winner: saw.topAlternative,
        ranking: saw.ranking
      };
    });

    const baseResult = rawResults.find(r => baselineScenario && r.scenario.id === baselineScenario.id) || rawResults[0];
    const baseRankByCode = {};
    if (baseResult) {
      baseResult.ranking.forEach(item => {
        baseRankByCode[item.fertilizerCode] = item.rank;
      });
    }
    const baseWinnerCode = baseResult && baseResult.winner ? baseResult.winner.fertilizerCode : null;

    const results = rawResults.map(entry => {
      const rankingWithDelta = entry.ranking.map(item => {
        const baseRank = baseRankByCode[item.fertilizerCode] ?? item.rank;
        const delta = baseRank - item.rank; // positif = naik peringkat, negatif = turun
        return {
          ...item,
          baseRank,
          rankDelta: delta
        };
      });

      const winnerChanged = baseWinnerCode ? entry.winner.fertilizerCode !== baseWinnerCode : false;
      return {
        ...entry,
        ranking: rankingWithDelta,
        winnerChanged,
        baseWinnerCode
      };
    });

    return {
      input: inputConditions,
      timing,
      scenarios,
      baselineScenario,
      results,
      blockedByTiming: false
    };
  }
}

module.exports = ScenarioService;
