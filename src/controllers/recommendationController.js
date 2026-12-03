const db = require('../config/database');
const SawService = require('../services/sawService');
const DosageService = require('../services/dosageService');
const ScenarioService = require('../services/scenarioService');
const AuditService = require('../services/auditService');
const { VERSI_MESIN } = require('../services/saw');

class RecommendationController {
  /**
   * Menghasilkan batch code otomatis berformat BS-YYYY-NNN (Point 6)
   */
  static generateNextBatchCode() {
    const year = new Date().getFullYear();
    const prefix = `BS-${year}-`;
    const rows = db.prepare('SELECT batch_code FROM recommendations WHERE batch_code LIKE ?').all(`${prefix}%`);

    let maxNum = 0;
    for (const r of rows) {
      const match = r.batch_code.match(/BS-\d{4}-(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }

    let seqVal = 0;
    try {
      const seqRow = db.prepare('SELECT current_val FROM app_sequences WHERE name = ?').get(`batch_${year}`);
      if (seqRow) {
        seqVal = seqRow.current_val;
      }
    } catch (e) {}

    let nextNum = Math.max(maxNum, seqVal) + 1;
    let candidate = `${prefix}${String(nextNum).padStart(3, '0')}`;

    while (db.prepare('SELECT 1 FROM recommendations WHERE batch_code = ?').get(candidate)) {
      nextNum++;
      candidate = `${prefix}${String(nextNum).padStart(3, '0')}`;
    }

    try {
      db.prepare(`
        INSERT INTO app_sequences (name, current_val)
        VALUES (?, ?)
        ON CONFLICT(name) DO UPDATE SET current_val = MAX(current_val, excluded.current_val)
      `).run(`batch_${year}`, nextNum);
    } catch (e) {}

    return candidate;
  }

  /**
   * Menampilkan form input kondisi bibit, media tanam, dan pilihan skenario
   */
  static getForm(req, res) {
    try {
      const criteria = db.prepare('SELECT * FROM criteria ORDER BY code ASC').all();
      const fertilizers = db.prepare('SELECT * FROM fertilizers ORDER BY code ASC').all();
      const scenarios = ScenarioService.listAll();
      const defaultScenario = ScenarioService.getDefaultScenario();
      const nextBatchCode = RecommendationController.generateNextBatchCode();

      // Cek apakah bobot aktif di Pengaturan masih identik dengan Bobot Dasar
      let activeMatchesDefault = true;
      if (defaultScenario && defaultScenario.weights) {
        for (const c of criteria) {
          if (Math.abs(Number(c.weight) - Number(defaultScenario.weights[c.code] ?? c.weight)) > 1e-6) {
            activeMatchesDefault = false;
            break;
          }
        }
      }

      res.render('recommendation/form', {
        title: 'Form Analisis Rekomendasi Pupuk',
        criteria,
        fertilizers,
        scenarios,
        defaultScenario,
        activeMatchesDefault,
        nextBatchCode
      });
    } catch (error) {
      console.error('Error on getForm:', error);
      res.status(500).send('Terjadi kesalahan saat memuat formulir rekomendasi.');
    }
  }

  /**
   * Proses perhitungan SAW, pemilihan skenario, penentuan dosis, dan penyimpanan snapshot
   */
  static postCalculate(req, res) {
    try {
      let {
        batch_code,
        variety,
        leaf_condition,
        growth_phase,
        media_ph,
        media_moisture,
        scenario_id
      } = req.body;

      // 1. Validasi Keberadaan Input
      if (!leaf_condition || !growth_phase || !media_ph || !media_moisture) {
        req.session.flash = {
          type: 'error',
          message: 'Mohon lengkapi seluruh parameter kondisi bibit dan media tanam!'
        };
        return res.redirect('/rekomendasi/baru');
      }

      // 2. Validasi Whitelist Subkriteria dari Database (Point 6)
      const validLeaves = db.prepare("SELECT DISTINCT subcriteria_code FROM suitability_matrix WHERE criteria_code = 'C1'").all().map(r => r.subcriteria_code);
      const validPhases = db.prepare("SELECT DISTINCT subcriteria_code FROM suitability_matrix WHERE criteria_code = 'C2'").all().map(r => r.subcriteria_code);
      const validPhs = db.prepare("SELECT DISTINCT subcriteria_code FROM suitability_matrix WHERE criteria_code = 'C3'").all().map(r => r.subcriteria_code);
      const validMoistures = db.prepare("SELECT DISTINCT subcriteria_code FROM suitability_matrix WHERE criteria_code = 'C4'").all().map(r => r.subcriteria_code);

      if (!validLeaves.includes(leaf_condition)) {
        req.session.flash = { type: 'error', message: 'Kondisi daun tidak valid atau tidak terdaftar!' };
        return res.redirect('/rekomendasi/baru');
      }
      if (!validPhases.includes(growth_phase)) {
        req.session.flash = { type: 'error', message: 'Fase bibit tidak valid atau tidak terdaftar!' };
        return res.redirect('/rekomendasi/baru');
      }
      if (!validPhs.includes(media_ph)) {
        req.session.flash = { type: 'error', message: 'pH media tidak valid atau tidak terdaftar!' };
        return res.redirect('/rekomendasi/baru');
      }
      if (!validMoistures.includes(media_moisture)) {
        req.session.flash = { type: 'error', message: 'Kelembapan media tidak valid atau tidak terdaftar!' };
        return res.redirect('/rekomendasi/baru');
      }

      // 3. Resolusi Skenario Bobot (bila dipilih)
      let selectedScenario = null;
      let weightsOverride = null;
      let scenarioName = 'Bobot Aktif (Pengaturan)';
      const cleanScenarioId = scenario_id !== undefined && scenario_id !== null ? String(scenario_id).trim() : '';

      if (cleanScenarioId && cleanScenarioId !== 'active') {
        if (!/^[1-9]\d*$/.test(cleanScenarioId)) {
          req.session.flash = { type: 'error', message: 'Skenario bobot yang dipilih tidak valid!' };
          return res.redirect('/rekomendasi/baru');
        }
        selectedScenario = ScenarioService.getById(parseInt(cleanScenarioId, 10));
        if (!selectedScenario) {
          req.session.flash = { type: 'error', message: 'Skenario bobot yang dipilih tidak ditemukan!' };
          return res.redirect('/rekomendasi/baru');
        }
        weightsOverride = selectedScenario.weights;
        scenarioName = selectedScenario.name;
      }

      // 4. Validasi Panjang batch_code dan variety (maksimal 40 karakter, Point 6)
      let cleanBatch = (batch_code && typeof batch_code === 'string') ? batch_code.trim() : '';
      let cleanVariety = (variety && typeof variety === 'string') ? variety.trim() : 'DxP Unggul';

      if (cleanBatch.length > 40) {
        req.session.flash = { type: 'error', message: 'Kode Batch maksimal 40 karakter!' };
        return res.redirect('/rekomendasi/baru');
      }
      if (cleanVariety.length > 40) {
        req.session.flash = { type: 'error', message: 'Varietas bibit maksimal 40 karakter!' };
        return res.redirect('/rekomendasi/baru');
      }

      if (!cleanBatch) {
        cleanBatch = RecommendationController.generateNextBatchCode();
      }

      // Validasi Kode Batch Unik
      const existingBatch = db.prepare('SELECT id FROM recommendations WHERE batch_code = ?').get(cleanBatch);
      if (existingBatch) {
        req.session.flash = {
          type: 'error',
          message: `Kode Batch '${cleanBatch}' sudah terdaftar dalam sistem. Mohon gunakan kode batch yang lain!`
        };
        return res.redirect('/rekomendasi/baru');
      }

      // Update sequence counter persisten jika ada angka batch
      const year = new Date().getFullYear();
      const batchMatch = cleanBatch.match(/BS-\d{4}-(\d+)/);
      if (batchMatch) {
        const num = parseInt(batchMatch[1], 10);
        try {
          db.prepare(`
            INSERT INTO app_sequences (name, current_val)
            VALUES (?, ?)
            ON CONFLICT(name) DO UPDATE SET current_val = MAX(current_val, excluded.current_val)
          `).run(`batch_${year}`, num);
        } catch (e) {}
      }

      // 5. CEK KELAYAKAN WAKTU PEMUPUKAN
      const timing = DosageService.checkTimingSuitability(media_moisture);
      const runBy = (req.session && req.session.user && req.session.user.username) ? req.session.user.username : 'publik';
      const calculatedAt = new Date().toISOString();

      let topFertilizerCode = null;
      let topFertilizerName = null;
      let topScore = null;
      let isEquivalent = 0;
      let secondFertilizerCode = null;
      let secondFertilizerName = null;
      let secondScore = null;
      let sawResult = null;
      let dosageSecond = null;

      let dosageInfo = {
        level: 'Tidak diaplikasikan',
        amount: '-',
        interval: '-',
        method: timing.actionGuidance,
        agronomicNotes: timing.description,
        verified: false,
        adjustedFrom: null,
        phAdjustment: null
      };

      // 6. Alur TUNDA (Point 7): Jika terlalu basah, JANGAN jalankan SAW dan JANGAN beri ranking
      if (timing.status === 'TUNDA') {
        topFertilizerName = 'Tidak ditentukan (Pemupukan Ditunda)';
        topFertilizerCode = null;
        topScore = null;
      } else {
        // Status LAYAK atau SIRAM_DAHULU: Jalankan SAW (presisi penuh)
        sawResult = SawService.calculate(
          {
            leafCondition: leaf_condition,
            growthPhase: growth_phase,
            mediaPh: media_ph,
            mediaMoisture: media_moisture
          },
          weightsOverride ? { weightsOverride } : {}
        );

        const top1 = sawResult.topAlternative;
        topFertilizerCode = top1.fertilizerCode;
        topFertilizerName = top1.fertilizerName;
        topScore = top1.score;

        if (sawResult.ranking.length >= 2) {
          const top2 = sawResult.ranking[1];
          secondFertilizerCode = top2.fertilizerCode;
          secondFertilizerName = top2.fertilizerName;
          secondScore = top2.score;
        }

        if (sawResult.isEquivalent) {
          isEquivalent = 1;
          dosageSecond = DosageService.determineDosage({
            fertilizerCode: secondFertilizerCode,
            fertilizerName: secondFertilizerName,
            growthPhase: growth_phase,
            mediaPh: media_ph,
            leafCondition: leaf_condition
          });
        }

        dosageInfo = DosageService.determineDosage({
          fertilizerCode: topFertilizerCode,
          fertilizerName: topFertilizerName,
          growthPhase: growth_phase,
          mediaPh: media_ph,
          leafCondition: leaf_condition
        });
      }

      // Snapshot bobot bila TUNDA
      let fallbackWeights = weightsOverride;
      if (!fallbackWeights) {
        fallbackWeights = {};
        db.prepare('SELECT code, weight FROM criteria ORDER BY code ASC').all().forEach(c => {
          fallbackWeights[c.code] = c.weight;
        });
      }

      // 7. Simpan snapshot lengkap perhitungan ke format JSON (V08: immutable snapshot)
      const calculationPayload = {
        input: {
          batch_code: cleanBatch,
          variety: cleanVariety,
          leaf_condition,
          growth_phase,
          media_ph,
          media_moisture
        },
        metadata: {
          engine_version: VERSI_MESIN,
          run_by: runBy,
          scenario_id: selectedScenario ? selectedScenario.id : null,
          scenario_name: scenarioName,
          calculated_at: calculatedAt
        },
        engine_version: VERSI_MESIN,
        run_by: runBy,
        scenario_id: selectedScenario ? selectedScenario.id : null,
        scenario_name: scenarioName,
        weights_used: sawResult ? sawResult.weights : fallbackWeights,
        values_x: sawResult ? sawResult.values : null,
        references: sawResult ? sawResult.references : null,
        normalized_r: sawResult ? sawResult.normalized : null,
        contributions_c: sawResult ? sawResult.contributions : null,
        scores_v: sawResult ? sawResult.scores : null,
        ranking: sawResult ? sawResult.ranking : null,
        warnings: sawResult ? sawResult.warnings : [],
        timing,
        saw: sawResult,
        dosage: dosageInfo,
        dosageSecond,
        calculatedAt
      };

      const stmt = db.prepare(`
        INSERT INTO recommendations (
          batch_code, variety, leaf_condition, growth_phase, media_ph, media_moisture,
          timing_status, timing_title, timing_note, top_fertilizer_code, top_fertilizer_name,
          top_score, is_equivalent, second_fertilizer_code, second_fertilizer_name, second_score,
          dosage_level, dosage_amount, application_method, agronomic_notes, calculation_json,
          engine_version, run_by, scenario_id, scenario_name
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?
        )
      `);

      const result = stmt.run(
        cleanBatch,
        cleanVariety,
        leaf_condition,
        growth_phase,
        media_ph,
        media_moisture,
        timing.status,
        timing.title,
        timing.summary + ' ' + timing.actionGuidance,
        topFertilizerCode,
        topFertilizerName,
        topScore,
        isEquivalent,
        secondFertilizerCode,
        secondFertilizerName,
        secondScore,
        dosageInfo.level,
        dosageInfo.amount,
        dosageInfo.method,
        dosageInfo.agronomicNotes,
        JSON.stringify(calculationPayload),
        VERSI_MESIN,
        runBy,
        selectedScenario ? selectedScenario.id : null,
        scenarioName
      );

      try {
        AuditService.logFromRequest(req, {
          action: 'BUAT_RUN',
          targetType: 'recommendation',
          targetId: String(result.lastInsertRowid),
          status: 'BERHASIL',
          detail: `Run #${cleanBatch} (${timing.status}) dengan skenario '${scenarioName}' oleh ${runBy}.`
        });
      } catch (e) {}

      req.session.flash = {
        type: 'success',
        message: 'Analisis rekomendasi pupuk berhasil dihitung!'
      };

      res.redirect(`/rekomendasi/hasil/${result.lastInsertRowid}`);
    } catch (error) {
      console.error('Error on postCalculate:', error);
      const errorMessage = error && error.isDomainError
        ? error.message
        : 'Gagal melakukan perhitungan rekomendasi.';
      req.session.flash = {
        type: 'error',
        message: errorMessage
      };
      res.redirect('/rekomendasi/baru');
    }
  }

  /**
   * Membangun objek jejak audit untuk satu alternatif terpilih pada halaman hasil
   */
  static buildSingleAlternativeTrace(calc, rec, requestedAltCode) {
    if (!calc || !calc.saw || !Array.isArray(calc.saw.decisionMatrix) || calc.saw.decisionMatrix.length === 0) {
      return null;
    }

    const saw = calc.saw;
    const validCodes = saw.decisionMatrix.map(r => r.fertilizerCode);
    const defaultCode = (rec && rec.top_fertilizer_code && validCodes.includes(rec.top_fertilizer_code))
      ? rec.top_fertilizer_code
      : (saw.ranking && saw.ranking[0] ? saw.ranking[0].fertilizerCode : validCodes[0]);

    const altCode = requestedAltCode && validCodes.includes(requestedAltCode) ? requestedAltCode : defaultCode;
    const rawRow = saw.decisionMatrix.find(r => r.fertilizerCode === altCode);
    const normRow = (saw.normalizedMatrix || []).find(r => r.fertilizerCode === altCode);
    const weightRow = (saw.weightedMatrix || []).find(r => r.fertilizerCode === altCode);
    const rankItem = (saw.ranking || []).find(r => r.fertilizerCode === altCode);

    const criteriaList = saw.criteriaList || [
      { code: 'C1', name: 'Kondisi Daun', type: 'benefit' },
      { code: 'C2', name: 'Fase Bibit', type: 'benefit' },
      { code: 'C3', name: 'pH Media', type: 'benefit' },
      { code: 'C4', name: 'Kelembapan Media', type: 'benefit' }
    ];

    const refs = saw.references || saw.maxPerCriteria || {};
    const rows = criteriaList.map(c => {
      const dir = (c.type || 'benefit').toLowerCase();
      const rawValue = rawRow && rawRow.scores ? rawRow.scores[c.code] : null;
      const rationale = rawRow && rawRow.rationales ? rawRow.rationales[c.code] : '';
      const reference = refs[c.code] !== undefined ? refs[c.code] : null;
      const normalizedVal = (saw.normalized && saw.normalized[altCode])
        ? saw.normalized[altCode][c.code]
        : (normRow && normRow.values ? normRow.values[c.code] : null);
      const weight = saw.weights ? saw.weights[c.code] : c.weight;
      const contribution = (saw.contributions && saw.contributions[altCode])
        ? saw.contributions[altCode][c.code]
        : (weightRow && weightRow.values ? weightRow.values[c.code] : null);

      return {
        code: c.code,
        name: c.name,
        direction: dir,
        referenceType: dir === 'cost' ? 'min' : 'max',
        rawValue,
        rationale,
        reference,
        normalized: normalizedVal,
        weight,
        contribution
      };
    });

    const fullScore = (saw.scores && saw.scores[altCode] !== undefined)
      ? saw.scores[altCode]
      : (rankItem ? rankItem.score : null);

    return {
      alternativeCode: altCode,
      alternativeName: rawRow ? rawRow.fertilizerName : altCode,
      rank: rankItem ? (rankItem.rank || (saw.ranking.indexOf(rankItem) + 1)) : null,
      isTied: rankItem ? Boolean(rankItem.isTied) : false,
      score: fullScore,
      alternatives: saw.decisionMatrix.map(r => ({ code: r.fertilizerCode, name: r.fertilizerName })),
      rows
    };
  }

  /**
   * Menampilkan hasil rekomendasi, rincian langkah SAW, dan jejak audit satu alternatif
   */
  static getResult(req, res) {
    try {
      const { id } = req.params;
      const rec = db.prepare('SELECT * FROM recommendations WHERE id = ?').get(id);
      const isAdmin = Boolean(req.session && req.session.user && req.session.user.role === 'admin');

      if (!rec || (rec.deleted_at && !isAdmin)) {
        req.session.flash = {
          type: 'error',
          message: 'Data rekomendasi tidak ditemukan atau telah diarsipkan.'
        };
        return res.redirect('/riwayat');
      }

      let calculationData = {};
      try {
        calculationData = JSON.parse(rec.calculation_json);
      } catch (e) {
        calculationData = {};
      }

      let topFertilizerDetail = null;
      if (rec.top_fertilizer_code) {
        topFertilizerDetail = db.prepare('SELECT * FROM fertilizers WHERE code = ?').get(rec.top_fertilizer_code);
      }

      let secondFertilizerDetail = null;
      if (rec.second_fertilizer_code) {
        secondFertilizerDetail = db.prepare('SELECT * FROM fertilizers WHERE code = ?').get(rec.second_fertilizer_code);
      }

      const requestedAlt = typeof req.query?.alt === 'string' ? req.query.alt.trim().toUpperCase() : null;
      const auditTrace = rec.timing_status !== 'TUNDA'
        ? RecommendationController.buildSingleAlternativeTrace(calculationData, rec, requestedAlt)
        : null;

      res.render('recommendation/result', {
        title: `Hasil Rekomendasi #${rec.batch_code}`,
        rec,
        calc: calculationData,
        topFert: topFertilizerDetail,
        secondFert: secondFertilizerDetail,
        auditTrace
      });
    } catch (error) {
      console.error('Error on getResult:', error);
      res.status(500).send('Terjadi kesalahan saat memuat hasil rekomendasi.');
    }
  }
}

module.exports = RecommendationController;
