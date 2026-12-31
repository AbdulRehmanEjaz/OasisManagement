"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Lock, LogOut, RotateCcw, Search, Send, X } from "lucide-react";
import {
  AttendanceStatus,
  HrAttendance,
  HrEquipment,
  HrEquipmentAttendance,
  HrProfile,
  HrProject,
  HrSubmission,
  HrWorker,
  STATUS_META,
  isFridayDate,
  isWorkerActive,
  todayStr,
} from "@/lib/hr/types";

function formatReadableDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatShortReadableDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function getInitial(name: string): string {
  const trimmed = (name || "").trim();
  return trimmed ? trimmed[0].toUpperCase() : "?";
}

type FilterMode = "all" | "unmarked" | AttendanceStatus;

export default function SupervisorAttendanceView({
  profile,
  projects,
  workers,
  equipment,
  attendance,
  equipmentAttendance,
  submissions,
  loading = false,
  onRefresh,
  onLogout,
  toast,
}: {
  profile: HrProfile;
  projects: HrProject[];
  workers: HrWorker[];
  equipment: HrEquipment[];
  attendance: HrAttendance[];
  equipmentAttendance: HrEquipmentAttendance[];
  submissions: HrSubmission[];
  loading?: boolean;
  onRefresh: () => void;
  onLogout: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const today = todayStr();
  const isFri = isFridayDate(today);
  const readableDate = useMemo(() => formatReadableDate(today), [today]);
  const shortReadableDate = useMemo(() => formatShortReadableDate(today), [today]);

  const [mode, setMode] = useState<"worker" | "equipment">("worker");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<FilterMode>("all");
  const [submitting, setSubmitting] = useState(false);
  const [submitBlockPopup, setSubmitBlockPopup] = useState<{
    missingWorkers: number;
    missingEquipment: number;
  } | null>(null);
  const [receipt, setReceipt] = useState<{
    time: string;
    stats: { present: number; absent: number; friday: number; holiday: number; total: number };
  } | null>(null);

  // Optimistic status maps for 0ms tap responsiveness on mobile networks
  const [workerOverrides, setWorkerOverrides] = useState<Record<string, AttendanceStatus | null>>({});
  const [eqOverrides, setEqOverrides] = useState<Record<string, AttendanceStatus | null>>({});
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function scheduleRefresh() {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(() => {
      onRefresh();
    }, 260);
  }

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, []);

  const project = projects.find((p) => p.id === profile.project_id);
  const activeWorkers = useMemo(() => workers.filter(isWorkerActive), [workers]);
  const activeEquipment = useMemo(() => equipment.filter((e) => e.status === "active"), [equipment]);

  const isLocked = useMemo(
    () => submissions.some((s) => s.supervisor_name === profile.name && s.project_id === profile.project_id && s.date === today),
    [submissions, profile.name, profile.project_id, today],
  );

  const serverWorkerMap = useMemo(() => {
    const m = new Map<string, AttendanceStatus>();
    for (const a of attendance) if (a.date === today) m.set(a.worker_id, a.status);
    return m;
  }, [attendance, today]);

  const serverEqMap = useMemo(() => {
    const m = new Map<string, AttendanceStatus>();
    for (const a of equipmentAttendance) if (a.date === today) m.set(a.equipment_id, a.status);
    return m;
  }, [equipmentAttendance, today]);

  // Prune optimistic entries once server state catches up
  useEffect(() => {
    setWorkerOverrides((prev) => {
      let changed = false;
      const next: Record<string, AttendanceStatus | null> = {};
      for (const [id, val] of Object.entries(prev)) {
        const srv = serverWorkerMap.get(id) ?? null;
        if (srv === val) changed = true;
        else next[id] = val;
      }
      return changed ? next : prev;
    });
  }, [serverWorkerMap]);

  useEffect(() => {
    setEqOverrides((prev) => {
      let changed = false;
      const next: Record<string, AttendanceStatus | null> = {};
      for (const [id, val] of Object.entries(prev)) {
        const srv = serverEqMap.get(id) ?? null;
        if (srv === val) changed = true;
        else next[id] = val;
      }
      return changed ? next : prev;
    });
  }, [serverEqMap]);

  const workerMap = useMemo(() => {
    const m = new Map(serverWorkerMap);
    for (const [id, val] of Object.entries(workerOverrides)) {
      if (val === null) m.delete(id);
      else m.set(id, val);
    }
    return m;
  }, [serverWorkerMap, workerOverrides]);

  const eqMap = useMemo(() => {
    const m = new Map(serverEqMap);
    for (const [id, val] of Object.entries(eqOverrides)) {
      if (val === null) m.delete(id);
      else m.set(id, val);
    }
    return m;
  }, [serverEqMap, eqOverrides]);

  const allowedStatuses: AttendanceStatus[] = isFri
    ? ["present", "friday_holiday"]
    : ["present", "absent", "friday_holiday", "national_holiday"];

  const workerStats = useMemo(() => {
    let present = 0, absent = 0, friday = 0, holiday = 0, unmarked = 0;
    for (const w of activeWorkers) {
      const st = workerMap.get(w.id);
      if (st === "present") present++;
      else if (st === "absent") absent++;
      else if (st === "friday_holiday") friday++;
      else if (st === "national_holiday") holiday++;
      else unmarked++;
    }
    return { present, absent, friday, holiday, unmarked, total: activeWorkers.length };
  }, [activeWorkers, workerMap]);

  const eqStats = useMemo(() => {
    let present = 0, absent = 0, friday = 0, holiday = 0, unmarked = 0;
    for (const eq of activeEquipment) {
      const st = eqMap.get(eq.id);
      if (st === "present") present++;
      else if (st === "absent") absent++;
      else if (st === "friday_holiday") friday++;
      else if (st === "national_holiday") holiday++;
      else unmarked++;
    }
    return { present, absent, friday, holiday, unmarked, total: activeEquipment.length };
  }, [activeEquipment, eqMap]);

  const currentStats = mode === "worker" ? workerStats : eqStats;

  const filteredWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeWorkers.filter((w) => {
      const st = workerMap.get(w.id);
      if (statusFilter === "unmarked" && st) return false;
      if (statusFilter !== "all" && statusFilter !== "unmarked" && st !== statusFilter) return false;
      if (q) {
        return (
          w.name.toLowerCase().includes(q) ||
          w.worker_id.toLowerCase().includes(q) ||
          (w.position || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeWorkers, workerMap, statusFilter, search]);

  const filteredEquipment = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeEquipment.filter((eq) => {
      const st = eqMap.get(eq.id);
      if (statusFilter === "unmarked" && st) return false;
      if (statusFilter !== "all" && statusFilter !== "unmarked" && st !== statusFilter) return false;
      if (q) {
        return (
          eq.name.toLowerCase().includes(q) ||
          (eq.plate_no || "").toLowerCase().includes(q) ||
          (eq.driver_name || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeEquipment, eqMap, statusFilter, search]);

  function toggleFilter(target: FilterMode) {
    setStatusFilter((prev) => (prev === target ? "all" : target));
  }

  async function toggleItem(type: "worker" | "equipment", targetId: string, status: AttendanceStatus) {
    if (isLocked) return;
    const map = type === "worker" ? workerMap : eqMap;
    const setOverrides = type === "worker" ? setWorkerOverrides : setEqOverrides;
    const prevVal = map.get(targetId) ?? null;
    const isSame = prevVal === status;
    const nextVal = isSame ? null : status;

    setOverrides((prev) => ({ ...prev, [targetId]: nextVal }));

    try {
      const res = isSame
        ? await fetch(
            `/api/hr/attendance?type=${type}&target_id=${encodeURIComponent(targetId)}&project_id=${encodeURIComponent(profile.project_id)}&date=${encodeURIComponent(today)}`,
            { method: "DELETE" },
          )
        : await fetch("/api/hr/attendance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type,
              target_id: targetId,
              project_id: profile.project_id,
              date: today,
              status,
            }),
          });
      if (!res.ok) throw new Error("Request failed");
      scheduleRefresh();
    } catch {
      setOverrides((prev) => ({ ...prev, [targetId]: prevVal }));
      toast("Failed to update status | تعذر تحديث الحالة", true);
    }
  }

  async function bulkMark(status: AttendanceStatus) {
    if (isLocked) return;
    const list = mode === "worker" ? activeWorkers : activeEquipment;
    const map = mode === "worker" ? workerMap : eqMap;
    const setOverrides = mode === "worker" ? setWorkerOverrides : setEqOverrides;

    if (list.length === 0) return;
    const unmarked = list.filter((item) => !map.get(item.id));
    // Mark unmarked items first; if all items are already marked, update all to the chosen status
    const targets = unmarked.length > 0 ? unmarked : list.filter((item) => map.get(item.id) !== status);
    if (targets.length === 0) return;

    const snapshot: Record<string, AttendanceStatus | null> = {};
    const patch: Record<string, AttendanceStatus | null> = {};
    for (const t of targets) {
      snapshot[t.id] = map.get(t.id) ?? null;
      patch[t.id] = status;
    }
    setOverrides((prev) => ({ ...prev, ...patch }));

    try {
      const res = await fetch("/api/hr/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: mode,
          records: targets.map((t) => ({
            target_id: t.id,
            project_id: profile.project_id,
            date: today,
            status,
          })),
        }),
      });
      if (!res.ok) throw new Error("Bulk update failed");
      scheduleRefresh();
    } catch {
      setOverrides((prev) => ({ ...prev, ...snapshot }));
      toast("Failed to apply bulk status | تعذر تطبيق الحالة الجماعية", true);
    }
  }

  async function unmarkAll() {
    if (isLocked) return;
    const list = mode === "worker" ? activeWorkers : activeEquipment;
    const map = mode === "worker" ? workerMap : eqMap;
    const setOverrides = mode === "worker" ? setWorkerOverrides : setEqOverrides;

    const marked = list.filter((item) => Boolean(map.get(item.id)));
    if (marked.length === 0) return;

    const snapshot: Record<string, AttendanceStatus | null> = {};
    const patch: Record<string, AttendanceStatus | null> = {};
    for (const item of marked) {
      snapshot[item.id] = map.get(item.id) ?? null;
      patch[item.id] = null;
    }
    setOverrides((prev) => ({ ...prev, ...patch }));

    try {
      const res = await fetch(
        `/api/hr/attendance?type=${mode}&mode=unmark_day&project_id=${encodeURIComponent(profile.project_id)}&date=${encodeURIComponent(today)}`,
        { method: "DELETE" },
      );
      if (!res.ok) throw new Error("Unmark failed");
      if (statusFilter !== "all") setStatusFilter("all");
      scheduleRefresh();
    } catch {
      setOverrides((prev) => ({ ...prev, ...snapshot }));
      toast("Failed to unmark all | تعذر إلغاء الكل", true);
    }
  }

  async function handleSubmit() {
    if (isLocked) return;
    if (activeEquipment.length > 0 && (workerStats.unmarked > 0 || eqStats.unmarked > 0)) {
      setSubmitBlockPopup({
        missingWorkers: workerStats.unmarked,
        missingEquipment: eqStats.unmarked,
      });
      return;
    }
    if (workerStats.unmarked > 0) {
      setMode("worker");
      setStatusFilter("unmarked");
      toast(`Please mark all workers first (${workerStats.unmarked} unmarked) | يرجى تحضير جميع العمال أولاً`, true);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/hr/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supervisor_name: profile.name,
          project_id: profile.project_id,
          date: today,
          stats: workerStats,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Submit failed");
      }
      setReceipt({ time: new Date().toLocaleTimeString(), stats: workerStats });
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error && err.message !== "Submit failed"
        ? err.message
        : "Failed to submit attendance | فشل إرسال الحضور";
      toast(msg, true);
    } finally {
      setSubmitting(false);
    }
  }

  if (receipt) {
    return (
      <div className="hr-sup-page" dir="ltr">
        <header className="hr-sup-topbar">
          <div className="hr-sup-topbar-inner">
            <div className="hr-sup-title-group">
              <h1 className="hr-sup-title">Mark Attendance | تسجيل الحضور</h1>
              <div className="hr-sup-subtitle">
                <span>{profile.name} · {readableDate}</span>
              </div>
            </div>
            <button type="button" className="hr-sup-logout" onClick={onLogout}>
              <LogOut size={15} />
              <span>Logout</span>
              <span className="ar-logout">| خروج</span>
            </button>
          </div>
        </header>

        <div className="hr-sup-container" style={{ paddingTop: 24 }}>
          <div
            style={{
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: 22,
              padding: "28px 20px",
              textAlign: "center",
              boxShadow: "0 8px 24px rgba(15, 23, 42, 0.05)",
            }}
          >
            <CheckCircle2 size={52} style={{ color: "#16a34a", margin: "0 auto 12px" }} />
            <h2 style={{ fontSize: 20, fontWeight: 800, color: "#0f172a", marginBottom: 8 }}>
              Attendance Submitted | تم إرسال الحضور بنجاح
            </h2>
            <p style={{ fontSize: 13, color: "#64748b", lineHeight: 1.7, marginBottom: 18 }}>
              <strong>Supervisor / المشرف:</strong> {profile.name}
              <br />
              <strong>Project / المشروع:</strong> {project?.name || "—"}
              <br />
              <strong>Date / التاريخ:</strong> {today} · {receipt.time}
            </p>

            <div className="hr-sup-stats" style={{ marginBottom: 20 }}>
              <div className="hr-sup-stat is-present" style={{ cursor: "default" }}>
                <span className="hr-sup-stat-num">{receipt.stats.present}</span>
                <span className="hr-sup-stat-en">Present</span>
                <span className="hr-sup-stat-ar">حاضر</span>
              </div>
              <div className="hr-sup-stat is-absent" style={{ cursor: "default" }}>
                <span className="hr-sup-stat-num">{receipt.stats.absent}</span>
                <span className="hr-sup-stat-en">Absent</span>
                <span className="hr-sup-stat-ar">غائب</span>
              </div>
              <div className="hr-sup-stat is-friday" style={{ cursor: "default" }}>
                <span className="hr-sup-stat-num">{receipt.stats.friday}</span>
                <span className="hr-sup-stat-en">Friday</span>
                <span className="hr-sup-stat-ar">جمعة</span>
              </div>
              <div className="hr-sup-stat is-holiday" style={{ cursor: "default" }}>
                <span className="hr-sup-stat-num">{receipt.stats.holiday}</span>
                <span className="hr-sup-stat-en">Vacation</span>
                <span className="hr-sup-stat-ar">عطلة</span>
              </div>
            </div>

            <button
              type="button"
              className="hr-sup-submit-btn"
              style={{ width: "100%", maxWidth: 320 }}
              onClick={() => setReceipt(null)}
            >
              Back to Attendance | العودة إلى الحضور
            </button>
          </div>
        </div>
      </div>
    );
  }

  const totalRequiredCount = workerStats.total + eqStats.total;
  const totalUnmarkedCount = workerStats.unmarked + eqStats.unmarked;
  const totalMarkedCount = totalRequiredCount - totalUnmarkedCount;
  const progressPct = totalRequiredCount > 0 ? Math.round((totalMarkedCount / totalRequiredCount) * 100) : 0;
  const hasAnyMarkedInMode = currentStats.total - currentStats.unmarked > 0;

  return (
    <div className="hr-sup-page lg-sup-shell" dir="ltr">
      <header className="hr-sup-topbar lg-sup-topbar">
        <div className="hr-sup-topbar-inner lg-sup-topbar-inner hr-sup-topbar-grid">
          <a href="/" className="lg-brand-mark hr-sup-brand-mark" aria-label="Operations Hub">
            A
          </a>
          <div className="hr-sup-title-row">
            <h1 className="hr-sup-title">Mark Attendance | تسجيل الحضور</h1>
            <span className="lg-live-tag lg-hide-xs">LIVE · 2.0</span>
          </div>
          <div className="hr-sup-subtitle">
            <span className="hr-sup-meta-text">
              {profile.name} ·{" "}
              <span className="hr-sup-date-full">{readableDate}</span>
              <span className="hr-sup-date-short">{shortReadableDate}</span>
            </span>
            {(project?.name || isFri) && (
              <span className="hr-sup-badges">
                {project?.name && <span className="hr-sup-project-badge">{project.name}</span>}
                {isFri && <span className="hr-sup-fri-badge">Friday · يوم الجمعة</span>}
              </span>
            )}
          </div>
          <button type="button" className="hr-sup-logout" onClick={onLogout} title="Logout | خروج">
            <LogOut size={15} />
            <span>Logout</span>
            <span className="ar-logout">| خروج</span>
          </button>
        </div>
      </header>

      <main className="hr-sup-container">
        {isLocked && (
          <div
            style={{
              background: "#fef9c3",
              border: "1px solid #fde047",
              color: "#854d0e",
              borderRadius: 16,
              padding: "10px 14px",
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: 12.5,
            }}
          >
            <Lock size={18} style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 800 }}>
                Today&apos;s attendance is submitted &amp; locked | تم إغلاق تحضير اليوم
              </div>
              <div style={{ opacity: 0.9, fontSize: 11.5 }}>
                Contact administrator to unlock · للتعديل يرجى التواصل مع الإدارة
              </div>
            </div>
          </div>
        )}

        {activeEquipment.length > 0 && (
          <div className="hr-sup-mode-switch" role="tablist" aria-label="Attendance Category">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "worker"}
              onClick={() => {
                setMode("worker");
                setStatusFilter("all");
              }}
            >
              Workers | العمال ({activeWorkers.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "equipment"}
              onClick={() => {
                setMode("equipment");
                setStatusFilter("all");
              }}
            >
              Equipment | المعدات ({activeEquipment.length})
            </button>
          </div>
        )}

        {/* 4-column compact summary row matching Old Dashboard */}
        <section className="hr-sup-stats" aria-label="Attendance Summary">
          <button
            type="button"
            className={`hr-sup-stat is-present${statusFilter === "present" ? " is-selected" : ""}`}
            onClick={() => toggleFilter("present")}
          >
            <span className="hr-sup-stat-num">{currentStats.present}</span>
            <span className="hr-sup-stat-en">Present</span>
            <span className="hr-sup-stat-ar">حاضر</span>
          </button>

          <button
            type="button"
            className={`hr-sup-stat is-absent${statusFilter === "absent" ? " is-selected" : ""}`}
            onClick={() => toggleFilter("absent")}
          >
            <span className="hr-sup-stat-num">{currentStats.absent}</span>
            <span className="hr-sup-stat-en">Absent</span>
            <span className="hr-sup-stat-ar">غائب</span>
          </button>

          <button
            type="button"
            className={`hr-sup-stat is-unmarked${statusFilter === "unmarked" ? " is-selected" : ""}`}
            onClick={() => toggleFilter("unmarked")}
          >
            <span className="hr-sup-stat-num">{currentStats.unmarked}</span>
            <span className="hr-sup-stat-en">Unmarked</span>
            <span className="hr-sup-stat-ar">غير مسجل</span>
          </button>

          <button
            type="button"
            className="hr-sup-stat is-total"
            onClick={() => setStatusFilter("all")}
          >
            <span className="hr-sup-stat-num">{currentStats.total}</span>
            <span className="hr-sup-stat-en">Total</span>
            <span className="hr-sup-stat-ar">الإجمالي</span>
          </button>
        </section>

        {(currentStats.friday > 0 ||
          currentStats.holiday > 0 ||
          statusFilter !== "all") && (
          <div className="hr-sup-extra-pills">
            {(currentStats.friday > 0 || statusFilter === "friday_holiday") && (
              <button
                type="button"
                className={`hr-sup-mini-pill friday${statusFilter === "friday_holiday" ? " is-selected" : ""}`}
                onClick={() => toggleFilter("friday_holiday")}
              >
                <span>F · Friday | جمعة:</span>
                <strong>{currentStats.friday}</strong>
              </button>
            )}
            {(currentStats.holiday > 0 || statusFilter === "national_holiday") && (
              <button
                type="button"
                className={`hr-sup-mini-pill holiday${statusFilter === "national_holiday" ? " is-selected" : ""}`}
                onClick={() => toggleFilter("national_holiday")}
              >
                <span>V · Vacation | عطلة:</span>
                <strong>{currentStats.holiday}</strong>
              </button>
            )}
            {statusFilter !== "all" && (
              <button
                type="button"
                className="hr-sup-mini-pill active-filter"
                onClick={() => setStatusFilter("all")}
              >
                <span>
                  Filter:{" "}
                  {statusFilter === "unmarked"
                    ? "Unmarked"
                    : STATUS_META[statusFilter].label}
                </span>
                <X size={13} />
              </button>
            )}
          </div>
        )}

        {/* Vibrant Bulk Buttons + Unmark All bar matching Old Dashboard */}
        {!isLocked && (
          <section className="hr-sup-bulk-section" aria-label="Bulk Mark Actions">
            <div className={`hr-sup-bulk-grid${isFri ? " cols-2" : ""}`}>
              <button
                type="button"
                className="hr-bulk-pill hr-bulk-present"
                disabled={currentStats.total === 0}
                onClick={() => bulkMark("present")}
              >
                <span className="ar">الكل حاضر</span>
                <span className="en">All Present</span>
              </button>

              {!isFri && (
                <button
                  type="button"
                  className="hr-bulk-pill hr-bulk-absent"
                  disabled={currentStats.total === 0}
                  onClick={() => bulkMark("absent")}
                >
                  <span className="ar">الكل غائب</span>
                  <span className="en">All Absent</span>
                </button>
              )}

              <button
                type="button"
                className="hr-bulk-pill hr-bulk-friday"
                disabled={currentStats.total === 0}
                onClick={() => bulkMark("friday_holiday")}
              >
                <span className="ar">الكل جمعة</span>
                <span className="en">All Friday</span>
              </button>

              {!isFri && (
                <button
                  type="button"
                  className="hr-bulk-pill hr-bulk-holiday"
                  disabled={currentStats.total === 0}
                  onClick={() => bulkMark("national_holiday")}
                >
                  <span className="ar">الكل عطلة</span>
                  <span className="en">All Vacation</span>
                </button>
              )}
            </div>

            <button
              type="button"
              className="hr-unmark-bar"
              disabled={!hasAnyMarkedInMode}
              onClick={unmarkAll}
            >
              <RotateCcw size={13} />
              <span>Unmark All | إلغاء الكل</span>
            </button>
          </section>
        )}

        {/* Pill Search Bar */}
        <div className="hr-att-search-pill">
          <Search size={17} />
          <input
            type="search"
            placeholder="Search by name or ID | ابحث بالاسم أو الرقم"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="hr-att-search-clear"
              onClick={() => setSearch("")}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Compact Worker / Equipment Cards */}
        {mode === "worker" ? (
          <div className="hr-att-cards-grid">
            {filteredWorkers.map((w) => {
              const st = workerMap.get(w.id);
              return (
                <div
                  key={w.id}
                  className={`hr-worker-card${st ? ` marked-${st}` : ""}`}
                >
                  <div className="hr-worker-left">
                    <div className="hr-worker-avatar" aria-hidden="true">
                      {getInitial(w.name)}
                    </div>
                    <div className="hr-worker-meta">
                      <div className="hr-worker-name">{w.name}</div>
                      <div className="hr-worker-sub">
                        {w.worker_id}
                        {w.position ? ` · ${w.position}` : ""}
                      </div>
                    </div>
                  </div>

                  <div className="hr-pafv-grid">
                    {allowedStatuses.map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={isLocked}
                        className={`hr-pafv-btn st-${s}${st === s ? " is-active" : ""}`}
                        onClick={() => toggleItem("worker", w.id, s)}
                        title={`${STATUS_META[s].label} (${STATUS_META[s].ar})`}
                        aria-label={`${STATUS_META[s].label} ${w.name}`}
                        aria-pressed={st === s}
                      >
                        {STATUS_META[s].letter}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {filteredWorkers.length === 0 && (
              <div
                style={{
                  gridColumn: "1 / -1",
                  background: "#ffffff",
                  border: "1px solid #e6ecf5",
                  borderRadius: 18,
                  padding: "24px 16px",
                  textAlign: "center",
                  color: "#64748b",
                  fontSize: 13.5,
                }}
              >
                {loading
                  ? "Loading workers... · جاري تحميل العمال..."
                  : "No worker found · لم يتم العثور على عامل"}
              </div>
            )}
          </div>
        ) : (
          <div className="hr-att-cards-grid">
            {filteredEquipment.map((eq) => {
              const st = eqMap.get(eq.id);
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
                        {eq.plate_no || "No Plate"}
                        {eq.driver_name ? ` · ${eq.driver_name}` : ""}
                      </div>
                    </div>
                  </div>

                  <div className="hr-pafv-grid">
                    {allowedStatuses.map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={isLocked}
                        className={`hr-pafv-btn st-${s}${st === s ? " is-active" : ""}`}
                        onClick={() => toggleItem("equipment", eq.id, s)}
                        title={`${STATUS_META[s].label} (${STATUS_META[s].ar})`}
                        aria-label={`${STATUS_META[s].label} ${eq.name}`}
                        aria-pressed={st === s}
                      >
                        {STATUS_META[s].letter}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {filteredEquipment.length === 0 && (
              <div
                style={{
                  gridColumn: "1 / -1",
                  background: "#ffffff",
                  border: "1px solid #e6ecf5",
                  borderRadius: 18,
                  padding: "24px 16px",
                  textAlign: "center",
                  color: "#64748b",
                  fontSize: 13.5,
                }}
              >
                No equipment found · لم يتم العثور على معدات
              </div>
            )}
          </div>
        )}
      </main>

      {!isLocked && (
        <div className="hr-sup-submit-dock">
          <div className="hr-sup-submit-inner">
            <div className="hr-sup-progress-info">
              <span className="hr-sup-progress-text">
                {totalMarkedCount} / {totalRequiredCount} marked
              </span>
              <div className="hr-sup-progress-track">
                <div
                  className="hr-sup-progress-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              className={`hr-sup-submit-btn${totalUnmarkedCount > 0 ? " is-pending" : ""}`}
              disabled={submitting || totalRequiredCount === 0}
              onClick={handleSubmit}
            >
              <Send size={16} />
              <span>
                {submitting
                  ? "Submitting... | جاري الإرسال..."
                  : totalUnmarkedCount > 0
                    ? `Mark ${totalUnmarkedCount} Remaining | إرسال الحضور`
                    : "Submit Attendance | إرسال الحضور"}
              </span>
            </button>
          </div>
        </div>
      )}

      {submitBlockPopup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-block-title"
          onClick={() => setSubmitBlockPopup(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(15, 23, 42, 0.58)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 440,
              background: "#ffffff",
              borderRadius: 20,
              border: "1px solid #fecaca",
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)",
              padding: "22px 20px 18px",
              textAlign: "center",
            }}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: "50%",
                background: "#fef2f2",
                color: "#dc2626",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 12px",
              }}
            >
              <AlertTriangle size={28} />
            </div>

            <h2
              id="submit-block-title"
              style={{ fontSize: 17, fontWeight: 800, color: "#991b1b", marginBottom: 8 }}
            >
              Cannot Submit Attendance
              <span style={{ display: "block", fontSize: 16, marginTop: 2 }} dir="rtl">
                لا يمكن إرسال الحضور
              </span>
            </h2>

            <p style={{ fontSize: 13.5, color: "#334155", lineHeight: 1.55, marginBottom: 10 }}>
              Equipment is assigned to you. You cannot submit attendance for only manpower or only equipment — please mark attendance for{" "}
              <strong>both Manpower and Equipment</strong> before submitting.
            </p>

            <p
              dir="rtl"
              style={{ fontSize: 13.5, color: "#334155", lineHeight: 1.65, marginBottom: 14 }}
            >
              تم تعيين معدات لك. لا يمكنك إرسال الحضور للعمال فقط أو للمعدات فقط — يرجى تسجيل حضور{" "}
              <strong>العمال والمعدات معاً</strong> قبل الإرسال.
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                marginBottom: 16,
              }}
            >
              <div
                style={{
                  background: submitBlockPopup.missingWorkers > 0 ? "#fef2f2" : "#f0fdf4",
                  border: `1px solid ${submitBlockPopup.missingWorkers > 0 ? "#fecaca" : "#bbf7d0"}`,
                  borderRadius: 12,
                  padding: "8px 10px",
                }}
              >
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "#475569" }}>
                  Manpower | العمال
                </div>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 800,
                    color: submitBlockPopup.missingWorkers > 0 ? "#dc2626" : "#15803d",
                    marginTop: 2,
                  }}
                >
                  {submitBlockPopup.missingWorkers > 0
                    ? `${submitBlockPopup.missingWorkers} unmarked · غير مسجل`
                    : "Complete · مكتمل"}
                </div>
              </div>

              <div
                style={{
                  background: submitBlockPopup.missingEquipment > 0 ? "#fef2f2" : "#f0fdf4",
                  border: `1px solid ${submitBlockPopup.missingEquipment > 0 ? "#fecaca" : "#bbf7d0"}`,
                  borderRadius: 12,
                  padding: "8px 10px",
                }}
              >
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "#475569" }}>
                  Equipment | المعدات
                </div>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 800,
                    color: submitBlockPopup.missingEquipment > 0 ? "#dc2626" : "#15803d",
                    marginTop: 2,
                  }}
                >
                  {submitBlockPopup.missingEquipment > 0
                    ? `${submitBlockPopup.missingEquipment} unmarked · غير مسجل`
                    : "Complete · مكتمل"}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
              {submitBlockPopup.missingEquipment > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("equipment");
                    setStatusFilter("unmarked");
                    setSubmitBlockPopup(null);
                  }}
                  style={{
                    flex: 1,
                    minWidth: 160,
                    padding: "10px 14px",
                    borderRadius: 12,
                    border: "none",
                    background: "#dc2626",
                    color: "#ffffff",
                    fontWeight: 700,
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  Mark Equipment | تحضير المعدات
                </button>
              )}
              {submitBlockPopup.missingWorkers > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("worker");
                    setStatusFilter("unmarked");
                    setSubmitBlockPopup(null);
                  }}
                  style={{
                    flex: 1,
                    minWidth: 160,
                    padding: "10px 14px",
                    borderRadius: 12,
                    border: "none",
                    background: "#0f172a",
                    color: "#ffffff",
                    fontWeight: 700,
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  Mark Manpower | تحضير العمال
                </button>
              )}
              <button
                type="button"
                onClick={() => setSubmitBlockPopup(null)}
                style={{
                  width: "100%",
                  padding: "9px 14px",
                  borderRadius: 12,
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  color: "#334155",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                OK | حسناً
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
