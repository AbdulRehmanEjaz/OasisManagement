"use client";
import { useMemo, useState } from "react";
import { CheckCircle2, Lock, LogOut, Send } from "lucide-react";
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

export default function SupervisorAttendanceView({
  profile,
  projects,
  workers,
  equipment,
  attendance,
  equipmentAttendance,
  submissions,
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
  onRefresh: () => void;
  onLogout: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const today = todayStr();
  const isFri = isFridayDate(today);
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{ time: string; stats: { present: number; absent: number; friday: number; holiday: number; total: number } } | null>(null);

  const project = projects.find((p) => p.id === profile.project_id);
  const activeWorkers = useMemo(() => workers.filter(isWorkerActive), [workers]);
  const activeEquipment = useMemo(() => equipment.filter((e) => e.status === "active"), [equipment]);

  const isLocked = useMemo(
    () => submissions.some((s) => s.supervisor_name === profile.name && s.project_id === profile.project_id && s.date === today),
    [submissions, profile.name, profile.project_id, today],
  );

  const workerMap = useMemo(() => {
    const m = new Map<string, AttendanceStatus>();
    for (const a of attendance) if (a.date === today) m.set(a.worker_id, a.status);
    return m;
  }, [attendance, today]);

  const eqMap = useMemo(() => {
    const m = new Map<string, AttendanceStatus>();
    for (const a of equipmentAttendance) if (a.date === today) m.set(a.equipment_id, a.status);
    return m;
  }, [equipmentAttendance, today]);

  const allowedStatuses: AttendanceStatus[] = isFri
    ? ["present", "friday_holiday"]
    : ["present", "absent", "friday_holiday", "national_holiday"];

  const filteredWorkers = useMemo(() => {
    if (!search.trim()) return activeWorkers;
    const q = search.toLowerCase();
    return activeWorkers.filter((w) => w.name.toLowerCase().includes(q) || w.worker_id.toLowerCase().includes(q));
  }, [activeWorkers, search]);

  const stats = useMemo(() => {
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

  async function mark(type: "worker" | "equipment", targetId: string, status: AttendanceStatus) {
    if (isLocked) return;
    await fetch("/api/hr/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, target_id: targetId, project_id: profile.project_id, date: today, status }),
    });
    onRefresh();
  }

  async function bulkMark(status: AttendanceStatus) {
    if (isLocked) return;
    const unmarked = activeWorkers.filter((w) => !workerMap.get(w.id));
    if (unmarked.length === 0) return;
    await fetch("/api/hr/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "worker",
        records: unmarked.map((w) => ({ target_id: w.id, project_id: profile.project_id, date: today, status })),
      }),
    });
    onRefresh();
  }

  async function handleSubmit() {
    if (isLocked) return;
    if (stats.unmarked > 0) {
      toast(`Please mark all workers first (${stats.unmarked} unmarked) | يرجى تحضير جميع العمال أولاً`, true);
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
          stats,
        }),
      });
      if (!res.ok) throw new Error("Submit failed");
      setReceipt({ time: new Date().toLocaleTimeString(), stats });
      onRefresh();
    } catch {
      toast("Failed to submit attendance", true);
    } finally {
      setSubmitting(false);
    }
  }

  if (receipt) {
    return (
      <div className="kpi-supervisor" dir="rtl">
        <div className="kpi-submitted">
          <CheckCircle2 size={54} />
          <h2>تم إرسال الحضور بنجاح · Attendance Submitted</h2>
          <p>
            <strong>المشرف / Supervisor:</strong> {profile.name}<br />
            <strong>المشروع / Project:</strong> {project?.name || "—"}<br />
            <strong>التاريخ / Date:</strong> {today} · {receipt.time}
          </p>
          <div className="hr-grid-4" style={{ margin: "18px 0" }}>
            <div className="hr-card hr-st-present"><strong>{receipt.stats.present}</strong><div>حاضر / Present</div></div>
            <div className="hr-card hr-st-absent"><strong>{receipt.stats.absent}</strong><div>غائب / Absent</div></div>
            <div className="hr-card hr-st-friday"><strong>{receipt.stats.friday}</strong><div>جمعة / Friday</div></div>
            <div className="hr-card hr-st-holiday"><strong>{receipt.stats.holiday}</strong><div>عطلة / Vacation</div></div>
          </div>
          <button type="button" onClick={() => setReceipt(null)}>العودة إلى الحضور · Back to Attendance</button>
        </div>
      </div>
    );
  }

  return (
    <div className="kpi-supervisor" dir="rtl">
      <header className="kpi-supervisor-header" style={{ marginBottom: 16 }}>
        <div>
          <h1>{project?.name || "المشروع"} — تحضير اليوم</h1>
          <p>{profile.name} · {today} {isFri ? "· يوم الجمعة (Friday)" : ""}</p>
        </div>
        <button type="button" className="kpi-supervisor-logout" onClick={onLogout} title="Logout">
          <LogOut size={18} />
        </button>
      </header>

      {isLocked && (
        <div className="hr-card hr-st-friday" style={{ marginBottom: 14, display: "flex", alignItems: "center", gap: 10 }}>
          <Lock size={20} />
          <div>
            <strong>تم إغلاق تحضير اليوم · Today&apos;s attendance is submitted and locked</strong>
            <div style={{ fontSize: 12 }}>للتعديل يرجى التواصل مع الإدارة · Contact administrator to unlock.</div>
          </div>
        </div>
      )}

      <div className="hr-grid-5" style={{ marginBottom: 14 }}>
        <div className="hr-card hr-st-present" style={{ padding: 10, textAlign: "center" }}><strong>{stats.present}</strong><div style={{ fontSize: 11 }}>حاضر / Present</div></div>
        <div className="hr-card hr-st-absent" style={{ padding: 10, textAlign: "center" }}><strong>{stats.absent}</strong><div style={{ fontSize: 11 }}>غائب / Absent</div></div>
        <div className="hr-card hr-st-friday" style={{ padding: 10, textAlign: "center" }}><strong>{stats.friday}</strong><div style={{ fontSize: 11 }}>جمعة / Friday</div></div>
        <div className="hr-card hr-st-holiday" style={{ padding: 10, textAlign: "center" }}><strong>{stats.holiday}</strong><div style={{ fontSize: 11 }}>عطلة / Vacation</div></div>
        <div className="hr-card hr-st-unmarked" style={{ padding: 10, textAlign: "center" }}><strong>{stats.unmarked}</strong><div style={{ fontSize: 11 }}>غير محضر / Unmarked</div></div>
      </div>

      <div className="hr-card" style={{ marginBottom: 14, display: "flex", flexDirection: "column", gap: 10 }}>
        <input
          placeholder="ابحث بالاسم أو الرقم · Search by name or ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {!isLocked && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="hr-btn hr-btn-sm hr-st-present" onClick={() => bulkMark("present")}>الكل حاضر / All Present</button>
            {!isFri && <button type="button" className="hr-btn hr-btn-sm hr-st-absent" onClick={() => bulkMark("absent")}>الكل غائب / All Absent</button>}
            <button type="button" className="hr-btn hr-btn-sm hr-st-friday" onClick={() => bulkMark("friday_holiday")}>الكل جمعة / All Friday</button>
            {!isFri && <button type="button" className="hr-btn hr-btn-sm hr-st-holiday" onClick={() => bulkMark("national_holiday")}>الكل عطلة / All Vacation</button>}
          </div>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 18 }}>
        {filteredWorkers.map((w) => {
          const st = workerMap.get(w.id);
          return (
            <div key={w.id} className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "12px 14px" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{w.name}</div>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>{w.worker_id} · {w.position}</div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                {allowedStatuses.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={isLocked}
                    className={`hr-att-btn${st === s ? ` active-${s}` : ""}`}
                    onClick={() => mark("worker", w.id, s)}
                  >
                    {STATUS_META[s].ar} / {STATUS_META[s].letter}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        {filteredWorkers.length === 0 && (
          <div className="hr-card" style={{ textAlign: "center", color: "var(--muted)" }}>
            لم يتم العثور على عامل · No worker found
          </div>
        )}
      </div>

      {activeEquipment.length > 0 && (
        <div style={{ marginBottom: 18 }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>المعدات · Equipment ({activeEquipment.length})</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {activeEquipment.map((eq) => {
              const st = eqMap.get(eq.id);
              return (
                <div key={eq.id} className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "12px 14px" }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{eq.name}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{eq.plate_no} · {eq.driver_name}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {allowedStatuses.map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={isLocked}
                        className={`hr-att-btn${st === s ? ` active-${s}` : ""}`}
                        onClick={() => mark("equipment", eq.id, s)}
                      >
                        {STATUS_META[s].ar} / {STATUS_META[s].letter}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!isLocked && (
        <button
          type="button"
          className="hr-btn"
          style={{ width: "100%", minHeight: 52, fontSize: 16 }}
          disabled={submitting || stats.unmarked > 0}
          onClick={handleSubmit}
        >
          <Send size={18} />
          {submitting ? "جاري الإرسال..." : "إرسال الحضور · Submit Attendance"}
        </button>
      )}
    </div>
  );
}
