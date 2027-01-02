-- HR & Employee Affairs Panel (/hraffairs)
-- Sessions and Digital Leave & Travel Request Forms

CREATE TABLE IF NOT EXISTS hraffairs_sessions (
  token_hash TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK(role IN ('admin','viewer')),
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS hraffairs_sessions_expires ON hraffairs_sessions(expires_at);

CREATE TABLE IF NOT EXISTS hraffairs_vacation_requests (
  id TEXT PRIMARY KEY,
  request_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Approved','Rejected','Draft')),

  -- Employee Info
  employee_name TEXT NOT NULL DEFAULT '',
  employee_name_ar TEXT NOT NULL DEFAULT '',
  employee_id TEXT NOT NULL DEFAULT '',
  employee_id_ar TEXT NOT NULL DEFAULT '',
  job_title TEXT NOT NULL DEFAULT '',
  job_title_ar TEXT NOT NULL DEFAULT '',
  department_site TEXT NOT NULL DEFAULT '',
  department_site_ar TEXT NOT NULL DEFAULT '',
  contract_start_date TEXT NOT NULL DEFAULT '',
  contract_end_date TEXT NOT NULL DEFAULT '',

  -- Leave Dates
  leave_start_date TEXT NOT NULL DEFAULT '',
  leave_end_date TEXT NOT NULL DEFAULT '',
  number_of_days TEXT NOT NULL DEFAULT '',

  -- Reason & Notes
  reason_for_leave TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',

  -- Type of Leave Requested
  leave_types TEXT NOT NULL DEFAULT '[]',
  other_leave_type TEXT NOT NULL DEFAULT '',

  -- Accompanied By
  accompanied_by TEXT NOT NULL DEFAULT '',
  accompanied_age TEXT NOT NULL DEFAULT '',

  -- Travel Sector
  travel_sector_note TEXT NOT NULL DEFAULT '',
  travel_rows TEXT NOT NULL DEFAULT '[{"from":"","to":"","date":"","flight_number":""},{"from":"","to":"","date":"","flight_number":""},{"from":"","to":"","date":"","flight_number":""}]',

  -- Contact, Work Dates & Unpaid Amount
  contact_address TEXT NOT NULL DEFAULT '',
  contact_tel_1 TEXT NOT NULL DEFAULT '',
  contact_tel_2 TEXT NOT NULL DEFAULT '',
  contact_tel_3 TEXT NOT NULL DEFAULT '',
  last_working_day TEXT NOT NULL DEFAULT '',
  first_day_back TEXT NOT NULL DEFAULT '',
  unpaid_vacation_amount TEXT NOT NULL DEFAULT '',

  -- Signatures
  employee_sign TEXT NOT NULL DEFAULT '',
  employee_sign_img TEXT NOT NULL DEFAULT '',
  employee_sign_date TEXT NOT NULL DEFAULT '',
  supervisor_sign TEXT NOT NULL DEFAULT '',
  supervisor_sign_img TEXT NOT NULL DEFAULT '',
  supervisor_sign_date TEXT NOT NULL DEFAULT '',
  manager_approval TEXT NOT NULL DEFAULT '',
  manager_approval_img TEXT NOT NULL DEFAULT '',
  manager_approval_date TEXT NOT NULL DEFAULT '',

  -- For Account use only
  account_departure_date TEXT NOT NULL DEFAULT '',
  account_arrival_date TEXT NOT NULL DEFAULT '',
  account_days_benefit TEXT NOT NULL DEFAULT '',
  account_entitled_amount TEXT NOT NULL DEFAULT '',
  account_other_benefit TEXT NOT NULL DEFAULT '',

  -- Personnel & Administration
  admin_travel_coordinator TEXT NOT NULL DEFAULT '',
  admin_govt_relation_coordinator TEXT NOT NULL DEFAULT '',
  admin_regional_manager_sign TEXT NOT NULL DEFAULT '',
  admin_administration_sign TEXT NOT NULL DEFAULT '',
  admin_date TEXT NOT NULL DEFAULT '',

  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS hraffairs_vac_active ON hraffairs_vacation_requests(deleted_at, created_at DESC);
CREATE INDEX IF NOT EXISTS hraffairs_vac_code ON hraffairs_vacation_requests(request_code);
