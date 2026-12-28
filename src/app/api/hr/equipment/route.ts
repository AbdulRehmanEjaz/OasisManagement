import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireHr } from "@/lib/hr/store";
import { HttpError } from "@/lib/d1-store";

export async function GET() {
  try {
    const { db } = await requireHr();
    const res = await db.prepare("SELECT * FROM hr_equipment ORDER BY rowid ASC").all();
    return NextResponse.json({ equipment: res.results });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { db } = await requireHr(["admin"]);
    const b = (await req.json()) as Record<string, unknown>;

    if (Array.isArray(b.equipment)) {
      const list = b.equipment as Array<Record<string, unknown>>;
      const stmts = [];
      for (const item of list) {
        const name = String(item.name || "").trim();
        if (!name) continue;
        const status = item.status === "inactive" ? "inactive" : "active";
        const dailyRate = Number(item.daily_rate || 0) || 0;
        stmts.push(
          db
            .prepare(
              `INSERT INTO hr_equipment(id,name,plate_no,driver_name,driver_id,supervisor,company,project_id,daily_rate,status)
               VALUES(?,?,?,?,?,?,?,?,?,?)`,
            )
            .bind(
              randomUUID(),
              name,
              String(item.plate_no || "").trim(),
              String(item.driver_name || "").trim(),
              String(item.driver_id || "").trim(),
              String(item.supervisor || "").trim(),
              String(item.company || "").trim(),
              String(item.project_id || "").trim(),
              dailyRate,
              status,
            ),
        );
      }
      if (stmts.length === 0) throw new HttpError("No valid equipment rows provided", 400);
      for (let i = 0; i < stmts.length; i += 100) {
        await db.batch(stmts.slice(i, i + 100));
      }
      return NextResponse.json({ imported: stmts.length }, { status: 201 });
    }

    const name = String(b.name || "").trim();
    if (!name) throw new HttpError("Equipment name is required", 400);
    const id = randomUUID();
    const status = b.status === "inactive" ? "inactive" : "active";
    const dailyRate = Number(b.daily_rate || 0) || 0;
    await db
      .prepare(
        `INSERT INTO hr_equipment(id,name,plate_no,driver_name,driver_id,supervisor,company,project_id,daily_rate,status)
         VALUES(?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        id,
        name,
        String(b.plate_no || "").trim(),
        String(b.driver_name || "").trim(),
        String(b.driver_id || "").trim(),
        String(b.supervisor || "").trim(),
        String(b.company || "").trim(),
        String(b.project_id || "").trim(),
        dailyRate,
        status,
      )
      .run();
    const row = await db.prepare("SELECT * FROM hr_equipment WHERE id = ?").bind(id).first();
    return NextResponse.json({ equipment: row }, { status: 201 });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { db } = await requireHr(["admin"]);
    const b = (await req.json()) as Record<string, unknown>;
    const id = String(b.id || "").trim();
    if (!id) throw new HttpError("Equipment id is required", 400);
    const existing = await db.prepare("SELECT * FROM hr_equipment WHERE id = ?").bind(id).first<Record<string, unknown>>();
    if (!existing) throw new HttpError("Equipment not found", 404);

    const name = b.name !== undefined ? String(b.name).trim() : String(existing.name);
    const plate_no = b.plate_no !== undefined ? String(b.plate_no).trim() : String(existing.plate_no || "");
    const driver_name = b.driver_name !== undefined ? String(b.driver_name).trim() : String(existing.driver_name || "");
    const driver_id = b.driver_id !== undefined ? String(b.driver_id).trim() : String(existing.driver_id || "");
    const supervisor = b.supervisor !== undefined ? String(b.supervisor).trim() : String(existing.supervisor || "");
    const company = b.company !== undefined ? String(b.company).trim() : String(existing.company || "");
    const project_id = b.project_id !== undefined ? String(b.project_id).trim() : String(existing.project_id || "");
    const daily_rate = b.daily_rate !== undefined ? Number(b.daily_rate) || 0 : Number(existing.daily_rate) || 0;
    const status = b.status === "inactive" ? "inactive" : b.status === "active" ? "active" : String(existing.status || "active");

    await db
      .prepare(
        `UPDATE hr_equipment SET name=?, plate_no=?, driver_name=?, driver_id=?, supervisor=?, company=?, project_id=?, daily_rate=?, status=?,
         updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`,
      )
      .bind(name, plate_no, driver_name, driver_id, supervisor, company, project_id, daily_rate, status, id)
      .run();
    const row = await db.prepare("SELECT * FROM hr_equipment WHERE id = ?").bind(id).first();
    return NextResponse.json({ equipment: row });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { db } = await requireHr(["admin"]);
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!id) throw new HttpError("Equipment id is required", 400);
    await db.prepare("DELETE FROM hr_equipment WHERE id = ?").bind(id).run();
    return NextResponse.json({ ok: true });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}
