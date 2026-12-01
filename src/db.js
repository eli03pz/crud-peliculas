const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(
  process.env.DB_FILE || path.join(dataDir, 'movies.sqlite'),
);

db.exec(`
  CREATE TABLE IF NOT EXISTS movies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    director TEXT,
    genre TEXT,
    year INTEGER,
    rating REAL,
    synopsis TEXT,
    poster TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )
`);

// Bases creadas antes de existir el poster: agrega la columna sin perder datos.
const columns = db.prepare('PRAGMA table_info(movies)').all();
if (!columns.some((column) => column.name === 'poster')) {
  db.exec('ALTER TABLE movies ADD COLUMN poster TEXT');
}

module.exports = db;
