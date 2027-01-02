import "server-only";
import { cookies } from "next/headers";
import { randomBytes, randomUUID } from "node:crypto";
import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { getBindings } from "@/lib/runtime";
import { HttpError, pinSchema, tokenHash } from "@/lib/d1-store";
import {
  LEAVE_TYPE_IDS,
  VACATION_STATUSES,
  nextVacationCode,
  normalizeTravelRows,
  type DirectoryEmployee,
  type LeaveTypeId,
  type VacationRequestItem,
  type VacationStatus,
} from "./helpers";

export type HrAffairsRole = "admin" | "viewer";
export type HrAffairsProfile = { role: HrAffairsRole; full_name: string };

const HRAFFAIRS_PINS: Record<string, HrAffairsRole> = {
  "090": "admin",
  "080": "viewer",
};

export const hrAffairsCookieName = () =>
  process.env.NODE_ENV === "production"
    ? "__Host-hraffairs-session"
    : "hraffairs-panel-session";

let schemaReady = false;

async function ensureHrAffairsSchema(db: D1Database) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS hraffairs_sessions (
      token_hash TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK(role IN ('admin','viewer')),
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    )`),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS hraffairs_sessions_expires ON hraffairs_sessions(expires_at)`,
    ),
    db.prepare(`CREATE TABLE IF NOT EXISTS hraffairs_vacation_requests (
      id TEXT PRIMARY KEY,
      request_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Approved','Rejected','Draft')),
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
      leave_start_date TEXT NOT NULL DEFAULT '',
      leave_end_date TEXT NOT NULL DEFAULT '',
      number_of_days TEXT NOT NULL DEFAULT '',
      reason_for_leave TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      leave_types TEXT NOT NULL DEFAULT '[]',
      other_leave_type TEXT NOT NULL DEFAULT '',
      accompanied_by TEXT NOT NULL DEFAULT '',
      accompanied_age TEXT NOT NULL DEFAULT '',
      travel_sector_note TEXT NOT NULL DEFAULT '',
      travel_rows TEXT NOT NULL DEFAULT '[{"from":"","to":"","date":"","flight_number":""},{"from":"","to":"","date":"","flight_number":""},{"from":"","to":"","date":"","flight_number":""}]',
      contact_address TEXT NOT NULL DEFAULT '',
      contact_tel_1 TEXT NOT NULL DEFAULT '',
      contact_tel_2 TEXT NOT NULL DEFAULT '',
      contact_tel_3 TEXT NOT NULL DEFAULT '',
      last_working_day TEXT NOT NULL DEFAULT '',
      first_day_back TEXT NOT NULL DEFAULT '',
      unpaid_vacation_amount TEXT NOT NULL DEFAULT '',
      employee_sign TEXT NOT NULL DEFAULT '',
      employee_sign_img TEXT NOT NULL DEFAULT '',
      employee_sign_date TEXT NOT NULL DEFAULT '',
      supervisor_sign TEXT NOT NULL DEFAULT '',
      supervisor_sign_img TEXT NOT NULL DEFAULT '',
      supervisor_sign_date TEXT NOT NULL DEFAULT '',
      manager_approval TEXT NOT NULL DEFAULT '',
      manager_approval_img TEXT NOT NULL DEFAULT '',
      manager_approval_date TEXT NOT NULL DEFAULT '',
      account_departure_date TEXT NOT NULL DEFAULT '',
      account_arrival_date TEXT NOT NULL DEFAULT '',
      account_days_benefit TEXT NOT NULL DEFAULT '',
      account_entitled_amount TEXT NOT NULL DEFAULT '',
      account_other_benefit TEXT NOT NULL DEFAULT '',
      admin_travel_coordinator TEXT NOT NULL DEFAULT '',
      admin_govt_relation_coordinator TEXT NOT NULL DEFAULT '',
      admin_regional_manager_sign TEXT NOT NULL DEFAULT '',
      admin_administration_sign TEXT NOT NULL DEFAULT '',
      admin_date TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      deleted_at TEXT
    )`),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS hraffairs_vac_active ON hraffairs_vacation_requests(deleted_at, created_at DESC)`,
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS hraffairs_vac_code ON hraffairs_vacation_requests(request_code)`,
    ),
  ]);

  for (const col of [
    "employee_sign_img",
    "supervisor_sign_img",
    "manager_approval_img",
  ]) {
    try {
      await db
        .prepare(
          `ALTER TABLE hraffairs_vacation_requests ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`,
        )
        .run();
    } catch {
      // Column already exists
    }
  }

  for (const colDef of [
    "contract_end_date TEXT NOT NULL DEFAULT ''",
    "nationality TEXT NOT NULL DEFAULT ''",
    "project_no TEXT NOT NULL DEFAULT ''",
    "staff_group TEXT NOT NULL DEFAULT ''",
    "serial_no TEXT NOT NULL DEFAULT ''",
    "contract_status TEXT NOT NULL DEFAULT ''",
    "extra_data TEXT NOT NULL DEFAULT '{}'",
  ]) {
    try {
      await db
        .prepare(`ALTER TABLE assets_employees ADD COLUMN ${colDef}`)
        .run();
    } catch {
      // Table may not exist yet or column already exists
    }
  }

  schemaReady = true;
}

