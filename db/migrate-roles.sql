-- One-off upgrade: allow the 'flyash' role (Flyash pages only). Safe to re-run.
--   local:  npm run db:migrate:roles
--   remote: npm run db:migrate:roles:remote
-- Fresh databases don't need this: db/schema.sql already allows it.

-- SQLite can't change a CHECK constraint, so rebuild users keeping every id, hash and role.
PRAGMA defer_foreign_keys = true;
-- Dropping users cascades to sessions, so keep a copy and restore it: nobody gets signed out.
DROP TABLE IF EXISTS sessions_keep;
CREATE TABLE sessions_keep AS SELECT token_hash, user_id, expires_at FROM sessions;
DROP TABLE IF EXISTS users_new;
CREATE TABLE users_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin','master','flyash')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT INTO users_new (id, email, password_hash, role, created_at)
  SELECT id, email, password_hash, role, created_at FROM users;
DROP TABLE users;
ALTER TABLE users_new RENAME TO users;
INSERT OR IGNORE INTO sessions (token_hash, user_id, expires_at)
  SELECT token_hash, user_id, expires_at FROM sessions_keep;
DROP TABLE sessions_keep;
PRAGMA defer_foreign_keys = false;
