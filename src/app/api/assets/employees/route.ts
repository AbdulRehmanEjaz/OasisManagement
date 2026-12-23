import { NextRequest } from "next/server";
import { z } from "zod";
import { isSameOrigin } from "@/lib/request-security";
import { json, failure } from "@/lib/http";
import { HttpError } from "@/lib/d1-store";
import {
  deleteEmployee,
  employeeInputSchema,
  listEmployees,
  requireAssets,
  syncHrDirectoryToAll,
  upsertEmployees,
} from "@/lib/assets/store";

export async function GET() {
  try {
    const { db } = await requireAssets(false);
    const employees = await listEmployees(db);
    return json({ employees });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) throw new HttpError("FORBIDDEN", 403);
    const { db } = await requireAssets(true);
    const body = await req.json();
    const action = z
      .enum(["import", "upsert", "delete", "sync"])
      .parse(body.action);

    if (action === "sync") {
      const synced = await syncHrDirectoryToAll(db);
      return json({ ok: true, synced });
    }

    if (action === "import") {
      const list = z.array(employeeInputSchema).min(1).max(5000).parse(body.employees);
      const count = await upsertEmployees(db, list);
      const synced = await syncHrDirectoryToAll(db);
      const employees = await listEmployees(db);
      return json({ ok: true, count, synced, employees });
    }

    if (action === "upsert") {
      const emp = employeeInputSchema.parse(body.employee);
      await upsertEmployees(db, [emp]);
      const synced = await syncHrDirectoryToAll(db);
      const employees = await listEmployees(db);
      return json({ ok: true, synced, employees });
    }

    const iqama = z.string().trim().min(1).parse(body.iqama_number);
    await deleteEmployee(db, iqama);
    const employees = await listEmployees(db);
    return json({ ok: true, employees });
  } catch (e) {
    return failure(e);
  }
}