export async function getHrAffairsDb(): Promise<D1Database> {
  const env = await getBindings();
  if (!env.DB) {
    throw new HttpError(
      "D1 is not bound. Complete the Cloudflare database setup.",
      503,
    );
  }
  await ensureHrAffairsSchema(env.DB);
  return env.DB;
}

export async function hrAffairsLogin(db: D1Database, pin: string) {
  const clean = pinSchema.parse(pin);
  const role = HRAFFAIRS_PINS[clean];
  if (!role) throw new HttpError("Incorrect PIN. Try again.", 401);
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Math.floor(Date.now() / 1000) + 2592000;
  await db
    .prepare(
      `INSERT INTO hraffairs_sessions (token_hash, role, expires_at) VALUES (?, ?, ?)`,
    )
    .bind(tokenHash(token), role, expiresAt)
    .run();
  return { token, role };
}

export async function hrAffairsLogout(db: D1Database, token: string) {
  if (!token) return;
  await db
    .prepare(`DELETE FROM hraffairs_sessions WHERE token_hash = ?`)
    .bind(tokenHash(token))
    .run();
}

export async function requireHrAffairs(
  admin = false,
): Promise<{ db: D1Database; profile: HrAffairsProfile }> {
  const db = await getHrAffairsDb();
  const jar = await cookies();
  const token = jar.get(hrAffairsCookieName())?.value || "";
  if (!token) {
    throw new HttpError(
      "Your HR Affairs session cookie is missing. Please sign in again at /hraffairs/login.",
      401,
    );
  }
  const now = Math.floor(Date.now() / 1000);
  const hash = tokenHash(token);
  const row = await db
    .prepare(
      `SELECT role, expires_at FROM hraffairs_sessions WHERE token_hash = ?`,
    )
    .bind(hash)
    .first<{ role: HrAffairsRole; expires_at: number }>();
  if (!row) {
    throw new HttpError(
      "Your HR Affairs session is invalid or was signed out. Please sign in again at /hraffairs/login.",
      401,
    );
  }
  if (row.expires_at <= now) {
    throw new HttpError(
      "Your HR Affairs session has expired. Please refresh and sign in again at /hraffairs/login.",
      401,
    );
  }
  if (row.expires_at - now < 2500000) {
    await db
      .prepare(
        `UPDATE hraffairs_sessions SET expires_at = ? WHERE token_hash = ?`,
      )
      .bind(now + 2592000, hash)
      .run()
      .catch(() => {});
  }
  if (admin && row.role !== "admin") {
    throw new HttpError(
      "Viewer accounts are read-only. Sign in with the Admin PIN to create or edit HR Affairs forms.",
      403,
    );
  }
  return {
    db,
    profile: {
      role: row.role,
      full_name: row.role === "admin" ? "HR Affairs Admin" : "HR Affairs Viewer",
    },
  };
}

const strField = (max = 240) => z.string().max(max).optional().default("");
const signImgField = () =>
  z
    .string()
    .max(120000)
    .refine(
      (v) => v === "" || v.startsWith("data:image/png;base64,"),
      "Invalid signature image format.",
    )
    .optional()
    .default("");

const travelRowSchema = z.object({
  from: strField(120),
  to: strField(120),
  date: strField(64),
  flight_number: strField(64),
});

