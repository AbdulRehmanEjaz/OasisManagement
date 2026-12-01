import { XMLParser } from "fast-xml-parser";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import type { FleetVehicle, VehicleInput } from "./store";

export const FLEET_HEADERS = [
  "Car Name",
  "Model Year",
  "Plate No. (AR)",
  "Fuel type",
  "Gear",
  "Drive Option",
  "Status",
  "Owner",
  "Driver Name",
  "Driver ID",
  "Project No",
  "Project Location",
  "Fuel Card No.",
  "Card Limit",
  "Phone No.",
  "Monthly Rent",
  "Notes",
] as const;

export const FLEET_COLUMN_KEYS = [
  "vehicle_name",
  "model",
  "plate_number",
  "fuel_type",
  "gear",
  "drive_option",
  "status",
  "owner",
  "driver_name",
  "driver_id_no",
  "project_number",
  "project_location",
  "fuel_card_no",
  "fuel_card_limit",
  "phone_number",
  "monthly_rent",
  "notes",
] as const;

type FleetColumnKey = (typeof FLEET_COLUMN_KEYS)[number];

export type FleetImportRow = {
  row: number;
  vehicle: VehicleInput;
};

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseTagValue: false,
  trimValues: false,
  processEntities: true,
});

const arr = (v: unknown): any[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const text = (v: unknown): string =>
  v == null
    ? ""
    : typeof v === "object"
      ? String((v as Record<string, unknown>)["#text"] ?? "")
      : String(v);
const rich = (v: any): string =>
  v?.t !== undefined ? text(v.t) : arr(v?.r).map((r) => text(r.t)).join("");

function parseXml(bytes?: Uint8Array) {
  if (!bytes) return {};
  const s = strFromU8(bytes);
  if (/<!DOCTYPE|<!ENTITY/i.test(s)) {
    throw new Error("Unsupported XML declarations.");
  }
  return xmlParser.parse(s);
}

function toAsciiDigits(s: string) {
  return s
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776));
}

function normalizeHeader(s: string) {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const HEADER_ALIASES: Record<FleetColumnKey, string[]> = {
  vehicle_name: ["car name", "vehicle name", "name of vehicle", "vehicle"],
  model: ["model year", "model", "year"],
  plate_number: [
    "plate no ar",
    "plate no arabic plate number",
    "plate no",
    "plate number",
    "plate",
  ],
  fuel_type: ["fuel type", "fuel type dropdown diesel petrol", "fuel"],
  gear: ["gear", "transmission", "gear type"],
  drive_option: ["drive option", "drive", "drive type", "drivetrain", "wheel drive"],
  status: ["status", "vehicle status"],
  owner: ["owner"],
  driver_name: ["driver name", "drivers name", "driver"],
  driver_id_no: ["driver id", "driver id no", "drivers id no", "id no"],
  project_number: ["project no", "project number", "project"],
  project_location: ["project location", "location"],
  fuel_card_no: ["fuel card no", "fuel card number", "fuel card"],
  fuel_card_limit: [
    "card limit",
    "card limit saudi riyal",
    "fuel card limit",
    "fuel card current limit",
  ],
  phone_number: ["phone no", "phone number", "phone", "mobile"],
  monthly_rent: ["monthly rent", "rent"],
  notes: ["notes", "note", "remarks"],
};

function matchHeader(raw: string): FleetColumnKey | undefined {
  const norm = normalizeHeader(raw);
  if (!norm) return undefined;
  let best: { key: FleetColumnKey; len: number; exact: boolean } | undefined;
  for (const key of FLEET_COLUMN_KEYS) {
    for (const alias of HEADER_ALIASES[key]) {
      const exact = norm === alias;
      const prefix = !exact && norm.startsWith(alias + " ");
      if (!exact && !prefix) continue;
      if (
        !best ||
        (exact && !best.exact) ||
        (exact === best.exact && alias.length > best.len)
      ) {
        best = { key, len: alias.length, exact };
      }
    }
  }
  return best?.key;
}

function parseOptionalNumber(raw: string, label: string): number | null {
  const cleaned = toAsciiDigits(raw)
    .trim()
    .replace(/[\u200e\u200f\u061c]/g, "")
    .replace(/sar|sr|ريال/gi, "")
    .replace(/٬/g, "")
    .replace(/٫/g, ".")
    .trim();
  if (!cleaned || /^(n\/?a|-|—|none)$/i.test(cleaned)) return null;
  let s = cleaned;
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replaceAll(",", "");
  else if (/^\d+,\d+$/.test(s)) s = s.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) {
    throw new Error(`${label}: enter a valid non-negative number (or N/A).`);
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n > 100000000) {
    throw new Error(`${label}: value is too large.`);
  }
  return n;
}

