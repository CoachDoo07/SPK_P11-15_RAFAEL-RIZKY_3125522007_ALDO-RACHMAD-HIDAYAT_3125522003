const AuditService = require('../services/auditService');

class AuditController {
  /**
   * Menampilkan halaman log audit sistem (hanya admin)
   */
  static getIndex(req, res) {
    try {
      const { action = 'all', status = 'all', q = '' } = req.query;
      const logs = AuditService.getLogs({ action, status, q, limit: 300 });

      res.render('audit/index', {
        title: 'Log Audit Sistem SPK',
        logs,
        filters: { action, status, q }
      });
    } catch (error) {
      console.error('Error on AuditController.getIndex:', error);
      res.status(500).send('Terjadi kesalahan saat memuat log audit.');
    }
  }
}

module.exports = AuditController;