export const vacationInputSchema = z.object({
  request_code: strField(64),
  status: z.enum(VACATION_STATUSES).optional().default("Pending"),

  employee_name: z.string().trim().max(200).optional().default(""),
  employee_name_ar: strField(200),
  employee_id: strField(80),
  employee_id_ar: strField(80),
  job_title: strField(160),
  job_title_ar: strField(160),
  department_site: strField(180),
  department_site_ar: strField(180),
  contract_start_date: strField(64),
  contract_end_date: strField(64),

  leave_start_date: strField(64),
  leave_end_date: strField(64),
  number_of_days: strField(32),

  reason_for_leave: strField(500),
  notes: strField(2000),

  leave_types: z.array(z.enum(LEAVE_TYPE_IDS)).optional().default([]),
  other_leave_type: strField(200),

  accompanied_by: strField(300),
  accompanied_age: strField(64),

  travel_sector_note: strField(240),
  travel_rows: z.array(travelRowSchema).max(3).optional().default([]),

  contact_address: strField(400),
  contact_tel_1: strField(80),
  contact_tel_2: strField(80),
  contact_tel_3: strField(80),
  last_working_day: strField(64),
  first_day_back: strField(64),
  unpaid_vacation_amount: strField(120),

  employee_sign: strField(160),
  employee_sign_img: signImgField(),
  employee_sign_date: strField(64),
  supervisor_sign: strField(160),
  supervisor_sign_img: signImgField(),
  supervisor_sign_date: strField(64),
  manager_approval: strField(160),
  manager_approval_img: signImgField(),
  manager_approval_date: strField(64),

  account_departure_date: strField(80),
  account_arrival_date: strField(80),
  account_days_benefit: strField(80),
  account_entitled_amount: strField(120),
  account_other_benefit: strField(200),

  admin_travel_coordinator: strField(160),
  admin_govt_relation_coordinator: strField(160),
  admin_regional_manager_sign: strField(160),
  admin_administration_sign: strField(160),
  admin_date: strField(64),
});

export type VacationInput = z.infer<typeof vacationInputSchema>;

function parseLeaveTypes(raw: unknown): LeaveTypeId[] {
  if (Array.isArray(raw)) {
    return raw.filter((v): v is LeaveTypeId =>
      LEAVE_TYPE_IDS.includes(v as LeaveTypeId),
    );
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((v): v is LeaveTypeId =>
          LEAVE_TYPE_IDS.includes(v as LeaveTypeId),
        );
      }
    } catch {}
  }
  return [];
}

function parseTravelRows(raw: unknown) {
  if (typeof raw === "string") {
    try {
      return normalizeTravelRows(JSON.parse(raw));
    } catch {
      return normalizeTravelRows([]);
    }
  }
  return normalizeTravelRows(Array.isArray(raw) ? raw : []);
}

