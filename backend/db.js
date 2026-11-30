const Database = require('better-sqlite3');
const path = require('path');
require('dotenv').config();

const db = new Database(process.env.DB_PATH || path.join(__dirname, 'usta-cagir.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('customer', 'worker', 'admin')),
    is_active INTEGER NOT NULL DEFAULT 1,
    points INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    icon TEXT,
    base_hourly_rate REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS worker_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    category_id INTEGER REFERENCES categories(id),
    verification_status TEXT NOT NULL DEFAULT 'none'
      CHECK (verification_status IN ('none', 'pending', 'approved', 'rejected')),
    rating REAL DEFAULT 5.0,
    total_jobs INTEGER DEFAULT 0,
    is_online INTEGER DEFAULT 0,
    current_lat REAL,
    current_lng REAL
  );

  CREATE TABLE IF NOT EXISTS worker_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    doc_type TEXT NOT NULL CHECK (doc_type IN ('kimlik', 'sertifika')),
    file_name TEXT,
    data TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS service_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES users(id),
    worker_id INTEGER REFERENCES users(id),
    category_id INTEGER NOT NULL REFERENCES categories(id),
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending', 'accepted', 'in_progress', 'completed', 'cancelled')),
    hours INTEGER NOT NULL DEFAULT 1,
    labor_fee REAL,
    travel_fee REAL,
    distance_km REAL,
    agreed_price REAL,
    commission REAL,
    worker_earning REAL,
    customer_lat REAL,
    customer_lng REAL,
    customer_rating INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    completed_at TEXT
  );

  CREATE TABLE IF NOT EXISTS ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    job_id INTEGER REFERENCES service_requests(id),
    amount REAL NOT NULL,
    type TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value REAL NOT NULL
  );
`);

if (db.prepare('SELECT COUNT(*) AS c FROM categories').get().c === 0) {
  const insert = db.prepare('INSERT INTO categories (name, icon, base_hourly_rate) VALUES (?, ?, ?)');
  db.transaction(() => {
    insert.run('Tesisatçı', '🚰', 300);
    insert.run('Elektrikçi', '⚡', 350);
    insert.run('Çilingir', '🔑', 400);
    insert.run('Boyacı', '🎨', 250);
    insert.run('Temizlikçi', '🧹', 200);
  })();
}

db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('commission', 100)").run();
db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('per_km', 15)").run();

module.exports = db;
