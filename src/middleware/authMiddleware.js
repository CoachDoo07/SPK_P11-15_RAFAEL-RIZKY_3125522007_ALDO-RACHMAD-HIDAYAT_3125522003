const crypto = require('crypto');

/**
 * Middleware untuk otentikasi admin, proteksi CSRF, rate limiter, dan variabel global view
 */

// In-memory store untuk pelacakan percobaan login yang gagal
const failedLoginAttempts = new Map();

// In-memory store untuk rate limiter rekomendasi
const recAttempts = new Map();

function loginRateLimiter(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const username = (req.body?.username || '').trim().toLowerCase();
  const key = `${ip}_${username}`;

  const entry = failedLoginAttempts.get(key);
  if (entry) {
    const elapsed = Date.now() - entry.firstFailedAt;
    if (elapsed > 15 * 60 * 1000) {
      failedLoginAttempts.delete(key);
    } else if (entry.count >= 5) {
      return res.status(429).send('Terlalu banyak percobaan login yang gagal. Silakan coba lagi setelah 15 menit.');
    }
  }
  next();
}

function recordFailedLogin(ip, username) {
  const cleanIp = ip || 'unknown';
  const cleanUser = (username || '').trim().toLowerCase();
  const key = `${cleanIp}_${cleanUser}`;
  const now = Date.now();
  const entry = failedLoginAttempts.get(key) || { count: 0, firstFailedAt: now };
  if (now - entry.firstFailedAt > 15 * 60 * 1000) {
    entry.count = 1;
    entry.firstFailedAt = now;
  } else {
    entry.count += 1;
  }
  failedLoginAttempts.set(key, entry);
}

function clearFailedLogin(ip, username) {
  const cleanIp = ip || 'unknown';
  const cleanUser = (username || '').trim().toLowerCase();
  const key = `${cleanIp}_${cleanUser}`;
  failedLoginAttempts.delete(key);
}

function recommendationRateLimiter(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = recAttempts.get(ip) || { count: 0, resetAt: now + 60 * 1000 };
  if (now > entry.resetAt) {
    entry.count = 1;
    entry.resetAt = now + 60 * 1000;
  } else {
    entry.count += 1;
  }
  recAttempts.set(ip, entry);

  if (entry.count > 30) {
    return res.status(429).send('Terlalu banyak permintaan rekomendasi. Silakan tunggu sebentar sebelum mencoba kembali.');
  }
  next();
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.user && req.session.user.role === 'admin') {
    return next();
  }
  req.session.flash = {
    type: 'error',
    message: 'Silakan login sebagai Petugas/Admin terlebih dahulu untuk mengakses fitur ini.'
  };
  return res.redirect('/login');
}

/**
 * Helper untuk mencegah Stored XSS pada JSON yang disisipkan di dalam tag <script> (Point 8)
 */
function safeJson(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Middleware inisialisasi locals, session info, dan token CSRF secara lazy (Point 8 & 10)
 */
function setLocals(req, res, next) {
  // Hanya buat token CSRF pada session jika memang diakses/dibutuhkan oleh view atau action
  Object.defineProperty(res.locals, 'csrfToken', {
    get() {
      if (req.session && !req.session.csrfToken) {
        req.session.csrfToken = crypto.randomBytes(32).toString('hex');
      }
      return req.session ? req.session.csrfToken : '';
    },
    set(val) {
      if (req.session) {
        req.session.csrfToken = val;
      }
    },
    enumerable: true,
    configurable: true
  });

  res.locals.safeJson = safeJson;
  res.locals.user = req.session ? req.session.user : null;
  res.locals.currentPath = req.path;
  
  // Flash message handling
  if (req.session && req.session.flash) {
    res.locals.flash = req.session.flash;
    delete req.session.flash;
  } else {
    res.locals.flash = null;
  }

  // Info Akademik Kelompok
  res.locals.appInfo = {
    title: 'SPK Pupuk Bibit Sawit (SAW)',
    version: '1.0.0',
    authors: [
      { name: 'Rafael Rizky Luga Tanjung', nrp: '3125522007' },
      { name: 'Aldo Rachmat Hidayat', nrp: '3125522003' }
    ],
    course: 'Sistem Pendukung Keputusan (SPK)',
    year: '2026'
  };

  next();
}

/**
 * Middleware verifikasi CSRF untuk request manipulasi (POST/PUT/DELETE) dengan timingSafeEqual
 */
function verifyCsrf(req, res, next) {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
    const token = req.body?._csrf || req.headers['x-csrf-token'];
    const sessionToken = req.session?.csrfToken;
    if (!token || !sessionToken) {
      return res.status(403).send('Akses Ditolak: Token CSRF tidak valid atau telah kedaluwarsa. Silakan muat ulang (refresh) halaman.');
    }
    const tokenBuf = Buffer.from(String(token));
    const sessionBuf = Buffer.from(String(sessionToken));
    if (tokenBuf.length !== sessionBuf.length || !crypto.timingSafeEqual(tokenBuf, sessionBuf)) {
      return res.status(403).send('Akses Ditolak: Token CSRF tidak valid atau telah kedaluwarsa. Silakan muat ulang (refresh) halaman.');
    }
  }
  next();
}

module.exports = {
  requireAdmin,
  setLocals,
  verifyCsrf,
  safeJson,
  loginRateLimiter,
  recordFailedLogin,
  clearFailedLogin,
  recommendationRateLimiter,
  failedLoginAttempts,
  recAttempts
};
