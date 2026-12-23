import "server-only";
import { cookies } from "next/headers";
import { randomBytes, randomUUID } from "node:crypto";
import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { getBindings } from "@/lib/runtime";
import { HttpError, pinSchema, tokenHash } from "@/lib/d1-store";
import {
  ASSET_CATEGORIES,
  ASSET_STATUSES,
  type AssetCategory,
  type AssetItem,
  type AssetStatus,
  nextAssetId,
  sortAssetsByCode,
} from "./helpers";

export type AssetsRole = "admin" | "viewer";
export type AssetsProfile = { role: AssetsRole; full_name: string };

const ASSETS_PINS: Record<string, AssetsRole> = {
  "090": "admin",
  "080": "viewer",
};

export const assetsCookieName = () =>
  process.env.NODE_ENV === "production"
    ? "__Host-assets-session"
    : "assets-panel-session";

let assetsSchemaReady = false;

async function ensureAssetsSchema(db: D1Database) {
  if (assetsSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS assets_sessions (
      token_hash TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK(role IN ('admin','viewer')),
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    )`),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS assets_sessions_expires ON assets_sessions(expires_at)`,
    ),
    db.prepare(`CREATE TABLE IF NOT EXISTS assets_items (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Laptops',
      site TEXT NOT NULL DEFAULT '',
      assigned_to TEXT NOT NULL DEFAULT '',
      iqama_number TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active','Non-Active','In Repair','Retired','Lost')),
      serial_number TEXT NOT NULL DEFAULT '',
      cpu TEXT NOT NULL DEFAULT '',
      ram TEXT NOT NULL DEFAULT '',
      storage TEXT NOT NULL DEFAULT '',
      gpu TEXT NOT NULL DEFAULT '',
      refresh_rate TEXT NOT NULL DEFAULT '',
      display_size TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      deleted_at TEXT
    )`),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS assets_items_active ON assets_items(deleted_at, created_at DESC)`,
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS assets_items_code ON assets_items(asset_id)`,
    ),
  ]);
  assetsSchemaReady = true;
}

export async function getAssetsDb(): Promise<D1Database> {
  const env = await getBindings();
  if (!env.DB) {
    throw new HttpError(
      "D1 is not bound. Complete the Cloudflare database setup.",
      503,
    );
  }
  await ensureAssetsSchema(env.DB);
  return env.DB;
}

export async function assetsLogin(db: D1Database, pin: string) {
  const clean = pinSchema.parse(pin);
  const role = ASSETS_PINS[clean];
  if (!role) throw new HttpError("Incorrect PIN. Try again.", 401);
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Math.floor(Date.now() / 1000) + 28800;
  await db
    .prepare(
      `INSERT INTO assets_sessions (token_hash, role, expires_at) VALUES (?, ?, ?)`,
    )
    .bind(tokenHash(token), role, expiresAt)
    .run();
  return { token, role };
}

export async function assetsLogout(db: D1Database, token: string) {
  if (!token) return;
  await db
    .prepare(`DELETE FROM assets_sessions WHERE token_hash = ?`)
    .bind(tokenHash(token))
    .run();
}

export async function requireAssets(
  admin = false,
): Promise<{ db: D1Database; profile: AssetsProfile }> {
  const db = await getAssetsDb();
  const jar = await cookies();
  const token = jar.get(assetsCookieName())?.value || "";
  if (!token) throw new HttpError("Unauthorized", 401);
  const now = Math.floor(Date.now() / 1000);
  const row = await db
    .prepare(
      `SELECT role FROM assets_sessions WHERE token_hash = ? AND expires_at > ?`,
    )
    .bind(tokenHash(token), now)
    .first<{ role: AssetsRole }>();
  if (!row) throw new HttpError("Unauthorized", 401);
  if (admin && row.role !== "admin") throw new HttpError("Forbidden", 403);
  return {
    db,
    profile: {
      role: row.role,
      full_name: row.role === "admin" ? "Assets Admin" : "Assets Viewer",
    },
  };
}

export const assetInputSchema = z.object({
  asset_id: z.string().trim().max(64).optional().default(""),
  name: z.string().trim().min(1, "Asset name is required.").max(200),
  category: z.enum(ASSET_CATEGORIES).default("Laptops"),
  site: z.string().trim().max(120).optional().default(""),
  assigned_to: z.string().trim().max(120).optional().default(""),
  iqama_number: z.string().trim().max(64).optional().default(""),
  status: z.enum(ASSET_STATUSES).default("Active"),
  serial_number: z.string().trim().max(120).optional().default(""),
  cpu: z.string().trim().max(120).optional().default(""),
  ram: z.string().trim().max(80).optional().default(""),
  storage: z.string().trim().max(80).optional().default(""),
  gpu: z.string().trim().max(120).optional().default(""),
  refresh_rate: z.string().trim().max(60).optional().default(""),
  display_size: z.string().trim().max(60).optional().default(""),
  notes: z.string().trim().max(2000).optional().default(""),
});

export type AssetInput = z.infer<typeof assetInputSchema>;