function mapRow(r: Record<string, unknown>): VacationRequestItem {
  return {
    id: String(r.id),
    request_code: String(r.request_code ?? ""),
    status: (VACATION_STATUSES.includes(r.status as VacationStatus)
      ? r.status
      : "Pending") as VacationStatus,

    employee_name: String(r.employee_name ?? ""),
    employee_name_ar: String(r.employee_name_ar ?? ""),
    employee_id: String(r.employee_id ?? ""),
    employee_id_ar: String(r.employee_id_ar ?? ""),
    job_title: String(r.job_title ?? ""),
    job_title_ar: String(r.job_title_ar ?? ""),
    department_site: String(r.department_site ?? ""),
    department_site_ar: String(r.department_site_ar ?? ""),
    contract_start_date: String(r.contract_start_date ?? ""),
    contract_end_date: String(r.contract_end_date ?? ""),

    leave_start_date: String(r.leave_start_date ?? ""),
    leave_end_date: String(r.leave_end_date ?? ""),
    number_of_days: String(r.number_of_days ?? ""),

    reason_for_leave: String(r.reason_for_leave ?? ""),
    notes: String(r.notes ?? ""),

    leave_types: parseLeaveTypes(r.leave_types),
    other_leave_type: String(r.other_leave_type ?? ""),

    accompanied_by: String(r.accompanied_by ?? ""),
    accompanied_age: String(r.accompanied_age ?? ""),

    travel_sector_note: String(r.travel_sector_note ?? ""),
    travel_rows: parseTravelRows(r.travel_rows),

    contact_address: String(r.contact_address ?? ""),
    contact_tel_1: String(r.contact_tel_1 ?? ""),
    contact_tel_2: String(r.contact_tel_2 ?? ""),
    contact_tel_3: String(r.contact_tel_3 ?? ""),
    last_working_day: String(r.last_working_day ?? ""),
    first_day_back: String(r.first_day_back ?? ""),
    unpaid_vacation_amount: String(r.unpaid_vacation_amount ?? ""),

    employee_sign: String(r.employee_sign ?? ""),
    employee_sign_img: String(r.employee_sign_img ?? ""),
    employee_sign_date: String(r.employee_sign_date ?? ""),
    supervisor_sign: String(r.supervisor_sign ?? ""),
    supervisor_sign_img: String(r.supervisor_sign_img ?? ""),
    supervisor_sign_date: String(r.supervisor_sign_date ?? ""),
    manager_approval: String(r.manager_approval ?? ""),
    manager_approval_img: String(r.manager_approval_img ?? ""),
    manager_approval_date: String(r.manager_approval_date ?? ""),

    account_departure_date: String(r.account_departure_date ?? ""),
    account_arrival_date: String(r.account_arrival_date ?? ""),
    account_days_benefit: String(r.account_days_benefit ?? ""),
    account_entitled_amount: String(r.account_entitled_amount ?? ""),
    account_other_benefit: String(r.account_other_benefit ?? ""),

    admin_travel_coordinator: String(r.admin_travel_coordinator ?? ""),
    admin_govt_relation_coordinator: String(
      r.admin_govt_relation_coordinator ?? "",
    ),
    admin_regional_manager_sign: String(r.admin_regional_manager_sign ?? ""),
    admin_administration_sign: String(r.admin_administration_sign ?? ""),
    admin_date: String(r.admin_date ?? ""),

    created_at: String(r.created_at ?? ""),
    updated_at: String(r.updated_at ?? ""),
  };
}

export async function listVacationRequests(
  db: D1Database,
): Promise<VacationRequestItem[]> {
  const res = await db
    .prepare(
      `SELECT * FROM hraffairs_vacation_requests WHERE deleted_at IS NULL ORDER BY created_at DESC`,
    )
    .all<Record<string, unknown>>();
  return (res.results || []).map(mapRow);
}

export async function getVacationRequestById(
  db: D1Database,
  id: string,
): Promise<VacationRequestItem | null> {
  const row = await db
    .prepare(
      `SELECT * FROM hraffairs_vacation_requests WHERE deleted_at IS NULL AND (id = ? OR request_code = ?) LIMIT 1`,
    )
    .bind(id, id)
    .first<Record<string, unknown>>();
  return row ? mapRow(row) : null;
}

