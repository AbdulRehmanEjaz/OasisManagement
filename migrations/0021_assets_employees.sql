CREATE TABLE IF NOT EXISTS assets_employees (
  iqama_number TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  position TEXT NOT NULL DEFAULT '',
  site TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

ALTER TABLE assets_items ADD COLUMN position TEXT NOT NULL DEFAULT '';
