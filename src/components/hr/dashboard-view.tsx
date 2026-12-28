"use client";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Palmtree,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  Wrench,
} from "lucide-react";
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
import {
  LgDensityChart,
  LgHeroBanner,
  LgSparkCard,
  getInitials,
} from "@/components/ui/liquid-glass";
import WorkerAttendanceModal from "./worker-modal";

const AVATAR_COLORS = [
  "#044885",
  "#16a34a",
  "#0284c7",
  "#7c3aed",
  "#ea580c",
  "#0f766e",
  "#db2777",
  "#2563eb",
];

function avatarBg(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export default function DashboardView({
  isAdmin,
  projects,
  companies: registeredCompanies,
  workers,
  equipment,
  attendance,
  equipmentAttendance,
  globalSearch = "",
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
  globalSearch?: string;
  onNavigate: (tab: string) => void;
  onRefresh: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const [subTab, setSubTab] = useState<"overview" | "companies" | "equipment" | "conflicts">("overview");
  const [projectFilter, setProjectFilter] = useState("all");
  const [pulseSearch, setPulseSearch] = useState("");
  const [pulseStatus, setPulseStatus] = useState<string>("all");
  const [selectedWorker, setSelectedWorker] = useState<HrWorker | null>(null);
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

  const activeEquipment = useMemo(
    () =>
      equipment.filter(
        (e) => e.status === "active" && (projectFilter === "all" || e.project_id === projectFilter),
      ),
    [equipment, projectFilter],
  );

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

  let presentToday = 0,
    absentToday = 0,
    fridayToday = 0,
    holidayToday = 0;
  for (const st of todayMap.values()) {
    if (st === "present") presentToday++;
    else if (st === "absent") absentToday++;
    else if (st === "friday_holiday") fridayToday++;
    else if (st === "national_holiday") holidayToday++;
  }
  const unmarkedToday = Math.max(0, activeWorkers.length - todayMap.size);
  const todayRate =
    presentToday + absentToday > 0
      ? Math.round((presentToday / (presentToday + absentToday)) * 100)
      : 0;
  const markedRate =
    activeWorkers.length > 0
      ? Math.round((todayMap.size / activeWorkers.length) * 100)
      : 0;

  let presentYest = 0,
    absentYest = 0;
  for (const st of yestMap.values()) {
    if (st === "present") presentYest++;
    else if (st === "absent") absentYest++;
  }
  const yestRate =
    presentYest + absentYest > 0
      ? Math.round((presentYest / (presentYest + absentYest)) * 100)
      : 0;

  const eqPresentToday = useMemo(() => {
    const ids = new Set(activeEquipment.map((e) => e.id));
    let count = 0;
    for (const a of equipmentAttendance) {
      if (a.date === today && ids.has(a.equipment_id) && a.status === "present") count++;
    }
    return count;
  }, [activeEquipment, equipmentAttendance, today]);
  const eqRate =
    activeEquipment.length > 0 ? Math.round((eqPresentToday / activeEquipment.length) * 100) : 0;

  // Workers by position (active only)
  const byPosition = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of activeWorkers) {
      const p = w.position || "Other";
      map.set(p, (map.get(p) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [activeWorkers]);

  // Last 7 days bar & sparkline data
  const days7 = useMemo(() => {
    return lastNDays(7).map((d) => {
      const seen = new Map<string, AttendanceStatus>();
      for (const r of attendance) {
        if (r.date === d && activeWorkerIds.has(r.worker_id)) {
          if (projectFilter === "all" || r.project_id === projectFilter) seen.set(r.worker_id, r.status);
        }
      }
      let p = 0,
        a = 0,
        f = 0,
        h = 0;
      for (const st of seen.values()) {
        if (st === "present") p++;
        else if (st === "absent") a++;
        else if (st === "friday_holiday") f++;
        else if (st === "national_holiday") h++;
      }
      return { date: d, label: d.slice(5), present: p, absent: a, friday: f, holiday: h };
    });
  }, [attendance, activeWorkerIds, projectFilter]);

  const peakDay = useMemo(() => {
    let best = days7[0];
    for (const d of days7) if (d.present > (best?.present ?? -1)) best = d;
    return best;
  }, [days7]);

  // Live Workforce Pulse filtered list
  const pulseWorkers = useMemo(() => {
    const q = (pulseSearch || globalSearch).trim().toLowerCase();
    return activeWorkers
      .filter((w) => {
        const st = todayMap.get(w.id);
        if (pulseStatus === "unmarked" && st) return false;
        if (pulseStatus !== "all" && pulseStatus !== "unmarked" && st !== pulseStatus) return false;
        if (q) {
          const pName = projMap.get(w.project_id)?.name || "";
          return [w.name, w.worker_id, w.position, w.supervisor, pName].some((v) =>
            (v || "").toLowerCase().includes(q),
          );
        }
        return true;
      })
      .slice(0, 18);
  }, [activeWorkers, todayMap, pulseSearch, globalSearch, pulseStatus, projMap]);

  // Today's attendance by project
  const byProject = useMemo(() => {
    return projects.map((p) => {
      const pWorkers = workers.filter((w) => w.project_id === p.id && isWorkerActive(w));
      const ids = new Set(pWorkers.map((w) => w.id));
      const m = new Map<string, AttendanceStatus>();
      for (const r of attendance) {
        if (r.date === today && r.project_id === p.id && ids.has(r.worker_id))
          m.set(r.worker_id, r.status);
      }
      let pr = 0,
        ab = 0;
      for (const st of m.values()) {
        if (st === "present") pr++;
        else if (st === "absent") ab++;
      }
      return { project: p, present: pr, absent: ab, unmarked: Math.max(0, pWorkers.length - m.size), total: pWorkers.length };
    });
  }, [projects, workers, attendance, today]);

  const workerMap = useMemo(() => new Map(workers.map((w) => [w.id, w])), [workers]);
  const latest50 = useMemo(() => {
    return attendance
      .filter((r) => projectFilter === "all" || r.project_id === projectFilter)
      .slice(0, 50);
  }, [attendance, projectFilter]);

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
    if (res.ok) {
      toast("Company deleted");
      onRefresh();
    } else toast("Failed to delete company", true);
  }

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

  const anomalyCount = duplicateWorkers.length + duplicateEquipment.length;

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

  const eqCompanies = useMemo(
    () => Array.from(new Set(equipment.map((e) => e.company).filter(Boolean))).sort(),
    [equipment],
  );
  const filteredEquipment = useMemo(() => {
    return equipment.filter((e) => {
      if (projectFilter !== "all" && e.project_id !== projectFilter) return false;
      if (eqCompany !== "all" && e.company !== eqCompany) return false;
      if (eqSearch.trim()) {
        const q = eqSearch.toLowerCase();
        return [e.name, e.plate_no, e.driver_name, e.driver_id, e.supervisor, e.company].some((v) =>
          (v || "").toLowerCase().includes(q),
        );
      }
      return true;
    });
  }, [equipment, projectFilter, eqCompany, eqSearch]);

  const conflictDays = daysInMonth(conflictMonth);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Sub-Tabs Strip + Project Filter & Export (Exact Kredily Layout) */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div className="lg-subtabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "overview"}
            onClick={() => setSubTab("overview")}
          >
            <Sparkles size={14} /> Hub
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "companies"}
            onClick={() => setSubTab("companies")}
          >
            <Building2 size={14} /> Companies ({companyGroups.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "equipment"}
            onClick={() => setSubTab("equipment")}
          >
            <Wrench size={14} /> Equipment ({activeEquipment.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "conflicts"}
            onClick={() => setSubTab("conflicts")}
          >
            <AlertTriangle size={14} /> Anomalies
            {anomalyCount > 0 && <span className="lg-nav-badge">{anomalyCount}</span>}
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            style={{ width: "auto", minWidth: 180, minHeight: 36, fontSize: 12.5, borderRadius: 999, paddingInline: 14 }}
          >
            <option value="all">All Projects ({projects.length})</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button type="button" className="lg-btn-glass" onClick={handleExportCsv}>
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {subTab === "overview" && (
        <>
          {/* Hero Command Banner */}
          <LgHeroBanner
            liveText="LIVE · WORKFORCE PRESENCE INTELLIGENCE"
            headline={`${presentToday} of ${activeWorkers.length} workers present right now`}
            subtitle={`${projects.filter((p) => p.status === "active").length} active projects · ${unmarkedToday} unmarked today · Yesterday rate ${yestRate}% · ${anomalyCount} anomalies to review`}
            rings={[
              { value: todayRate, label: "PRESENCE", color: "#16a34a" },
              { value: markedRate, label: "MARKED", color: "#044885" },
              { value: eqRate, label: "EQUIPMENT", color: "#f59e0b" },
            ]}
          />

          {/* 6 Pastel Sparkline KPI Cards (Exact Kredily 6-card row) */}
          <section className="lg-spark-grid" aria-label="Key workforce metrics">
            <LgSparkCard
              label="CURRENTLY PRESENT"
              value={presentToday}
              subtitle={`${todayRate}% attendance rate`}
              tone="emerald"
              icon={UserCheck}
              points={days7.map((d) => d.present)}
              onClick={() => onNavigate("attendance")}
            />
            <LgSparkCard
              label="ABSENT TODAY"
              value={absentToday}
              subtitle={`${absentYest} yesterday`}
              tone="rose"
              icon={UserX}
              points={days7.map((d) => d.absent)}
              onClick={() => onNavigate("attendance")}
            />
            <LgSparkCard
              label="FRIDAY LEAVE"
              value={fridayToday}
              subtitle="Scheduled rest day"
              tone="amber"
              icon={Calendar}
              points={days7.map((d) => d.friday)}
              onClick={() => onNavigate("attendance")}
            />
            <LgSparkCard
              label="ON VACATION"
              value={holidayToday}
              subtitle="Planned & national"
              tone="indigo"
              icon={Palmtree}
              points={days7.map((d) => d.holiday)}
              onClick={() => onNavigate("attendance")}
            />
            <LgSparkCard
              label="UNMARKED"
              value={unmarkedToday}
              subtitle={`${activeWorkers.length} active total`}
              tone="blue"
              icon={Clock}
              onClick={() => onNavigate("attendance")}
            />
            <LgSparkCard
              label="ANOMALIES"
              value={anomalyCount}
              subtitle={anomalyCount > 0 ? "Needs review" : "All clean"}
              tone="teal"
              icon={AlertTriangle}
              onClick={() => setSubTab("conflicts")}
            />
          </section>

          {/* 2-Column Bottom Intelligence Deck (Live Team Pulse + 7-Day Presence Density) */}
          <div className="lg-deck-grid">
            <section className="lg-glass-card">
              <div className="lg-card-head">
                <div className="lg-card-head-left">
                  <span className="lg-pulse-dot" />
                  <h3>Live Team Pulse</h3>
                  <span className="lg-realtime-pill">REAL-TIME</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      background: "#f8fafc",
                      border: "1px solid rgba(15,23,42,0.08)",
                      borderRadius: 999,
                      padding: "0 11px",
                      height: 32,
                    }}
                  >
                    <Search size={13} color="#94a3b8" />
                    <input
                      type="search"
                      placeholder="Search team…"
                      value={pulseSearch}
                      onChange={(e) => setPulseSearch(e.target.value)}
                      style={{
                        border: 0,
                        background: "transparent",
                        minHeight: 30,
                        padding: 0,
                        fontSize: 12,
                        width: 130,
                      }}
                    />
                  </div>
                  <select
                    value={pulseStatus}
                    onChange={(e) => setPulseStatus(e.target.value)}
                    style={{
                      width: "auto",
                      minHeight: 32,
                      padding: "2px 10px",
                      fontSize: 12,
                      borderRadius: 999,
                    }}
                  >
                    <option value="all">All status</option>
                    <option value="present">Present</option>
                    <option value="absent">Absent</option>
                    <option value="friday_holiday">Friday</option>
                    <option value="national_holiday">Vacation</option>
                    <option value="unmarked">Unmarked</option>
                  </select>
                </div>
              </div>

              {pulseWorkers.length === 0 ? (
                <div style={{ padding: "32px 12px", textAlign: "center", color: "#64748b", fontSize: 13 }}>
                  No workers matching filter.
                </div>
              ) : (
                <div className="lg-pulse-grid">
                  {pulseWorkers.map((w) => {
                    const st = todayMap.get(w.id);
                    const dotColor =
                      st === "present"
                        ? "#16a34a"
                        : st === "absent"
                          ? "#ef4444"
                          : st === "friday_holiday"
                            ? "#eab308"
                            : st === "national_holiday"
                              ? "#f97316"
                              : "#94a3b8";
                    const statusLabel = st ? STATUS_META[st].label : "Unmarked";
                    return (
                      <button
                        key={w.id}
                        type="button"
                        className="lg-pulse-item"
                        onClick={() => setSelectedWorker(w)}
                      >
                        <div
                          className="lg-pulse-avatar"
                          style={{ background: avatarBg(w.name) }}
                        >
                          {getInitials(w.name)}
                          <span
                            className="lg-pulse-status-dot"
                            style={{ background: dotColor }}
                          />
                        </div>
                        <div className="lg-pulse-info">
                          <div className="lg-pulse-name">{w.name}</div>
                          <div className="lg-pulse-meta">
                            {statusLabel} · {w.position || w.worker_id}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeWorkers.length > 18 && (
                <div style={{ marginTop: 12, textAlign: "right" }}>
                  <button
                    type="button"
                    className="lg-btn-glass"
                    onClick={() => onNavigate("attendance")}
                    style={{ fontSize: 12, minHeight: 32 }}
                  >
                    <CheckCircle2 size={13} /> Open full attendance roster ({activeWorkers.length})
                  </button>
                </div>
              )}
            </section>

            <LgDensityChart
              title="Attendance Density · 7 Days"
              peakLabel={peakDay ? `Peak: ${peakDay.label} (${peakDay.present})` : undefined}
              bars={days7.map((d) => ({
                label: d.label,
                value: d.present,
                isPeak: Boolean(peakDay && d.date === peakDay.date && d.present > 0),
              }))}
              legendPrimary="Present headcount"
              legendPeak="Peak day"
              updatedLabel={`Rate today: ${todayRate}%`}
            />
          </div>

          {/* Today's Project Matrix + Positions Breakdown */}
          <div className="lg-deck-grid">
            <section className="lg-glass-card">
              <div className="lg-card-head">
                <h3>Today&apos;s Attendance by Project</h3>
                <button
                  type="button"
                  className="lg-btn-glass"
                  style={{ minHeight: 30, fontSize: 12 }}
                  onClick={() => onNavigate("projects")}
                >
                  Manage Projects
                </button>
              </div>
              <div className="hr-table-wrap" style={{ boxShadow: "none" }}>
                <table className="hr-table">
                  <thead>
                    <tr>
                      <th>Project</th>
                      <th>Present</th>
                      <th>Absent</th>
                      <th>Unmarked</th>
                      <th>Active</th>
                      <th>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byProject.map((row) => {
                      const rate =
                        row.present + row.absent > 0
                          ? Math.round((row.present / (row.present + row.absent)) * 100)
                          : 0;
                      return (
                        <tr key={row.project.id}>
                          <td>
                            <strong>{row.project.name}</strong>
                          </td>
                          <td>
                            <span className="hr-pill hr-st-present">{row.present}</span>
                          </td>
                          <td>
                            <span className="hr-pill hr-st-absent">{row.absent}</span>
                          </td>
                          <td>
                            <span className="hr-pill hr-st-unmarked">{row.unmarked}</span>
                          </td>
                          <td>{row.total}</td>
                          <td>
                            <strong style={{ color: "#044885" }}>{rate}%</strong>
                          </td>
                        </tr>
                      );
                    })}
                    {byProject.length === 0 && (
                      <tr>
                        <td colSpan={6} style={{ textAlign: "center", color: "var(--muted)" }}>
                          No projects yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="lg-glass-card">
              <div className="lg-card-head">
                <h3>Workforce by Trade / Position</h3>
                <span className="lg-realtime-pill">{activeWorkers.length} ACTIVE</span>
              </div>
              {byPosition.length === 0 ? (
                <p style={{ color: "var(--muted)", fontSize: 13 }}>No active workers yet.</p>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(145px, 1fr))",
                    gap: 8,
                  }}
                >
                  {byPosition.map(([pos, count]) => (
                    <div
                      key={pos}
                      style={{
                        background: "#f8fafc",
                        border: "1px solid rgba(15, 23, 42, 0.06)",
                        borderRadius: 12,
                        padding: "9px 11px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: "#1e293b",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {pos}
                      </span>
                      <span
                        style={{
                          padding: "2px 8px",
                          borderRadius: 999,
                          background: "rgba(4, 72, 133, 0.1)",
                          color: "#044885",
                          fontSize: 11,
                          fontWeight: 800,
                        }}
                      >
                        {count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {subTab === "companies" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {isAdmin && (
            <form
              className="lg-glass-card"
              onSubmit={addCompany}
              style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}
            >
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
                <div key={comp} className="lg-glass-card">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    <h3 style={{ fontSize: 15, fontWeight: 700 }}>{comp}</h3>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span className="hr-pill hr-pill-active">
                        {act} / {list.length} active
                      </span>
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
                      <div
                        key={w.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 12,
                          padding: "6px 9px",
                          background: "#f8fafc",
                          borderRadius: 10,
                        }}
                      >
                        <span>
                          <strong>{w.name}</strong> ({w.position})
                        </span>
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
            {companyGroups.length === 0 && <div className="lg-glass-card">No companies added yet.</div>}
          </div>
        </div>
      )}

      {subTab === "equipment" && (
        <div className="lg-glass-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input
              placeholder="Search equipment, plate, driver..."
              value={eqSearch}
              onChange={(e) => setEqSearch(e.target.value)}
              style={{ maxWidth: 280 }}
            />
            <select value={eqCompany} onChange={(e) => setEqCompany(e.target.value)} style={{ width: "auto" }}>
              <option value="all">All Companies</option>
              {eqCompanies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <span className="hr-pill hr-st-present" style={{ alignSelf: "center" }}>
              Today Present: {eqPresentToday}
            </span>
          </div>
          <div className="hr-table-wrap" style={{ boxShadow: "none" }}>
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Plate</th>
                  <th>Driver</th>
                  <th>Driver ID</th>
                  <th>Supervisor</th>
                  <th>Company</th>
                  <th>Project</th>
                  <th>Rate/Day</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredEquipment.map((eq) => (
                  <tr key={eq.id}>
                    <td>
                      <strong>{eq.name}</strong>
                    </td>
                    <td>{eq.plate_no || "—"}</td>
                    <td>{eq.driver_name || "—"}</td>
                    <td>{eq.driver_id || "—"}</td>
                    <td>{eq.supervisor || "—"}</td>
                    <td>{eq.company || "—"}</td>
                    <td>{projMap.get(eq.project_id)?.name || "—"}</td>
                    <td>{eq.daily_rate} SAR</td>
                    <td>
                      <span className={`hr-pill ${eq.status === "active" ? "hr-pill-active" : "hr-pill-inactive"}`}>
                        {eq.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {filteredEquipment.length === 0 && (
                  <tr>
                    <td colSpan={9} style={{ textAlign: "center", color: "var(--muted)" }}>
                      No equipment found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === "conflicts" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            className="lg-glass-card"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={18} color="#c2410c" />
              <strong>
                Duplicate Workers ({duplicateWorkers.length}) · Duplicate Equipment ({duplicateEquipment.length})
              </strong>
            </div>
            <input
              type="month"
              value={conflictMonth}
              onChange={(e) => setConflictMonth(e.target.value)}
              style={{ width: "auto" }}
            />
          </div>
          {duplicateWorkers.map((g, idx) => (
            <div key={idx} className="lg-glass-card">
              <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 10, color: "#b91c1c" }}>
                {g.reason} ({g.items.length} records)
              </h4>
              <div className="hr-table-wrap" style={{ boxShadow: "none" }}>
                <table className="hr-table" style={{ fontSize: 11 }}>
                  <thead>
                    <tr>
                      <th className="hr-sticky-col">Name / ID</th>
                      <th>Project</th>
                      {Array.from({ length: conflictDays }, (_, i) => (
                        <th key={i + 1} style={{ padding: "6px 4px", textAlign: "center" }}>
                          {i + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {g.items.map((w) => {
                      const dMap = new Map<number, AttendanceStatus>();
                      for (const a of attendance) {
                        if (a.worker_id === w.id && a.date.startsWith(conflictMonth))
                          dMap.set(Number(a.date.slice(8, 10)), a.status);
                      }
                      return (
                        <tr key={w.id}>
                          <td className="hr-sticky-col">
                            <strong>{w.name}</strong> ({w.worker_id})
                          </td>
                          <td>{projMap.get(w.project_id)?.name || "—"}</td>
                          {Array.from({ length: conflictDays }, (_, i) => {
                            const st = dMap.get(i + 1);
                            const m = st ? STATUS_META[st] : null;
                            return (
                              <td
                                key={i + 1}
                                style={{
                                  textAlign: "center",
                                  padding: "4px",
                                  background: m?.bg,
                                  color: m?.color,
                                  fontWeight: 700,
                                }}
                              >
                                {m ? m.letter : ""}
                              </td>
                            );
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
            <div key={`eq-${idx}`} className="lg-glass-card">
              <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, color: "#c2410c" }}>
                {g.reason} ({g.items.length} records)
              </h4>
              {g.items.map((eq) => (
                <div key={eq.id} style={{ fontSize: 12, padding: "4px 0" }}>
                  <strong>{eq.name}</strong> · Plate: {eq.plate_no || "—"} · Project:{" "}
                  {projMap.get(eq.project_id)?.name || "—"}
                </div>
              ))}
            </div>
          ))}
          {anomalyCount === 0 && (
            <div className="lg-glass-card" style={{ textAlign: "center", color: "var(--muted)" }}>
              No duplicate workers or equipment detected.
            </div>
          )}
        </div>
      )}

      {selectedWorker && (
        <WorkerAttendanceModal
          worker={selectedWorker}
          projects={projects}
          onClose={() => setSelectedWorker(null)}
        />
      )}
    </div>
  );
}
