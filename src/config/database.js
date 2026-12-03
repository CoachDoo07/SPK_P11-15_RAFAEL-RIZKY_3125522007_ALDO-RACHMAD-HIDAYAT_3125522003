const path = require('path');
const fs = require('fs');

let Database;

try {
  Database = require('better-sqlite3');
} catch {
  // Fallback to Node.js native sqlite (Node.js >= 22.5.0)
  const { DatabaseSync } = require('node:sqlite');

  class StatementWrapper {
    constructor(stmt) {
      this._stmt = stmt;
    }

    _normalize(args) {
      if (args.length === 1 && Array.isArray(args[0])) {
        return args[0];
      }
      return args;
    }

    run(...args) {
      return this._stmt.run(...this._normalize(args));
    }

    get(...args) {
      return this._stmt.get(...this._normalize(args));
    }

    all(...args) {
      return this._stmt.all(...this._normalize(args));
    }
  }

  class NodeSqliteAdapter {
    constructor(dbPath) {
      this._db = new DatabaseSync(dbPath);
    }

    exec(sql) {
      return this._db.exec(sql);
    }

    prepare(sql) {
      return new StatementWrapper(this._db.prepare(sql));
    }

    pragma(sql) {
      try {
        return this._db.exec(`PRAGMA ${sql}`);
      } catch (err) {
        return null;
      }
    }

    transaction(fn) {
      const db = this._db;
      return function (...args) {
        db.exec('BEGIN');
        try {
          const result = fn.apply(this, args);
          db.exec('COMMIT');
          return result;
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      };
    }
  }

  Database = NodeSqliteAdapter;
}

const dbPath = process.env.DB_PATH || path.join(__dirname, '..', '..', 'data', 'spk_sawit.db');

if (dbPath !== ':memory:') {
  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
}

const db = new Database(dbPath);

// Enable WAL mode for file-based DB for performance and concurrent reads
if (dbPath !== ':memory:') {
  db.pragma('journal_mode = WAL');
}
db.pragma('foreign_keys = ON');

/**
 * Helper migrasi kolom non-destruktif (hanya ALTER TABLE ADD COLUMN bila kolom belum ada)
 */
function ensureColumnExists(tableName, columnName, columnDefinition) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
  const exists = cols.some(c => c.name === columnName);
  if (!exists) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition};`);
  }
}

/**
 * Inisialisasi tabel-tabel utama dan ekstensi P13-P14 secara non-destruktif
 */
function initDatabase() {
  db.exec(`
    -- Tabel Pengguna (admin & viewer)
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT DEFAULT 'admin',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Tabel Kriteria SAW
    CREATE TABLE IF NOT EXISTS criteria (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      weight REAL NOT NULL,
      type TEXT NOT NULL DEFAULT 'benefit',
      description TEXT
    );

    -- Tabel Alternatif Pupuk
    CREATE TABLE IF NOT EXISTS fertilizers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      nutrient_content TEXT NOT NULL,
      description TEXT
    );

    -- Tabel Nilai Kecocokan (Rating Kecocokan 1 - 5)
    CREATE TABLE IF NOT EXISTS suitability_matrix (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      criteria_code TEXT NOT NULL,
      subcriteria_code TEXT NOT NULL,
      subcriteria_name TEXT NOT NULL,
      fertilizer_code TEXT NOT NULL,
      score INTEGER NOT NULL CHECK(score >= 1 AND score <= 5),
      rationale TEXT,
      UNIQUE(criteria_code, subcriteria_code, fertilizer_code)
    );

    -- Tabel Skenario Bobot (P13/P14)
    CREATE TABLE IF NOT EXISTS scenarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT UNIQUE NOT NULL,
      description TEXT,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_by TEXT DEFAULT 'system',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Tabel Bobot Kriteria per Skenario (P13/P14)
    CREATE TABLE IF NOT EXISTS scenario_weights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scenario_id INTEGER NOT NULL,
      criteria_code TEXT NOT NULL,
      weight REAL NOT NULL CHECK(weight >= 0 AND weight <= 1),
      UNIQUE(scenario_id, criteria_code),
      FOREIGN KEY (scenario_id) REFERENCES scenarios(id) ON DELETE CASCADE,
      FOREIGN KEY (criteria_code) REFERENCES criteria(code)
    );

    -- Tabel Riwayat Rekomendasi / CalculationRun
    CREATE TABLE IF NOT EXISTS recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_code TEXT NOT NULL,
      variety TEXT DEFAULT 'DxP Unggul',
      leaf_condition TEXT NOT NULL,
      growth_phase TEXT NOT NULL,
      media_ph TEXT NOT NULL,
      media_moisture TEXT NOT NULL,
      timing_status TEXT NOT NULL,
      timing_title TEXT NOT NULL,
      timing_note TEXT NOT NULL,
      top_fertilizer_code TEXT,
      top_fertilizer_name TEXT,
      top_score REAL,
      is_equivalent INTEGER DEFAULT 0,
      second_fertilizer_code TEXT,
      second_fertilizer_name TEXT,
      second_score REAL,
      dosage_level TEXT,
      dosage_amount TEXT,
      application_method TEXT,
      agronomic_notes TEXT,
      calculation_json TEXT,
      engine_version TEXT DEFAULT '1.0.0',
      run_by TEXT DEFAULT 'publik',
      scenario_id INTEGER,
      scenario_name TEXT DEFAULT 'Bobot Dasar',
      deleted_at DATETIME,
      deleted_by TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Indeks Unik Kode Batch Rekomendasi
    CREATE UNIQUE INDEX IF NOT EXISTS idx_recommendations_batch_code ON recommendations(batch_code);

    -- Tabel Log Audit (P13/P14)
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      role TEXT DEFAULT 'publik',
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      status TEXT NOT NULL DEFAULT 'BERHASIL',
      detail TEXT,
      ip_address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Tabel Sequence Persisten
    CREATE TABLE IF NOT EXISTS app_sequences (
      name TEXT PRIMARY KEY,
      current_val INTEGER NOT NULL DEFAULT 0
    );
  `);

  // Migrasi kolom non-destruktif untuk database lama yang sudah ada sebelumnya
  ensureColumnExists('recommendations', 'engine_version', "TEXT DEFAULT '1.0.0'");
  ensureColumnExists('recommendations', 'run_by', "TEXT DEFAULT 'publik'");
  ensureColumnExists('recommendations', 'scenario_id', 'INTEGER');
  ensureColumnExists('recommendations', 'scenario_name', "TEXT DEFAULT 'Bobot Dasar'");
  ensureColumnExists('recommendations', 'deleted_at', 'DATETIME');
  ensureColumnExists('recommendations', 'deleted_by', 'TEXT');
}

initDatabase();

module.exports = db;