function normalizeFuelType(raw: string): string {
  const v = raw.trim();
  if (!v || /^(n\/?a|-|—|none)$/i.test(v)) return "N/A";
  const lower = v.toLowerCase();
  if (lower === "diesel" || v === "ديزل") return "Diesel";
  if (lower === "petrol" || lower === "gasoline" || lower === "benzin" || v === "بنزين") {
    return "Petrol";
  }
  throw new Error(`Fuel type must be Diesel, Petrol, or N/A (got "${v}").`);
}

function normalizeGear(raw: string): "" | "Manual" | "Automatic" {
  const v = raw.trim();
  if (!v || /^(n\/?a|-|—|none)$/i.test(v)) return "";
  const lower = v.toLowerCase();
  if (lower === "manual" || lower === "m/t" || lower === "mt") return "Manual";
  if (lower === "automatic" || lower === "auto" || lower === "a/t" || lower === "at") {
    return "Automatic";
  }
  throw new Error(`Gear must be Manual or Automatic (got "${v}").`);
}

function normalizeDriveOption(raw: string): "" | "2 Wheels Drive" | "4 Wheels Drive" {
  const v = raw.trim();
  if (!v || /^(n\/?a|-|—|none)$/i.test(v)) return "";
  const lower = v.toLowerCase();
  if (lower === "2 wheels drive" || lower === "2wd" || lower === "2x4" || lower === "4x2") {
    return "2 Wheels Drive";
  }
  if (lower === "4 wheels drive" || lower === "4wd" || lower === "4x4" || lower === "awd") {
    return "4 Wheels Drive";
  }
  throw new Error(`Drive Option must be 2 Wheels Drive or 4 Wheels Drive (got "${v}").`);
}

function normalizeStatus(raw: string, driverName: string): "Active" | "Non-Active" {
  const v = raw.trim();
  if (!v || /^(n\/?a|-|—)$/i.test(v)) {
    const hasDriver = Boolean(driverName && !/^(-|—|n\/?a|none)$/i.test(driverName));
    return hasDriver ? "Active" : "Non-Active";
  }
  const lower = v.toLowerCase();
  if (lower === "active") return "Active";
  if (lower === "non-active" || lower === "non active" || lower === "inactive") {
    return "Non-Active";
  }
  throw new Error(`Status must be Active or Non-Active (got "${v}").`);
}

