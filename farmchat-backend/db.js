// db.js — sets up a real SQLite database file on disk.
// SQLite is a full real database that lives in one file (farmchat.db).
// It's the simplest way to get real persistence without running a separate
// database server. Good for a real small-to-medium app.

const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(path.join(__dirname, "farmchat.db"));
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_lower TEXT NOT NULL UNIQUE,
    email TEXT UNIQUE,
    password_hash TEXT,
    google_id TEXT UNIQUE,
    is_farm INTEGER NOT NULL DEFAULT 0,
    bio TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS contacts (
    user_id TEXT NOT NULL,
    contact_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, contact_id)
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id TEXT NOT NULL,
    from_id TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages (thread_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_users_name_lower ON users (name_lower);
`);

module.exports = db;
