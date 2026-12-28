import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireHr } from "@/lib/hr/store";
import { HttpError, pinSchema } from "@/lib/d1-store";

export async function GET() {
  try {
    const { db, profile } = await requireHr(["admin", "viewer"]);
    const res = await db.prepare("SELECT * FROM hr_supervisors ORDER BY role ASC, name ASC").all();
    const list = res.results.map((r: Record<string, unknown>) => ({
      ...r,
      active: Boolean(r.active),
      pin: profile.role === "admin" ? r.pin : "•••",
    }));
    return NextResponse.json({ supervisors: list });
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
    const pin = String(b.pin || "").trim();
    const role = ["admin", "supervisor", "viewer"].includes(String(b.role)) ? String(b.role) : "supervisor";
    const project_id = role === "supervisor" ? String(b.project_id || "").trim() : "";

    if (!name) throw new HttpError("Name is required", 400);
    pinSchema.parse(pin);
    if (role === "supervisor" && !project_id) throw new HttpError("Project is required for supervisors", 400);

    const dup = await db.prepare("SELECT id FROM hr_supervisors WHERE pin = ?").bind(pin).first();
    if (dup) throw new HttpError("PIN is already in use", 409);

    const id = randomUUID();
    await db
      .prepare("INSERT INTO hr_supervisors(id,name,pin,project_id,role,active) VALUES(?,?,?,?,?,1)")
      .bind(id, name, pin, project_id, role)
      .run();

    const row = await db.prepare("SELECT * FROM hr_supervisors WHERE id = ?").bind(id).first<Record<string, unknown>>();
    return NextResponse.json({ supervisor: { ...row, active: Boolean(row?.active) } }, { status: 201 });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { db, profile } = await requireHr(["admin"]);
    const b = (await req.json()) as Record<string, unknown>;
    const id = String(b.id || "").trim();
    if (!id) throw new HttpError("ID is required", 400);

    const existing = await db.prepare("SELECT * FROM hr_supervisors WHERE id = ?").bind(id).first<Record<string, unknown>>();
    if (!existing) throw new HttpError("User not found", 404);

    const name = b.name !== undefined ? String(b.name).trim() : String(existing.name);
    const role = b.role !== undefined && ["admin", "supervisor", "viewer"].includes(String(b.role)) ? String(b.role) : String(existing.role);
    const project_id = b.project_id !== undefined ? String(b.project_id).trim() : String(existing.project_id || "");
    const active = b.active !== undefined ? (b.active ? 1 : 0) : Number(existing.active);
    let pin = String(existing.pin);
    let pinChanged = false;
    const roleChanged = role !== String(existing.role);

    if (b.pin !== undefined && String(b.pin).trim() !== pin) {
      pin = String(b.pin).trim();
      pinSchema.parse(pin);
      const dup = await db.prepare("SELECT id FROM hr_supervisors WHERE pin = ? AND id != ?").bind(pin, id).first();
      if (dup) throw new HttpError("PIN is already in use", 409);
      pinChanged = true;
    }

    await db
      .prepare(
        `UPDATE hr_supervisors SET name=?, pin=?, project_id=?, role=?, active=?,
         updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`,
      )
      .bind(name, pin, role === "supervisor" ? project_id : "", role, active, id)
      .run();

    // Immediately revoke active sessions whenever a PIN changes, role changes, or account is deactivated
    if (pinChanged || roleChanged || !active) {
      await db.prepare("DELETE FROM hr_sessions WHERE user_id = ?").bind(id).run();
    }

    const row = await db.prepare("SELECT * FROM hr_supervisors WHERE id = ?").bind(id).first<Record<string, unknown>>();
    return NextResponse.json({
      supervisor: { ...row, active: Boolean(row?.active) },
      reauthenticate: id === profile.id && (pinChanged || roleChanged || !active),
    });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { db, profile } = await requireHr(["admin"]);
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!id) throw new HttpError("ID is required", 400);
    if (id === profile.id) throw new HttpError("Cannot delete your own account", 400);
    await db.prepare("DELETE FROM hr_supervisors WHERE id = ?").bind(id).run();
    await db.prepare("DELETE FROM hr_sessions WHERE user_id = ?").bind(id).run();
    return NextResponse.json({ ok: true });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}
