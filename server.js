// Pemeriksaan versi Node.js untuk dukungan node:sqlite native
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 5)) {
  console.error(`ERROR: Aplikasi ini memerlukan Node.js versi >= 22.5.0 (menggunakan modul native 'node:sqlite'). Versi Anda: v${process.versions.node}. Silakan perbarui versi Node.js.`);
  process.exit(1);
}

// Fallback untuk membaca .env jika server.js dijalankan langsung tanpa flag CLI --env-file
if (typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile();
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn('Peringatan saat membaca file .env:', err.message);
    }
  }
}

require('./src/config/database');
const { seedDatabase } = require('./src/config/seed');

// Jalankan seeder awal hanya jika tabel kosong (Point 1)
seedDatabase();

const app = require('./src/app');
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`================================================================`);
  console.log(` SPK PEMILIHAN JENIS PUPUK BIBIT KELAPA SAWIT (METODE SAW)`);
  console.log(` Anggota Kelompok:`);
  console.log(` 1. Rafael Rizky Luga Tanjung (3125522007)`);
  console.log(` 2. Aldo Rachmat Hidayat      (3125522003)`);
  console.log(`================================================================`);
  console.log(` Server aktif dan siap digunakan pada:`);
  console.log(` 👉 http://localhost:${PORT}`);
  if (process.env.NODE_ENV !== 'production') {
    console.log(` Akun demo admin: admin / admin123`);
  }
  console.log(`================================================================`);
});
