const Database = require('better-sqlite3');
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config();
const file = process.env.DB_FILE || './data/briefready.sqlite';
const absolute = path.resolve(__dirname, '..', file);
fs.mkdirSync(path.dirname(absolute), { recursive: true });
const db = new Database(absolute);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL, organisation TEXT NOT NULL DEFAULT 'My workspace',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS projects (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL, source_text TEXT NOT NULL, project_type TEXT NOT NULL DEFAULT 'auto',
 analysis_json TEXT NOT NULL, brief_json TEXT NOT NULL, checklist_json TEXT NOT NULL,
 questions_json TEXT NOT NULL, client_message TEXT NOT NULL DEFAULT '',
 reply_state_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_projects_user_updated ON projects(user_id, updated_at DESC);
`);
module.exports = db;
