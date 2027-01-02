import { NextRequest } from "next/server";
import { z } from "zod";
import { isSameOrigin } from "@/lib/request-security";
import { failure, json } from "@/lib/http";
import { HttpError } from "@/lib/d1-store";
import { VACATION_STATUSES } from "@/lib/hraffairs/helpers";
import {
  createVacationRequest,
  deleteVacationRequest,
  getVacationRequestById,
  listVacationRequests,
  requireHrAffairs,
  updateVacationRequest,
  updateVacationStatus,
  vacationInputSchema,
} from "@/lib/hraffairs/store";

export async function GET(req: NextRequest) {
  try {
    const { db, profile } = await requireHrAffairs(false);
    const id = req.nextUrl.searchParams.get("id");
    if (id) {
      const request = await getVacationRequestById(db, id);
      if (!request) throw new HttpError("Vacation request not found.", 404);
      return json({ request, profile });
    }
    const requests = await listVacationRequests(db);
    return json({ requests, profile });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) {
      throw new HttpError(
        "Blocked cross-origin request. Please reload the page and try again.",
        403,
      );
    }
    const { db } = await requireHrAffairs(true);
    const body = await req.json();
    const action = z
      .enum(["create", "update", "status", "delete"])
      .parse(body.action);

    if (action === "create") {
      const data = vacationInputSchema.parse(body.request);
      const request = await createVacationRequest(db, data);
      return json({ ok: true, request }, 201);
    }

    const id = z.string().trim().min(1, "Invalid request ID.").parse(body.id);

    if (action === "update") {
      const data = vacationInputSchema.parse(body.request);
      const request = await updateVacationRequest(db, id, data);
      return json({ ok: true, request });
    }

    if (action === "status") {
      const status = z.enum(VACATION_STATUSES).parse(body.status);
      const request = await updateVacationStatus(db, id, status);
      return json({ ok: true, request });
    }

    await deleteVacationRequest(db, id);
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
