-- GGPS schema for Cloudflare D1 (SQLite). Safe to re-run.
--   local:  npm run db:init
--   remote: npm run db:init:remote
-- Writes go through the Worker (worker/index.js), which enforces roles.

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin','master','flyash')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Only a SHA-256 of the session token is stored, so a leaked DB cannot be used to sign in.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

CREATE TABLE IF NOT EXISTS login_attempts (
  email TEXT NOT NULL COLLATE NOCASE,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_attempts_idx ON login_attempts (email, ts);

-- Customers are columns of the quantity table. Removing one only sets deleted = 1.
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  color TEXT NOT NULL DEFAULT '#94A3B8' CHECK (length(color) = 7 AND substr(color, 1, 1) = '#' AND substr(color, 2) NOT GLOB '*[^0-9a-fA-F]*'),
  deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS customers_active_name_idx
  ON customers (lower(trim(name))) WHERE deleted = 0;

-- One row per month. q is JSON mapping customer id -> quantity in MT, e.g. {"1": 812.5}
CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ym TEXT NOT NULL CHECK (ym GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]' AND substr(ym,6) BETWEEN '01' AND '12'),
  q TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(q) AND json_type(q) = 'object'),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS entries_ym_uniq ON entries (ym);

-- Income / expense ledger. Monthly income and expense totals are summed from here.
CREATE TABLE IF NOT EXISTS ie_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ym TEXT NOT NULL CHECK (ym GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]' AND substr(ym,6) BETWEEN '01' AND '12'),
  type TEXT NOT NULL CHECK (type IN ('Income','Expense')),
  descr TEXT NOT NULL CHECK (length(trim(descr)) > 0),
  product TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL CHECK (amount > 0),
  remarks TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS ie_entries_ym_idx ON ie_entries (ym);

-- Dropdown options for the Income / Expense form. ask = show the product dropdown.
CREATE TABLE IF NOT EXISTS options (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('expense','income','product','flyashIncome','flyashExpense')),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  ask INTEGER NOT NULL DEFAULT 0 CHECK (ask IN (0,1))
);
CREATE UNIQUE INDEX IF NOT EXISTS options_kind_name_idx ON options (kind, lower(trim(name)));

-- Flyash ledger: one row per transaction, by date. receipts is a JSON array of installments
-- [{"date":"YYYY-MM-DD","amount":n,"remarks":""}] for Income rows (always [] for Expense).
-- Received = sum of receipts; pending = amount - received.
CREATE TABLE IF NOT EXISTS flyash_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  type TEXT NOT NULL CHECK (type IN ('Income','Expense')),
  descr TEXT NOT NULL CHECK (length(trim(descr)) > 0),
  amount REAL NOT NULL CHECK (amount > 0),
  remarks TEXT NOT NULL DEFAULT '',
  qty REAL CHECK (qty IS NULL OR qty >= 0),
  receipts TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(receipts) AND json_type(receipts) = 'array'),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS flyash_entries_date_idx ON flyash_entries (date);

-- Small key/value store. 'flyash_opening' = {"amount": n, "date": "YYYY-MM-DD"}
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL CHECK (json_valid(value))
);

-- Edit history for entries. Written by the Worker in the same batch as the change itself.
CREATE TABLE IF NOT EXISTS entry_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  by_user TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL CHECK (action IN ('Added','Edited','Deleted')),
  ym TEXT NOT NULL,
  q TEXT NOT NULL DEFAULT '{}',
  pv TEXT
);

-- Defaults (skipped when the tables already have rows)
INSERT INTO customers (name, color)
  SELECT column1, column2 FROM (VALUES ('OEM', '#151d2b'), ('AVS', '#ee2a1e'), ('Others', '#94A3B8'))
  WHERE NOT EXISTS (SELECT 1 FROM customers);

INSERT INTO options (kind, name, ask)
  SELECT column1, column2, column3 FROM (VALUES
    ('expense', 'Salary', 0), ('expense', 'Vehicle Maintenance', 0),
    ('expense', 'BPCL', 0), ('expense', 'Other', 0),
    ('income', 'Canvassing Fees', 1), ('income', 'Agent Fees', 1), ('income', 'Other', 0),
    ('product', 'GGBS', 0), ('product', 'Cement', 0), ('product', 'MicroFine', 0)
  ) WHERE NOT EXISTS (SELECT 1 FROM options);

INSERT INTO options (kind, name, ask)
  SELECT column1, column2, 0 FROM (VALUES
    ('flyashIncome', 'Sales'), ('flyashIncome', 'Other Income'),
    ('flyashExpense', 'Other'), ('flyashExpense', 'Transport'), ('flyashExpense', 'Loading & Unloading'),
    ('flyashExpense', 'Labour'), ('flyashExpense', 'Electricity'), ('flyashExpense', 'Repairs & Maintenance'),
    ('flyashExpense', 'Storage / Godown Rent'), ('flyashExpense', 'Weighbridge Charges'),
    ('flyashExpense', 'Loading Charges'), ('flyashExpense', 'Unloading Charges'),
    ('flyashExpense', 'Commission'), ('flyashExpense', 'Bank Charges'), ('flyashExpense', 'Miscellaneous')
  ) WHERE NOT EXISTS (SELECT 1 FROM options WHERE kind IN ('flyashIncome','flyashExpense'));
