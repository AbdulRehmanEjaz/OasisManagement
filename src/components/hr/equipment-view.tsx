"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { HrEquipment, HrProject, todayStr } from "@/lib/hr/types";
import {
  downloadEquipmentTemplateXlsx,
  exportBrandedTableExcel,
  exportBrandedTablePdf,
  readXlsxRows,
} from "@/lib/hr/exports";

const EMPTY_EQ: Partial<HrEquipment> = {
  name: "",
  plate_no: "",
  driver_name: "",
  driver_id: "",
  supervisor: "",
  company: "",
  project_id: "",
  daily_rate: 0,
  status: "active",
};

export default function EquipmentView({
  isAdmin,
  projects,
  equipment,
  companyOptions,
  supervisorOptions,
  onRefresh,
  toast,
}: {
  isAdmin: boolean;
  projects: HrProject[];
  equipment: HrEquipment[];
  companyOptions: string[];
  supervisorOptions: string[];
  onRefresh: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const [search, setSearch] = useState("");
  const [projectF, setProjectF] = useState("all");
  const [companyF, setCompanyF] = useState("all");
  const [editing, setEditing] = useState<Partial<HrEquipment> | null>(null);
  const [saving, setSaving] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const importMenuRef = useRef<HTMLDivElement>(null);

  const today = todayStr();
  const projMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const companies = useMemo(
    () => Array.from(new Set(equipment.map((e) => e.company).filter(Boolean))).sort(),
    [equipment],
  );

  useEffect(() => {
    if (!exportOpen && !importOpen) return;
    const onDocClick = (ev: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(ev.target as Node)) {
        setExportOpen(false);
      }
      if (importMenuRef.current && !importMenuRef.current.contains(ev.target as Node)) {
        setImportOpen(false);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setExportOpen(false);
        setImportOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [exportOpen, importOpen]);

  const filtered = useMemo(() => {
    return equipment.filter((e) => {
      if (projectF !== "all" && e.project_id !== projectF) return false;
      if (companyF !== "all" && e.company !== companyF) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return [e.name, e.plate_no, e.driver_name, e.driver_id, e.supervisor, e.company].some((v) =>
          (v || "").toLowerCase().includes(q),
        );
      }
      return true;
    });
  }, [equipment, projectF, companyF, search]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing?.name?.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/hr/equipment", {
        method: editing.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      toast(editing.id ? "Equipment updated" : "Equipment added");
      setEditing(null);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", true);
    } finally {
      setSaving(false);
    }
  }

  async function remove(eq: HrEquipment) {
    if (!confirm(`Delete equipment "${eq.name}"?`)) return;
    const res = await fetch(`/api/hr/equipment?id=${encodeURIComponent(eq.id)}`, { method: "DELETE" });
    if (res.ok) {
      toast("Equipment deleted");
      onRefresh();
    }
  }

  async function handleImportXlsx(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      toast("Please select a valid .xlsx Excel file", true);
      e.target.value = "";
      return;
    }
    setImporting(true);
    try {
      const rows = await readXlsxRows(file);
      if (rows.length < 2) {
        toast("Excel (.xlsx) file is empty", true);
        return;
      }
      const headers = rows[0].map((h) => h.toLowerCase().trim());
      const idx = (names: string[]) => headers.findIndex((h) => names.some((n) => h.includes(n)));
      const iName = idx(["equipment", "name"]);
      const iPlate = idx(["plate"]);
      const iDriver = idx(["driver name", "driver"]);
      const iDriverId = idx(["driver id", "iqama"]);
      const iSup = idx(["supervisor"]);
      const iComp = idx(["company"]);
      const iProj = idx(["project"]);
      const iRate = idx(["rate", "sar"]);
      const iStat = idx(["status"]);
      const projByName = new Map(projects.map((p) => [p.name.toLowerCase(), p.id]));

      const batch = [];
      for (let i = 1; i < rows.length; i++) {
        const cols = rows[i];
        const name = (cols[iName >= 0 ? iName : 0] || "").trim();
        if (!name) continue;
        const pName = iProj >= 0 ? (cols[iProj] || "").toLowerCase().trim() : "";
        const stRaw = iStat >= 0 ? (cols[iStat] || "").toLowerCase().trim() : "active";
        const rateRaw = iRate >= 0 ? cols[iRate] || "0" : "0";
        batch.push({
          name,
          plate_no: iPlate >= 0 ? (cols[iPlate] || "").trim() : "",
          driver_name: iDriver >= 0 ? (cols[iDriver] || "").trim() : "",
          driver_id: iDriverId >= 0 ? (cols[iDriverId] || "").trim() : "",
          supervisor: iSup >= 0 ? (cols[iSup] || "").trim() : "",
          company: iComp >= 0 ? (cols[iComp] || "").trim() : "",
          project_id: projByName.get(pName) || (projectF !== "all" ? projectF : ""),
          daily_rate: Number(String(rateRaw).replace(/[^\d.]/g, "")) || 0,
          status: stRaw === "inactive" ? "inactive" : "active",
        });
      }
      if (batch.length === 0) {
        toast("No valid equipment rows found in .xlsx file", true);
        return;
      }
      const res = await fetch("/api/hr/equipment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ equipment: batch }),
      });
      if (res.ok) {
        toast(`Imported ${batch.length} equipment units from Excel`);
        onRefresh();
      } else {
        toast("Import failed", true);
      }
    } catch {
      toast("Failed to read .xlsx file", true);
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  }

  function buildFilterSummary(): string {
    const parts: string[] = [`Total: ${filtered.length} equipment units`];
    if (projectF !== "all") parts.push(`Project: ${projMap.get(projectF) || projectF}`);
    if (companyF !== "all") parts.push(`Company: ${companyF}`);
    if (search.trim()) parts.push(`Search: "${search.trim()}"`);
    parts.push(`Generated ${today}`);
    return parts.join(" · ");
  }

  function buildExportRows() {
    const headers = [
      "#",
      "Equipment Name",
      "Plate No",
      "Driver Name",
      "Driver ID",
      "Supervisor",
      "Company",
      "Project",
      "Daily Rate (SAR)",
      "Status",
    ];
    const rows = filtered.map((eq, i) => [
      i + 1,
      eq.name,
      eq.plate_no || "—",
      eq.driver_name || "—",
      eq.driver_id || "—",
      eq.supervisor || "—",
      eq.company || "—",
      projMap.get(eq.project_id) || "—",
      eq.daily_rate,
      eq.status === "active" ? "Active" : "Inactive",
    ]);
    return { headers, rows };
  }

  function handleExportPdf() {
    setExportOpen(false);
    const { headers, rows } = buildExportRows();
    exportBrandedTablePdf({
      title: "Equipment Directory",
      subtitle: buildFilterSummary(),
      headers,
      rows,
      filename: `advacon-equipment-${today}.pdf`,
      landscape: true,
    });
  }

  async function handleExportXlsx() {
    setExportOpen(false);
    const { headers, rows } = buildExportRows();
    await exportBrandedTableExcel({
      title: "Equipment Directory",
      subtitle: buildFilterSummary(),
      headers,
      rows,
      filename: `advacon-equipment-${today}.xlsx`,
      sheetName: "Equipment",
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div
        className="hr-card"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}
      >
        <div>
          <h2 style={{ fontSize: 19, fontWeight: 800 }}>Equipment</h2>
          <p style={{ fontSize: 12, color: "var(--muted)" }}>
            {equipment.length} units registered · {filtered.length} shown
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div ref={exportMenuRef} style={{ position: "relative" }}>
            <button
              type="button"
              className="hr-btn hr-btn-secondary"
              aria-haspopup="menu"
              aria-expanded={exportOpen}
              onClick={() => setExportOpen((v) => !v)}
            >
              <Download size={15} /> Export <ChevronDown size={14} />
            </button>
            {exportOpen && (
              <div
                role="menu"
                style={{
                  position: "absolute",
                  right: 0,
                  top: "calc(100% + 6px)",
                  minWidth: 190,
                  background: "#ffffff",
                  border: "1px solid rgba(15, 23, 42, 0.1)",
                  borderRadius: 14,
                  padding: 6,
                  boxShadow: "0 14px 36px rgba(4, 72, 133, 0.14)",
                  zIndex: 45,
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleExportPdf}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: 10,
                    background: "transparent",
                    color: "#0f172a",
                    fontSize: 13,
                    fontWeight: 600,
                    textAlign: "left",
                  }}
                >
                  <FileText size={15} color="#dc2626" /> Export PDF (.pdf)
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleExportXlsx()}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: 10,
                    background: "transparent",
                    color: "#0f172a",
                    fontSize: 13,
                    fontWeight: 600,
                    textAlign: "left",
                  }}
                >
                  <FileSpreadsheet size={15} color="#16a34a" /> Export Excel (.xlsx)
                </button>
              </div>
            )}
          </div>

          {isAdmin && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                style={{ display: "none" }}
                onChange={handleImportXlsx}
              />
              <div ref={importMenuRef} style={{ position: "relative" }}>
                <button
                  type="button"
                  className="hr-btn hr-btn-secondary"
                  disabled={importing}
                  aria-haspopup="menu"
                  aria-expanded={importOpen}
                  onClick={() => setImportOpen((v) => !v)}
                >
                  <Upload size={15} /> {importing ? "Importing..." : "Import Excel"} <ChevronDown size={14} />
                </button>
                {importOpen && (
                  <div
                    role="menu"
                    style={{
                      position: "absolute",
                      right: 0,
                      top: "calc(100% + 6px)",
                      minWidth: 215,
                      background: "#ffffff",
                      border: "1px solid rgba(15, 23, 42, 0.1)",
                      borderRadius: 14,
                      padding: 6,
                      boxShadow: "0 14px 36px rgba(4, 72, 133, 0.14)",
                      zIndex: 45,
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                    }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setImportOpen(false);
                        void downloadEquipmentTemplateXlsx({
                          projects: projects.map((p) => p.name),
                          companies: companyOptions,
                          supervisors: supervisorOptions,
                        });
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        width: "100%",
                        padding: "9px 12px",
                        borderRadius: 10,
                        background: "transparent",
                        color: "#0f172a",
                        fontSize: 13,
                        fontWeight: 600,
                        textAlign: "left",
                      }}
                    >
                      <FileSpreadsheet size={15} color="#044885" /> Download Template (.xlsx)
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setImportOpen(false);
                        fileRef.current?.click();
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        width: "100%",
                        padding: "9px 12px",
                        borderRadius: 10,
                        background: "transparent",
                        color: "#0f172a",
                        fontSize: 13,
                        fontWeight: 600,
                        textAlign: "left",
                      }}
                    >
                      <Upload size={15} color="#16a34a" /> Upload Filled (.xlsx)
                    </button>
                  </div>
                )}
              </div>
              <button type="button" className="hr-btn" onClick={() => setEditing({ ...EMPTY_EQ })}>
                <Plus size={16} /> Add Equipment
              </button>
            </>
          )}
        </div>
      </div>

      <div className="hr-card" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <input
          placeholder="Search equipment, plate, driver..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flex: "1 1 220px" }}
        />
        <select value={projectF} onChange={(e) => setProjectF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select value={companyF} onChange={(e) => setCompanyF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Companies</option>
          {companies.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="hr-table-wrap">
        <table className="hr-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Plate No</th>
              <th>Driver</th>
              <th>Driver ID</th>
              <th>Supervisor</th>
              <th>Company</th>
              <th>Project</th>
              <th>Daily Rate</th>
              <th>Status</th>
              {isAdmin && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.map((eq) => (
              <tr key={eq.id}>
                <td>
                  <strong>{eq.name}</strong>
                </td>
                <td>{eq.plate_no || "—"}</td>
                <td>{eq.driver_name || "—"}</td>
                <td>{eq.driver_id || "—"}</td>
                <td>{eq.supervisor || "—"}</td>
                <td>{eq.company || "—"}</td>
                <td>{projMap.get(eq.project_id) || "—"}</td>
                <td>
                  <strong>{eq.daily_rate} SAR</strong>
                </td>
                <td>
                  <span className={`hr-pill ${eq.status === "active" ? "hr-pill-active" : "hr-pill-inactive"}`}>
                    {eq.status}
                  </span>
                </td>
                {isAdmin && (
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="hr-btn hr-btn-secondary hr-btn-sm"
                        onClick={() => setEditing({ ...eq })}
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        className="hr-btn hr-btn-danger hr-btn-sm"
                        onClick={() => remove(eq)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={10} style={{ textAlign: "center", color: "var(--muted)" }}>
                  No equipment found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="hr-modal-backdrop" onClick={() => setEditing(null)}>
          <form className="hr-modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700 }}>{editing.id ? "Edit Equipment" : "Add Equipment"}</h3>
              <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => setEditing(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="hr-grid-2">
              <label>
                Equipment Name *
                <input required value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </label>
              <label>
                Plate No
                <input value={editing.plate_no || ""} onChange={(e) => setEditing({ ...editing, plate_no: e.target.value })} />
              </label>
              <label>
                Driver Name
                <input value={editing.driver_name || ""} onChange={(e) => setEditing({ ...editing, driver_name: e.target.value })} />
              </label>
              <label>
                Driver ID
                <input value={editing.driver_id || ""} onChange={(e) => setEditing({ ...editing, driver_id: e.target.value })} />
              </label>
              <label>
                Supervisor
                <select value={editing.supervisor || ""} onChange={(e) => setEditing({ ...editing, supervisor: e.target.value })}>
                  <option value="">Unassigned</option>
                  {editing.supervisor && !supervisorOptions.includes(editing.supervisor) && (
                    <option value={editing.supervisor}>{editing.supervisor}</option>
                  )}
                  {supervisorOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Company
                <select value={editing.company || ""} onChange={(e) => setEditing({ ...editing, company: e.target.value })}>
                  <option value="">Unassigned</option>
                  {editing.company && !companyOptions.includes(editing.company) && (
                    <option value={editing.company}>{editing.company}</option>
                  )}
                  {companyOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Project
                <select value={editing.project_id || ""} onChange={(e) => setEditing({ ...editing, project_id: e.target.value })}>
                  <option value="">Unassigned</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Daily Rate (SAR)
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={editing.daily_rate ?? 0}
                  onChange={(e) => setEditing({ ...editing, daily_rate: Number(e.target.value) })}
                />
              </label>
              <label>
                Status
                <select
                  value={editing.status || "active"}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as "active" | "inactive" })}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 12 }}>
              <button type="button" className="hr-btn hr-btn-secondary" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="submit" className="hr-btn" disabled={saving}>
                {saving ? "Saving..." : "Save Equipment"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
