const express = require('express');
const path = require('path');
const session = require('express-session');

const { setLocals, verifyCsrf } = require('./middleware/authMiddleware');
const routes = require('./routes');

const app = express();

// Pemeriksaan SESSION_SECRET saat NODE_ENV=production
if (!process.env.SESSION_SECRET) {
  if (process.env.NODE_ENV === 'production') {
    console.error('ERROR: Variabel lingkungan SESSION_SECRET wajib diatur saat NODE_ENV=production!');
    process.exit(1);
  }
  console.warn('PERINGATAN: Menggunakan default SESSION_SECRET untuk development. Tetapkan variabel lingkungan SESSION_SECRET di file .env.');
}

// Konfigurasi Session Secret
const sessionSecret = process.env.SESSION_SECRET || 'spk-sawit-saw-dev-secret-key-2026';

// Konfigurasi Trust Proxy jika di balik reverse proxy
if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

// Konfigurasi View Engine EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middleware Static Files
app.use(express.static(path.join(__dirname, 'public')));

// Security Headers & CSP Middleware
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline' https://cdn.tailwindcss.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; " +
    "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com data:; " +
    "img-src 'self' data:; " +
    "connect-src 'self';"
  );
  next();
});

// Middleware Parsing Body
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Middleware Session dengan cookie httpOnly dan sameSite: 'lax' (Point 11)
app.use(session({
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    maxAge: 24 * 60 * 60 * 1000 // 1 hari
  }
}));

// Inisialisasi Locals & Token CSRF (Point 10)
app.use(setLocals);

// Verifikasi CSRF pada method POST/PUT/DELETE (Point 10)
app.use(verifyCsrf);

// Registrasi Seluruh Routes
app.use('/', routes);

// 404 Error Handler
app.use((req, res) => {
  res.status(404).render('404', {
    title: 'Halaman Tidak Ditemukan'
  });
});

// Global Error Handler (500)
app.use((err, req, res, next) => {
  console.error('Unhandled Application Error:', err);
  if (res.headersSent) {
    return next(err);
  }
  res.status(500).send('Terjadi kesalahan internal pada server.');
});

module.exports = app;