export async function createVacationRequest(
  db: D1Database,
  input: VacationInput,
): Promise<VacationRequestItem> {
  const existing = await listVacationRequests(db);
  const code = input.request_code.trim() || nextVacationCode(existing);
  const id = randomUUID();
  const now = new Date().toISOString();
  const travelRowsJson = JSON.stringify(normalizeTravelRows(input.travel_rows));
  const leaveTypesJson = JSON.stringify(input.leave_types);

  await db
    .prepare(
      `INSERT INTO hraffairs_vacation_requests (
        id, request_code, status,
        employee_name, employee_name_ar, employee_id, employee_id_ar,
        job_title, job_title_ar, department_site, department_site_ar,
        contract_start_date, contract_end_date,
        leave_start_date, leave_end_date, number_of_days,
        reason_for_leave, notes, leave_types, other_leave_type,
        accompanied_by, accompanied_age, travel_sector_note, travel_rows,
        contact_address, contact_tel_1, contact_tel_2, contact_tel_3,
        last_working_day, first_day_back, unpaid_vacation_amount,
        employee_sign, employee_sign_img, employee_sign_date,
        supervisor_sign, supervisor_sign_img, supervisor_sign_date,
        manager_approval, manager_approval_img, manager_approval_date,
        account_departure_date, account_arrival_date, account_days_benefit,
        account_entitled_amount, account_other_benefit,
        admin_travel_coordinator, admin_govt_relation_coordinator,
        admin_regional_manager_sign, admin_administration_sign, admin_date,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?,
        ?, ?,
        ?, ?, ?,
        ?, ?
      )`,
    )
    .bind(
      id,
      code,
      input.status,
      input.employee_name,
      input.employee_name_ar,
      input.employee_id,
      input.employee_id_ar,
      input.job_title,
      input.job_title_ar,
      input.department_site,
      input.department_site_ar,
      input.contract_start_date,
      input.contract_end_date,
      input.leave_start_date,
      input.leave_end_date,
      input.number_of_days,
      input.reason_for_leave,
      input.notes,
      leaveTypesJson,
      input.other_leave_type,
      input.accompanied_by,
      input.accompanied_age,
      input.travel_sector_note,
      travelRowsJson,
      input.contact_address,
      input.contact_tel_1,
      input.contact_tel_2,
      input.contact_tel_3,
      input.last_working_day,
      input.first_day_back,
      input.unpaid_vacation_amount,
      input.employee_sign,
      input.employee_sign_img,
      input.employee_sign_date,
      input.supervisor_sign,
      input.supervisor_sign_img,
      input.supervisor_sign_date,
      input.manager_approval,
      input.manager_approval_img,
      input.manager_approval_date,
      input.account_departure_date,
      input.account_arrival_date,
      input.account_days_benefit,
      input.account_entitled_amount,
      input.account_other_benefit,
      input.admin_travel_coordinator,
      input.admin_govt_relation_coordinator,
      input.admin_regional_manager_sign,
      input.admin_administration_sign,
      input.admin_date,
      now,
      now,
    )
    .run();

  const created = await getVacationRequestById(db, id);
  if (!created) throw new HttpError("Failed to create vacation request.", 500);
  return created;
}

export async function updateVacationRequest(
  db: D1Database,
  id: string,
  input: VacationInput,
): Promise<VacationRequestItem> {
  const existing = await getVacationRequestById(db, id);
  if (!existing) throw new HttpError("Vacation request not found.", 404);
  const now = new Date().toISOString();
  const travelRowsJson = JSON.stringify(normalizeTravelRows(input.travel_rows));
  const leaveTypesJson = JSON.stringify(input.leave_types);

  await db
    .prepare(
      `UPDATE hraffairs_vacation_requests SET
        request_code = ?, status = ?,
        employee_name = ?, employee_name_ar = ?, employee_id = ?, employee_id_ar = ?,
        job_title = ?, job_title_ar = ?, department_site = ?, department_site_ar = ?,
        contract_start_date = ?, contract_end_date = ?,
        leave_start_date = ?, leave_end_date = ?, number_of_days = ?,
        reason_for_leave = ?, notes = ?, leave_types = ?, other_leave_type = ?,
        accompanied_by = ?, accompanied_age = ?, travel_sector_note = ?, travel_rows = ?,
        contact_address = ?, contact_tel_1 = ?, contact_tel_2 = ?, contact_tel_3 = ?,
        last_working_day = ?, first_day_back = ?, unpaid_vacation_amount = ?,
        employee_sign = ?, employee_sign_img = ?, employee_sign_date = ?,
        supervisor_sign = ?, supervisor_sign_img = ?, supervisor_sign_date = ?,
        manager_approval = ?, manager_approval_img = ?, manager_approval_date = ?,
        account_departure_date = ?, account_arrival_date = ?, account_days_benefit = ?,
        account_entitled_amount = ?, account_other_benefit = ?,
        admin_travel_coordinator = ?, admin_govt_relation_coordinator = ?,
        admin_regional_manager_sign = ?, admin_administration_sign = ?, admin_date = ?,
        updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
    )
    .bind(
      input.request_code.trim() || existing.request_code,
      input.status,
      input.employee_name,
      input.employee_name_ar,
      input.employee_id,
      input.employee_id_ar,
      input.job_title,
      input.job_title_ar,
      input.department_site,
      input.department_site_ar,
      input.contract_start_date,
      input.contract_end_date,
      input.leave_start_date,
      input.leave_end_date,
      input.number_of_days,
      input.reason_for_leave,
      input.notes,
      leaveTypesJson,
      input.other_leave_type,
      input.accompanied_by,
      input.accompanied_age,
      input.travel_sector_note,
      travelRowsJson,
      input.contact_address,
      input.contact_tel_1,
      input.contact_tel_2,
      input.contact_tel_3,
      input.last_working_day,
      input.first_day_back,
      input.unpaid_vacation_amount,
      input.employee_sign,
      input.employee_sign_img,
      input.employee_sign_date,
      input.supervisor_sign,
      input.supervisor_sign_img,
      input.supervisor_sign_date,
      input.manager_approval,
      input.manager_approval_img,
      input.manager_approval_date,
      input.account_departure_date,
      input.account_arrival_date,
      input.account_days_benefit,
      input.account_entitled_amount,
      input.account_other_benefit,
      input.admin_travel_coordinator,
      input.admin_govt_relation_coordinator,
      input.admin_regional_manager_sign,
      input.admin_administration_sign,
      input.admin_date,
      now,
      existing.id,
    )
    .run();

  const updated = await getVacationRequestById(db, existing.id);
  if (!updated) throw new HttpError("Vacation request not found.", 404);
  return updated;
}

export async function updateVacationStatus(
  db: D1Database,
  id: string,
  status: VacationStatus,
): Promise<VacationRequestItem> {
  const existing = await getVacationRequestById(db, id);
  if (!existing) throw new HttpError("Vacation request not found.", 404);
  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE hraffairs_vacation_requests SET status = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`,
    )
    .bind(status, now, existing.id)
    .run();
  const updated = await getVacationRequestById(db, existing.id);
  if (!updated) throw new HttpError("Vacation request not found.", 404);
  return updated;
}

