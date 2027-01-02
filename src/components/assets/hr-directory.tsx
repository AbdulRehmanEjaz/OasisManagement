"use client";
import { useMemo, useRef, useState } from "react";
import ExcelJS from "exceljs";
import { Download, Loader2, Plus, Search, Trash2, Upload, Users } from "lucide-react";
import type { AssetEmployee } from "@/lib/assets/helpers";
import {
  formatDisplayDate,
  isDateExpired,
  parseDateToYmd,
} from "@/lib/hraffairs/helpers";

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function detectColumns(headers: string[]) {
  const norm = headers.map((h) => h.toLowerCase().trim());
  const findByPriority = (patterns: RegExp[], exclude: number[] = []) => {
    for (const p of patterns) {
      const idx = norm.findIndex((h, i) => !exclude.includes(i) && p.test(h));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const iqamaIdx = findByPriority([
    /iqama/,
    /national.?id/,
    /resident.?id/,
    /\bid.?no/,
    /^id\b/,
    /الاقامة|الإقامة|الهوية/,
  ]);
  const nameIdx = findByPriority(
    [/full.?name/, /employee.?name/, /^name\b/, /employee/, /الاسم/],
    [iqamaIdx],
  );
  const posIdx = findByPriority(
    [
      /position/,
      /job.?title/,
      /designation/,
      /profession/,
      /title/,
      /role/,
      /الوظيفة|المهنة/,
    ],
    [iqamaIdx, nameIdx],
  );
  const projectNoIdx = findByPriority(
    [/project.?no/, /project.?code/, /project.?id/, /رقم.*المشروع/],
    [iqamaIdx, nameIdx, posIdx],
  );
  const siteIdx = findByPriority(
    [/site/, /location/, /department/, /branch/, /project/, /الموقع|المشروع/],
    [iqamaIdx, nameIdx, posIdx, projectNoIdx],
  );
  const nationalityIdx = findByPriority(
    [/nationality/, /country/, /الجنسية/],
    [iqamaIdx, nameIdx, posIdx, projectNoIdx, siteIdx],
  );
  const serialIdx = findByPriority(
    [/^s\/?n\b/, /^sr\.?$/, /serial/, /^#$/, /م$/],
    [iqamaIdx, nameIdx, posIdx, projectNoIdx, siteIdx, nationalityIdx],
  );
  const staffGroupIdx = findByPriority(
    [/staff.?group/, /group/, /category/, /division/],
    [iqamaIdx, nameIdx, posIdx, projectNoIdx, siteIdx, nationalityIdx, serialIdx],
  );
  const contractEndIdx = findByPriority(
    [
      /contract.?end/,
      /end.?of.?contract/,
      /contract.?exp/,
      /نهاية\s*العقد/,
      /تاريخ.*العقد/,
      /contract.?to/,
      /contract.?until/,
      /^end.?date\b/,
    ],
    [iqamaIdx, nameIdx, posIdx, projectNoIdx, siteIdx, nationalityIdx, serialIdx, staffGroupIdx],
  );
  const contractStatusIdx = findByPriority(
    [/contract.?status/, /حالة\s*العقد/],
    [
      iqamaIdx,
      nameIdx,
      posIdx,
      projectNoIdx,
      siteIdx,
      nationalityIdx,
      serialIdx,
      staffGroupIdx,
      contractEndIdx,
    ],
  );

  return {
    iqamaIdx,
    nameIdx,
    posIdx,
    siteIdx,
    nationalityIdx,
    projectNoIdx,
    serialIdx,
    staffGroupIdx,
    contractEndIdx,
    contractStatusIdx,
  };
}

function formatUtcDateYmd(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function unwrapCellValue(val: unknown): unknown {
  if (val == null) return "";
  if (val instanceof Date) return val;
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if ("result" in obj && obj.result != null) return unwrapCellValue(obj.result);
    if ("text" in obj && obj.text != null) return obj.text;
    if (Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) => String((part as { text?: unknown }).text ?? ""))
        .join("");
    }
  }
  return val;
}

function cellText(val: unknown): string {
  const raw = unwrapCellValue(val);
  if (raw == null) return "";
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return formatUtcDateYmd(raw);
  }
  return String(raw).trim();
}

function parseContractEndCell(val: unknown): {
  contract_end_date: string;
  contract_status: string;
} {
  const raw = unwrapCellValue(val);
  if (raw == null || raw === "") {
    return { contract_end_date: "", contract_status: "" };
  }
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return { contract_end_date: formatUtcDateYmd(raw), contract_status: "" };
  }
  if (
    typeof raw === "number" &&
    Number.isFinite(raw) &&
    raw >= 20000 &&
    raw <= 90000
  ) {
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000);
    if (!Number.isNaN(dt.getTime())) {
      return { contract_end_date: formatUtcDateYmd(dt), contract_status: "" };
    }
  }
  const s = String(raw).trim();
  if (!s) return { contract_end_date: "", contract_status: "" };
  const ymd = parseDateToYmd(s);
  if (ymd) return { contract_end_date: ymd, contract_status: "" };
  // Non-date note (e.g. "غير محدد المدة" or "تم انهاء العقد")
  return { contract_end_date: "", contract_status: s };
}

