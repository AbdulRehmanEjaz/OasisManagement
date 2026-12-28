import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireHr } from "@/lib/hr/store";
import { HttpError } from "@/lib/d1-store";

export async function GET() {
  try {
    const { db } = await requireHr(["admin", "viewer"]);
    const res = await db.prepare("SELECT * FROM hr_notification_managers ORDER BY name ASC").all();
    const list = res.results.map((r: Record<string, unknown>) => ({
      ...r,
      active: Boolean(r.active),
      project_ids: (() => { try { return JSON.parse(String(r.project_ids || "[]")); } catch { return []; } })(),
    }));
    return NextResponse.json({ notifications: list });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { db } = await requireHr(["admin"]);
    const b = (await req.json()) as Record<string, unknown>;
    const name = String(b.name || "").trim();
    if (!name) throw new HttpError("Name is required", 400);
    const id = randomUUID();
    const notify_via = ["email", "whatsapp", "both"].includes(String(b.notify_via)) ? String(b.notify_via) : "email";
    const project_ids = Array.isArray(b.project_ids) ? b.project_ids : [];
    const active = b.active === false ? 0 : 1;
    await db
      .prepare(
        `INSERT INTO hr_notification_managers(id,name,email,whatsapp_number,notify_via,project_ids,active)
         VALUES(?,?,?,?,?,?,?)`,
      )
      .bind(
        id,
        name,
        String(b.email || "").trim(),
        String(b.whatsapp_number || "").trim(),
        notify_via,
        JSON.stringify(project_ids),
        active,
      )
      .run();
    const row = await db.prepare("SELECT * FROM hr_notification_managers WHERE id = ?").bind(id).first<Record<string, unknown>>();
    return NextResponse.json({
      notification: { ...row, active: Boolean(row?.active), project_ids },
    }, { status: 201 });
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
    if (!id) throw new HttpError("ID is required", 400);
    const existing = await db.prepare("SELECT * FROM hr_notification_managers WHERE id = ?").bind(id).first<Record<string, unknown>>();
    if (!existing) throw new HttpError("Not found", 404);

    const name = b.name !== undefined ? String(b.name).trim() : String(existing.name);
    const email = b.email !== undefined ? String(b.email).trim() : String(existing.email || "");
    const whatsapp_number = b.whatsapp_number !== undefined ? String(b.whatsapp_number).trim() : String(existing.whatsapp_number || "");
    const notify_via = b.notify_via !== undefined && ["email", "whatsapp", "both"].includes(String(b.notify_via)) ? String(b.notify_via) : String(existing.notify_via || "email");
    const project_ids = Array.isArray(b.project_ids) ? b.project_ids : (() => { try { return JSON.parse(String(existing.project_ids || "[]")); } catch { return []; } })();
    const active = b.active !== undefined ? (b.active ? 1 : 0) : Number(existing.active);

    await db
      .prepare(
        `UPDATE hr_notification_managers SET name=?, email=?, whatsapp_number=?, notify_via=?, project_ids=?, active=?,
         updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`,
      )
      .bind(name, email, whatsapp_number, notify_via, JSON.stringify(project_ids), active, id)
      .run();
    const row = await db.prepare("SELECT * FROM hr_notification_managers WHERE id = ?").bind(id).first<Record<string, unknown>>();
    return NextResponse.json({ notification: { ...row, active: Boolean(row?.active), project_ids } });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { db } = await requireHr(["admin"]);
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!id) throw new HttpError("ID is required", 400);
    await db.prepare("DELETE FROM hr_notification_managers WHERE id = ?").bind(id).run();
    return NextResponse.json({ ok: true });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}
