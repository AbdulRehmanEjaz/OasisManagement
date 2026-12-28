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
  created_at?: string;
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
  created_at?: string;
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
};

export type HrAttendance = {
  id: string;
  worker_id: string;
  project_id: string;
  date: string;
  status: AttendanceStatus;
  marked_by: string;
};

export type HrEquipmentAttendance = {
  id: string;
  equipment_id: string;
  project_id: string;
  date: string;
  status: AttendanceStatus;
  marked_by: string;
};

export type HrSupervisor = {
  id: string;
  name: string;
  pin: string;
  project_id: string;
  role: HrRole;
  active: boolean;
};

export type HrNotificationManager = {
  id: string;
  name: string;
  email: string;
  whatsapp_number: string;
  notify_via: "email" | "whatsapp" | "both";
  project_ids: string[];
  active: boolean;
};

export type HrSubmission = {
  id: string;
  supervisor_name: string;
  project_id: string;
  date: string;
  stats: { present: number; absent: number; friday: number; holiday: number; total: number };
  created_at?: string;
};

export const STATUS_META: Record<
  AttendanceStatus,
  { letter: string; label: string; ar: string; color: string; bg: string; border: string; hex: string }
> = {
  present: { letter: "P", label: "Present", ar: "حاضر", color: "#15803d", bg: "#dcfce7", border: "#86efac", hex: "FFDCFCE7" },
  absent: { letter: "A", label: "Absent", ar: "غائب", color: "#b91c1c", bg: "#fee2e2", border: "#fca5a5", hex: "FFFEE2E2" },
  friday_holiday: { letter: "F", label: "Friday", ar: "جمعة", color: "#a16207", bg: "#fef9c3", border: "#fde047", hex: "FFFEF9C3" },
  national_holiday: { letter: "V", label: "Vacation", ar: "عطلة", color: "#c2410c", bg: "#ffedd5", border: "#fdba74", hex: "FFFFEDD5" },
};

export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function yesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function lastNDays(n: number): string[] {
  const arr: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    arr.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
  }
  return arr;
}

export function daysInMonth(ym: string): number {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

export function isFridayDate(ymd: string): boolean {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return false;
  return new Date(y, m - 1, d).getDay() === 5;
}

export function isWorkerActive(w: HrWorker): boolean {
  if (w.status === "inactive") return false;
  if (w.status === "active") return true;
  return Boolean(w.supervisor && w.supervisor.trim());
}

export function defaultWorkerRate(position: string): number {
  const p = (position || "").toLowerCase();
  if (p.includes("foreman") || p.includes("forman")) return 200;
  return 130;
}

export function displaySupervisor(sup?: string): string {
  return sup && sup.trim() ? sup.trim() : "Inactive";
}

export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === "," && !inQ) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function normalizeStatusInput(val: string): AttendanceStatus | null {
  const s = (val || "").trim().toLowerCase();
  if (s === "p" || s === "present" || s === "حاضر") return "present";
  if (s === "a" || s === "absent" || s === "غائب") return "absent";
  if (s === "f" || s === "friday" || s === "friday_holiday" || s === "جمعة") return "friday_holiday";
  if (s === "v" || s === "h" || s === "vacation" || s === "holiday" || s === "national_holiday" || s === "عطلة") return "national_holiday";
  return null;
}
