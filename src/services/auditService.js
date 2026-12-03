const db = require('../config/database');

/**
 * Service pencatatan jejak audit (AuditLog) untuk seluruh aksi mutasi, login,
 * pembuatan run, dan percobaan mutasi yang ditolak.
 */
class AuditService {
  /**
   * Menulis satu entri log audit ke tabel audit_logs.
   */
  static log({
    username = 'publik',
    role = 'publik',
    action,
    targetType = null,
    targetId = null,
    status = 'BERHASIL',
    detail = '',
    ipAddress = null
  }) {
    const cleanUser = username && String(username).trim() ? String(username).trim() : 'publik';
    const cleanRole = role && String(role).trim() ? String(role).trim() : 'publik';
    const cleanAction = action ? String(action).trim() : 'AKSI_TIDAK_DIKENAL';

    return db.prepare(`
      INSERT INTO audit_logs (username, role, action, target_type, target_id, status, detail, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      cleanUser,
      cleanRole,
      cleanAction,
      targetType ? String(targetType) : null,
      targetId !== null && targetId !== undefined ? String(targetId) : null,
      status,
      detail ? String(detail).slice(0, 1000) : '',
      ipAddress ? String(ipAddress) : null
    );
  }

  /**
   * Helper untuk mencatat log audit langsung dari objek HTTP req.
   */
  static logFromRequest(req, { action, targetType = null, targetId = null, status = 'BERHASIL', detail = '' }) {
    const user = req && req.session && req.session.user ? req.session.user : null;
    const username = user ? user.username : 'anonim';
    const role = user ? user.role : 'publik';
    const ipAddress = (req && (req.ip || (req.socket && req.socket.remoteAddress))) || null;

    return this.log({
      username,
      role,
      action,
      targetType,
      targetId,
      status,
      detail,
      ipAddress
    });
  }

  /**
   * Mengambil daftar log audit untuk halaman /audit (khusus admin).
   */
  static getLogs({ action = 'all', status = 'all', q = '', limit = 250 } = {}) {
    let sql = 'SELECT * FROM audit_logs WHERE 1=1';
    const params = [];

    if (action && action !== 'all') {
      sql += ' AND action = ?';
      params.push(action);
    }

    if (status && status !== 'all') {
      sql += ' AND status = ?';
      params.push(status);
    }

    if (q && String(q).trim()) {
      const escaped = String(q).trim().replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
      const term = `%${escaped}%`;
      sql += " AND (username LIKE ? ESCAPE '\\' OR action LIKE ? ESCAPE '\\' OR detail LIKE ? ESCAPE '\\')";
      params.push(term, term, term);
    }

    sql += ' ORDER BY id DESC LIMIT ?';
    params.push(Number.isInteger(limit) && limit > 0 ? limit : 250);

    return db.prepare(sql).all(...params);
  }
}

module.exports = AuditService;
