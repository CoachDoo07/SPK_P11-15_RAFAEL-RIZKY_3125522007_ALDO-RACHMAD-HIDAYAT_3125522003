const db = require('../config/database');
const AuditService = require('../services/auditService');

class HistoryController {
  /**
   * Menampilkan daftar riwayat rekomendasi aktif (deleted_at IS NULL)
   */
  static getIndex(req, res) {
    try {
      const { status, phase, q } = req.query;

      let query = 'SELECT * FROM recommendations WHERE deleted_at IS NULL';
      const params = [];

      if (status && status !== 'all') {
        query += ' AND timing_status = ?';
        params.push(status);
      }

      if (phase && phase !== 'all') {
        query += ' AND growth_phase = ?';
        params.push(phase);
      }

      if (q && q.trim()) {
        const escaped = q.trim().replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
        query += " AND (batch_code LIKE ? ESCAPE '\\' OR variety LIKE ? ESCAPE '\\' OR top_fertilizer_name LIKE ? ESCAPE '\\')";
        const searchTerm = `%${escaped}%`;
        params.push(searchTerm, searchTerm, searchTerm);
      }

      query += ' ORDER BY id DESC';

      const recommendations = db.prepare(query).all(...params);

      res.render('history/index', {
        title: 'Riwayat Rekomendasi Pupuk',
        recommendations,
        filters: {
          status: status || 'all',
          phase: phase || 'all',
          q: q || ''
        }
      });
    } catch (error) {
      console.error('Error on history index:', error);
      res.status(500).send('Terjadi kesalahan internal saat memuat data riwayat.');
    }
  }

  /**
   * Soft delete satu data riwayat (Admin) — tidak menghapus baris fisik agar bukti audit terjaga
   */
  static deleteItem(req, res) {
    try {
      const { id } = req.params;
      const target = db.prepare('SELECT id, batch_code, deleted_at FROM recommendations WHERE id = ?').get(id);

      if (!target || target.deleted_at) {
        req.session.flash = {
          type: 'error',
          message: 'Data riwayat tidak ditemukan atau sudah diarsipkan.'
        };
        return res.redirect('/riwayat');
      }

      const actor = req.session?.user?.username || 'admin';
      db.prepare(`
        UPDATE recommendations
        SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?
        WHERE id = ? AND deleted_at IS NULL
      `).run(actor, id);

      AuditService.logFromRequest(req, {
        action: 'HAPUS_RIWAYAT',
        targetType: 'recommendation',
        targetId: String(id),
        status: 'BERHASIL',
        detail: `Soft delete riwayat batch '${target.batch_code}' (ID ${id}) oleh ${actor}.`
      });

      req.session.flash = {
        type: 'success',
        message: `Data riwayat #${target.batch_code} berhasil diarsipkan (soft delete).`
      };
      res.redirect('/riwayat');
    } catch (error) {
      console.error('Error on deleteItem:', error);
      req.session.flash = {
        type: 'error',
        message: 'Gagal mengarsipkan data riwayat.'
      };
      res.redirect('/riwayat');
    }
  }

  /**
   * Soft delete seluruh data riwayat aktif (Admin)
   */
  static clearAll(req, res) {
    try {
      const actor = req.session?.user?.username || 'admin';
      const result = db.prepare(`
        UPDATE recommendations
        SET deleted_at = CURRENT_TIMESTAMP, deleted_by = ?
        WHERE deleted_at IS NULL
      `).run(actor);

      AuditService.logFromRequest(req, {
        action: 'KOSONGKAN_RIWAYAT',
        targetType: 'recommendation',
        targetId: 'all',
        status: 'BERHASIL',
        detail: `Soft delete seluruh riwayat aktif (${result.changes} baris) oleh ${actor}.`
      });

      req.session.flash = {
        type: 'success',
        message: `Seluruh data riwayat aktif (${result.changes} entri) berhasil diarsipkan (soft delete).`
      };
      res.redirect('/riwayat');
    } catch (error) {
      console.error('Error on clearAll:', error);
      req.session.flash = {
        type: 'error',
        message: 'Gagal mengarsipkan seluruh riwayat rekomendasi.'
      };
      res.redirect('/riwayat');
    }
  }

  /**
   * Ekspor Riwayat Aktif ke Format CSV (dengan proteksi formula injection, Point 12)
   */
  static exportCsv(req, res) {
    try {
      const rows = db.prepare('SELECT * FROM recommendations WHERE deleted_at IS NULL ORDER BY id DESC').all();

      const headers = [
        'ID',
        'Kode Batch',
        'Varietas',
        'Skenario Bobot',
        'Versi Mesin',
        'Pelaksana',
        'Kondisi Daun',
        'Fase Bibit',
        'pH Media',
        'Kelembapan Media',
        'Status Kelayakan Waktu',
        'Pupuk Rekomendasi (Top 1)',
        'Skor Preferensi SAW',
        'Pilihan Setara',
        'Pupuk Alternatif Setara',
        'Tingkat Dosis',
        'Takaran per Bibit',
        'Metode Aplikasi',
        'Waktu Pembuatan'
      ];

      const escapeCsv = (val) => {
        if (val === null || val === undefined) return '""';
        let s = String(val);
        if (/^[=+\-@\t\r]/.test(s)) {
          s = "'" + s;
        }
        s = s.replace(/"/g, '""');
        return `"${s}"`;
      };

      let csvContent = '\uFEFF';
      csvContent += headers.map(escapeCsv).join(',') + '\r\n';

      for (const row of rows) {
        const line = [
          row.id,
          row.batch_code,
          row.variety,
          row.scenario_name || 'Bobot Dasar',
          row.engine_version || '1.0.0',
          row.run_by || 'publik',
          row.leaf_condition,
          row.growth_phase,
          row.media_ph,
          row.media_moisture,
          row.timing_status,
          row.top_fertilizer_name || '-',
          row.top_score !== null ? row.top_score : '-',
          row.is_equivalent ? 'Ya' : 'Tidak',
          row.second_fertilizer_name || '-',
          row.dosage_level || '-',
          row.dosage_amount || '-',
          row.application_method || '-',
          row.created_at
        ];
        csvContent += line.map(escapeCsv).join(',') + '\r\n';
      }

      const filename = `riwayat_spk_pupuk_sawit_${new Date().toISOString().slice(0, 10)}.csv`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.status(200).send(csvContent);
    } catch (error) {
      console.error('Error exporting CSV:', error);
      res.status(500).send('Gagal mengekspor data riwayat ke CSV.');
    }
  }
}

module.exports = HistoryController;
