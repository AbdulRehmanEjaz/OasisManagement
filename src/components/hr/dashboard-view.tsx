"use client";
import { useMemo, useState } from "react";
import { ArrowUpRight, Download, AlertTriangle, Plus, Trash2 } from "lucide-react";
import {
  AttendanceStatus,
  HrAttendance,
  HrCompany,
  HrEquipment,
  HrEquipmentAttendance,
  HrProject,
  HrWorker,
  STATUS_META,
  daysInMonth,
  isWorkerActive,
  lastNDays,
  todayStr,
  yesterdayStr,
} from "@/lib/hr/types";
import { exportCsv } from "@/lib/hr/exports";

export default function DashboardView({
  isAdmin,
  projects,
  companies: registeredCompanies,
  workers,
  equipment,
  attendance,
  equipmentAttendance,
  onNavigate,
  onRefresh,
  toast,
}: {
  isAdmin: boolean;
  projects: HrProject[];
  companies: HrCompany[];
  workers: HrWorker[];
  equipment: HrEquipment[];
  attendance: HrAttendance[];
  equipmentAttendance: HrEquipmentAttendance[];
  onNavigate: (tab: string) => void;
  onRefresh: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const [subTab, setSubTab] = useState<"overview" | "companies" | "equipment" | "conflicts">("overview");
  const [projectFilter, setProjectFilter] = useState("all");
  const [eqSearch, setEqSearch] = useState("");
  const [eqCompany, setEqCompany] = useState("all");
  const [conflictMonth, setConflictMonth] = useState(todayStr().slice(0, 7));
  const [newCompany, setNewCompany] = useState("");
  const [savingCompany, setSavingCompany] = useState(false);

  const today = todayStr();
  const yesterday = yesterdayStr();
  const projMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const scopedWorkers = useMemo(
    () => (projectFilter === "all" ? workers : workers.filter((w) => w.project_id === projectFilter)),
    [workers, projectFilter],
  );
  const activeWorkers = useMemo(() => scopedWorkers.filter(isWorkerActive), [scopedWorkers]);
  const activeWorkerIds = useMemo(() => new Set(activeWorkers.map((w) => w.id)), [activeWorkers]);

  // Per-worker map for today and yesterday (only active workers)
  const todayMap = useMemo(() => {
    const m = new Map<string, AttendanceStatus>();
    for (const r of attendance) {
      if (r.date === today && activeWorkerIds.has(r.worker_id)) {
        if (projectFilter === "all" || r.project_id === projectFilter) m.set(r.worker_id, r.status);
      }
    }
    return m;
  }, [attendance, today, activeWorkerIds, projectFilter]);

  const yestMap = useMemo(() => {
    const m = new Map<string, AttendanceStatus>();
    for (const r of attendance) {
      if (r.date === yesterday && activeWorkerIds.has(r.worker_id)) {
        if (projectFilter === "all" || r.project_id === projectFilter) m.set(r.worker_id, r.status);
      }
    }
    return m;
  }, [attendance, yesterday, activeWorkerIds, projectFilter]);

  let presentToday = 0, absentToday = 0;
  for (const st of todayMap.values()) {
    if (st === "present") presentToday++;
    else if (st === "absent") absentToday++;
  }
  const unmarkedToday = Math.max(0, activeWorkers.length - todayMap.size);
  const todayRate = presentToday + absentToday > 0 ? Math.round((presentToday / (presentToday + absentToday)) * 100) : 0;

  let presentYest = 0, absentYest = 0;
  for (const st of yestMap.values()) {
    if (st === "present") presentYest++;
    else if (st === "absent") absentYest++;
  }
  const yestRate = presentYest + absentYest > 0 ? Math.round((presentYest / (presentYest + absentYest)) * 100) : 0;

  // Workers by position (active only)
  const byPosition = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of activeWorkers) {
      const p = w.position || "Other";
      map.set(p, (map.get(p) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [activeWorkers]);

  // Last 7 days bar data
  const days7 = useMemo(() => {
    return lastNDays(7).map((d) => {
      const seen = new Map<string, AttendanceStatus>();
      for (const r of attendance) {
        if (r.date === d && activeWorkerIds.has(r.worker_id)) {
          if (projectFilter === "all" || r.project_id === projectFilter) seen.set(r.worker_id, r.status);
        }
      }
      let p = 0, a = 0;
      for (const st of seen.values()) { if (st === "present") p++; else if (st === "absent") a++; }
      return { date: d, label: d.slice(5), present: p, absent: a };
    });
  }, [attendance, activeWorkerIds, projectFilter]);
  const maxBar = Math.max(1, ...days7.map((d) => Math.max(d.present, d.absent)));

  // Today's attendance by project
  const byProject = useMemo(() => {
    return projects.map((p) => {
      const pWorkers = workers.filter((w) => w.project_id === p.id && isWorkerActive(w));
      const ids = new Set(pWorkers.map((w) => w.id));
      const m = new Map<string, AttendanceStatus>();
      for (const r of attendance) {
        if (r.date === today && r.project_id === p.id && ids.has(r.worker_id)) m.set(r.worker_id, r.status);
      }
      let pr = 0, ab = 0;
      for (const st of m.values()) { if (st === "present") pr++; else if (st === "absent") ab++; }
      return { project: p, present: pr, absent: ab, total: pWorkers.length };
    });
  }, [projects, workers, attendance, today]);

  // Latest 50 attendance records
  const workerMap = useMemo(() => new Map(workers.map((w) => [w.id, w])), [workers]);
  const latest50 = useMemo(() => {
    return attendance
      .filter((r) => projectFilter === "all" || r.project_id === projectFilter)
      .slice(0, 50);
  }, [attendance, projectFilter]);

  // Companies grouping (includes registered companies even if 0 workers)
  const registeredCompanyByName = useMemo(
    () => new Map(registeredCompanies.map((c) => [c.name.trim().toLowerCase(), c])),
    [registeredCompanies],
  );
  const companyGroups = useMemo(() => {
    const map = new Map<string, HrWorker[]>();
    for (const c of registeredCompanies) {
      const name = c.name.trim();
      if (name && !map.has(name)) map.set(name, []);
    }
    for (const w of scopedWorkers) {
      const c = w.company?.trim() || "Unassigned";
      const arr = map.get(c) || [];
      arr.push(w);
      map.set(c, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  }, [registeredCompanies, scopedWorkers]);

  async function addCompany(e: React.FormEvent) {
    e.preventDefault();
    const name = newCompany.trim();
    if (!name) return;
    setSavingCompany(true);
    try {
      const res = await fetch("/api/hr/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed to add company");
      setNewCompany("");
      toast("Company added");
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", true);
    } finally {
      setSavingCompany(false);
    }
  }

  async function deleteCompany(c: HrCompany) {
    if (!confirm(`Delete company "${c.name}"?`)) return;
    const res = await fetch(`/api/hr/companies?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
    if (res.ok) { toast("Company deleted"); onRefresh(); } else toast("Failed to delete company", true);
  }

  // Conflicts (duplicate worker names or worker_ids, duplicate equipment names or plates)
  const duplicateWorkers = useMemo(() => {
    const byName = new Map<string, HrWorker[]>();
    const byId = new Map<string, HrWorker[]>();
    for (const w of workers) {
      const nk = w.name.trim().toLowerCase();
      const ik = w.worker_id.trim().toLowerCase();
      if (nk) byName.set(nk, [...(byName.get(nk) || []), w]);
      if (ik) byId.set(ik, [...(byId.get(ik) || []), w]);
    }
    const groups: Array<{ reason: string; items: HrWorker[] }> = [];
    for (const [k, arr] of byName) if (arr.length > 1) groups.push({ reason: `Duplicate Name: "${k}"`, items: arr });
    for (const [k, arr] of byId) if (arr.length > 1) groups.push({ reason: `Duplicate Worker ID: "${k}"`, items: arr });
    return groups;
  }, [workers]);

  const duplicateEquipment = useMemo(() => {
    const byName = new Map<string, HrEquipment[]>();
    const byPlate = new Map<string, HrEquipment[]>();
    for (const eq of equipment) {
      const nk = eq.name.trim().toLowerCase();
      const pk = eq.plate_no.trim().toLowerCase();
      if (nk) byName.set(nk, [...(byName.get(nk) || []), eq]);
      if (pk) byPlate.set(pk, [...(byPlate.get(pk) || []), eq]);
    }
    const groups: Array<{ reason: string; items: HrEquipment[] }> = [];
    for (const [k, arr] of byName) if (arr.length > 1) groups.push({ reason: `Duplicate Equipment Name: "${k}"`, items: arr });
    for (const [k, arr] of byPlate) if (arr.length > 1) groups.push({ reason: `Duplicate Plate No: "${k}"`, items: arr });
    return groups;
  }, [equipment]);

  function handleExportCsv() {
    exportCsv(
      ["Date", "Worker", "Worker ID", "Project", "Status", "Marked By"],
      latest50.map((r) => [
        r.date,
        workerMap.get(r.worker_id)?.name || r.worker_id,
        workerMap.get(r.worker_id)?.worker_id || "",
        projMap.get(r.project_id)?.name || r.project_id,
        r.status,
        r.marked_by,
      ]),
      `advacon-attendance-${today}.csv`,
    );
  }

  const eqCompanies = useMemo(() => Array.from(new Set(equipment.map((e) => e.company).filter(Boolean))).sort(), [equipment]);
  const filteredEquipment = useMemo(() => {
    return equipment.filter((e) => {
      if (projectFilter !== "all" && e.project_id !== projectFilter) return false;
      if (eqCompany !== "all" && e.company !== eqCompany) return false;
      if (eqSearch.trim()) {
        const q = eqSearch.toLowerCase();
        return [e.name, e.plate_no, e.driver_name, e.driver_id, e.supervisor, e.company].some((v) => (v || "").toLowerCase().includes(q));
      }
      return true;
    });
  }, [equipment, projectFilter, eqCompany, eqSearch]);

  const conflictDays = daysInMonth(conflictMonth);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="hr-card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div className="hr-tabs" role="tablist">
          {(["overview", "companies", "equipment", "conflicts"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={subTab === t} onClick={() => setSubTab(t)}>
              {t === "overview" ? "Overview" : t === "companies" ? "Companies" : t === "equipment" ? "Equipment" : `Conflicts (${duplicateWorkers.length + duplicateEquipment.length})`}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} style={{ width: "auto", minWidth: 180 }}>
            <option value="all">All Projects</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button type="button" className="hr-btn hr-btn-secondary" onClick={handleExportCsv}>
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      {subTab === "overview" && (
        <>
          <div className="hr-grid-4">
            <div className="hr-stat-card clickable" onClick={() => onNavigate("projects")}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span className="hr-stat-label">Projects</span>
                <ArrowUpRight size={16} color="var(--teal)" />
              </div>
              <div className="hr-stat-val">{projects.length}</div>
              <div className="hr-stat-sub">{projects.filter((p) => p.status === "active").length} active</div>
            </div>
            <div className="hr-stat-card clickable" onClick={() => onNavigate("workers")}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span className="hr-stat-label">Total Workers</span>
                <ArrowUpRight size={16} color="var(--teal)" />
              </div>
              <div className="hr-stat-val">{scopedWorkers.length}</div>
              <div className="hr-stat-sub">{activeWorkers.length} active · {scopedWorkers.length - activeWorkers.length} non active</div>
            </div>
            <div className="hr-stat-card clickable" onClick={() => onNavigate("attendance")}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span className="hr-stat-label">Present Today</span>
                <ArrowUpRight size={16} color="#15803d" />
              </div>
              <div className="hr-stat-val" style={{ color: "#15803d" }}>{presentToday}</div>
              <div className="hr-stat-sub">{todayRate}% attendance rate</div>
            </div>
            <div className="hr-stat-card clickable" onClick={() => onNavigate("attendance")}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span className="hr-stat-label">Absent Today</span>
                <ArrowUpRight size={16} color="#b91c1c" />
              </div>
              <div className="hr-stat-val" style={{ color: "#b91c1c" }}>{absentToday}</div>
              <div className="hr-stat-sub">{unmarkedToday} unmarked</div>
            </div>
          </div>

          <div className="hr-card">
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Workers by Position (Active Only)</h3>
            {byPosition.length === 0 ? (
              <p style={{ color: "var(--muted)", fontSize: 13 }}>No active workers yet.</p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 10 }}>
                {byPosition.map(([pos, count]) => (
                  <div key={pos} style={{ background: "var(--soft)", border: "1px solid var(--line)", borderRadius: 14, padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{pos}</span>
                    <span className="hr-pill hr-pill-active">{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="hr-grid-2">
            <div className="hr-card">
              <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Attendance Rate (Today vs Yesterday)</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {[
                  { label: "Today", rate: todayRate, p: presentToday, a: absentToday },
                  { label: "Yesterday", rate: yestRate, p: presentYest, a: absentYest },
                ].map((row) => (
                  <div key={row.label}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 5 }}>
                      <strong>{row.label} ({row.rate}%)</strong>
                      <span style={{ color: "var(--muted)" }}>{row.p} present / {row.a} absent</span>
                    </div>
                    <div style={{ height: 14, background: "#fee2e2", borderRadius: 999, overflow: "hidden" }}>
                      <div style={{ width: `${row.rate}%`, height: "100%", background: "#16a34a", borderRadius: 999 }} />
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
                <div style={{ width: 76, height: 76, borderRadius: "50%", background: `conic-gradient(#16a34a ${todayRate}%, #e5e7eb 0)`, display: "grid", placeItems: "center" }}>
                  <div style={{ width: 56, height: 56, borderRadius: "50%", background: "var(--surface)", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 15, color: "var(--teal-dark)" }}>
                    {todayRate}%
                  </div>
                </div>
                <div style={{ fontSize: 13 }}>
                  <strong>Today&apos;s Overall Gauge</strong>
                  <p style={{ color: "var(--muted)", marginTop: 3 }}>{presentToday} present, {absentToday} absent, {unmarkedToday} unmarked</p>
                </div>
              </div>
            </div>

            <div className="hr-card">
              <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Last 7 Days Attendance</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 8, alignItems: "end", height: 150, paddingTop: 10 }}>
                {days7.map((d) => (
                  <div key={d.date} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, height: "100%", justifyContent: "flex-end" }}>
                    <div style={{ display: "flex", gap: 3, alignItems: "flex-end", height: 110 }}>
                      <div title={`Present: ${d.present}`} style={{ width: 12, height: `${Math.max(4, (d.present / maxBar) * 100)}%`, background: "#16a34a", borderRadius: "4px 4px 0 0" }} />
                      <div title={`Absent: ${d.absent}`} style={{ width: 12, height: `${Math.max(4, (d.absent / maxBar) * 100)}%`, background: "#dc2626", borderRadius: "4px 4px 0 0" }} />
                    </div>
                    <span style={{ fontSize: 10, color: "var(--muted)" }}>{d.label}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: 14, justifyContent: "center", marginTop: 8, fontSize: 11 }}>
                <span className="hr-pill hr-st-present">Present</span>
                <span className="hr-pill hr-st-absent">Absent</span>
              </div>
            </div>
          </div>

          <div className="hr-card">
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Today&apos;s Attendance by Project</h3>
            <div className="hr-table-wrap">
              <table className="hr-table">
                <thead>
                  <tr><th>Project</th><th>Present</th><th>Absent</th><th>Active Workers</th><th>Rate</th></tr>
                </thead>
                <tbody>
                  {byProject.map((row) => {
                    const rate = row.present + row.absent > 0 ? Math.round((row.present / (row.present + row.absent)) * 100) : 0;
                    return (
                      <tr key={row.project.id}>
                        <td><strong>{row.project.name}</strong></td>
                        <td><span className="hr-pill hr-st-present">{row.present}</span></td>
                        <td><span className="hr-pill hr-st-absent">{row.absent}</span></td>
                        <td>{row.total}</td>
                        <td>{rate}%</td>
                      </tr>
                    );
                  })}
                  {byProject.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--muted)" }}>No projects yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {subTab === "companies" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {isAdmin && (
            <form className="hr-card" onSubmit={addCompany} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <input
                placeholder="Enter company name..."
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
                required
                style={{ flex: "1 1 240px", maxWidth: 380 }}
              />
              <button type="submit" className="hr-btn" disabled={savingCompany}>
                <Plus size={16} /> {savingCompany ? "Adding..." : "Add Company"}
              </button>
            </form>
          )}
          <div className="hr-grid-3">
            {companyGroups.map(([comp, list]) => {
              const act = list.filter(isWorkerActive).length;
              const reg = registeredCompanyByName.get(comp.toLowerCase());
              return (
                <div key={comp} className="hr-card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700 }}>{comp}</h3>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span className="hr-pill hr-pill-active">{act} / {list.length} active</span>
                      {isAdmin && reg && (
                        <button
                          type="button"
                          className="hr-btn hr-btn-danger hr-btn-sm"
                          onClick={() => deleteCompany(reg)}
                          title="Delete company"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 260, overflowY: "auto" }}>
                    {list.map((w) => (
                      <div key={w.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "6px 8px", background: "var(--soft)", borderRadius: 10 }}>
                        <span><strong>{w.name}</strong> ({w.position})</span>
                        <span className={`hr-pill ${isWorkerActive(w) ? "hr-pill-active" : "hr-pill-inactive"}`}>
                          {isWorkerActive(w) ? "Active" : "Inactive"}
                        </span>
                      </div>
                    ))}
                    {list.length === 0 && (
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>No workers assigned yet.</div>
                    )}
                  </div>
                </div>
              );
            })}
            {companyGroups.length === 0 && <div className="hr-card">No companies added yet.</div>}
          </div>
        </div>
      )}

      {subTab === "equipment" && (
        <div className="hr-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input placeholder="Search equipment, plate, driver..." value={eqSearch} onChange={(e) => setEqSearch(e.target.value)} style={{ maxWidth: 280 }} />
            <select value={eqCompany} onChange={(e) => setEqCompany(e.target.value)} style={{ width: "auto" }}>
              <option value="all">All Companies</option>
              {eqCompanies.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <span className="hr-pill hr-st-present" style={{ alignSelf: "center" }}>
              Today Present: {equipmentAttendance.filter((a) => a.date === today && a.status === "present").length}
            </span>
          </div>
          <div className="hr-table-wrap">
            <table className="hr-table">
              <thead>
                <tr><th>Name</th><th>Plate</th><th>Driver</th><th>Driver ID</th><th>Supervisor</th><th>Company</th><th>Project</th><th>Rate/Day</th><th>Status</th></tr>
              </thead>
              <tbody>
                {filteredEquipment.map((eq) => (
                  <tr key={eq.id}>
                    <td><strong>{eq.name}</strong></td>
                    <td>{eq.plate_no || "—"}</td>
                    <td>{eq.driver_name || "—"}</td>
                    <td>{eq.driver_id || "—"}</td>
                    <td>{eq.supervisor || "—"}</td>
                    <td>{eq.company || "—"}</td>
                    <td>{projMap.get(eq.project_id)?.name || "—"}</td>
                    <td>{eq.daily_rate} SAR</td>
                    <td><span className={`hr-pill ${eq.status === "active" ? "hr-pill-active" : "hr-pill-inactive"}`}>{eq.status}</span></td>
                  </tr>
                ))}
                {filteredEquipment.length === 0 && <tr><td colSpan={9} style={{ textAlign: "center", color: "var(--muted)" }}>No equipment found.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "conflicts" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="hr-card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={18} color="#c2410c" />
              <strong>Duplicate Workers ({duplicateWorkers.length}) · Duplicate Equipment ({duplicateEquipment.length})</strong>
            </div>
            <input type="month" value={conflictMonth} onChange={(e) => setConflictMonth(e.target.value)} style={{ width: "auto" }} />
          </div>
          {duplicateWorkers.map((g, idx) => (
            <div key={idx} className="hr-card">
              <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 10, color: "#b91c1c" }}>{g.reason} ({g.items.length} records)</h4>
              <div className="hr-table-wrap">
                <table className="hr-table" style={{ fontSize: 11 }}>
                  <thead>
                    <tr>
                      <th className="hr-sticky-col">Name / ID</th>
                      <th>Project</th>
                      {Array.from({ length: conflictDays }, (_, i) => <th key={i + 1} style={{ padding: "6px 4px", textAlign: "center" }}>{i + 1}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {g.items.map((w) => {
                      const dMap = new Map<number, AttendanceStatus>();
                      for (const a of attendance) {
                        if (a.worker_id === w.id && a.date.startsWith(conflictMonth)) dMap.set(Number(a.date.slice(8, 10)), a.status);
                      }
                      return (
                        <tr key={w.id}>
                          <td className="hr-sticky-col"><strong>{w.name}</strong> ({w.worker_id})</td>
                          <td>{projMap.get(w.project_id)?.name || "—"}</td>
                          {Array.from({ length: conflictDays }, (_, i) => {
                            const st = dMap.get(i + 1);
                            const m = st ? STATUS_META[st] : null;
                            return <td key={i + 1} style={{ textAlign: "center", padding: "4px", background: m?.bg, color: m?.color, fontWeight: 700 }}>{m ? m.letter : ""}</td>;
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          {duplicateEquipment.map((g, idx) => (
            <div key={`eq-${idx}`} className="hr-card">
              <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, color: "#c2410c" }}>{g.reason} ({g.items.length} records)</h4>
              {g.items.map((eq) => (
                <div key={eq.id} style={{ fontSize: 12, padding: "4px 0" }}>
                  <strong>{eq.name}</strong> · Plate: {eq.plate_no || "—"} · Project: {projMap.get(eq.project_id)?.name || "—"}
                </div>
              ))}
            </div>
          ))}
          {duplicateWorkers.length === 0 && duplicateEquipment.length === 0 && (
            <div className="hr-card" style={{ textAlign: "center", color: "var(--muted)" }}>No duplicate workers or equipment detected.</div>
          )}
        </div>
      )}
    </div>
  );
}