function mapRow(r: Record<string, unknown>): AssetItem {
  return {
    id: String(r.id),
    asset_id: String(r.asset_id ?? ""),
    name: String(r.name ?? ""),
    category: (ASSET_CATEGORIES.includes(r.category as AssetCategory)
      ? r.category
      : "Other") as AssetCategory,
    site: String(r.site ?? ""),
    assigned_to: String(r.assigned_to ?? ""),
    iqama_number: String(r.iqama_number ?? ""),
    status: (ASSET_STATUSES.includes(r.status as AssetStatus)
      ? r.status
      : "Active") as AssetStatus,
    serial_number: String(r.serial_number ?? ""),
    cpu: String(r.cpu ?? ""),
    ram: String(r.ram ?? ""),
    storage: String(r.storage ?? ""),
    gpu: String(r.gpu ?? ""),
    refresh_rate: String(r.refresh_rate ?? ""),
    display_size: String(r.display_size ?? ""),
    notes: String(r.notes ?? ""),
    created_at: String(r.created_at ?? ""),
    updated_at: String(r.updated_at ?? ""),
  };
}

export async function listAssets(db: D1Database): Promise<AssetItem[]> {
  const res = await db
    .prepare(`SELECT * FROM assets_items WHERE deleted_at IS NULL`)
    .all<Record<string, unknown>>();
  return sortAssetsByCode((res.results || []).map(mapRow));
}

export async function getAssetById(
  db: D1Database,
  id: string,
): Promise<AssetItem | null> {
  const row = await db
    .prepare(
      `SELECT * FROM assets_items WHERE deleted_at IS NULL AND (id = ? OR asset_id = ?) LIMIT 1`,
    )
    .bind(id, id)
    .first<Record<string, unknown>>();
  return row ? mapRow(row) : null;
}

export async function createAsset(
  db: D1Database,
  input: AssetInput,
): Promise<AssetItem> {
  const existing = await listAssets(db);
  const assetCode = input.asset_id || nextAssetId(existing);
  const assigned_to = input.status === "Non-Active" ? "" : input.assigned_to;
  const iqama_number = input.status === "Non-Active" ? "" : input.iqama_number;
  const id = randomUUID();
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO assets_items (
        id, asset_id, name, category, site, assigned_to, iqama_number, status,
        serial_number, cpu, ram, storage, gpu, refresh_rate, display_size, notes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      assetCode,
      input.name,
      input.category,
      input.site,
      assigned_to,
      iqama_number,
      input.status,
      input.serial_number,
      input.cpu,
      input.ram,
      input.storage,
      input.gpu,
      input.refresh_rate,
      input.display_size,
      input.notes,
      now,
      now,
    )
    .run();

  const created = await getAssetById(db, id);
  if (!created) throw new HttpError("Failed to create asset.", 500);
  return created;
}

export async function updateAsset(
  db: D1Database,
  id: string,
  input: AssetInput,
): Promise<AssetItem> {
  const existing = await getAssetById(db, id);
  if (!existing) throw new HttpError("Asset not found.", 404);
  const assigned_to = input.status === "Non-Active" ? "" : input.assigned_to;
  const iqama_number = input.status === "Non-Active" ? "" : input.iqama_number;
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE assets_items SET
        asset_id = ?, name = ?, category = ?, site = ?, assigned_to = ?, iqama_number = ?,
        status = ?, serial_number = ?, cpu = ?, ram = ?, storage = ?, gpu = ?,
        refresh_rate = ?, display_size = ?, notes = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
    )
    .bind(
      input.asset_id || existing.asset_id,
      input.name,
      input.category,
      input.site,
      assigned_to,
      iqama_number,
      input.status,
      input.serial_number,
      input.cpu,
      input.ram,
      input.storage,
      input.gpu,
      input.refresh_rate,
      input.display_size,
      input.notes,
      now,
      existing.id,
    )
    .run();

  const updated = await getAssetById(db, existing.id);
  if (!updated) throw new HttpError("Asset not found.", 404);
  return updated;
}

export async function toggleAssetActive(
  db: D1Database,
  id: string,
  status: "Active" | "Non-Active",
): Promise<AssetItem> {
  const existing = await getAssetById(db, id);
  if (!existing) throw new HttpError("Asset not found.", 404);
  const now = new Date().toISOString();
  const assigned_to = status === "Non-Active" ? "" : existing.assigned_to;
  const iqama_number = status === "Non-Active" ? "" : existing.iqama_number;

  await db
    .prepare(
      `UPDATE assets_items SET status = ?, assigned_to = ?, iqama_number = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
    )
    .bind(status, assigned_to, iqama_number, now, existing.id)
    .run();

  const updated = await getAssetById(db, existing.id);
  if (!updated) throw new HttpError("Asset not found.", 404);
  return updated;
}

export async function deleteAsset(db: D1Database, id: string): Promise<void> {
  const now = new Date().toISOString();
  const res = await db
    .prepare(
      `UPDATE assets_items SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`,
    )
    .bind(now, now, id)
    .run();
  if (!res.meta.changes) throw new HttpError("Asset not found.", 404);
}
