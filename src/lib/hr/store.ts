import "server-only";
import { cookies } from "next/headers";
import { randomBytes, randomUUID } from "node:crypto";
import type { D1Database } from "@cloudflare/workers-types";
import { getBindings } from "@/lib/runtime";
import { HttpError, pinSchema, tokenHash } from "@/lib/d1-store";

export type HrRole = "admin" | "supervisor" | "viewer";
export type AttendanceStatus = "present" | "absent" | "friday_holiday" | "national_holiday";

export type HrProfile = {
  id: string;
  name: string;
  role: HrRole;
  project_id: string;
};

export type HrCompany = {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

export type HrProject = {
  id: string;
  name: string;
  location: string;
  client: string;
  project_manager: string;
  project_manager_designation: string;
  start_date: string;
  end_date: string;
  status: "active" | "completed" | "on_hold";
  created_at: string;
  updated_at: string;
};

export type HrWorker = {
  id: string;
  name: string;
  worker_id: string;
  position: string;
  company: string;
  project_id: string;
  supervisor: string;
  status: "active" | "inactive";
  created_at: string;
  updated_at: string;
};

export type HrEquipment = {
  id: string;
  name: string;
  plate_no: string;
  driver_name: string;
  driver_id: string;
  supervisor: string;
  company: string;
  project_id: string;
  daily_rate: number;
  status: "active" | "inactive";
  created_at: string;
  updated_at: string;
};

export type HrAttendance = {
  id: string;
  worker_id: string;
  project_id: string;
  date: string;
  status: AttendanceStatus;
  marked_by: string;
  created_at: string;
  updated_at: string;
};

export type HrEquipmentAttendance = {
  id: string;
  equipment_id: string;
  project_id: string;
  date: string;
  status: AttendanceStatus;
  marked_by: string;
  created_at: string;
  updated_at: string;
};

export type HrSupervisor = {
  id: string;
  name: string;
  pin: string;
  project_id: string;
  role: HrRole;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type HrNotificationManager = {
  id: string;
  name: string;
  email: string;
  whatsapp_number: string;
  notify_via: "email" | "whatsapp" | "both";
  project_ids: string[];
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type HrSubmission = {
  id: string;
  supervisor_name: string;
  project_id: string;
  date: string;
  stats: { present: number; absent: number; friday: number; holiday: number; total: number };
  created_at: string;
};

export const hrCookieName = () =>
  process.env.NODE_ENV === "production" ? "__Host-hr-session" : "hr-panel-session";

let hrSchemaReady = false;

export async function ensureHrSchema(db: D1Database) {
  if (hrSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS hr_companies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS hr_projects (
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
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS hr_workers (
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
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS hr_workers_project ON hr_workers(project_id)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS hr_workers_status ON hr_workers(status)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS hr_equipment (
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
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS hr_equipment_project ON hr_equipment(project_id)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS hr_attendance (
      id TEXT PRIMARY KEY,
      worker_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('present','absent','friday_holiday','national_holiday')),
      marked_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      UNIQUE(worker_id, project_id, date)
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS hr_attendance_date ON hr_attendance(date)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS hr_attendance_proj_date ON hr_attendance(project_id, date)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS hr_equipment_attendance (
      id TEXT PRIMARY KEY,
      equipment_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('present','absent','friday_holiday','national_holiday')),
      marked_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      UNIQUE(equipment_id, project_id, date)
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS hr_eq_att_date ON hr_equipment_attendance(date)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS hr_eq_att_proj_date ON hr_equipment_attendance(project_id, date)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS hr_supervisors (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      pin TEXT NOT NULL UNIQUE,
      project_id TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'supervisor' CHECK(role IN ('admin','supervisor','viewer')),
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS hr_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','supervisor','viewer')),
      project_id TEXT NOT NULL DEFAULT '',
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS hr_sessions_expires ON hr_sessions(expires_at)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS hr_notification_managers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      whatsapp_number TEXT NOT NULL DEFAULT '',
      notify_via TEXT NOT NULL DEFAULT 'email' CHECK(notify_via IN ('email','whatsapp','both')),
      project_ids TEXT NOT NULL DEFAULT '[]',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS hr_submissions (
      id TEXT PRIMARY KEY,
      supervisor_name TEXT NOT NULL,
      project_id TEXT NOT NULL,
      date TEXT NOT NULL,
      stats TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      UNIQUE(supervisor_name, project_id, date)
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS hr_submissions_date ON hr_submissions(date)`),
  ]);

  // Seed default Admin (090) and Viewer (080) if hr_supervisors is empty
  const countRow = await db.prepare("SELECT COUNT(*) as c FROM hr_supervisors").first<{ c: number }>();
  if (!countRow || countRow.c === 0) {
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO hr_supervisors(id,name,pin,project_id,role,active) VALUES(?,?,?,?,?,1)").bind(
        randomUUID(), "Admin Manager", "090", "", "admin"
      ),
      db.prepare("INSERT OR IGNORE INTO hr_supervisors(id,name,pin,project_id,role,active) VALUES(?,?,?,?,?,1)").bind(
        randomUUID(), "Operations Viewer", "080", "", "viewer"
      ),
    ]);
  }
  hrSchemaReady = true;
}

export async function getHrDb(): Promise<D1Database> {
  const { DB } = await getBindings();
  if (!DB) throw new HttpError("Database binding missing", 503);
  await ensureHrSchema(DB);
  return DB;
}

export async function loginHr(pin: string) {
  pinSchema.parse(pin);
  const db = await getHrDb();
  const user = await db
    .prepare("SELECT id, name, pin, project_id, role, active FROM hr_supervisors WHERE pin = ?")
    .bind(pin)
    .first<{ id: string; name: string; pin: string; project_id: string; role: HrRole; active: number }>();

  if (!user) throw new HttpError("Invalid PIN. Please try again.", 401);
  if (!user.active) throw new HttpError("Account is inactive. Contact administrator.", 403);

  const token = randomBytes(32).toString("hex");
  const expiresAt = Date.now() + 12 * 3600000;
  await db
    .prepare("INSERT INTO hr_sessions(token_hash, user_id, name, role, project_id, expires_at) VALUES(?,?,?,?,?,?)")
    .bind(tokenHash(token), user.id, user.name, user.role, user.project_id || "", expiresAt)
    .run();

  const profile: HrProfile = {
    id: user.id,
    name: user.name,
    role: user.role,
    project_id: user.project_id || "",
  };
  return { token, profile };
}

export async function logoutHr() {
  const store = await cookies();
  const token = store.get(hrCookieName())?.value;
  if (token) {
    const db = await getHrDb();
    await db.prepare("DELETE FROM hr_sessions WHERE token_hash = ?").bind(tokenHash(token)).run();
  }
}

export async function requireHr(allowedRoles?: HrRole[]): Promise<{ db: D1Database; profile: HrProfile }> {
  const store = await cookies();
  const token = store.get(hrCookieName())?.value;
  if (!token) throw new HttpError("Unauthorized", 401);
  const db = await getHrDb();
  const session = await db
    .prepare("SELECT user_id, name, role, project_id, expires_at FROM hr_sessions WHERE token_hash = ?")
    .bind(tokenHash(token))
    .first<{ user_id: string; name: string; role: HrRole; project_id: string; expires_at: number }>();

  if (!session || session.expires_at < Date.now()) {
    throw new HttpError("Session expired", 401);
  }
  const user = await db
    .prepare("SELECT id, name, role, project_id, active FROM hr_supervisors WHERE id = ?")
    .bind(session.user_id)
    .first<{ id: string; name: string; role: HrRole; project_id: string; active: number }>();
  if (!user || !user.active) {
    throw new HttpError("Account inactive", 403);
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new HttpError("Forbidden", 403);
  }
  return {
    db,
    profile: {
      id: user.id,
      name: user.name,
      role: user.role,
      project_id: user.project_id || "",
    },
  };
}

export function todayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function sendAttendanceNotifications(
  db: D1Database,
  projectId: string,
  date: string,
  stats: { present: number; absent: number; friday: number; holiday: number; unmarked: number; total: number },
  submittedBy: string,
) {
  try {
    const project = await db.prepare("SELECT name FROM hr_projects WHERE id = ?").bind(projectId).first<{ name: string }>();
    const projectName = project?.name || projectId;
    const managers = (
      await db
        .prepare("SELECT id, name, email, whatsapp_number, notify_via, project_ids FROM hr_notification_managers WHERE active = 1")
        .all<{ id: string; name: string; email: string; whatsapp_number: string; notify_via: string; project_ids: string }>()
    ).results;

    const rate = stats.present + stats.absent > 0 ? Math.round((stats.present / (stats.present + stats.absent)) * 100) : 0;
    const submittedTime = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const summaryText = `Attendance Submitted — ${projectName} — ${date}\nSubmitted by: ${submittedBy} at ${submittedTime}\nPresent: ${stats.present}\nAbsent: ${stats.absent}\nFriday: ${stats.friday}\nNational Holiday: ${stats.holiday}\nUnmarked: ${stats.unmarked}\nTotal: ${stats.total}\nAttendance Rate: ${rate}%`;

    const resendKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.NOTIFICATION_FROM_EMAIL || "notifications@advacon.sa";

    for (const m of managers) {
      let pids: string[] = [];
      try { pids = JSON.parse(m.project_ids || "[]"); } catch { pids = []; }
      if (pids.length > 0 && !pids.includes(projectId)) continue;

      let body = summaryText;
      if ((m.notify_via === "whatsapp" || m.notify_via === "both") && m.whatsapp_number) {
        const cleanNum = m.whatsapp_number.replace(/[^\d]/g, "");
        const waLink = `https://wa.me/${cleanNum}?text=${encodeURIComponent(summaryText)}`;
        body += `\n\nWhatsApp Link:\n${waLink}`;
      }

      if (resendKey && m.email) {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: fromEmail,
            to: [m.email],
            subject: `Attendance Submitted — ${projectName} — ${date}`,
            text: body,
          }),
        }).catch(() => {});
      }
    }
  } catch {
    // Failures must never block attendance saving
  }
}
