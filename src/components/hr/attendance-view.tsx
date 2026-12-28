"use client";
import { useEffect, useMemo, useState } from "react";
import { Send, CheckCircle2, Trash2 } from "lucide-react";
import {
  AttendanceStatus,
  HrAttendance,
  HrEquipment,
  HrEquipmentAttendance,
  HrProject,
  HrWorker,
  STATUS_META,
  daysInMonth,
  displaySupervisor,
  isWorkerActive,
  todayStr,
} from "@/lib/hr/types";
import WorkerAttendanceModal from "./worker-modal";

const STATUSES: AttendanceStatus[] = ["present", "absent", "friday_holiday", "national_holiday"];

export default function AttendanceView({
  isAdmin,
  projects,
  workers,
  equipment,
  attendance,
  equipmentAttendance,
  onRefresh,
  toast,
}: {
  isAdmin: boolean;
  projects: HrProject[];
  workers: HrWorker[];
  equipment: HrEquipment[];
  attendance: HrAttendance[];
  equipmentAttendance: HrEquipmentAttendance[];
  onRefresh: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const [mode, setMode] = useState<"worker" | "equipment">("worker");
  const [projectId, setProjectId] = useState(projects[0]?.id || "");
  const [date, setDate] = useState(todayStr());
  const [search, setSearch] = useState("");
  const [supF, setSupF] = useState("all");
  const [compF, setCompF] = useState("all");
  const [attF, setAttF] = useState("all");
  const [busy, setBusy] = useState(false);
  const [selectedWorker, setSelectedWorker] = useState<HrWorker | null>(null);

  useEffect(() => {
    if (!projectId && projects.length > 0) setProjectId(projects[0].id);
  }, [projects, projectId]);

  // Auto-refresh ~3s
  useEffect(() => {
    const id = setInterval(() => onRefresh(), 3500);
    return () => clearInterval(id);
  }, [onRefresh]);

  const activeWorkers = useMemo(
    () => workers.filter((w) => isWorkerActive(w) && (!projectId || w.project_id === projectId)),
    [workers, projectId],
  );
  const activeEquipment = useMemo(
    () => equipment.filter((e) => e.status === "active" && (!projectId || e.project_id === projectId)),
    [equipment, projectId],
  );

  const dayMap = useMemo(() => {
    const m = new Map<string, AttendanceStatus>();
    if (mode === "worker") {
      for (const a of attendance) if (a.date === date && (!projectId || a.project_id === projectId)) m.set(a.worker_id, a.status);
    } else {
      for (const a of equipmentAttendance) if (a.date === date && (!projectId || a.project_id === projectId)) m.set(a.equipment_id, a.status);
    }
    return m;
  }, [mode, attendance, equipmentAttendance, date, projectId]);

  const supervisors = useMemo(() => {
    const list = mode === "worker" ? activeWorkers.map((w) => w.supervisor) : activeEquipment.map((e) => e.supervisor);
    return Array.from(new Set(list.filter(Boolean))).sort();
  }, [mode, activeWorkers, activeEquipment]);

  const companies = useMemo(() => {
    const list = mode === "worker" ? activeWorkers.map((w) => w.company) : activeEquipment.map((e) => e.company);
    return Array.from(new Set(list.filter(Boolean))).sort();
  }, [mode, activeWorkers, activeEquipment]);

  const filteredWorkers = useMemo(() => {
    return activeWorkers.filter((w) => {
      if (supF !== "all" && w.supervisor !== supF) return false;
      if (compF !== "all" && w.company !== compF) return false;
      const st = dayMap.get(w.id);
      if (attF === "unmarked" && st) return false;
      if (attF !== "all" && attF !== "unmarked" && st !== attF) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return [w.name, w.worker_id, w.position].some((v) => (v || "").toLowerCase().includes(q));
      }
      return true;
    });
  }, [activeWorkers, supF, compF, attF, search, dayMap]);

  const filteredEquipment = useMemo(() => {
    return activeEquipment.filter((e) => {
      if (supF !== "all" && e.supervisor !== supF) return false;
      if (compF !== "all" && e.company !== compF) return false;
      const st = dayMap.get(e.id);
      if (attF === "unmarked" && st) return false;
      if (attF !== "all" && attF !== "unmarked" && st !== attF) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return [e.name, e.plate_no, e.driver_name].some((v) => (v || "").toLowerCase().includes(q));
      }
      return true;
    });
  }, [activeEquipment, supF, compF, attF, search, dayMap]);

  const currentList = mode === "worker" ? filteredWorkers : filteredEquipment;
  const stats = useMemo(() => {
    let present = 0, absent = 0, friday = 0, holiday = 0, unmarked = 0;
    for (const item of currentList) {
      const st = dayMap.get(item.id);
      if (st === "present") present++;
      else if (st === "absent") absent++;
      else if (st === "friday_holiday") friday++;
      else if (st === "national_holiday") holiday++;
      else unmarked++;
    }
    const rate = present + absent > 0 ? Math.round((present / (present + absent)) * 100) : 0;
    return { present, absent, friday, holiday, unmarked, total: currentList.length, rate };
  }, [currentList, dayMap]);

  async function toggleOne(targetId: string, status: AttendanceStatus) {
    if (!isAdmin || !projectId) return;
    const current = dayMap.get(targetId);
    if (current === status) {
      await fetch(`/api/hr/attendance?type=${mode}&target_id=${encodeURIComponent(targetId)}&project_id=${encodeURIComponent(projectId)}&date=${encodeURIComponent(date)}`, { method: "DELETE" });
    } else {
      await fetch("/api/hr/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: mode, target_id: targetId, project_id: projectId, date, status }),
      });
    }
    onRefresh();
  }

  async function bulkMarkUnmarked(status: AttendanceStatus) {
    if (!isAdmin || !projectId) return;
    const targets = currentList.filter((item) => !dayMap.get(item.id));
    if (targets.length === 0) { toast("No unmarked items to update"); return; }
    if (!confirm(`Mark ${targets.length} unmarked ${mode === "worker" ? "workers" : "equipment"} as ${STATUS_META[status].label} for ${date}?`)) return;
    setBusy(true);
    try {
      await fetch("/api/hr/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: mode,
          records: targets.map((t) => ({ target_id: t.id, project_id: projectId, date, status })),
        }),
      });
      toast(`Marked ${targets.length} as ${STATUS_META[status].label}`);
      onRefresh();
    } finally { setBusy(false); }
  }

  async function unmarkAllDay() {
    if (!isAdmin || !projectId) return;
    if (!confirm(`Unmark ALL ${mode} attendance for this project on ${date}?`)) return;
    setBusy(true);
    try {
      await fetch(`/api/hr/attendance?type=${mode}&mode=unmark_day&project_id=${encodeURIComponent(projectId)}&date=${encodeURIComponent(date)}`, { method: "DELETE" });
      toast("Unmarked all for day");
      onRefresh();
    } finally { setBusy(false); }
  }

  async function bulkFullMonth(status: AttendanceStatus) {
    if (!isAdmin || !projectId) return;
    const ym = date.slice(0, 7);
    const totalDays = daysInMonth(ym);
    if (!confirm(`Apply "${STATUS_META[status].label}" to ALL ${totalDays} days of ${ym} for ${currentList.length} filtered items?`)) return;
    setBusy(true);
    try {
      const records: Array<{ target_id: string; project_id: string; date: string; status: AttendanceStatus }> = [];
      for (const item of currentList) {
        for (let d = 1; d <= totalDays; d++) {
          records.push({ target_id: item.id, project_id: projectId, date: `${ym}-${String(d).padStart(2, "0")}`, status });
        }
      }
      for (let i = 0; i < records.length; i += 500) {
        await fetch("/api/hr/attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: mode, records: records.slice(i, i + 500) }),
        });
      }
      toast(`Applied full month (${records.length} records)`);
      onRefresh();
    } finally { setBusy(false); }
  }

  async function unmarkFullMonth() {
    if (!isAdmin || !projectId) return;
    const ym = date.slice(0, 7);
    if (!confirm(`Delete ALL ${mode} attendance for this project in ${ym}? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await fetch(`/api/hr/attendance?type=${mode}&mode=unmark_month&project_id=${encodeURIComponent(projectId)}&month=${encodeURIComponent(ym)}`, { method: "DELETE" });
      toast(`Cleared full month ${ym}`);
      onRefresh();
    } finally { setBusy(false); }
  }

  async function submitAttendance() {
    if (!projectId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/hr/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project_id: projectId, date, stats }),
      });
      if (res.ok) { toast("Attendance submitted & managers notified"); onRefresh(); }
      else toast("Submit failed", true);
    } finally { setBusy(false); }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div className="hr-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "worker"} onClick={() => setMode("worker")}>Workers</button>
          <button type="button" role="tab" aria-selected={mode === "equipment"} onClick={() => setMode("equipment")}>Equipment</button>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)} style={{ width: "auto", minWidth: 180 }}>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: "auto" }} />
          {isAdmin && (
            <button type="button" className="hr-btn" disabled={busy || !projectId} onClick={submitAttendance}>
              <Send size={15} /> Submit Attendance
            </button>
          )}
        </div>
      </div>

      <div className="hr-grid-5">
        <div className="hr-card hr-st-present" style={{ padding: "12px 14px", textAlign: "center" }}><div style={{ fontSize: 22, fontWeight: 800 }}>{stats.present}</div><div style={{ fontSize: 11, fontWeight: 700 }}>Present</div></div>
        <div className="hr-card hr-st-absent" style={{ padding: "12px 14px", textAlign: "center" }}><div style={{ fontSize: 22, fontWeight: 800 }}>{stats.absent}</div><div style={{ fontSize: 11, fontWeight: 700 }}>Absent</div></div>
        <div className="hr-card hr-st-friday" style={{ padding: "12px 14px", textAlign: "center" }}><div style={{ fontSize: 22, fontWeight: 800 }}>{stats.friday}</div><div style={{ fontSize: 11, fontWeight: 700 }}>Friday</div></div>
        <div className="hr-card hr-st-holiday" style={{ padding: "12px 14px", textAlign: "center" }}><div style={{ fontSize: 22, fontWeight: 800 }}>{stats.holiday}</div><div style={{ fontSize: 11, fontWeight: 700 }}>Vacation</div></div>
        <div className="hr-card hr-st-unmarked" style={{ padding: "12px 14px", textAlign: "center" }}><div style={{ fontSize: 22, fontWeight: 800 }}>{stats.unmarked}</div><div style={{ fontSize: 11, fontWeight: 700 }}>Unmarked</div></div>
      </div>

      <div className="hr-card" style={{ padding: "12px 16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
          <span>Attendance Rate</span>
          <span>{stats.rate}% ({stats.present} / {stats.present + stats.absent})</span>
        </div>
        <div style={{ height: 10, background: "#fee2e2", borderRadius: 999, overflow: "hidden" }}>
          <div style={{ width: `${stats.rate}%`, height: "100%", background: "#16a34a" }} />
        </div>
      </div>

      <div className="hr-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input placeholder="Search name, ID, plate..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: "1 1 200px" }} />
          <select value={supF} onChange={(e) => setSupF(e.target.value)} style={{ width: "auto" }}>
            <option value="all">All Supervisors</option>
            {supervisors.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={compF} onChange={(e) => setCompF(e.target.value)} style={{ width: "auto" }}>
            <option value="all">All Companies</option>
            {companies.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={attF} onChange={(e) => setAttF(e.target.value)} style={{ width: "auto" }}>
            <option value="all">All Statuses</option>
            <option value="present">Present</option>
            <option value="absent">Absent</option>
            <option value="friday_holiday">Friday</option>
            <option value="national_holiday">Vacation</option>
            <option value="unmarked">Unmarked</option>
          </select>
        </div>

        {isAdmin && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", paddingTop: 6, borderTop: "1px solid var(--line)" }}>
            <button type="button" className="hr-btn hr-btn-sm hr-st-present" disabled={busy} onClick={() => bulkMarkUnmarked("present")}><CheckCircle2 size={13} /> All Present</button>
            <button type="button" className="hr-btn hr-btn-sm hr-st-absent" disabled={busy} onClick={() => bulkMarkUnmarked("absent")}>All Absent</button>
            <button type="button" className="hr-btn hr-btn-sm hr-st-friday" disabled={busy} onClick={() => bulkMarkUnmarked("friday_holiday")}>All Friday</button>
            <button type="button" className="hr-btn hr-btn-sm hr-st-holiday" disabled={busy} onClick={() => bulkMarkUnmarked("national_holiday")}>All Vacation</button>
            <button type="button" className="hr-btn hr-btn-sm hr-btn-secondary" disabled={busy} onClick={unmarkAllDay}>Unmark All</button>
            <span style={{ borderLeft: "1px solid var(--line)", margin: "0 4px" }} />
            <button type="button" className="hr-btn hr-btn-sm hr-btn-secondary" disabled={busy} onClick={() => bulkFullMonth("present")}>Full Month P</button>
            <button type="button" className="hr-btn hr-btn-sm hr-btn-secondary" disabled={busy} onClick={() => bulkFullMonth("absent")}>Full Month A</button>
            <button type="button" className="hr-btn hr-btn-sm hr-btn-secondary" disabled={busy} onClick={() => bulkFullMonth("friday_holiday")}>Full Month F</button>
            <button type="button" className="hr-btn hr-btn-sm hr-btn-secondary" disabled={busy} onClick={() => bulkFullMonth("national_holiday")}>Full Month V</button>
            <button type="button" className="hr-btn hr-btn-sm hr-btn-danger" disabled={busy} onClick={unmarkFullMonth}><Trash2 size={13} /> Unmark Full Month</button>
          </div>
        )}
      </div>

      <div className="hr-grid-2">
        {mode === "worker" && filteredWorkers.map((w) => {
          const st = dayMap.get(w.id);
          return (
            <div key={w.id} className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "12px 16px", cursor: "pointer" }} onClick={() => setSelectedWorker(w)}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{w.name}</div>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>{w.worker_id} · {w.position} · {displaySupervisor(w.supervisor)}</div>
              </div>
              <div style={{ display: "flex", gap: 5, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                {STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!isAdmin}
                    className={`hr-att-btn${st === s ? ` active-${s}` : ""}`}
                    onClick={() => toggleOne(w.id, s)}
                    title={STATUS_META[s].label}
                  >
                    {STATUS_META[s].letter}
                  </button>
                ))}
              </div>
            </div>
          );
        })}

        {mode === "equipment" && filteredEquipment.map((eq) => {
          const st = dayMap.get(eq.id);
          return (
            <div key={eq.id} className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "12px 16px" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{eq.name}</div>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>{eq.plate_no || "No Plate"} · {eq.driver_name || "No Driver"} · {eq.daily_rate} SAR/day</div>
              </div>
              <div style={{ display: "flex", gap: 5, flexShrink: 0 }}>
                {STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!isAdmin}
                    className={`hr-att-btn${st === s ? ` active-${s}` : ""}`}
                    onClick={() => toggleOne(eq.id, s)}
                    title={STATUS_META[s].label}
                  >
                    {STATUS_META[s].letter}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        {currentList.length === 0 && <div className="hr-card">No active items found for this project/filter.</div>}
      </div>

      {selectedWorker && <WorkerAttendanceModal worker={selectedWorker} projects={projects} onClose={() => setSelectedWorker(null)} />}
    </div>
  );
}
