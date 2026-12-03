const crypto = require('crypto');
const db = require('../config/database');
const { verifyPassword, hashPassword } = require('../utils/authUtil');
const { recordFailedLogin, clearFailedLogin } = require('../middleware/authMiddleware');
const AuditService = require('../services/auditService');

class AuthController {
  static getLogin(req, res) {
    if (req.session && req.session.user) {
      return res.redirect(req.session.user.role === 'admin' ? '/pengaturan' : '/');
    }
    res.render('auth/login', {
      title: 'Login Petugas Nursery / Viewer'
    });
  }

  static postLogin(req, res) {
    const { username, password } = req.body;
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const cleanUsername = typeof username === 'string' ? username.trim() : '';

    if (!cleanUsername || !password) {
      req.session.flash = {
        type: 'error',
        message: 'Username dan password wajib diisi!'
      };
      return res.redirect('/login');
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(cleanUsername);

    if (user && verifyPassword(password, user.password)) {
      // Auto-migrasi ke hash jika sebelumnya masih format plaintext (Point 11)
      if (!user.password.includes(':')) {
        db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashPassword(password), user.id);
      }

      clearFailedLogin(ip, cleanUsername);

      try {
        AuditService.log({
          username: user.username,
          role: user.role,
          action: 'LOGIN_BERHASIL',
          targetType: 'user',
          targetId: String(user.id),
          status: 'BERHASIL',
          detail: `Login berhasil sebagai ${user.name} (peran: ${user.role}).`,
          ipAddress: ip
        });
      } catch (e) {}

      const flashMsg = `Selamat datang kembali, ${user.name}!`;
      req.session.regenerate((err) => {
        if (err) {
          console.error('Session regenerate error:', err);
          req.session.flash = {
            type: 'error',
            message: 'Gagal meregenerasi sesi keamanan login. Silakan coba lagi.'
          };
          return res.redirect('/login');
        }
        req.session.user = {
          id: user.id,
          username: user.username,
          name: user.name,
          role: user.role
        };
        req.session.csrfToken = crypto.randomBytes(32).toString('hex');
        req.session.flash = {
          type: 'success',
          message: flashMsg
        };
        return res.redirect(user.role === 'admin' ? '/pengaturan' : '/');
      });
    } else {
      recordFailedLogin(ip, cleanUsername);

      try {
        AuditService.log({
          username: cleanUsername || 'kosong',
          role: 'publik',
          action: 'LOGIN_GAGAL',
          targetType: 'auth',
          targetId: cleanUsername || null,
          status: 'DITOLAK',
          detail: `Percobaan login gagal untuk username '${cleanUsername}'.`,
          ipAddress: ip
        });
      } catch (e) {}

      req.session.flash = {
        type: 'error',
        message: 'Username atau password salah!'
      };
      return res.redirect('/login');
    }
  }

  static logout(req, res) {
    const user = req.session?.user;
    if (user) {
      try {
        AuditService.logFromRequest(req, {
          action: 'LOGOUT',
          targetType: 'user',
          targetId: String(user.id),
          status: 'BERHASIL',
          detail: `Pengguna '${user.username}' keluar dari sesi.`
        });
      } catch (e) {}
    }
    req.session.destroy(() => {
      res.redirect('/login');
    });
  }
}

module.exports = AuthController;
