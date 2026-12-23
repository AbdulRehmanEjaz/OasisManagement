import { NextRequest } from "next/server";
import { isSameOrigin } from "@/lib/request-security";
import { failure, json } from "@/lib/http";
import { HttpError } from "@/lib/d1-store";
import { requireFleet } from "@/lib/fleet/store";
import { listEmployees, syncHrDirectoryToAll } from "@/lib/assets/store";

export async function GET() {
  try {
    const { db } = await requireFleet(false);
    let employees: Awaited<ReturnType<typeof listEmployees>> = [];
    try {
      employees = await listEmployees(db);
    } catch {
      employees = [];
    }
    return json({ employees });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) throw new HttpError("FORBIDDEN", 403);
    const { db } = await requireFleet(true);
    const synced = await syncHrDirectoryToAll(db);
    return json({ ok: true, synced });
  } catch (e) {
    return failure(e);
  }
}
