import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireHr, todayYmd } from "@/lib/hr/store";
import { HttpError } from "@/lib/d1-store";

const VALID_STATUSES = new Set(["present", "absent", "friday_holiday", "national_holiday"]);

export async function GET(req: NextRequest) {
  try {
    const { db, profile } = await requireHr();
    const sp = req.nextUrl.searchParams;
    const type = sp.get("type") === "equipment" ? "equipment" : "worker";
    const month = sp.get("month");
    const date = sp.get("date");
    const projectId = profile.role === "supervisor" ? profile.project_id : sp.get("project_id");
    const workerId = sp.get("worker_id");

    const table = type === "equipment" ? "hr_equipment_attendance" : "hr_attendance";
    const idCol = type === "equipment" ? "equipment_id" : "worker_id";

    const where: string[] = [];
    const params: unknown[] = [];
    if (projectId) { where.push("project_id = ?"); params.push(projectId); }
    if (workerId) { where.push(`${idCol} = ?`); params.push(workerId); }
    if (date) { where.push("date = ?"); params.push(date); }
    else if (month) { where.push("date LIKE ?"); params.push(`${month}%`); }

    const sql = `SELECT * FROM ${table}${where.length ? " WHERE " + where.join(" AND ") : ""} ORDER BY date DESC LIMIT 25000`;
    const res = await db.prepare(sql).bind(...params).all();
    return NextResponse.json({ records: res.results });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { db, profile } = await requireHr(["admin", "supervisor"]);
    const body = (await req.json()) as {
      type?: "worker" | "equipment";
      records?: Array<{ target_id: string; project_id: string; date: string; status: string }>;
      target_id?: string;
      project_id?: string;
      date?: string;
      status?: string;
    };

    const type = body.type === "equipment" ? "equipment" : "worker";
    const table = type === "equipment" ? "hr_equipment_attendance" : "hr_attendance";
    const idCol = type === "equipment" ? "equipment_id" : "worker_id";

    const items = Array.isArray(body.records)
      ? body.records
      : body.target_id && body.project_id && body.date && body.status
        ? [{ target_id: body.target_id, project_id: body.project_id, date: body.date, status: body.status }]
        : [];

    if (items.length === 0) throw new HttpError("No attendance records provided", 400);

    const today = todayYmd();
    if (profile.role === "supervisor") {
      // Check if supervisor is locked for today
      const locked = await db
        .prepare("SELECT id FROM hr_submissions WHERE supervisor_name = ? AND project_id = ? AND date = ?")
        .bind(profile.name, profile.project_id, today)
        .first();
      if (locked) throw new HttpError("Today's attendance is submitted and locked.", 403);
    }

    let created = 0;
    let updated = 0;
    const stmts = [];

    for (const r of items) {
      if (!VALID_STATUSES.has(r.status)) continue;
      if (profile.role === "supervisor" && (r.date !== today || r.project_id !== profile.project_id)) {
        continue;
      }
      stmts.push(
        db
          .prepare(
            `INSERT INTO ${table}(id, ${idCol}, project_id, date, status, marked_by)
             VALUES(?,?,?,?,?,?)
             ON CONFLICT(${idCol}, project_id, date) DO UPDATE SET
               status = excluded.status,
               marked_by = excluded.marked_by,
               updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
          )
          .bind(randomUUID(), r.target_id, r.project_id, r.date, r.status, profile.name),
      );
      created++;
    }

    // Batch 500 at a time as specified
    for (let i = 0; i < stmts.length; i += 500) {
      await db.batch(stmts.slice(i, i + 500));
    }

    return NextResponse.json({ ok: true, count: stmts.length, created, updated });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { db, profile } = await requireHr(["admin", "supervisor"]);
    const sp = req.nextUrl.searchParams;
    const type = sp.get("type") === "equipment" ? "equipment" : "worker";
    const table = type === "equipment" ? "hr_equipment_attendance" : "hr_attendance";
    const idCol = type === "equipment" ? "equipment_id" : "worker_id";

    const id = sp.get("id");
    const targetId = sp.get("target_id");
    const projectId = sp.get("project_id");
    const date = sp.get("date");
    const month = sp.get("month");
    const mode = sp.get("mode");

    if (profile.role === "supervisor") {
      // Supervisors can only unmark their own today's unlocked records
      const today = todayYmd();
      const locked = await db
        .prepare("SELECT id FROM hr_submissions WHERE supervisor_name = ? AND project_id = ? AND date = ?")
        .bind(profile.name, profile.project_id, today)
        .first();
      if (locked) throw new HttpError("Attendance is locked.", 403);
      const ownerTable = type === "equipment" ? "hr_equipment" : "hr_workers";
      if (targetId && date === today) {
        await db
          .prepare(
            `DELETE FROM ${table}
             WHERE ${idCol} = ? AND project_id = ? AND date = ?
               AND ${idCol} IN (SELECT id FROM ${ownerTable} WHERE project_id = ? AND supervisor = ?)`,
          )
          .bind(targetId, profile.project_id, today, profile.project_id, profile.name)
          .run();
        return NextResponse.json({ ok: true });
      }
      if (mode === "unmark_day" && date === today) {
        await db
          .prepare(
            `DELETE FROM ${table}
             WHERE project_id = ? AND date = ?
               AND ${idCol} IN (SELECT id FROM ${ownerTable} WHERE project_id = ? AND supervisor = ?)`,
          )
          .bind(profile.project_id, today, profile.project_id, profile.name)
          .run();
        return NextResponse.json({ ok: true });
      }
      throw new HttpError("Supervisors cannot delete records", 403);
    }

    let targetIds: string[] = [];
    try {
      const text = await req.text();
      if (text) {
        const parsed = JSON.parse(text) as { target_ids?: unknown };
        if (Array.isArray(parsed.target_ids)) {
          targetIds = parsed.target_ids.filter((x): x is string => typeof x === "string" && x.length > 0);
        }
      }
    } catch {
      // Ignore empty or non-JSON body
    }

    if (id) {
      await db.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run();
    } else if (targetId && projectId && date) {
      await db.prepare(`DELETE FROM ${table} WHERE ${idCol}=? AND project_id=? AND date=?`).bind(targetId, projectId, date).run();
    } else if (mode === "unmark_day" && projectId && date) {
      if (targetIds.length > 0) {
        const stmts = targetIds.map((tid) =>
          db.prepare(`DELETE FROM ${table} WHERE ${idCol}=? AND project_id=? AND date=?`).bind(tid, projectId, date),
        );
        for (let i = 0; i < stmts.length; i += 500) {
          await db.batch(stmts.slice(i, i + 500));
        }
      } else {
        await db.prepare(`DELETE FROM ${table} WHERE project_id=? AND date=?`).bind(projectId, date).run();
      }
    } else if (mode === "unmark_month" && projectId && month) {
      if (targetIds.length > 0) {
        const stmts = targetIds.map((tid) =>
          db.prepare(`DELETE FROM ${table} WHERE ${idCol}=? AND project_id=? AND date LIKE ?`).bind(tid, projectId, `${month}%`),
        );
        for (let i = 0; i < stmts.length; i += 500) {
          await db.batch(stmts.slice(i, i + 500));
        }
      } else {
        await db.prepare(`DELETE FROM ${table} WHERE project_id=? AND date LIKE ?`).bind(projectId, `${month}%`).run();
      }
    } else if (mode === "delete_project" && projectId) {
      await db.prepare(`DELETE FROM ${table} WHERE project_id=?`).bind(projectId).run();
    } else if (mode === "delete_all") {
      await db.prepare(`DELETE FROM ${table}`).run();
    } else {
      throw new HttpError("Invalid delete parameters", 400);
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}
