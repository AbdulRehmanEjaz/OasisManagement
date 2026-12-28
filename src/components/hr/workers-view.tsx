"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Download, Upload, Pencil, Trash2, X, FileSpreadsheet, FileText, ChevronDown } from "lucide-react";
import {
  AttendanceStatus,
  HrAttendance,
  HrProject,
  HrWorker,
  STATUS_META,
  displaySupervisor,
  isWorkerActive,
  todayStr,
} from "@/lib/hr/types";
import {
  downloadWorkersTemplateXlsx,
  exportBrandedTableExcel,
  exportBrandedTablePdf,
  readXlsxRows,
} from "@/lib/hr/exports";
import WorkerAttendanceModal from "./worker-modal";

const EMPTY_W: Partial<HrWorker> = {
  name: "", worker_id: "", position: "", company: "", project_id: "", supervisor: "", status: "active",
};

export default function WorkersView({
  isAdmin,
  projects,
  workers,
  attendance,
  companyOptions,
  supervisorOptions,
  onRefresh,
  toast,
}: {
  isAdmin: boolean;
  projects: HrProject[];
  workers: HrWorker[];
  attendance: HrAttendance[];
  companyOptions: string[];
  supervisorOptions: string[];
  onRefresh: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const [search, setSearch] = useState("");
  const [projectF, setProjectF] = useState("all");
  const [companyF, setCompanyF] = useState("all");
  const [supervisorF, setSupervisorF] = useState("all");
  const [attF, setAttF] = useState("all");
  const [editing, setEditing] = useState<Partial<HrWorker> | null>(null);
  const [selectedWorker, setSelectedWorker] = useState<HrWorker | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<HrWorker | null>(null);
  const [saving, setSaving] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const importMenuRef = useRef<HTMLDivElement>(null);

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

  const today = todayStr();
  const projMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);

  const todayAtt = useMemo(() => {
    const m = new Map<string, AttendanceStatus>();
    for (const a of attendance) if (a.date === today) m.set(a.worker_id, a.status);
    return m;
  }, [attendance, today]);

  const companies = useMemo(() => Array.from(new Set(workers.map((w) => w.company).filter(Boolean))).sort(), [workers]);
  const supervisors = useMemo(() => Array.from(new Set(workers.map((w) => w.supervisor).filter(Boolean))).sort(), [workers]);

  const filtered = useMemo(() => {
    return workers.filter((w) => {
      if (projectF !== "all" && w.project_id !== projectF) return false;
      if (companyF !== "all" && w.company !== companyF) return false;
      if (supervisorF === "__blank__" && w.supervisor.trim() !== "") return false;
      if (supervisorF !== "all" && supervisorF !== "__blank__" && w.supervisor !== supervisorF) return false;
      const st = todayAtt.get(w.id);
      if (attF === "present" && st !== "present") return false;
      if (attF === "absent" && st !== "absent") return false;
      if (attF === "unmarked" && st) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return [w.name, w.worker_id, w.position].some((v) => (v || "").toLowerCase().includes(q));
      }
      return true;
    });
  }, [workers, projectF, companyF, supervisorF, attF, search, todayAtt]);

  async function saveWorker(e: React.FormEvent) {
    e.preventDefault();
    if (!editing?.name || !editing?.worker_id || !editing?.position) return;
    setSaving(true);
    try {
      const res = await fetch("/api/hr/workers", {
        method: editing.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      toast(editing.id ? "Worker updated" : "Worker added");
      setEditing(null);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", true);
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(w: HrWorker) {
    if (!isAdmin) return;
    if (isWorkerActive(w)) {
      setDeactivateTarget(w);
    } else {
      const res = await fetch("/api/hr/workers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: w.id, status: "active" }),
      });
      if (res.ok) { toast(`${w.name} activated`); onRefresh(); }
    }
  }

  async function confirmDeactivate() {
    if (!deactivateTarget) return;
    const res = await fetch("/api/hr/workers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: deactivateTarget.id, status: "inactive" }),
    });
    if (res.ok) { toast(`${deactivateTarget.name} deactivated`); onRefresh(); }
    setDeactivateTarget(null);
  }

  async function deleteWorker(w: HrWorker) {
    if (!confirm(`Delete worker "${w.name}"?`)) return;
    const res = await fetch(`/api/hr/workers?id=${encodeURIComponent(w.id)}`, { method: "DELETE" });
    if (res.ok) { toast("Worker deleted"); onRefresh(); }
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
      const iName = idx(["name"]);
      const iId = idx(["worker_id", "worker id", "id", "iqama"]);
      const iPos = idx(["position", "trade", "role", "designation"]);
      const iComp = idx(["company"]);
      const iSup = idx(["supervisor"]);
      const iProj = idx(["project"]);
      const iStat = idx(["status"]);
      const projByName = new Map(projects.map((p) => [p.name.toLowerCase(), p.id]));

      const batch = [];
      for (let i = 1; i < rows.length; i++) {
        const cols = rows[i];
        const name = (cols[iName >= 0 ? iName : 0] || "").trim();
        const wid = (cols[iId >= 0 ? iId : 1] || "").trim();
        const pos = (cols[iPos >= 0 ? iPos : 2] || "Worker").trim();
        if (!name || !wid) continue;
        const pName = iProj >= 0 ? (cols[iProj] || "").toLowerCase().trim() : "";
        const stRaw = iStat >= 0 ? (cols[iStat] || "").toLowerCase().trim() : "active";
        batch.push({
          name,
          worker_id: wid,
          position: pos,
          company: iComp >= 0 ? (cols[iComp] || "").trim() : "",
          supervisor: iSup >= 0 ? (cols[iSup] || "").trim() : "",
          project_id: projByName.get(pName) || (projectF !== "all" ? projectF : ""),
          status: stRaw === "inactive" ? "inactive" : "active",
        });
      }
      if (batch.length === 0) {
        toast("No valid worker rows found in .xlsx file", true);
        return;
      }
      const res = await fetch("/api/hr/workers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workers: batch }),
      });
      if (res.ok) {
        toast(`Imported ${batch.length} workers from Excel`);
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
    const parts: string[] = [`Total: ${filtered.length} workers`];
    if (projectF !== "all") parts.push(`Project: ${projMap.get(projectF) || projectF}`);
    if (companyF !== "all") parts.push(`Company: ${companyF}`);
    if (supervisorF === "__blank__") parts.push("Supervisor: Blank");
    else if (supervisorF !== "all") parts.push(`Supervisor: ${supervisorF}`);
    if (attF !== "all") parts.push(`Attendance: ${attF}`);
    if (search.trim()) parts.push(`Search: "${search.trim()}"`);
    parts.push(`Generated ${today}`);
    return parts.join(" · ");
  }

  function buildExportRows() {
    const headers = ["#", "Name", "Worker ID", "Position", "Company", "Project", "Supervisor", "Status", "Today"];
    const rows = filtered.map((w, i) => {
      const st = todayAtt.get(w.id);
      return [
        i + 1,
        w.name,
        w.worker_id,
        w.position,
        w.company || "—",
        projMap.get(w.project_id) || "—",
        displaySupervisor(w.supervisor),
        isWorkerActive(w) ? "Active" : "Inactive",
        st ? STATUS_META[st].label : "Unmarked",
      ];
    });
    return { headers, rows };
  }

  function handleExportPdf() {
    setExportOpen(false);
    const { headers, rows } = buildExportRows();
    exportBrandedTablePdf({
      title: "Workers Directory",
      subtitle: buildFilterSummary(),
      headers,
      rows,
      filename: `advacon-workers-${today}.pdf`,
      landscape: true,
    });
  }

  async function handleExportXlsx() {
    setExportOpen(false);
    const { headers, rows } = buildExportRows();
    await exportBrandedTableExcel({
      title: "Workers Directory",
      subtitle: buildFilterSummary(),
      headers,
      rows,
      filename: `advacon-workers-${today}.xlsx`,
      sheetName: "Workers",
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ fontSize: 19, fontWeight: 800 }}>Workers</h2>
          <p style={{ fontSize: 12, color: "var(--muted)" }}>{workers.length} workers registered · {filtered.length} shown</p>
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
                        void downloadWorkersTemplateXlsx({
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
              <button type="button" className="hr-btn" onClick={() => setEditing({ ...EMPTY_W })}><Plus size={16} /> Add Worker</button>
            </>
          )}
        </div>
      </div>

      <div className="hr-card" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <input placeholder="Search name, ID, position..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: "1 1 200px" }} />
        <select value={projectF} onChange={(e) => setProjectF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={companyF} onChange={(e) => setCompanyF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Companies</option>
          {companies.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={supervisorF} onChange={(e) => setSupervisorF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Supervisors</option>
          <option value="__blank__">[Blank]</option>
          {supervisors.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={attF} onChange={(e) => setAttF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Attendance</option>
          <option value="present">Present Today</option>
          <option value="absent">Absent Today</option>
          <option value="unmarked">Unmarked Today</option>
        </select>
      </div>

      <div className="hr-grid-3">
        {filtered.map((w) => {
          const active = isWorkerActive(w);
          const st = todayAtt.get(w.id);
          const stMeta = st ? STATUS_META[st] : null;
          return (
            <div
              key={w.id}
              className="hr-card"
              style={{ cursor: "pointer", display: "flex", flexDirection: "column", gap: 8 }}
              onClick={() => setSelectedWorker(w)}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: "50%", background: "var(--teal-dark)", color: "#fff", display: "grid", placeItems: "center", fontWeight: 800, flexShrink: 0 }}>
                  {w.name.slice(0, 1).toUpperCase()}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{w.name}</div>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>ID: {w.worker_id}</div>
                </div>
                {isAdmin && (
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }} onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className={`hr-switch${active ? " on" : ""}`}
                      onClick={() => toggleStatus(w)}
                      title={active ? "Deactivate worker" : "Activate worker"}
                    />
                    <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => setEditing({ ...w })}><Pencil size={12} /></button>
                    <button type="button" className="hr-btn hr-btn-danger hr-btn-sm" onClick={() => deleteWorker(w)}><Trash2 size={12} /></button>
                  </div>
                )}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className="hr-pill hr-st-unmarked">{w.position}</span>
                <span className={`hr-pill ${active ? "hr-pill-active" : "hr-pill-inactive"}`}>{active ? "Active" : "Inactive"}</span>
                {stMeta && <span className="hr-pill" style={{ background: stMeta.bg, color: stMeta.color, border: `1px solid ${stMeta.border}` }}>{stMeta.label}</span>}
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)", display: "flex", flexDirection: "column", gap: 2 }}>
                <div>Company: <strong>{w.company || "—"}</strong></div>
                <div>Project: <strong>{projMap.get(w.project_id) || "Unassigned"}</strong></div>
                <div>Supervisor: <strong>{displaySupervisor(w.supervisor)}</strong></div>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && <div className="hr-card">No workers match the selected filters.</div>}
      </div>

      {selectedWorker && (
        <WorkerAttendanceModal worker={selectedWorker} projects={projects} onClose={() => setSelectedWorker(null)} />
      )}

      {deactivateTarget && (
        <div className="hr-modal-backdrop" onClick={() => setDeactivateTarget(null)}>
          <div className="hr-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Deactivate Worker?</h3>
            <p style={{ fontSize: 13, color: "var(--muted)", marginBottom: 18 }}>
              <strong>{deactivateTarget.name}</strong> will no longer count as an active worker in attendance marking, dashboards, or position counts.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="hr-btn hr-btn-secondary" onClick={() => setDeactivateTarget(null)}>Cancel</button>
              <button type="button" className="hr-btn hr-btn-danger" onClick={confirmDeactivate}>Deactivate</button>
            </div>
          </div>
        </div>
      )}

      {editing && (
        <div className="hr-modal-backdrop" onClick={() => setEditing(null)}>
          <form className="hr-modal" onClick={(e) => e.stopPropagation()} onSubmit={saveWorker}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700 }}>{editing.id ? "Edit Worker" : "Add Worker"}</h3>
              <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => setEditing(null)}><X size={15} /></button>
            </div>
            <div className="hr-grid-2">
              <label>Full Name *<input required value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
              <label>Worker ID *<input required value={editing.worker_id || ""} onChange={(e) => setEditing({ ...editing, worker_id: e.target.value })} /></label>
              <label>Position *<input required value={editing.position || ""} onChange={(e) => setEditing({ ...editing, position: e.target.value })} /></label>
              <label>Company
                <select value={editing.company || ""} onChange={(e) => setEditing({ ...editing, company: e.target.value })}>
                  <option value="">Unassigned</option>
                  {editing.company && !companyOptions.includes(editing.company) && (
                    <option value={editing.company}>{editing.company}</option>
                  )}
                  {companyOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label>Project
                <select value={editing.project_id || ""} onChange={(e) => setEditing({ ...editing, project_id: e.target.value })}>
                  <option value="">Unassigned</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <label>Supervisor
                <select value={editing.supervisor || ""} onChange={(e) => setEditing({ ...editing, supervisor: e.target.value })}>
                  <option value="">Unassigned</option>
                  {editing.supervisor && !supervisorOptions.includes(editing.supervisor) && (
                    <option value={editing.supervisor}>{editing.supervisor}</option>
                  )}
                  {supervisorOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label>Status
                <select value={editing.status || "active"} onChange={(e) => setEditing({ ...editing, status: e.target.value as "active" | "inactive" })}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 12 }}>
              <button type="button" className="hr-btn hr-btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="hr-btn" disabled={saving}>{saving ? "Saving..." : "Save Worker"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
