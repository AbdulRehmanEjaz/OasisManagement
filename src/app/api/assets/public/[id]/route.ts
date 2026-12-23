import { NextRequest } from "next/server";
import { json, failure } from "@/lib/http";
import { HttpError } from "@/lib/d1-store";
import { getAssetById, getAssetsDb } from "@/lib/assets/store";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const db = await getAssetsDb();
    const asset = await getAssetById(db, decodeURIComponent(id));
    if (!asset) throw new HttpError("Asset not found.", 404);
    const res = json({ asset });
    res.headers.set("Cache-Control", "no-store, max-age=0");
    return res;
  } catch (e) {
    return failure(e);
  }
}
