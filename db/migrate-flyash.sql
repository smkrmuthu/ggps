-- One-off upgrade for a database created before the Flyash tabs. Safe to re-run.
--   local:  npm run db:migrate:flyash
--   remote: npm run db:migrate:flyash:remote
-- Fresh databases don't need this: db/schema.sql already has everything.

-- SQLite can't change a CHECK constraint, so rebuild options to allow the two Flyash lists.
-- ids are kept, so nothing that refers to an option changes.
DROP TABLE IF EXISTS options_new;
CREATE TABLE options_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('expense','income','product','flyashIncome','flyashExpense')),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  ask INTEGER NOT NULL DEFAULT 0 CHECK (ask IN (0,1))
);
INSERT INTO options_new (id, kind, name, ask) SELECT id, kind, name, ask FROM options;
DROP TABLE options;
ALTER TABLE options_new RENAME TO options;
CREATE UNIQUE INDEX IF NOT EXISTS options_kind_name_idx ON options (kind, lower(trim(name)));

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

INSERT INTO options (kind, name, ask)
  SELECT column1, column2, 0 FROM (VALUES
    ('flyashIncome', 'Sales'), ('flyashIncome', 'Other Income'),
    ('flyashExpense', 'Other'), ('flyashExpense', 'Transport'), ('flyashExpense', 'Loading & Unloading'),
    ('flyashExpense', 'Labour'), ('flyashExpense', 'Electricity'), ('flyashExpense', 'Repairs & Maintenance'),
    ('flyashExpense', 'Storage / Godown Rent'), ('flyashExpense', 'Weighbridge Charges'),
    ('flyashExpense', 'Loading Charges'), ('flyashExpense', 'Unloading Charges'),
    ('flyashExpense', 'Commission'), ('flyashExpense', 'Bank Charges'), ('flyashExpense', 'Miscellaneous')
  ) WHERE NOT EXISTS (SELECT 1 FROM options WHERE kind IN ('flyashIncome','flyashExpense'));
