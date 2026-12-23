CREATE TABLE IF NOT EXISTS assets_sessions (
  token_hash TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK(role IN ('admin','viewer')),
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS assets_sessions_expires ON assets_sessions(expires_at);

CREATE TABLE IF NOT EXISTS assets_items (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Laptops',
  site TEXT NOT NULL DEFAULT '',
  assigned_to TEXT NOT NULL DEFAULT '',
  iqama_number TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active','Non-Active','In Repair','Retired','Lost')),
  serial_number TEXT NOT NULL DEFAULT '',
  cpu TEXT NOT NULL DEFAULT '',
  ram TEXT NOT NULL DEFAULT '',
  storage TEXT NOT NULL DEFAULT '',
  gpu TEXT NOT NULL DEFAULT '',
  refresh_rate TEXT NOT NULL DEFAULT '',
  display_size TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS assets_items_active ON assets_items(deleted_at, created_at DESC);
CREATE INDEX IF NOT EXISTS assets_items_code ON assets_items(asset_id);
