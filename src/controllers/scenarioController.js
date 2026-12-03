const db = require('../config/database');
const ScenarioService = require('../services/scenarioService');
const AuditService = require('../services/auditService');
const { WEIGHT_TOLERANCE } = require('../services/saw');

class ScenarioController {
  /**
   * Halaman daftar skenario, editor bobot skenario (admin), dan perbandingan semua skenario.
   */
  static getIndex(req, res) {
    try {
      const scenarios = ScenarioService.listAll();
      const criteria = db.prepare('SELECT * FROM criteria ORDER BY code ASC').all();

      const validLeaves = db.prepare("SELECT subcriteria_code, subcriteria_name FROM suitability_matrix WHERE criteria_code = 'C1' GROUP BY subcriteria_code ORDER BY id ASC").all();
      const validPhases = db.prepare("SELECT subcriteria_code, subcriteria_name FROM suitability_matrix WHERE criteria_code = 'C2' GROUP BY subcriteria_code ORDER BY id ASC").all();
      const validPhs = db.prepare("SELECT subcriteria_code, subcriteria_name FROM suitability_matrix WHERE criteria_code = 'C3' GROUP BY subcriteria_code ORDER BY id ASC").all();
      const validMoistures = db.prepare("SELECT subcriteria_code, subcriteria_name FROM suitability_matrix WHERE criteria_code = 'C4' GROUP BY subcriteria_code ORDER BY id ASC").all();

      const leafCondition = validLeaves.some(x => x.subcriteria_code === req.query?.leaf_condition)
        ? req.query.leaf_condition
        : 'menguning_merata';
      const growthPhase = validPhases.some(x => x.subcriteria_code === req.query?.growth_phase)
        ? req.query.growth_phase
        : 'main_nursery_awal';
      const mediaPh = validPhs.some(x => x.subcriteria_code === req.query?.media_ph)
        ? req.query.media_ph
        : 'optimal';
      const mediaMoisture = validMoistures.some(x => x.subcriteria_code === req.query?.media_moisture)
        ? req.query.media_moisture
        : 'optimal';

      const comparison = ScenarioService.compareAll({
        leafCondition,
        growthPhase,
        mediaPh,
        mediaMoisture
      });

      res.render('scenarios/index', {
        title: 'Skenario Bobot & Analisis Sensitivitas',
        scenarios,
        criteria,
        weightTolerance: WEIGHT_TOLERANCE,
        options: {
          leaves: validLeaves,
          phases: validPhases,
          phs: validPhs,
          moistures: validMoistures
        },
        compareInput: {
          leaf_condition: leafCondition,
          growth_phase: growthPhase,
          media_ph: mediaPh,
          media_moisture: mediaMoisture
        },
        comparison
      });
    } catch (error) {
      console.error('Error on ScenarioController.getIndex:', error);
      res.status(500).send('Terjadi kesalahan internal saat memuat halaman skenario.');
    }
  }

  /**
   * Membuat atau menyalin skenario bobot baru (Admin)
   */
  static postCreate(req, res) {
    try {
      const { name, code, description, copy_from_id } = req.body;
      const criteriaList = db.prepare('SELECT code FROM criteria ORDER BY code ASC').all();

      // Cek apakah bobot dikirim eksplisit pada form
      let weights = null;
      const hasAnyWeightField = criteriaList.some(c => req.body[`w_${c.code}`] !== undefined && String(req.body[`w_${c.code}`]).trim() !== '');
      if (hasAnyWeightField) {
        weights = {};
        for (const c of criteriaList) {
          const raw = req.body[`w_${c.code}`];
          const trimmed = raw !== undefined && raw !== null ? String(raw).trim() : '';
          weights[c.code] = trimmed === '' ? NaN : Number(trimmed);
        }
      }

      const actor = req.session?.user?.username || 'admin';
      const created = ScenarioService.createScenario({
        code,
        name,
        description,
        copyFromId: copy_from_id ? parseInt(copy_from_id, 10) : null,
        weights,
        createdBy: actor
      });

      AuditService.logFromRequest(req, {
        action: copy_from_id ? 'SALIN_SKENARIO' : 'BUAT_SKENARIO',
        targetType: 'scenario',
        targetId: String(created.id),
        status: 'BERHASIL',
        detail: `Skenario '${created.name}' (${created.code}) dibuat dengan bobot: ${Object.entries(created.weights).map(([k, v]) => `${k}=${v}`).join(', ')}.`
      });

      req.session.flash = {
        type: 'success',
        message: `Skenario '${created.name}' berhasil disimpan!`
      };
      return res.redirect('/skenario');
    } catch (error) {
      console.error('Error on ScenarioController.postCreate:', error);
      try {
        AuditService.logFromRequest(req, {
          action: 'BUAT_SKENARIO',
          targetType: 'scenario',
          targetId: null,
          status: 'DITOLAK',
          detail: error && error.isDomainError ? error.message : 'Gagal membuat skenario baru.'
        });
      } catch (e) {}

      req.session.flash = {
        type: 'error',
        message: error && error.isDomainError ? error.message : 'Gagal membuat skenario baru.'
      };
      return res.redirect('/skenario');
    }
  }

  /**
   * Mengubah bobot kriteria untuk satu skenario tertentu (validasi V01-V02, tidak menimpa run lama atau skenario lain)
   */
  static postUpdateWeights(req, res) {
    const scenarioId = req.params.id;
    try {
      const criteriaList = db.prepare('SELECT code FROM criteria ORDER BY code ASC').all();
      const weights = {};

      for (const c of criteriaList) {
        const raw = req.body[`w_${c.code}`];
        const trimmed = raw !== undefined && raw !== null ? String(raw).trim() : '';
        const val = trimmed === '' ? NaN : Number(trimmed);
        if (trimmed === '' || typeof val !== 'number' || !Number.isFinite(val)) {
          req.session.flash = {
            type: 'error',
            message: `V01: Nilai bobot kriteria ${c.code} pada skenario harus berupa angka terhingga yang valid!`
          };
          return res.redirect('/skenario');
        }
        weights[c.code] = val;
      }

      const updated = ScenarioService.updateWeights(scenarioId, weights);

      AuditService.logFromRequest(req, {
        action: 'UBAH_BOBOT_SKENARIO',
        targetType: 'scenario',
        targetId: String(updated.id),
        status: 'BERHASIL',
        detail: `Bobot skenario '${updated.name}' diperbarui: ${Object.entries(updated.weights).map(([k, v]) => `${k}=${v}`).join(', ')}. Run lama tetap utuh.`
      });

      req.session.flash = {
        type: 'success',
        message: `Bobot skenario '${updated.name}' berhasil diperbarui tanpa mengubah run riwayat lama.`
      };
      return res.redirect('/skenario');
    } catch (error) {
      console.error('Error on ScenarioController.postUpdateWeights:', error);
      try {
        AuditService.logFromRequest(req, {
          action: 'UBAH_BOBOT_SKENARIO',
          targetType: 'scenario',
          targetId: String(scenarioId),
          status: 'DITOLAK',
          detail: error && error.isDomainError ? error.message : 'Gagal memperbarui bobot skenario.'
        });
      } catch (e) {}

      req.session.flash = {
        type: 'error',
        message: error && error.isDomainError ? error.message : 'Gagal memperbarui bobot skenario.'
      };
      return res.redirect('/skenario');
    }
  }
}

module.exports = ScenarioController;
