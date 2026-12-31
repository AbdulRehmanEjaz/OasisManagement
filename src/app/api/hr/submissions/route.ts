import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireHr, sendAttendanceNotifications } from "@/lib/hr/store";
import { HttpError } from "@/lib/d1-store";

export async function POST(req: NextRequest) {
  try {
    const { db, profile } = await requireHr(["admin", "supervisor"]);
    const b = (await req.json()) as {
      supervisor_name?: string;
      project_id: string;
      date: string;
      stats: { present: number; absent: number; friday: number; holiday: number; unmarked?: number; total: number };
      lock_only?: boolean;
    };

    const supName = profile.role === "supervisor" ? profile.name : String(b.supervisor_name || profile.name).trim();
    const projectId = profile.role === "supervisor" ? profile.project_id : String(b.project_id || "").trim();
    const date = String(b.date || "").trim();
    if (!projectId || !date) throw new HttpError("Project and date are required", 400);

    const stats = b.stats || { present: 0, absent: 0, friday: 0, holiday: 0, total: 0 };

    if (profile.role === "supervisor" && !b.lock_only) {
      const [activeWorkersRow, markedWorkersRow, activeEqRow, markedEqRow] = await Promise.all([
        db
          .prepare(
            "SELECT COUNT(*) AS cnt FROM hr_workers WHERE project_id = ? AND supervisor = ? AND (status IS NULL OR status != 'inactive')",
          )
          .bind(projectId, supName)
          .first<{ cnt: number }>(),
        db
          .prepare(
            `SELECT COUNT(DISTINCT a.worker_id) AS cnt
             FROM hr_attendance a
             INNER JOIN hr_workers w ON w.id = a.worker_id
             WHERE a.project_id = ? AND a.date = ? AND w.project_id = ? AND w.supervisor = ? AND (w.status IS NULL OR w.status != 'inactive')`,
          )
          .bind(projectId, date, projectId, supName)
          .first<{ cnt: number }>(),
        db
          .prepare(
            "SELECT COUNT(*) AS cnt FROM hr_equipment WHERE project_id = ? AND supervisor = ? AND status = 'active'",
          )
          .bind(projectId, supName)
          .first<{ cnt: number }>(),
        db
          .prepare(
            `SELECT COUNT(DISTINCT ea.equipment_id) AS cnt
             FROM hr_equipment_attendance ea
             INNER JOIN hr_equipment e ON e.id = ea.equipment_id
             WHERE ea.project_id = ? AND ea.date = ? AND e.project_id = ? AND e.supervisor = ? AND e.status = 'active'`,
          )
          .bind(projectId, date, projectId, supName)
          .first<{ cnt: number }>(),
      ]);

      const totalWorkers = Number(activeWorkersRow?.cnt || 0);
      const markedWorkers = Number(markedWorkersRow?.cnt || 0);
      const totalEquipment = Number(activeEqRow?.cnt || 0);
      const markedEquipment = Number(markedEqRow?.cnt || 0);

      if (totalEquipment > 0 && (markedWorkers < totalWorkers || markedEquipment < totalEquipment)) {
        throw new HttpError(
          "Equipment is assigned to you. Please mark attendance for both Manpower and Equipment before submitting. | تم تعيين معدات لك. يرجى تسجيل حضور العمال والمعدات معاً قبل الإرسال.",
          400,
        );
      }
      if (markedWorkers < totalWorkers) {
        throw new HttpError(
          "Please mark attendance for all workers before submitting. | يرجى تسجيل حضور جميع العمال قبل الإرسال.",
          400,
        );
      }
    }

    await db
      .prepare(
        `INSERT INTO hr_submissions(id, supervisor_name, project_id, date, stats)
         VALUES(?,?,?,?,?)
         ON CONFLICT(supervisor_name, project_id, date) DO UPDATE SET stats = excluded.stats`,
      )
      .bind(randomUUID(), supName, projectId, date, JSON.stringify(stats))
      .run();

    if (!b.lock_only) {
      await sendAttendanceNotifications(
        db,
        projectId,
        date,
        {
          present: stats.present || 0,
          absent: stats.absent || 0,
          friday: stats.friday || 0,
          holiday: stats.holiday || 0,
          unmarked: stats.unmarked || 0,
          total: stats.total || 0,
        },
        supName,
      );
    }

    const row = await db
      .prepare("SELECT * FROM hr_submissions WHERE supervisor_name=? AND project_id=? AND date=?")
      .bind(supName, projectId, date)
      .first();
    return NextResponse.json({ submission: row }, { status: 201 });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { db } = await requireHr(["admin"]);
    const sp = req.nextUrl.searchParams;
    const supervisor_name = sp.get("supervisor_name") || "";
    const project_id = sp.get("project_id") || "";
    const date = sp.get("date") || "";
    if (!supervisor_name || !project_id || !date) {
      throw new HttpError("supervisor_name, project_id, and date are required", 400);
    }
    await db
      .prepare("DELETE FROM hr_submissions WHERE supervisor_name=? AND project_id=? AND date=?")
      .bind(supervisor_name, project_id, date)
      .run();
    return NextResponse.json({ ok: true });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}
