import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireHr } from "@/lib/hr/store";
import { HttpError } from "@/lib/d1-store";

export async function GET() {
  try {
    const { db } = await requireHr();
    const res = await db.prepare("SELECT * FROM hr_workers ORDER BY rowid ASC").all();
    return NextResponse.json({ workers: res.results });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { db } = await requireHr(["admin"]);
    const body = (await req.json()) as Record<string, unknown>;
    const items = Array.isArray(body.workers) ? (body.workers as Record<string, string>[]) : [body as Record<string, string>];

    const created: unknown[] = [];
    const stmts = [];
    for (const b of items) {
      const name = String(b.name || "").trim();
      const worker_id = String(b.worker_id || "").trim();
      const position = String(b.position || "").trim();
      if (!name || !worker_id || !position) {
        if (items.length === 1) throw new HttpError("Name, Worker ID, and Position are required", 400);
        continue;
      }
      const id = randomUUID();
      const status = b.status === "inactive" ? "inactive" : "active";
      stmts.push(
        db
          .prepare(
            `INSERT INTO hr_workers(id,name,worker_id,position,company,project_id,supervisor,status)
             VALUES(?,?,?,?,?,?,?,?)`,
          )
          .bind(
            id,
            name,
            worker_id,
            position,
            String(b.company || "").trim(),
            String(b.project_id || "").trim(),
            String(b.supervisor || "").trim(),
            status,
          ),
      );
      created.push({ id, name, worker_id, position, company: String(b.company || "").trim(), project_id: String(b.project_id || "").trim(), supervisor: String(b.supervisor || "").trim(), status });
    }
    for (let i = 0; i < stmts.length; i += 100) {
      await db.batch(stmts.slice(i, i + 100));
    }
    return NextResponse.json({ worker: created[0], workers: created, count: created.length }, { status: 201 });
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
    if (!id) throw new HttpError("Worker id is required", 400);

    const existing = await db.prepare("SELECT * FROM hr_workers WHERE id = ?").bind(id).first<Record<string, string>>();
    if (!existing) throw new HttpError("Worker not found", 404);

    const name = b.name !== undefined ? String(b.name).trim() : existing.name;
    const worker_id = b.worker_id !== undefined ? String(b.worker_id).trim() : existing.worker_id;
    const position = b.position !== undefined ? String(b.position).trim() : existing.position;
    const company = b.company !== undefined ? String(b.company).trim() : existing.company;
    const project_id = b.project_id !== undefined ? String(b.project_id).trim() : existing.project_id;
    const supervisor = b.supervisor !== undefined ? String(b.supervisor).trim() : existing.supervisor;
    const status = b.status === "inactive" ? "inactive" : b.status === "active" ? "active" : existing.status;

    await db
      .prepare(
        `UPDATE hr_workers SET name=?, worker_id=?, position=?, company=?, project_id=?, supervisor=?, status=?,
         updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`,
      )
      .bind(name, worker_id, position, company, project_id, supervisor, status, id)
      .run();
    const row = await db.prepare("SELECT * FROM hr_workers WHERE id = ?").bind(id).first();
    return NextResponse.json({ worker: row });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { db } = await requireHr(["admin"]);
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!id) throw new HttpError("Worker id is required", 400);
    await db.prepare("DELETE FROM hr_workers WHERE id = ?").bind(id).run();
    return NextResponse.json({ ok: true });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}
