import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireHr } from "@/lib/hr/store";
import { HttpError } from "@/lib/d1-store";

export async function GET() {
  try {
    const { db } = await requireHr();
    const res = await db.prepare("SELECT * FROM hr_projects ORDER BY name ASC").all();
    return NextResponse.json({ projects: res.results });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { db } = await requireHr(["admin"]);
    const b = (await req.json()) as Record<string, string>;
    const name = String(b.name || "").trim();
    if (!name) throw new HttpError("Project name is required", 400);
    const id = randomUUID();
    const status = ["active", "completed", "on_hold"].includes(b.status) ? b.status : "active";
    await db
      .prepare(
        `INSERT INTO hr_projects(id,name,location,client,project_manager,project_manager_designation,start_date,end_date,status)
         VALUES(?,?,?,?,?,?,?,?,?)`,
      )
      .bind(
        id,
        name,
        String(b.location || "").trim(),
        String(b.client || "").trim(),
        String(b.project_manager || "").trim(),
        String(b.project_manager_designation || "").trim(),
        String(b.start_date || "").trim(),
        String(b.end_date || "").trim(),
        status,
      )
      .run();
    const row = await db.prepare("SELECT * FROM hr_projects WHERE id = ?").bind(id).first();
    return NextResponse.json({ project: row }, { status: 201 });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { db } = await requireHr(["admin"]);
    const b = (await req.json()) as Record<string, string>;
    const id = String(b.id || "").trim();
    if (!id) throw new HttpError("Project id is required", 400);
    const name = String(b.name || "").trim();
    if (!name) throw new HttpError("Project name is required", 400);
    const status = ["active", "completed", "on_hold"].includes(b.status) ? b.status : "active";
    await db
      .prepare(
        `UPDATE hr_projects SET name=?, location=?, client=?, project_manager=?, project_manager_designation=?,
         start_date=?, end_date=?, status=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`,
      )
      .bind(
        name,
        String(b.location || "").trim(),
        String(b.client || "").trim(),
        String(b.project_manager || "").trim(),
        String(b.project_manager_designation || "").trim(),
        String(b.start_date || "").trim(),
        String(b.end_date || "").trim(),
        status,
        id,
      )
      .run();
    const row = await db.prepare("SELECT * FROM hr_projects WHERE id = ?").bind(id).first();
    return NextResponse.json({ project: row });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { db } = await requireHr(["admin"]);
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!id) throw new HttpError("Project id is required", 400);
    await db.prepare("DELETE FROM hr_projects WHERE id = ?").bind(id).run();
    return NextResponse.json({ ok: true });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}
