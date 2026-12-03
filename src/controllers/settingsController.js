const db = require('../config/database');
const { resetMatrixToDefault } = require('../config/seed');

class SettingsController {
  /**
   * Menampilkan halaman pengaturan bobot dan tabel kecocokan
   */
  static getIndex(req, res) {
    try {
      const criteria = db.prepare('SELECT * FROM criteria ORDER BY code ASC').all();
      const fertilizers = db.prepare('SELECT * FROM fertilizers ORDER BY code ASC').all();
      const matrixRows = db.prepare(`
        SELECT sm.*, f.name as fertilizer_name 
        FROM suitability_matrix sm
        JOIN fertilizers f ON sm.fertilizer_code = f.code
        ORDER BY sm.criteria_code ASC, sm.subcriteria_code ASC, sm.fertilizer_code ASC
      `).all();

      // Hitung total bobot saat ini
      const totalWeight = criteria.reduce((sum, c) => sum + Number(c.weight), 0);
      const isWeightValid = Math.abs(totalWeight - 1.0) < 0.001;

      // Group matrix by subcriteria
      const groupedMatrix = {};
      matrixRows.forEach(row => {
        const key = `${row.criteria_code}_${row.subcriteria_code}`;
        if (!groupedMatrix[key]) {
          groupedMatrix[key] = {
            criteriaCode: row.criteria_code,
            subcriteriaCode: row.subcriteria_code,
            subcriteriaName: row.subcriteria_name,
            items: []
          };
        }
        groupedMatrix[key].items.push(row);
      });

      res.render('settings/index', {
        title: 'Pengaturan Bobot Kriteria & Tabel Kecocokan',
        criteria,
        fertilizers,
        groupedMatrix,
        totalWeight: Number(totalWeight.toFixed(4)),
        isWeightValid
      });
    } catch (error) {
      console.error('Error on settings index:', error);
      res.status(500).send('Terjadi kesalahan saat memuat pengaturan.');
    }
  }

  /**
   * Update Bobot Kriteria (Validasi Total Bobot Harus = 1.0)
   */
  static updateWeights(req, res) {
    try {
      const criteriaList = db.prepare('SELECT code FROM criteria ORDER BY code ASC').all();
      const weights = {};
      let total = 0;

      for (const c of criteriaList) {
        const fieldName = `w_${c.code}`;
        const rawVal = req.body[fieldName];
        const val = Number(rawVal);

        if (rawVal === undefined || rawVal === '' || !Number.isFinite(val) || isNaN(val)) {
          req.session.flash = {
            type: 'error',
            message: `Nilai bobot kriteria ${c.code} harus berupa angka valid!`
          };
          return res.redirect('/pengaturan');
        }

        if (val < 0 || val > 1) {
          req.session.flash = {
            type: 'error',
            message: `Nilai bobot kriteria ${c.code} harus bernilai antara 0 sampai 1 (tidak boleh bernilai negatif)!`
          };
          return res.redirect('/pengaturan');
        }

        weights[c.code] = val;
        total += val;
      }

      if (Math.abs(total - 1.0) > 0.001) {
        req.session.flash = {
          type: 'error',
          message: `Total bobot kriteria harus tepat bernilai 1.00 (100%). Total input saat ini: ${total.toFixed(4)}.`
        };
        return res.redirect('/pengaturan');
      }

      const updateStmt = db.prepare('UPDATE criteria SET weight = ? WHERE code = ?');
      const transaction = db.transaction(() => {
        for (const c of criteriaList) {
          updateStmt.run(weights[c.code], c.code);
        }
      });
      transaction();

      req.session.flash = {
        type: 'success',
        message: 'Bobot kriteria berhasil diperbarui! (Total bobot = 1.00)'
      };
      res.redirect('/pengaturan');
    } catch (error) {
      console.error('Error updating weights:', error);
      req.session.flash = {
        type: 'error',
        message: 'Gagal memperbarui bobot kriteria.'
      };
      res.redirect('/pengaturan');
    }
  }

  /**
   * Update Nilai Kecocokan dalam Tabel Matrix
   */
  static updateMatrixCell(req, res) {
    try {
      const { id, score, rationale } = req.body;

      // Validasi id: harus integer positif
      if (!id || !/^[1-9]\d*$/.test(String(id).trim())) {
        req.session.flash = {
          type: 'error',
          message: 'ID sel matriks kecocokan tidak valid!'
        };
        return res.redirect('/pengaturan');
      }

      const numId = parseInt(id, 10);
      const row = db.prepare('SELECT id FROM suitability_matrix WHERE id = ?').get(numId);
      if (!row) {
        req.session.flash = {
          type: 'error',
          message: 'Data sel matriks kecocokan dengan ID tersebut tidak ditemukan!'
        };
        return res.redirect('/pengaturan');
      }

      // Validasi score: harus integer murni 1 sampai 5 (tolak "3abc", "2.5", dll)
      const scoreStr = typeof score === 'string' || typeof score === 'number' ? String(score).trim() : '';
      if (!/^[1-5]$/.test(scoreStr)) {
        req.session.flash = {
          type: 'error',
          message: 'Nilai kecocokan harus berupa bilangan bulat murni antara 1 sampai 5!'
        };
        return res.redirect('/pengaturan');
      }
      const numScore = parseInt(scoreStr, 10);

      // Validasi rationale: maksimal 300 karakter
      const cleanRationale = (rationale || '').trim();
      if (cleanRationale.length > 300) {
        req.session.flash = {
          type: 'error',
          message: 'Alasan (rationale) maksimal 300 karakter!'
        };
        return res.redirect('/pengaturan');
      }

      db.prepare(`
        UPDATE suitability_matrix 
        SET score = ?, rationale = ?
        WHERE id = ?
      `).run(numScore, cleanRationale, numId);

      req.session.flash = {
        type: 'success',
        message: 'Nilai kecocokan berhasil disimpan!'
      };
      res.redirect('/pengaturan');
    } catch (error) {
      console.error('Error updating matrix cell:', error);
      req.session.flash = {
        type: 'error',
        message: 'Gagal memperbarui nilai kecocokan.'
      };
      res.redirect('/pengaturan');
    }
  }

  /**
   * Reset Bobot dan Tabel Kecocokan ke Default Rancangan Awal (Point 1 & 13)
   */
  static resetDefault(req, res) {
    try {
      // Panggil fungsi resetMatrixToDefault yang khusus untuk reset (Point 1)
      resetMatrixToDefault();

      req.session.flash = {
        type: 'success',
        message: 'Pengaturan bobot dan tabel kecocokan berhasil dikembalikan ke default rancangan awal (belum tervalidasi literatur/petugas).'
      };
      res.redirect('/pengaturan');
    } catch (error) {
      console.error('Error resetting defaults:', error);
      req.session.flash = {
        type: 'error',
        message: 'Gagal mereset pengaturan.'
      };
      res.redirect('/pengaturan');
    }
  }
}

module.exports = SettingsController;