export function parseFleetWorkbook(bytes: Uint8Array): FleetImportRow[] {
  if (bytes.length > 2 * 1024 * 1024) {
    throw new Error("Choose an .xlsx file smaller than 2 MB.");
  }

  let total = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (
        !/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(
          f.name,
        )
      ) {
        return false;
      }
      total += f.originalSize;
      if (f.originalSize > 8 * 1024 * 1024 || total > 16 * 1024 * 1024) {
        throw new Error("Workbook contents are too large.");
      }
      return true;
    },
  });

  const workbook = parseXml(files["xl/workbook.xml"]).workbook;
  const firstSheet = arr(workbook?.sheets?.sheet)[0];
  const rels = arr(
    parseXml(files["xl/_rels/workbook.xml.rels"]).Relationships?.Relationship,
  );
  const target = rels.find(
    (r) => r["@_Id"] === firstSheet?.["@_r:id"],
  )?.["@_Target"];
  const path = target
    ? String(target).replace(/^\/?xl\//, "").replace(/^\//, "")
    : "worksheets/sheet1.xml";
  if (!/^worksheets\/sheet\d+\.xml$/.test(path) || !files["xl/" + path]) {
    throw new Error("Use the first worksheet for your vehicle data.");
  }

  const strings = arr(parseXml(files["xl/sharedStrings.xml"]).sst?.si).map(rich);
  const sheet = parseXml(files["xl/" + path]).worksheet;
  const rows = arr(sheet?.sheetData?.row).map((r) => {
    const cells: string[] = [];
    for (const c of arr(r.c)) {
      if (c.f !== undefined) {
        throw new Error(`Row ${r["@_r"]}: use values only, not formulas.`);
      }
      if (c["@_t"] === "e") {
        throw new Error(`Row ${r["@_r"]}: fix Excel cell errors first.`);
      }
      const col = /^([A-Z]+)\d+$/.exec(c["@_r"] || "")?.[1];
      if (!col) throw new Error("Invalid cell reference.");
      let index = 0;
      for (const ch of col) index = index * 26 + ch.charCodeAt(0) - 64;
      index--;
      if (index > 50) throw new Error("Too many columns.");
      const v =
        c["@_t"] === "s"
          ? (strings[Number(c.v)] ?? "")
          : c["@_t"] === "inlineStr"
            ? rich(c.is)
            : text(c.v);
      if (v.length > 3000) throw new Error("A cell is too long.");
      cells[index] = v;
    }
    return { row: Number(r["@_r"]), cells };
  });

  const headIdx = rows.findIndex((r) => r.cells.some((v) => v?.trim()));
  if (headIdx < 0) throw new Error("The workbook is empty.");

  const mapped = rows[headIdx].cells.map((h) => matchHeader(h || ""));
  const keys = mapped.filter(Boolean) as FleetColumnKey[];
  if (new Set(keys).size !== keys.length) {
    throw new Error("Duplicate column headers found.");
  }
  if (!keys.includes("vehicle_name")) {
    throw new Error('Missing required column: "Car Name".');
  }
  if (!keys.includes("plate_number")) {
    throw new Error('Missing required column: "Plate No. (AR)".');
  }

  const result: FleetImportRow[] = [];
  const errors: string[] = [];

  for (const r of rows.slice(headIdx + 1)) {
    if (!r.cells.some((v) => v?.trim())) continue;
    if (result.length + errors.length >= 500) {
      throw new Error("Import at most 500 vehicles per file.");
    }
    const get = (key: FleetColumnKey) => {
      const idx = mapped.indexOf(key);
      return idx >= 0 ? String(r.cells[idx] || "").trim() : "";
    };

    try {
      const vehicle_name = get("vehicle_name");
      const plate_number = get("plate_number");
      if (!vehicle_name) throw new Error("Car Name is required.");
      if (!plate_number) throw new Error("Plate No. (AR) is required.");

      const fuel_type = normalizeFuelType(get("fuel_type"));
      const gear = normalizeGear(get("gear"));
      const drive_option = normalizeDriveOption(get("drive_option"));
      const driver_name_raw = get("driver_name").slice(0, 120);
      const status = normalizeStatus(get("status"), driver_name_raw);
      const isNonActive = status === "Non-Active";
      const fuel_card_limit = isNonActive
        ? null
        : parseOptionalNumber(get("fuel_card_limit"), "Card Limit");
      const rentAmount = parseOptionalNumber(
        get("monthly_rent"),
        "Monthly Rent",
      );

      result.push({
        row: r.row,
        vehicle: {
          vehicle_name: vehicle_name.slice(0, 120),
          model: get("model").slice(0, 100),
          plate_number: plate_number.slice(0, 60),
          fuel_type,
          gear,
          drive_option,
          status,
          owner: get("owner").slice(0, 120),
          monthly_rent_type: rentAmount === null ? "N/A" : "amount",
          monthly_rent: rentAmount,
          driver_name: isNonActive ? "" : driver_name_raw,
          driver_id_no: isNonActive ? "" : get("driver_id_no").slice(0, 60),
          project_number: get("project_number").slice(0, 60),
          project_location: get("project_location").slice(0, 160),
          fuel_card_no: isNonActive ? "" : get("fuel_card_no").slice(0, 60),
          fuel_card_limit,
          phone_number: isNonActive ? "" : get("phone_number").slice(0, 40),
          notes: get("notes").slice(0, 2000),
        },
      });
    } catch (e) {
      errors.push(`Row ${r.row}: ${(e as Error).message}`);
    }
  }

  if (errors.length) {
    throw new Error(
      errors.slice(0, 25).join("\n") +
        (errors.length > 25 ? `\n${errors.length - 25} more errors.` : ""),
    );
  }
  if (!result.length) {
    throw new Error("Fill at least one vehicle row before uploading.");
  }
  return result;
}

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL_NS =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

function colLetter(index: number) {
  let n = index + 1;
  let c = "";
  while (n) {
    c = String.fromCharCode(65 + ((n - 1) % 26)) + c;
    n = Math.floor((n - 1) / 26);
  }
  return c;
}

