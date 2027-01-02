"use client";
import { useEffect, useMemo, useState } from "react";
import { CalendarRange, ChevronDown, ChevronUp, RotateCcw, Search, Send, Trash2, X } from "lucide-react";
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

function getInitial(name: string): string {
  const trimmed = (name || "").trim();
  return trimmed ? trimmed[0].toUpperCase() : "?";
}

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
  const [showMonthTools, setShowMonthTools] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selectedWorker, setSelectedWorker] = useState<HrWorker | null>(null);
  const [overrides, setOverrides] = useState<Record<string, AttendanceStatus | null>>({});

  useEffect(() => {
    if (!projectId && projects.length > 0) setProjectId(projects[0].id);
  }, [projects, projectId]);

  // Clear local optimistic overrides when switching mode/project/date
  useEffect(() => {
    setOverrides({});
  }, [mode, projectId, date]);

  // Auto-refresh ~3.5s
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

  const serverDayMap = useMemo(() => {
    const m = new Map<string, AttendanceStatus>();
    if (mode === "worker") {
      for (const a of attendance) if (a.date === date && (!projectId || a.project_id === projectId)) m.set(a.worker_id, a.status);
    } else {
      for (const a of equipmentAttendance) if (a.date === date && (!projectId || a.project_id === projectId)) m.set(a.equipment_id, a.status);
    }
    return m;
  }, [mode, attendance, equipmentAttendance, date, projectId]);

  // Prune optimistic entries once server state matches
  useEffect(() => {
    setOverrides((prev) => {
      let changed = false;
      const next: Record<string, AttendanceStatus | null> = {};
      for (const [id, val] of Object.entries(prev)) {
        const srv = serverDayMap.get(id) ?? null;
        if (srv === val) changed = true;
        else next[id] = val;
      }
      return changed ? next : prev;
    });
  }, [serverDayMap]);

  const dayMap = useMemo(() => {
    const m = new Map(serverDayMap);
    for (const [id, val] of Object.entries(overrides)) {
      if (val === null) m.delete(id);
      else m.set(id, val);
    }
    return m;
  }, [serverDayMap, overrides]);

  const supervisors = useMemo(() => {
    const list = mode === "worker" ? activeWorkers.map((w) => w.supervisor) : activeEquipment.map((e) => e.supervisor);
    return Array.from(new Set(list.filter(Boolean))).sort();
  }, [mode, activeWorkers, activeEquipment]);

  const companies = useMemo(() => {
    const list = mode === "worker" ? activeWorkers.map((w) => w.company) : activeEquipment.map((e) => e.company);
    return Array.from(new Set(list.filter(Boolean))).sort();
  }, [mode, activeWorkers, activeEquipment]);

  // Base filtered list (before status filter) so stat cards always reflect true counts!
  const baseWorkers = useMemo(() => {
    return activeWorkers.filter((w) => {
      if (supF !== "all" && w.supervisor !== supF) return false;
      if (compF !== "all" && w.company !== compF) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return [w.name, w.worker_id, w.position].some((v) => (v || "").toLowerCase().includes(q));
      }
      return true;
    });
  }, [activeWorkers, supF, compF, search]);

  const baseEquipment = useMemo(() => {
    return activeEquipment.filter((e) => {
      if (supF !== "all" && e.supervisor !== supF) return false;
      if (compF !== "all" && e.company !== compF) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return [e.name, e.plate_no, e.driver_name].some((v) => (v || "").toLowerCase().includes(q));
      }
      return true;
    });
  }, [activeEquipment, supF, compF, search]);

  const filteredWorkers = useMemo(() => {
    if (attF === "all") return baseWorkers;
    return baseWorkers.filter((w) => {
      const st = dayMap.get(w.id);
      if (attF === "unmarked") return !st;
      return st === attF;
    });
  }, [baseWorkers, attF, dayMap]);

  const filteredEquipment = useMemo(() => {
    if (attF === "all") return baseEquipment;
    return baseEquipment.filter((e) => {
      const st = dayMap.get(e.id);
      if (attF === "unmarked") return !st;
      return st === attF;
    });
  }, [baseEquipment, attF, dayMap]);

  const baseList = mode === "worker" ? baseWorkers : baseEquipment;
  const currentList = mode === "worker" ? filteredWorkers : filteredEquipment;

  const stats = useMemo(() => {
    let present = 0, absent = 0, friday = 0, holiday = 0, unmarked = 0;
    for (const item of baseList) {
      const st = dayMap.get(item.id);
      if (st === "present") present++;
      else if (st === "absent") absent++;
      else if (st === "friday_holiday") friday++;
      else if (st === "national_holiday") holiday++;
      else unmarked++;
    }
    const rate = present + absent > 0 ? Math.round((present / (present + absent)) * 100) : 0;
    return { present, absent, friday, holiday, unmarked, total: baseList.length, rate };
  }, [baseList, dayMap]);

  function toggleQuickFilter(val: string) {
    setAttF((prev) => (prev === val ? "all" : val));
  }

  async function toggleOne(targetId: string, status: AttendanceStatus) {
    if (!isAdmin || !projectId) return;
    const prevVal = dayMap.get(targetId) ?? null;
    const isSame = prevVal === status;
    setOverrides((prev) => ({ ...prev, [targetId]: isSame ? null : status }));

    try {
      const res = isSame
        ? await fetch(
            `/api/hr/attendance?type=${mode}&target_id=${encodeURIComponent(targetId)}&project_id=${encodeURIComponent(projectId)}&date=${encodeURIComponent(date)}`,
            { method: "DELETE" },
          )
        : await fetch("/api/hr/attendance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: mode, target_id: targetId, project_id: projectId, date, status }),
          });
      if (!res.ok) throw new Error("Failed");
      onRefresh();
    } catch {
      setOverrides((prev) => ({ ...prev, [targetId]: prevVal }));
      toast("Failed to update attendance", true);
    }
  }

  const hasActiveFilters = supF !== "all" || compF !== "all" || attF !== "all" || search.trim() !== "";

  async function bulkMarkUnmarked(status: AttendanceStatus) {
    if (!isAdmin || !projectId) return;
    const unmarkedTargets = currentList.filter((item) => !dayMap.get(item.id));
    const targets = unmarkedTargets.length > 0 ? unmarkedTargets : currentList.filter((item) => dayMap.get(item.id) !== status);
    if (targets.length === 0) {
      toast(currentList.length === 0 ? "No items in the current filter" : `All filtered items already marked as ${STATUS_META[status].label}`);
      return;
    }
    const labelMode = unmarkedTargets.length > 0 ? (hasActiveFilters ? "filtered unmarked" : "unmarked") : "filtered";
    if (!confirm(`Mark ${targets.length} ${labelMode} ${mode === "worker" ? "workers" : "equipment"} as ${STATUS_META[status].label} for ${date}?`)) return;

    const snapshot: Record<string, AttendanceStatus | null> = {};
    const patch: Record<string, AttendanceStatus | null> = {};
    for (const t of targets) {
      snapshot[t.id] = dayMap.get(t.id) ?? null;
      patch[t.id] = status;
    }
    setOverrides((prev) => ({ ...prev, ...patch }));
    setBusy(true);
    try {
      const res = await fetch("/api/hr/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: mode,
          records: targets.map((t) => ({ target_id: t.id, project_id: projectId, date, status })),
        }),
      });
      if (!res.ok) throw new Error("Bulk failed");
      toast(`Marked ${targets.length} as ${STATUS_META[status].label}`);
      onRefresh();
    } catch {
      setOverrides((prev) => ({ ...prev, ...snapshot }));
      toast("Bulk update failed", true);
    } finally {
      setBusy(false);
    }
  }

  async function unmarkAllDay() {
    if (!isAdmin || !projectId) return;
    const targets = currentList.filter((item) => dayMap.has(item.id));
    if (targets.length === 0) {
      toast("No marked items in the current filter to unmark");
      return;
    }
    const scopeLabel = hasActiveFilters ? "filtered " : "";
    if (!confirm(`Unmark attendance for ${targets.length} ${scopeLabel}${mode === "worker" ? "workers" : "equipment"} on ${date}?`)) return;

    const snapshot: Record<string, AttendanceStatus | null> = {};
    const patch: Record<string, AttendanceStatus | null> = {};
    for (const t of targets) {
      snapshot[t.id] = dayMap.get(t.id) ?? null;
      patch[t.id] = null;
    }
    setOverrides((prev) => ({ ...prev, ...patch }));
    setBusy(true);
    try {
      const res = await fetch(
        `/api/hr/attendance?type=${mode}&mode=unmark_day&project_id=${encodeURIComponent(projectId)}&date=${encodeURIComponent(date)}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target_ids: targets.map((t) => t.id) }),
        },
      );
      if (!res.ok) throw new Error("Unmark failed");
      toast(`Unmarked ${targets.length} ${scopeLabel}items for ${date}`);
      onRefresh();
    } catch {
      setOverrides((prev) => ({ ...prev, ...snapshot }));
      toast("Failed to unmark attendance", true);
    } finally {
      setBusy(false);
    }
  }

  async function bulkFullMonth(status: AttendanceStatus) {
    if (!isAdmin || !projectId) return;
    if (currentList.length === 0) {
      toast("No items in the current filter");
      return;
    }
    const ym = date.slice(0, 7);
    const totalDays = daysInMonth(ym);
    if (!confirm(`Apply "${STATUS_META[status].label}" to ALL ${totalDays} days of ${ym} for ${currentList.length} ${hasActiveFilters ? "filtered " : ""}items?`)) return;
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
    } finally {
      setBusy(false);
    }
  }

  async function unmarkFullMonth() {
    if (!isAdmin || !projectId) return;
    if (currentList.length === 0) {
      toast("No items in the current filter");
      return;
    }
    const ym = date.slice(0, 7);
    const scopeLabel = hasActiveFilters ? "filtered " : "";
    if (!confirm(`Delete ALL ${ym} attendance for ${currentList.length} ${scopeLabel}${mode === "worker" ? "workers" : "equipment"}? This cannot be undone.`)) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/hr/attendance?type=${mode}&mode=unmark_month&project_id=${encodeURIComponent(projectId)}&month=${encodeURIComponent(ym)}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target_ids: currentList.map((item) => item.id) }),
        },
      );
      if (!res.ok) throw new Error("Unmark month failed");
      setOverrides({});
      toast(`Cleared ${ym} attendance for ${currentList.length} ${scopeLabel}items`);
      onRefresh();
    } catch {
      toast("Failed to clear month attendance", true);
    } finally {
      setBusy(false);
    }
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
      if (res.ok) {
        toast("Attendance submitted & managers notified");
        onRefresh();
      } else toast("Submit failed", true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="hr-admin-att-view">
      {/* Project, Mode & Date Header */}
      <div
        className="hr-card hr-admin-att-header"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
          padding: "10px 14px",
        }}
      >
        <div className="hr-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "worker"} onClick={() => setMode("worker")}>
            Workers ({activeWorkers.length})
          </button>
          <button type="button" role="tab" aria-selected={mode === "equipment"} onClick={() => setMode("equipment")}>
            Equipment ({activeEquipment.length})
          </button>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", flex: "1 1 auto", justifyContent: "flex-end" }}>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)} style={{ width: "auto", minWidth: 165, flex: "0 1 240px" }}>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: "auto", flex: "0 1 150px" }} />
          {isAdmin && (
            <button
              type="button"
              className="hr-btn hr-st-present"
              disabled={busy || !projectId}
              onClick={submitAttendance}
              style={{ minHeight: 38 }}
            >
              <Send size={15} /> Submit Attendance
            </button>
          )}
        </div>
      </div>

      {/* Summary Row: 4 Stat Cards + Attendance Rate side-by-side on desktop */}
      <div className="hr-admin-att-summary-row">
        <div className="hr-sup-stats">
          <button
            type="button"
            className={`hr-sup-stat is-present${attF === "present" ? " is-selected" : ""}`}
            onClick={() => toggleQuickFilter("present")}
          >
            <span className="hr-sup-stat-num">{stats.present}</span>
            <span className="hr-sup-stat-en">Present</span>
            <span className="hr-sup-stat-ar">حاضر</span>
          </button>

          <button
            type="button"
            className={`hr-sup-stat is-absent${attF === "absent" ? " is-selected" : ""}`}
            onClick={() => toggleQuickFilter("absent")}
          >
            <span className="hr-sup-stat-num">{stats.absent}</span>
            <span className="hr-sup-stat-en">Absent</span>
            <span className="hr-sup-stat-ar">غائب</span>
          </button>

          <button
            type="button"
            className={`hr-sup-stat is-unmarked${attF === "unmarked" ? " is-selected" : ""}`}
            onClick={() => toggleQuickFilter("unmarked")}
          >
            <span className="hr-sup-stat-num">{stats.unmarked}</span>
            <span className="hr-sup-stat-en">Unmarked</span>
            <span className="hr-sup-stat-ar">غير مسجل</span>
          </button>

          <button
            type="button"
            className="hr-sup-stat is-total"
            onClick={() => setAttF("all")}
          >
            <span className="hr-sup-stat-num">{stats.total}</span>
            <span className="hr-sup-stat-en">Total</span>
            <span className="hr-sup-stat-ar">الإجمالي</span>
          </button>
        </div>

        {/* Compact Rate + Friday/Vacation breakdown strip */}
        <div className="hr-card hr-admin-att-rate-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, fontSize: 12, fontWeight: 700 }}>
            <span>Attendance Rate: {stats.rate}% ({stats.present} / {stats.present + stats.absent})</span>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                className={`hr-sup-mini-pill friday${attF === "friday_holiday" ? " is-selected" : ""}`}
                onClick={() => toggleQuickFilter("friday_holiday")}
              >
                Friday: <strong>{stats.friday}</strong>
              </button>
              <button
                type="button"
                className={`hr-sup-mini-pill holiday${attF === "national_holiday" ? " is-selected" : ""}`}
                onClick={() => toggleQuickFilter("national_holiday")}
              >
                Vacation: <strong>{stats.holiday}</strong>
              </button>
            </div>
          </div>
          <div style={{ height: 8, background: "#fee2e2", borderRadius: 999, overflow: "hidden" }}>
            <div style={{ width: `${stats.rate}%`, height: "100%", background: "#16a34a", transition: "width 0.2s ease" }} />
          </div>
        </div>
      </div>

      {/* Bulk Action Toolbar */}
      {isAdmin && (
        <div className="hr-sup-bulk-section hr-admin-att-bulk">
          <div className="hr-admin-att-bulk-bar">
            <div className="hr-sup-bulk-grid">
              <button type="button" className="hr-bulk-pill hr-bulk-present" disabled={busy || stats.total === 0} onClick={() => bulkMarkUnmarked("present")}>
                <span className="ar">الكل حاضر</span>
                <span className="en">All Present</span>
              </button>
              <button type="button" className="hr-bulk-pill hr-bulk-absent" disabled={busy || stats.total === 0} onClick={() => bulkMarkUnmarked("absent")}>
                <span className="ar">الكل غائب</span>
                <span className="en">All Absent</span>
              </button>
              <button type="button" className="hr-bulk-pill hr-bulk-friday" disabled={busy || stats.total === 0} onClick={() => bulkMarkUnmarked("friday_holiday")}>
                <span className="ar">الكل جمعة</span>
                <span className="en">All Friday</span>
              </button>
              <button type="button" className="hr-bulk-pill hr-bulk-holiday" disabled={busy || stats.total === 0} onClick={() => bulkMarkUnmarked("national_holiday")}>
                <span className="ar">الكل عطلة</span>
                <span className="en">All Vacation</span>
              </button>
            </div>

            <div className="hr-admin-att-bulk-secondary">
              <button type="button" className="hr-unmark-bar" disabled={busy} onClick={unmarkAllDay}>
                <RotateCcw size={13} />
                <span>Unmark All | إلغاء الكل</span>
              </button>
              <button
                type="button"
                className="hr-unmark-bar"
                style={{ width: "auto", flex: "0 0 auto", paddingInline: 14 }}
                onClick={() => setShowMonthTools((v) => !v)}
              >
                <CalendarRange size={13} />
                <span>Full Month Tools</span>
                {showMonthTools ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          </div>

          {showMonthTools && (
            <div className="hr-card" style={{ padding: "10px 12px", display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <button type="button" className="hr-btn hr-btn-sm hr-st-present" disabled={busy} onClick={() => bulkFullMonth("present")}>Full Month P</button>
              <button type="button" className="hr-btn hr-btn-sm hr-st-absent" disabled={busy} onClick={() => bulkFullMonth("absent")}>Full Month A</button>
              <button type="button" className="hr-btn hr-btn-sm hr-st-friday" disabled={busy} onClick={() => bulkFullMonth("friday_holiday")}>Full Month F</button>
              <button type="button" className="hr-btn hr-btn-sm hr-st-holiday" disabled={busy} onClick={() => bulkFullMonth("national_holiday")}>Full Month V</button>
              <button type="button" className="hr-btn hr-btn-sm hr-btn-danger" disabled={busy} onClick={unmarkFullMonth}>
                <Trash2 size={13} /> Unmark Full Month
              </button>
            </div>
          )}
        </div>
      )}

      {/* Search + Compact Responsive Filters */}
      <div className="hr-admin-att-filters">
        <div className="hr-att-search-pill">
          <Search size={17} />
          <input
            type="search"
            placeholder="Search by name or ID | ابحث بالاسم أو الرقم"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" className="hr-att-search-clear" onClick={() => setSearch("")} aria-label="Clear search">
              <X size={13} />
            </button>
          )}
        </div>

        <select value={supF} onChange={(e) => setSupF(e.target.value)} style={{ minHeight: 42, borderRadius: 999, paddingInline: 14, fontSize: 13 }}>
          <option value="all">All Supervisors</option>
          {supervisors.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>

        <select value={compF} onChange={(e) => setCompF(e.target.value)} style={{ minHeight: 42, borderRadius: 999, paddingInline: 14, fontSize: 13 }}>
          <option value="all">All Companies</option>
          {companies.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>

        <select value={attF} onChange={(e) => setAttF(e.target.value)} style={{ minHeight: 42, borderRadius: 999, paddingInline: 14, fontSize: 13 }}>
          <option value="all">All Statuses</option>
          <option value="present">Present</option>
          <option value="absent">Absent</option>
          <option value="friday_holiday">Friday</option>
          <option value="national_holiday">Vacation</option>
          <option value="unmarked">Unmarked</option>
        </select>
      </div>

      {/* Compact Worker / Equipment Cards Grid */}
      <div className="hr-att-cards-grid">
        {mode === "worker" && filteredWorkers.map((w) => {
          const st = dayMap.get(w.id);
          return (
            <div
              key={w.id}
              className={`hr-worker-card is-clickable${st ? ` marked-${st}` : ""}`}
              onClick={() => setSelectedWorker(w)}
            >
              <div className="hr-worker-left">
                <div className="hr-worker-avatar" aria-hidden="true">
                  {getInitial(w.name)}
                </div>
                <div className="hr-worker-meta">
                  <div className="hr-worker-name">{w.name}</div>
                  <div className="hr-worker-sub">
                    {w.worker_id} · {w.position} · {displaySupervisor(w.supervisor)}
                  </div>
                </div>
              </div>

              <div className="hr-pafv-grid" onClick={(e) => e.stopPropagation()}>
                {STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!isAdmin}
                    className={`hr-pafv-btn st-${s}${st === s ? " is-active" : ""}`}
                    onClick={() => toggleOne(w.id, s)}
                    title={`${STATUS_META[s].label} (${STATUS_META[s].ar})`}
                    aria-pressed={st === s}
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
            <div
              key={eq.id}
              className={`hr-worker-card${st ? ` marked-${st}` : ""}`}
            >
              <div className="hr-worker-left">
                <div className="hr-worker-avatar" aria-hidden="true">
                  {getInitial(eq.name)}
                </div>
                <div className="hr-worker-meta">
                  <div className="hr-worker-name">{eq.name}</div>
                  <div className="hr-worker-sub">
                    {eq.plate_no || "No Plate"} · {eq.driver_name || "No Driver"} · {eq.daily_rate} SAR/d
                  </div>
                </div>
              </div>

              <div className="hr-pafv-grid">
                {STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!isAdmin}
                    className={`hr-pafv-btn st-${s}${st === s ? " is-active" : ""}`}
                    onClick={() => toggleOne(eq.id, s)}
                    title={`${STATUS_META[s].label} (${STATUS_META[s].ar})`}
                    aria-pressed={st === s}
                  >
                    {STATUS_META[s].letter}
                  </button>
                ))}
              </div>
            </div>
          );
        })}

        {currentList.length === 0 && (
          <div
            className="hr-card"
            style={{
              gridColumn: "1 / -1",
              textAlign: "center",
              color: "var(--muted)",
              padding: "24px 16px",
            }}
          >
            No active items found for this project/filter.
          </div>
        )}
      </div>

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