async function parseHrFile(file: File): Promise<AssetEmployee[]> {
  const lower = file.name.toLowerCase();
  const rawRows: unknown[][] = [];

  if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    const text = await file.text();
    const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
    for (const line of lines) rawRows.push(parseCsvLine(line));
  } else {
    const buf = await file.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const sheet = wb.worksheets[0];
    if (!sheet) throw new Error("No worksheet found in Excel file.");
    sheet.eachRow((row) => {
      const vals = (row.values as unknown[]).slice(1);
      if (vals.some((v) => cellText(v).length > 0)) rawRows.push(vals);
    });
  }

  if (rawRows.length < 2) {
    throw new Error("File must contain a header row and at least one employee row.");
  }

  // Scan top rows to locate the actual header row (handles title banner rows above headers)
  let headerRowIndex = 0;
  let detected = detectColumns(rawRows[0].map(cellText));
  for (let i = 0; i < Math.min(rawRows.length, 10); i++) {
    const cand = detectColumns(rawRows[i].map(cellText));
    if (cand.iqamaIdx !== -1 && cand.nameIdx !== -1) {
      headerRowIndex = i;
      detected = cand;
      break;
    }
  }

  const {
    iqamaIdx,
    nameIdx,
    posIdx,
    siteIdx,
    nationalityIdx,
    projectNoIdx,
    serialIdx,
    staffGroupIdx,
    contractEndIdx,
    contractStatusIdx,
  } = detected;

  if (iqamaIdx === -1 || nameIdx === -1) {
    throw new Error(
      "Could not detect Iqama and Name columns. Include headers like 'Iqama No.', 'Name', and 'Position'.",
    );
  }

  const headers = rawRows[headerRowIndex].map(cellText);
  const knownIndices = new Set(
    [
      iqamaIdx,
      nameIdx,
      posIdx,
      siteIdx,
      nationalityIdx,
      projectNoIdx,
      serialIdx,
      staffGroupIdx,
      contractEndIdx,
      contractStatusIdx,
    ].filter((i) => i >= 0),
  );

  let currentSectionGroup = "";
  const byIqama = new Map<string, AssetEmployee>();

  for (let i = headerRowIndex + 1; i < rawRows.length; i++) {
    const r = rawRows[i];
    const iqamaRaw = cellText(r[iqamaIdx]);
    const nameRaw = cellText(r[nameIdx]);

    // Detect merged section banner rows (e.g. "ADVACON STAFF", "ADVACON - SAUDI STAFF")
    const nonEmptyCells = r.map(cellText).filter(Boolean);
    const uniqueNonEmpty = new Set(nonEmptyCells);
    if (uniqueNonEmpty.size === 1 && !/^\d{6,}$/.test(iqamaRaw)) {
      currentSectionGroup = nonEmptyCells[0].replace(/\s+/g, " ").trim();
      continue;
    }

    if (!iqamaRaw || !nameRaw || !/\d/.test(iqamaRaw)) continue;

    const position = posIdx >= 0 ? cellText(r[posIdx]) : "";
    const site = siteIdx >= 0 ? cellText(r[siteIdx]) : "";
    const nationality = nationalityIdx >= 0 ? cellText(r[nationalityIdx]) : "";
    const project_no = projectNoIdx >= 0 ? cellText(r[projectNoIdx]) : "";
    const serial_no = serialIdx >= 0 ? cellText(r[serialIdx]) : "";
    const staff_group =
      (staffGroupIdx >= 0 ? cellText(r[staffGroupIdx]) : "") ||
      currentSectionGroup;
    const parsedEnd =
      contractEndIdx >= 0
        ? parseContractEndCell(r[contractEndIdx])
        : { contract_end_date: "", contract_status: "" };
    const explicitStatus =
      contractStatusIdx >= 0 ? cellText(r[contractStatusIdx]) : "";
    const contract_status = explicitStatus || parsedEnd.contract_status;

    const extra: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      if (knownIndices.has(c) || !headers[c]) continue;
      const val = cellText(r[c]);
      if (val) extra[headers[c]] = val;
    }

    byIqama.set(iqamaRaw, {
      iqama_number: iqamaRaw,
      full_name: nameRaw,
      position,
      site,
      nationality,
      project_no,
      serial_no,
      staff_group,
      contract_end_date: parsedEnd.contract_end_date,
      contract_status,
      extra_data: Object.keys(extra).length ? JSON.stringify(extra) : "{}",
    });
  }

  const list = Array.from(byIqama.values());
  if (!list.length) {
    throw new Error("No valid employee rows found (each row needs Iqama No. and Name).");
  }
  return list;
}

