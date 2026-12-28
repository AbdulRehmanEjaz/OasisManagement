import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireHr } from "@/lib/hr/store";
import { HttpError } from "@/lib/d1-store";

export async function GET() {
  try {
    const { db } = await requireHr();
    const res = await db.prepare("SELECT * FROM hr_companies ORDER BY name ASC").all();
    return NextResponse.json({ companies: res.results });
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
    if (!name) throw new HttpError("Company name is required", 400);

    const existing = await db
      .prepare("SELECT id FROM hr_companies WHERE LOWER(name) = LOWER(?)")
      .bind(name)
      .first<{ id: string }>();
    if (existing) throw new HttpError("Company already exists", 409);

    const id = randomUUID();
    await db
      .prepare("INSERT INTO hr_companies(id, name) VALUES(?, ?)")
      .bind(id, name)
      .run();
    const row = await db.prepare("SELECT * FROM hr_companies WHERE id = ?").bind(id).first();
    return NextResponse.json({ company: row }, { status: 201 });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { db } = await requireHr(["admin"]);
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!id) throw new HttpError("Company id is required", 400);
    await db.prepare("DELETE FROM hr_companies WHERE id = ?").bind(id).run();
    return NextResponse.json({ ok: true });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status });
  }
}
