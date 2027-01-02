export const ASSET_CATEGORIES = [
  "Laptops",
  "PC",
  "Tablet",
  "Display/Screen",
  "Accessories",
  "Electronics",
  "Vehicles",
  "Furniture",
  "Appliances",
  "Other",
] as const;

export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export const ASSET_STATUSES = [
  "Active",
  "Non-Active",
  "In Repair",
  "Retired",
  "Lost",
] as const;

export type AssetStatus = (typeof ASSET_STATUSES)[number];

export type AssetItem = {
  id: string;
  asset_id: string;
  name: string;
  category: AssetCategory;
  site: string;
  assigned_to: string;
  iqama_number: string;
  position: string;
  status: AssetStatus;
  serial_number: string;
  cpu: string;
  ram: string;
  storage: string;
  gpu: string;
  refresh_rate: string;
  display_size: string;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type AssetEmployee = {
  iqama_number: string;
  full_name: string;
  position: string;
  site: string;
  contract_end_date: string;
  contract_status?: string;
  nationality?: string;
  project_no?: string;
  staff_group?: string;
  serial_no?: string;
  extra_data?: string;
  updated_at?: string;
};

export type AssetFormValues = {
  asset_id: string;
  name: string;
  category: AssetCategory;
  site: string;
  assigned_to: string;
  iqama_number: string;
  position: string;
  status: AssetStatus;
  serial_number: string;
  cpu: string;
  ram: string;
  storage: string;
  gpu: string;
  refresh_rate: string;
  display_size: string;
  notes: string;
};

export type AssetFilterState = {
  query: string;
  category: string;
  site: string;
  status: string;
};

export function extractAssetNumber(assetId: string): number {
  const m = assetId.match(/(\d+)(?!.*\d)/);
  return m ? parseInt(m[1], 10) : Number.MAX_SAFE_INTEGER;
}

export function nextAssetId(assets: Pick<AssetItem, "asset_id">[]): string {
  let max = 0;
  for (const a of assets) {
    const m = a.asset_id.match(/(\d+)(?!.*\d)/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > max) max = n;
    }
  }
  return `ADV-AST-${String(max + 1).padStart(3, "0")}`;
}

export function sortAssetsByCode(assets: AssetItem[]): AssetItem[] {
  return [...assets].sort((a, b) => {
    const diff = extractAssetNumber(a.asset_id) - extractAssetNumber(b.asset_id);
    if (diff !== 0) return diff;
    return a.asset_id.localeCompare(b.asset_id);
  });
}

export function serialFieldLabel(category: string): string {
  return category === "Tablet" ? "IMEI" : "Serial Number";
}

export function getSpecMode(
  category: string,
): "system" | "tablet" | "display" | "none" {
  if (category === "Laptops" || category === "PC") return "system";
  if (category === "Tablet") return "tablet";
  if (category === "Display/Screen") return "display";
  return "none";
}

export function filterAssets(
  assets: AssetItem[],
  f: AssetFilterState,
): AssetItem[] {
  const q = f.query.trim().toLowerCase();
  return assets.filter((a) => {
    if (f.category && f.category !== "all" && a.category !== f.category)
      return false;
    if (f.site && f.site !== "all" && a.site !== f.site) return false;
    if (f.status && f.status !== "all" && a.status !== f.status) return false;
    if (q) {
      const hay = [
        a.name,
        a.asset_id,
        a.serial_number,
        a.assigned_to,
        a.iqama_number,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function shortAssetKey(asset: Pick<AssetItem, "id" | "asset_id">): string {
  const m = asset.asset_id.match(/^ADV-AST-0*(\d+)$/i);
  if (m) return m[1];
  return asset.asset_id || asset.id;
}

export function getPublicAssetUrl(codeOrId: string): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}/a/${encodeURIComponent(codeOrId)}`;
  }
  return `/a/${encodeURIComponent(codeOrId)}`;
}

export function statusClassName(status: AssetStatus): string {
  switch (status) {
    case "Active":
      return "ast-badge ast-badge-active";
    case "Non-Active":
      return "ast-badge ast-badge-non-active";
    case "In Repair":
      return "ast-badge ast-badge-repair";
    case "Retired":
      return "ast-badge ast-badge-retired";
    case "Lost":
      return "ast-badge ast-badge-lost";
  }
}

export function emptyAssetForm(defaultId = "ADV-AST-001"): AssetFormValues {
  return {
    asset_id: defaultId,
    name: "",
    category: "Laptops",
    site: "",
    assigned_to: "",
    iqama_number: "",
    position: "",
    status: "Active",
    serial_number: "",
    cpu: "",
    ram: "",
    storage: "",
    gpu: "",
    refresh_rate: "",
    display_size: "",
    notes: "",
  };
}