export async function deleteVacationRequest(
  db: D1Database,
  id: string,
): Promise<void> {
  const now = new Date().toISOString();
  const res = await db
    .prepare(
      `UPDATE hraffairs_vacation_requests SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`,
    )
    .bind(now, now, id)
    .run();
  if (!res.meta.changes) throw new HttpError("Vacation request not found.", 404);
}

export async function listDirectoryEmployees(
  db: D1Database,
): Promise<DirectoryEmployee[]> {
  const map = new Map<string, DirectoryEmployee>();

  try {
    const res = await db
      .prepare(
        `SELECT iqama_number, full_name, position, site, contract_end_date,
                contract_status, nationality, project_no, staff_group
         FROM assets_employees ORDER BY full_name ASC`,
      )
      .all<Record<string, unknown>>();
    for (const r of res.results || []) {
      const empId = String(r.iqama_number ?? "").trim();
      const name = String(r.full_name ?? "").trim();
      if (!name && !empId) continue;
      const key = (empId || name).toLowerCase();
      map.set(key, {
        employee_id: empId,
        full_name: name,
        position: String(r.position ?? "").trim(),
        site: String(r.site ?? "").trim(),
        contract_end_date: String(r.contract_end_date ?? "").trim(),
        contract_status: String(r.contract_status ?? "").trim(),
        nationality: String(r.nationality ?? "").trim(),
        project_no: String(r.project_no ?? "").trim(),
        staff_group: String(r.staff_group ?? "").trim(),
        source: "directory",
      });
    }
  } catch {
    // assets_employees may not exist yet
  }

  try {
    const res = await db
      .prepare(
        `SELECT w.worker_id, w.name, w.position, COALESCE(p.name, '') AS project_name
         FROM hr_workers w
         LEFT JOIN hr_projects p ON p.id = w.project_id
         WHERE w.status = 'active'
         ORDER BY w.name ASC`,
      )
      .all<Record<string, unknown>>();
    for (const r of res.results || []) {
      const empId = String(r.worker_id ?? "").trim();
      const name = String(r.name ?? "").trim();
      if (!name && !empId) continue;
      const key = (empId || name).toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          employee_id: empId,
          full_name: name,
          position: String(r.position ?? "").trim(),
          site: String(r.project_name ?? "").trim(),
          contract_end_date: "",
          source: "workforce",
        });
      }
    }
  } catch {
    // hr_workers may not exist yet
  }

  return Array.from(map.values()).sort((a, b) =>
    a.full_name.localeCompare(b.full_name),
  );
}
