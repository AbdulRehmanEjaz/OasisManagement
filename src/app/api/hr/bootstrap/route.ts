import { NextRequest, NextResponse } from "next/server";
import { requireHr, todayYmd } from "@/lib/hr/store";
import { HttpError } from "@/lib/d1-store";

export async function GET(req: NextRequest) {
  try {
    const { db, profile } = await requireHr();
    const url = req.nextUrl;
    const month = url.searchParams.get("month") || todayYmd().slice(0, 7);
    const isSup = profile.role === "supervisor";

    const [projectsRes, companiesRes, workersRes, equipmentRes, subsRes] = await Promise.all([
      isSup
        ? db.prepare("SELECT * FROM hr_projects WHERE id = ? ORDER BY name ASC").bind(profile.project_id).all()
        : db.prepare("SELECT * FROM hr_projects ORDER BY name ASC").all(),
      db.prepare("SELECT * FROM hr_companies ORDER BY name ASC").all(),
      isSup
        ? db.prepare("SELECT * FROM hr_workers WHERE project_id = ? AND supervisor = ? ORDER BY rowid ASC").bind(profile.project_id, profile.name).all()
        : db.prepare("SELECT * FROM hr_workers ORDER BY rowid ASC").all(),
      isSup
        ? db.prepare("SELECT * FROM hr_equipment WHERE project_id = ? AND supervisor = ? ORDER BY rowid ASC").bind(profile.project_id, profile.name).all()
        : db.prepare("SELECT * FROM hr_equipment ORDER BY rowid ASC").all(),
      isSup
        ? db.prepare("SELECT * FROM hr_submissions WHERE supervisor_name = ? AND project_id = ? ORDER BY date DESC LIMIT 60").bind(profile.name, profile.project_id).all()
        : db.prepare("SELECT * FROM hr_submissions ORDER BY date DESC LIMIT 500").all(),
    ]);

    const workers = workersRes.results;
    const attLimit = Math.max(5000, workers.length * 35);

    const [attRes, eqAttRes] = await Promise.all([
      isSup
        ? db.prepare("SELECT * FROM hr_attendance WHERE project_id = ? AND date LIKE ? ORDER BY date DESC LIMIT ?").bind(profile.project_id, `${month}%`, attLimit).all()
        : db.prepare("SELECT * FROM hr_attendance WHERE date LIKE ? ORDER BY date DESC LIMIT ?").bind(`${month}%`, attLimit).all(),
      isSup
        ? db.prepare("SELECT * FROM hr_equipment_attendance WHERE project_id = ? AND date LIKE ? ORDER BY date DESC LIMIT ?").bind(profile.project_id, `${month}%`, attLimit).all()
        : db.prepare("SELECT * FROM hr_equipment_attendance WHERE date LIKE ? ORDER BY date DESC LIMIT ?").bind(`${month}%`, attLimit).all(),
    ]);

    let supervisors: unknown[] = [];
    let notifications: unknown[] = [];
    if (profile.role === "admin" || profile.role === "viewer") {
      const [supRes, notRes] = await Promise.all([
        db.prepare("SELECT * FROM hr_supervisors ORDER BY role ASC, name ASC").all(),
        db.prepare("SELECT * FROM hr_notification_managers ORDER BY name ASC").all(),
      ]);
      supervisors = supRes.results.map((r: Record<string, unknown>) => ({
        ...r,
        active: Boolean(r.active),
        pin: profile.role === "admin" ? r.pin : "•••",
      }));
      notifications = notRes.results.map((r: Record<string, unknown>) => ({
        ...r,
        active: Boolean(r.active),
        project_ids: (() => { try { return JSON.parse(String(r.project_ids || "[]")); } catch { return []; } })(),
      }));
    }

    const submissions = subsRes.results.map((r: Record<string, unknown>) => ({
      ...r,
      stats: (() => { try { return JSON.parse(String(r.stats || "{}")); } catch { return {}; } })(),
    }));

    return NextResponse.json({
      profile,
      projects: projectsRes.results,
      companies: companiesRes.results,
      workers,
      equipment: equipmentRes.results,
      attendance: attRes.results,
      equipmentAttendance: eqAttRes.results,
      supervisors,
      notifications,
      submissions,
    });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to load data" }, { status });
  }
}
