-- Manpower & Equipment Management (HR / Workforce & Equipment Attendance System)

CREATE TABLE IF NOT EXISTS hr_projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  client TEXT NOT NULL DEFAULT '',
  project_manager TEXT NOT NULL DEFAULT '',
  project_manager_designation TEXT NOT NULL DEFAULT '',
  start_date TEXT NOT NULL DEFAULT '',
  end_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','on_hold')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS hr_workers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  worker_id TEXT NOT NULL,
  position TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  project_id TEXT NOT NULL DEFAULT '',
  supervisor TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS hr_workers_project ON hr_workers(project_id);
CREATE INDEX IF NOT EXISTS hr_workers_status ON hr_workers(status);

CREATE TABLE IF NOT EXISTS hr_equipment (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  plate_no TEXT NOT NULL DEFAULT '',
  driver_name TEXT NOT NULL DEFAULT '',
  driver_id TEXT NOT NULL DEFAULT '',
  supervisor TEXT NOT NULL DEFAULT '',
  company TEXT NOT NULL DEFAULT '',
  project_id TEXT NOT NULL DEFAULT '',
  daily_rate REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS hr_equipment_project ON hr_equipment(project_id);

CREATE TABLE IF NOT EXISTS hr_attendance (
  id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('present','absent','friday_holiday','national_holiday')),
  marked_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(worker_id, project_id, date)
);
CREATE INDEX IF NOT EXISTS hr_attendance_date ON hr_attendance(date);
CREATE INDEX IF NOT EXISTS hr_attendance_proj_date ON hr_attendance(project_id, date);

CREATE TABLE IF NOT EXISTS hr_equipment_attendance (
  id TEXT PRIMARY KEY,
  equipment_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('present','absent','friday_holiday','national_holiday')),
  marked_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(equipment_id, project_id, date)
);
CREATE INDEX IF NOT EXISTS hr_eq_att_date ON hr_equipment_attendance(date);
CREATE INDEX IF NOT EXISTS hr_eq_att_proj_date ON hr_equipment_attendance(project_id, date);

CREATE TABLE IF NOT EXISTS hr_supervisors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  pin TEXT NOT NULL UNIQUE,
  project_id TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'supervisor' CHECK(role IN ('admin','supervisor','viewer')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS hr_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','supervisor','viewer')),
  project_id TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS hr_sessions_expires ON hr_sessions(expires_at);

CREATE TABLE IF NOT EXISTS hr_notification_managers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  whatsapp_number TEXT NOT NULL DEFAULT '',
  notify_via TEXT NOT NULL DEFAULT 'email' CHECK(notify_via IN ('email','whatsapp','both')),
  project_ids TEXT NOT NULL DEFAULT '[]',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS hr_submissions (
  id TEXT PRIMARY KEY,
  supervisor_name TEXT NOT NULL,
  project_id TEXT NOT NULL,
  date TEXT NOT NULL,
  stats TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(supervisor_name, project_id, date)
);
CREATE INDEX IF NOT EXISTS hr_submissions_date ON hr_submissions(date);
