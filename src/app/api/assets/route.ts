import { NextRequest } from "next/server";
import { z } from "zod";
import { isSameOrigin } from "@/lib/request-security";
import { json, failure } from "@/lib/http";
import { HttpError } from "@/lib/d1-store";
import {
  assetInputSchema,
  createAsset,
  deleteAsset,
  getAssetById,
  listAssets,
  requireAssets,
  toggleAssetActive,
  updateAsset,
} from "@/lib/assets/store";

export async function GET(req: NextRequest) {
  try {
    const { db, profile } = await requireAssets(false);
    const id = req.nextUrl.searchParams.get("id");
    if (id) {
      const asset = await getAssetById(db, id);
      if (!asset) throw new HttpError("Asset not found.", 404);
      return json({ asset, profile });
    }
    const assets = await listAssets(db);
    return json({ assets, profile });
  } catch (e) {
    return failure(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req))
      throw new HttpError(
        "Blocked cross-origin request. Please reload the page and try again.",
        403,
      );
    const { db } = await requireAssets(true);
    const body = await req.json();
    const action = z
      .enum(["create", "update", "toggle", "delete"])
      .parse(body.action);

    if (action === "create") {
      const data = assetInputSchema.parse(body.asset);
      const asset = await createAsset(db, data);
      return json({ ok: true, asset }, 201);
    }

    const id = z.string().trim().min(1, "Invalid asset ID.").parse(body.id);

    if (action === "update") {
      const data = assetInputSchema.parse(body.asset);
      const asset = await updateAsset(db, id, data);
      return json({ ok: true, asset });
    }

    if (action === "toggle") {
      const status = z.enum(["Active", "Non-Active"]).parse(body.status);
      const asset = await toggleAssetActive(db, id, status);
      return json({ ok: true, asset });
    }

    await deleteAsset(db, id);
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
