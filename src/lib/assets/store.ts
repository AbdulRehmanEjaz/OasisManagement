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
  type AssetEmployee,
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
    db.prepare(`CREATE TABLE IF NOT EXISTS assets_employees (
      iqama_number TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      position TEXT NOT NULL DEFAULT '',
      site TEXT NOT NULL DEFAULT '',
      contract_end_date TEXT NOT NULL DEFAULT '',
      nationality TEXT NOT NULL DEFAULT '',
      project_no TEXT NOT NULL DEFAULT '',
      staff_group TEXT NOT NULL DEFAULT '',
      serial_no TEXT NOT NULL DEFAULT '',
      contract_status TEXT NOT NULL DEFAULT '',
      extra_data TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    )`),
  ]);
  try {
    await db
      .prepare(`ALTER TABLE assets_items ADD COLUMN position TEXT NOT NULL DEFAULT ''`)
      .run();
  } catch {
    // Column already exists
  }
  for (const colDef of [
    "contract_end_date TEXT NOT NULL DEFAULT ''",
    "nationality TEXT NOT NULL DEFAULT ''",
    "project_no TEXT NOT NULL DEFAULT ''",
    "staff_group TEXT NOT NULL DEFAULT ''",
    "serial_no TEXT NOT NULL DEFAULT ''",
    "contract_status TEXT NOT NULL DEFAULT ''",
    "extra_data TEXT NOT NULL DEFAULT '{}'",
  ]) {
    try {
      await db
        .prepare(`ALTER TABLE assets_employees ADD COLUMN ${colDef}`)
        .run();
    } catch {
      // Column already exists
    }
  }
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
  const expiresAt = Math.floor(Date.now() / 1000) + 2592000;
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
  if (!token) {
    throw new HttpError(
      "Your Assets session cookie is missing. Please sign in again at /assets/login.",
      401,
    );
  }
  const now = Math.floor(Date.now() / 1000);
  const hash = tokenHash(token);
  const row = await db
    .prepare(
      `SELECT role, expires_at FROM assets_sessions WHERE token_hash = ?`,
    )
    .bind(hash)
    .first<{ role: AssetsRole; expires_at: number }>();
  if (!row) {
    throw new HttpError(
      "Your Assets session is invalid or was signed out. Please sign in again at /assets/login.",
      401,
    );
  }
  if (row.expires_at <= now) {
    throw new HttpError(
      "Your Assets session has expired. Please refresh and sign in again at /assets/login.",
      401,
    );
  }
  // Sliding refresh so active users don't get timed out mid-form
  if (row.expires_at - now < 2500000) {
    await db
      .prepare(`UPDATE assets_sessions SET expires_at = ? WHERE token_hash = ?`)
      .bind(now + 2592000, hash)
      .run()
      .catch(() => {});
  }
  if (admin && row.role !== "admin") {
    throw new HttpError(
      "Viewer accounts are read-only. Sign in with the Admin PIN to create or edit assets.",
      403,
    );
  }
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
  position: z.string().trim().max(120).optional().default(""),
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
    position: String(r.position ?? ""),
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
  const paddedCode = /^\d+$/.test(id)
    ? `ADV-AST-${id.padStart(3, "0")}`
    : id;
  const row = await db
    .prepare(
      `SELECT * FROM assets_items WHERE deleted_at IS NULL AND (id = ? OR asset_id = ? OR asset_id = ?) LIMIT 1`,
    )
    .bind(id, id, paddedCode)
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
  const position = input.status === "Non-Active" ? "" : input.position;
  const id = randomUUID();
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO assets_items (
        id, asset_id, name, category, site, assigned_to, iqama_number, position, status,
        serial_number, cpu, ram, storage, gpu, refresh_rate, display_size, notes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      assetCode,
      input.name,
      input.category,
      input.site,
      assigned_to,
      iqama_number,
      position,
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
  const position = input.status === "Non-Active" ? "" : input.position;
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE assets_items SET
        asset_id = ?, name = ?, category = ?, site = ?, assigned_to = ?, iqama_number = ?, position = ?,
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
      position,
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
  const position = status === "Non-Active" ? "" : existing.position;

  await db
    .prepare(
      `UPDATE assets_items SET status = ?, assigned_to = ?, iqama_number = ?, position = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
    )
    .bind(status, assigned_to, iqama_number, position, now, existing.id)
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

export const employeeInputSchema = z.object({
  iqama_number: z.string().trim().min(1, "Iqama No. is required.").max(64),
  full_name: z.string().trim().min(1, "Employee name is required.").max(160),
  position: z.string().trim().max(160).optional().default(""),
  site: z.string().trim().max(120).optional().default(""),
  contract_end_date: z.string().trim().max(64).optional().default(""),
  contract_status: z.string().trim().max(120).optional().default(""),
  nationality: z.string().trim().max(80).optional().default(""),
  project_no: z.string().trim().max(80).optional().default(""),
  staff_group: z.string().trim().max(120).optional().default(""),
  serial_no: z.string().trim().max(32).optional().default(""),
  extra_data: z.string().max(4000).optional().default("{}"),
});

export type EmployeeInput = z.infer<typeof employeeInputSchema>;

export async function listEmployees(db: D1Database): Promise<AssetEmployee[]> {
  const res = await db
    .prepare(
      `SELECT iqama_number, full_name, position, site, contract_end_date,
              contract_status, nationality, project_no, staff_group,
              serial_no, extra_data, updated_at
       FROM assets_employees ORDER BY full_name ASC`,
    )
    .all<Record<string, unknown>>();
  return (res.results || []).map((r) => ({
    iqama_number: String(r.iqama_number ?? ""),
    full_name: String(r.full_name ?? ""),
    position: String(r.position ?? ""),
    site: String(r.site ?? ""),
    contract_end_date: String(r.contract_end_date ?? ""),
    contract_status: String(r.contract_status ?? ""),
    nationality: String(r.nationality ?? ""),
    project_no: String(r.project_no ?? ""),
    staff_group: String(r.staff_group ?? ""),
    serial_no: String(r.serial_no ?? ""),
    extra_data: String(r.extra_data ?? "{}"),
    updated_at: String(r.updated_at ?? ""),
  }));
}

export async function upsertEmployees(
  db: D1Database,
  list: EmployeeInput[],
): Promise<number> {
  const now = new Date().toISOString();
  const chunkSize = 50;
  for (let i = 0; i < list.length; i += chunkSize) {
    const chunk = list.slice(i, i + chunkSize);
    await db.batch(
      chunk.map((emp) =>
        db
          .prepare(
            `INSERT INTO assets_employees (
               iqama_number, full_name, position, site,
               contract_end_date, contract_status, nationality,
               project_no, staff_group, serial_no, extra_data, updated_at
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(iqama_number) DO UPDATE SET
               full_name = excluded.full_name,
               position = excluded.position,
               site = CASE WHEN excluded.site != '' THEN excluded.site ELSE assets_employees.site END,
               contract_end_date = CASE
                 WHEN excluded.contract_end_date != '' THEN excluded.contract_end_date
                 WHEN excluded.contract_status != '' THEN ''
                 ELSE assets_employees.contract_end_date
               END,
               contract_status = CASE
                 WHEN excluded.contract_status != '' THEN excluded.contract_status
                 WHEN excluded.contract_end_date != '' THEN ''
                 ELSE assets_employees.contract_status
               END,
               nationality = CASE WHEN excluded.nationality != '' THEN excluded.nationality ELSE assets_employees.nationality END,
               project_no = CASE WHEN excluded.project_no != '' THEN excluded.project_no ELSE assets_employees.project_no END,
               staff_group = CASE WHEN excluded.staff_group != '' THEN excluded.staff_group ELSE assets_employees.staff_group END,
               serial_no = CASE WHEN excluded.serial_no != '' THEN excluded.serial_no ELSE assets_employees.serial_no END,
               extra_data = CASE WHEN excluded.extra_data != '{}' AND excluded.extra_data != '' THEN excluded.extra_data ELSE assets_employees.extra_data END,
               updated_at = excluded.updated_at`,
          )
          .bind(
            emp.iqama_number,
            emp.full_name,
            emp.position,
            emp.site,
            emp.contract_end_date,
            emp.contract_status,
            emp.nationality,
            emp.project_no,
            emp.staff_group,
            emp.serial_no,
            emp.extra_data || "{}",
            now,
          ),
      ),
    );
  }
  return list.length;
}

export async function syncHrDirectoryToAll(db: D1Database): Promise<{
  assetsUpdated: number;
  vehiclesUpdated: number;
  cardsUpdated: number;
}> {
  const now = new Date().toISOString();
  let assetsUpdated = 0;
  let vehiclesUpdated = 0;
  let cardsUpdated = 0;

  try {
    const r1 = await db
      .prepare(
        `UPDATE assets_items
         SET assigned_to = (SELECT e.full_name FROM assets_employees e WHERE TRIM(e.iqama_number) = TRIM(assets_items.iqama_number)),
             position = (SELECT e.position FROM assets_employees e WHERE TRIM(e.iqama_number) = TRIM(assets_items.iqama_number)),
             updated_at = ?
         WHERE deleted_at IS NULL
           AND TRIM(iqama_number) != ''
           AND EXISTS (SELECT 1 FROM assets_employees e WHERE TRIM(e.iqama_number) = TRIM(assets_items.iqama_number))`,
      )
      .bind(now)
      .run();
    assetsUpdated = r1.meta.changes ?? 0;
  } catch {
    // assets_items table not present
  }

  try {
    const r2 = await db
      .prepare(
        `UPDATE fleet_vehicles
         SET driver_name = (SELECT e.full_name FROM assets_employees e WHERE TRIM(e.iqama_number) = TRIM(fleet_vehicles.driver_id_no)),
             updated_at = ?
         WHERE deleted_at IS NULL
           AND TRIM(driver_id_no) != ''
           AND EXISTS (SELECT 1 FROM assets_employees e WHERE TRIM(e.iqama_number) = TRIM(fleet_vehicles.driver_id_no))`,
      )
      .bind(now)
      .run();
    vehiclesUpdated = r2.meta.changes ?? 0;
  } catch {
    // fleet_vehicles table not present
  }

  try {
    const r3 = await db
      .prepare(
        `UPDATE fleet_fuel_cards
         SET assigned_to = (SELECT e.full_name FROM assets_employees e WHERE TRIM(e.iqama_number) = TRIM(fleet_fuel_cards.assigned_id_no)),
             updated_at = ?
         WHERE deleted_at IS NULL
           AND TRIM(assigned_id_no) != ''
           AND EXISTS (SELECT 1 FROM assets_employees e WHERE TRIM(e.iqama_number) = TRIM(fleet_fuel_cards.assigned_id_no))`,
      )
      .bind(now)
      .run();
    cardsUpdated = r3.meta.changes ?? 0;
  } catch {
    // fleet_fuel_cards table not present
  }

  return { assetsUpdated, vehiclesUpdated, cardsUpdated };
}

export async function deleteEmployee(
  db: D1Database,
  iqamaNumber: string,
): Promise<void> {
  await db
    .prepare(`DELETE FROM assets_employees WHERE iqama_number = ?`)
    .bind(iqamaNumber)
    .run();
}