export function fleetImportTemplate(): Uint8Array {
  const instructions = [
    ["Vehicles Management Bulk Import Template"],
    [
      'Fill the "Vehicles" worksheet. Keep the header row unchanged. Arabic text and Arabic/English digits are supported.',
    ],
    ['Required columns: "Car Name" and "Plate No. (AR)".'],
    ['"Fuel type" has a dropdown: choose Diesel, Petrol, or N/A (blank or "-" becomes N/A).'],
    ['"Card Limit" is in Saudi Riyal (SAR). Enter a number or leave blank.'],
    [
      '"Monthly Rent" accepts a numeric SAR amount, or leave blank / write N/A for non-rented vehicles.',
    ],
    [
      "Maximum 500 vehicles and 2 MB per .xlsx file. Use plain values only (no formulas).",
    ],
  ];

  const makeSheet = (rows: unknown[][], isDataSheet = false) => {
    const colWidths = isDataSheet
      ? [22, 14, 20, 14, 14, 18, 14, 20, 22, 18, 16, 22, 18, 16, 18, 16, 28]
      : [100];
    const colsXml = colWidths
      .map(
        (w, i) =>
          `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`,
      )
      .join("");

    const rowsXml = rows
      .map(
        (row, rIdx) =>
          `<row r="${rIdx + 1}" ht="${rIdx === 0 ? 30 : 24}" customHeight="1">${row
            .map(
              (val, cIdx) =>
                `<c r="${colLetter(cIdx)}${rIdx + 1}" s="${rIdx === 0 ? 1 : 0}" t="inlineStr"><is><t xml:space="preserve">${esc(val)}</t></is></c>`,
            )
            .join("")}</row>`,
      )
      .join("");

    const extra = isDataSheet
      ? `<autoFilter ref="A1:Q1"/><dataValidations count="4"><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="D2:D500"><formula1>"Diesel,Petrol,N/A"</formula1></dataValidation><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="E2:E500"><formula1>"Manual,Automatic"</formula1></dataValidation><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="F2:F500"><formula1>"2 Wheels Drive,4 Wheels Drive"</formula1></dataValidation><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="G2:G500"><formula1>"Active,Non-Active"</formula1></dataValidation></dataValidations>`
      : "";

    return `<worksheet xmlns="${MAIN_NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>${colsXml}</cols><sheetData>${rowsXml}</sheetData>${extra}</worksheet>`;
  };

  const blankRows = Array.from({ length: 20 }, () =>
    FLEET_HEADERS.map(() => ""),
  );

  const files: Record<string, string> = {
    "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="book" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}"><sheets><sheet name="Vehicles" sheetId="1" r:id="s1"/><sheet name="Instructions" sheetId="2" r:id="s2"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="s1" Type="${REL_NS}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="s2" Type="${REL_NS}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="styles" Type="${REL_NS}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `<styleSheet xmlns="${MAIN_NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF155D3D"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    "xl/worksheets/sheet1.xml": makeSheet([Array.from(FLEET_HEADERS), ...blankRows], true),
    "xl/worksheets/sheet2.xml": makeSheet(instructions, false),
  };

  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([path, xml]) => [
        path,
        strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + xml),
      ]),
    ),
  );
}

export function exportFleetWorkbook(vehicles: FleetVehicle[]): Uint8Array {
  const colWidths = [24, 14, 20, 12, 14, 18, 14, 20, 24, 18, 16, 22, 20, 15, 18, 15, 30];
  const colsXml = colWidths
    .map(
      (w, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`,
    )
    .join("");

  const dataRows = vehicles.map((v) => [
    v.vehicle_name || "",
    v.model || "",
    v.plate_number || "",
    v.fuel_type || "N/A",
    v.gear || "",
    v.drive_option || "",
    v.status || "Active",
    v.owner || "",
    v.driver_name || "",
    v.driver_id_no || "",
    v.project_number || "",
    v.project_location || "",
    v.fuel_card_no || "",
    v.fuel_card_limit !== null && v.fuel_card_limit !== undefined
      ? v.fuel_card_limit
      : "",
    v.phone_number || "",
    v.monthly_rent_type === "amount" && v.monthly_rent !== null
      ? v.monthly_rent
      : "N/A",
    v.notes || "",
  ]);

  const allRows: unknown[][] = [Array.from(FLEET_HEADERS), ...dataRows];
  const rowsXml = allRows
    .map(
      (row, rIdx) =>
        `<row r="${rIdx + 1}" ht="${rIdx === 0 ? 30 : 22}" customHeight="1">${row
          .map((val, cIdx) => {
            const ref = `${colLetter(cIdx)}${rIdx + 1}`;
            if (rIdx > 0 && typeof val === "number") {
              return `<c r="${ref}" s="0"><v>${val}</v></c>`;
            }
            return `<c r="${ref}" s="${rIdx === 0 ? 1 : 0}" t="inlineStr"><is><t xml:space="preserve">${esc(val)}</t></is></c>`;
          })
          .join("")}</row>`,
    )
    .join("");

  const sheet1 = `<worksheet xmlns="${MAIN_NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>${colsXml}</cols><sheetData>${rowsXml}</sheetData><autoFilter ref="A1:Q${Math.max(1, allRows.length)}"/></worksheet>`;

  const files: Record<string, string> = {
    "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="book" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}"><sheets><sheet name="Vehicles" sheetId="1" r:id="s1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="s1" Type="${REL_NS}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="styles" Type="${REL_NS}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `<styleSheet xmlns="${MAIN_NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF155D3D"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    "xl/worksheets/sheet1.xml": sheet1,
  };

  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([path, xml]) => [
        path,
        strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + xml),
      ]),
    ),
  );
}