export default function HrDirectory({
  employees,
  isAdmin,
  onImported,
  onToast,
}: {
  employees: AssetEmployee[];
  isAdmin: boolean;
  onImported: (employees: AssetEmployee[]) => void;
  onToast: (type: "ok" | "err", msg: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [newEmp, setNewEmp] = useState({
    iqama_number: "",
    full_name: "",
    position: "",
    site: "",
    nationality: "",
    project_no: "",
    contract_end_date: "",
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) =>
      [
        e.iqama_number,
        e.full_name,
        e.position,
        e.site,
        e.nationality,
        e.project_no,
        e.staff_group,
        e.contract_end_date,
        e.contract_status,
        formatDisplayDate(e.contract_end_date || ""),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [employees, query]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const parsed = await parseHrFile(file);
      const res = await fetch("/api/assets/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "import", employees: parsed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed.");
      onImported(data.employees || []);
      onToast("ok", `Uploaded ${data.count} HR records successfully.`);
    } catch (err) {
      onToast("err", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddSingle(e: React.FormEvent) {
    e.preventDefault();
    if (!newEmp.iqama_number.trim() || !newEmp.full_name.trim()) {
      onToast("err", "Iqama No. and Name are required.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/assets/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "upsert", employee: newEmp }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save employee.");
      onImported(data.employees || []);
      setNewEmp({
        iqama_number: "",
        full_name: "",
        position: "",
        site: "",
        nationality: "",
        project_no: "",
        contract_end_date: "",
      });
      onToast("ok", `Saved ${newEmp.full_name} (${newEmp.iqama_number}).`);
    } catch (err) {
      onToast("err", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(iqama: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/assets/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", iqama_number: iqama }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete employee.");
      onImported(data.employees || []);
      onToast("ok", `Removed ${iqama} from HR directory.`);
    } catch (err) {
      onToast("err", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadTemplate() {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("HR Directory");
    sheet.columns = [
      { header: "Iqama No.", key: "iqama_number", width: 20 },
      { header: "Full Name", key: "full_name", width: 28 },
      { header: "Position", key: "position", width: 24 },
      { header: "Site", key: "site", width: 20 },
      { header: "Nationality", key: "nationality", width: 16 },
      { header: "Project No.", key: "project_no", width: 14 },
      { header: "Staff Group", key: "staff_group", width: 22 },
      { header: "Contract End Date", key: "contract_end_date", width: 20 },
    ];
    const headerRow = sheet.getRow(1);
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF154D30" },
      };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });
    headerRow.height = 24;
    sheet.addRow({
      iqama_number: "2534580283",
      full_name: "Engr. Ahmad Masoud",
      position: "Project Engineer",
      site: "ADVACON Al-Ula",
      nationality: "Jordanian",
      project_no: "324",
      staff_group: "ADVACON STAFF",
      contract_end_date: "31-DEC-2027",
    });
    sheet.addRow({
      iqama_number: "2612874707",
      full_name: "Abdul Rehman Ejaz",
      position: "Document Controller",
      site: "ADVACON Al-Ula",
      nationality: "Pakistan",
      project_no: "382",
      staff_group: "ADVACON STAFF",
      contract_end_date: "07-SEP-2028",
    });
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "HR-Directory-Template.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <div className="ast-header">
        <div>
          <h1>HR Directory</h1>
          <p>
            {employees.length} employees loaded — powers Iqama auto-fill across
            Assets, Fleet, and Vacation Forms (including active Contract End
            Dates).
          </p>
        </div>
        {isAdmin && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={handleDownloadTemplate}
            >
              <Download size={16} /> Download Template
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.txt"
              style={{ display: "none" }}
              onChange={handleFileChange}
            />
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              {busy ? (
                <>
                  <Loader2 size={16} className="animate-spin" /> Uploading…
                </>
              ) : (
                <>
                  <Upload size={16} /> Upload HR List (CSV / Excel)
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {isAdmin && (
        <form
          onSubmit={handleAddSingle}
          className="ast-card"
          style={{ marginBottom: 18 }}
        >
          <div className="ast-card-title">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Users size={17} /> Quick Add / Update Employee
            </span>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
              gap: 12,
              alignItems: "end",
            }}
          >
            <label style={{ marginBottom: 0 }}>
              Iqama No. *
              <input
                type="text"
                placeholder="e.g. 2534580283"
                value={newEmp.iqama_number}
                onChange={(e) =>
                  setNewEmp((p) => ({ ...p, iqama_number: e.target.value }))
                }
              />
            </label>
            <label style={{ marginBottom: 0 }}>
              Full Name *
              <input
                type="text"
                placeholder="Employee full name"
                value={newEmp.full_name}
                onChange={(e) =>
                  setNewEmp((p) => ({ ...p, full_name: e.target.value }))
                }
              />
            </label>
            <label style={{ marginBottom: 0 }}>
              Position
              <input
                type="text"
                placeholder="Job title / position"
                value={newEmp.position}
                onChange={(e) =>
                  setNewEmp((p) => ({ ...p, position: e.target.value }))
                }
              />
            </label>
            <label style={{ marginBottom: 0 }}>
              Site (optional)
              <input
                type="text"
                placeholder="e.g. ADVACON Al-Ula"
                value={newEmp.site}
                onChange={(e) =>
                  setNewEmp((p) => ({ ...p, site: e.target.value }))
                }
              />
            </label>
            <label style={{ marginBottom: 0 }}>
              Nationality
              <input
                type="text"
                placeholder="e.g. Saudi, Jordanian"
                value={newEmp.nationality}
                onChange={(e) =>
                  setNewEmp((p) => ({ ...p, nationality: e.target.value }))
                }
              />
            </label>
            <label style={{ marginBottom: 0 }}>
              Project No.
              <input
                type="text"
                placeholder="e.g. 382, 324"
                value={newEmp.project_no}
                onChange={(e) =>
                  setNewEmp((p) => ({ ...p, project_no: e.target.value }))
                }
              />
            </label>
            <label style={{ marginBottom: 0 }}>
              Contract End Date
              <input
                type="date"
                value={newEmp.contract_end_date}
                onChange={(e) =>
                  setNewEmp((p) => ({
                    ...p,
                    contract_end_date: e.target.value,
                  }))
                }
              />
            </label>
            <button type="submit" className="btn btn-secondary" disabled={busy}>
              <Plus size={16} /> Save
            </button>
          </div>
        </form>
      )}

      <div className="ast-card ast-filters">
        <div className="ast-search-wrap">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search HR directory by Iqama No., name, position, or site..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="ast-card" style={{ padding: 0, overflow: "hidden" }}>
        {filtered.length === 0 ? (
          <div className="ast-empty">
            {employees.length === 0
              ? 'No HR records uploaded yet. Click "Upload HR List (CSV / Excel)" to import your company directory.'
              : "No matching employees found."}
          </div>
        ) : (
          <div className="ast-table-wrap">
            <table className="ast-table" style={{ minWidth: 900 }}>
              <thead>
                <tr>
                  <th>Iqama No.</th>
                  <th>Employee Name</th>
                  <th>Position</th>
                  <th>Nationality</th>
                  <th>Project</th>
                  <th>Site</th>
                  <th>Contract End Date</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((emp) => {
                  const formattedEnd = emp.contract_end_date
                    ? formatDisplayDate(emp.contract_end_date)
                    : "";
                  const expired = emp.contract_end_date
                    ? isDateExpired(emp.contract_end_date)
                    : false;
                  const statusNote = (emp.contract_status || "").trim();
                  return (
                    <tr key={emp.iqama_number}>
                      <td className="ast-mono">{emp.iqama_number}</td>
                      <td style={{ fontWeight: 600 }}>
                        {emp.full_name}
                        {emp.staff_group && (
                          <div style={{ fontSize: 11, color: "#64748b", fontWeight: 500 }}>
                            {emp.staff_group}
                          </div>
                        )}
                      </td>
                      <td>{emp.position || "—"}</td>
                      <td>{emp.nationality || "—"}</td>
                      <td>{emp.project_no || "—"}</td>
                      <td>{emp.site || "—"}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {formattedEnd ? (
                          <span
                            style={{
                              fontWeight: 600,
                              color: expired ? "#b91c1c" : "#064885",
                            }}
                          >
                            {formattedEnd}
                            {expired ? " (Expired)" : ""}
                          </span>
                        ) : statusNote ? (
                          <span
                            dir="rtl"
                            style={{
                              fontWeight: 600,
                              color: statusNote.includes("انهاء")
                                ? "#b91c1c"
                                : "#0f766e",
                            }}
                          >
                            {statusNote}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      {isAdmin && (
                        <td>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{
                              minHeight: 32,
                              padding: "5px 10px",
                              fontSize: 12,
                              color: "#b91c1c",
                            }}
                            disabled={busy}
                            onClick={() => handleDelete(emp.iqama_number)}
                          >
                            <Trash2 size={13} /> Remove
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
