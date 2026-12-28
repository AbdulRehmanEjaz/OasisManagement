"use client";
import { useEffect, useState } from "react";
import { X, Calendar } from "lucide-react";
import {
  AttendanceStatus,
  HrAttendance,
  HrProject,
  HrWorker,
  STATUS_META,
  daysInMonth,
  displaySupervisor,
  todayStr,
} from "@/lib/hr/types";

export default function WorkerAttendanceModal({
  worker,
  projects,
  onClose,
}: {
  worker: HrWorker;
  projects: HrProject[];
  onClose: () => void;
}) {
  const today = todayStr();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [records, setRecords] = useState<HrAttendance[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/hr/attendance?type=worker&worker_id=${encodeURIComponent(worker.id)}&month=${encodeURIComponent(month)}`)
      .then((r) => r.json())
      .then((d: { records?: HrAttendance[] }) => {
        if (active) setRecords(d.records || []);
      })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [worker.id, month]);

  const byDay = new Map<number, AttendanceStatus>();
  let present = 0, absent = 0, friday = 0, holiday = 0;
  for (const r of records) {
    if (!r.date.startsWith(month)) continue;
    const d = Number(r.date.slice(8, 10));
    byDay.set(d, r.status);
    if (r.status === "present") present++;
    else if (r.status === "absent") absent++;
    else if (r.status === "friday_holiday") friday++;
    else if (r.status === "national_holiday") holiday++;
  }

  const totalDays = daysInMonth(month);
  const [y, m] = month.split("-").map(Number);
  const firstDow = new Date(y, m - 1, 1).getDay(); // 0=Sun
  const projectName = projects.find((p) => p.id === worker.project_id)?.name || "Unassigned";

  return (
    <div className="hr-modal-backdrop" onClick={onClose}>
      <div className="hr-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
          <div>
            <h3 style={{ fontSize: 19, fontWeight: 800, color: "var(--teal-dark)" }}>{worker.name}</h3>
            <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 3 }}>
              ID: <strong>{worker.worker_id}</strong> · {worker.position} · {worker.company || "—"}
            </p>
            <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
              Project: <strong>{projectName}</strong> · Supervisor: <strong>{displaySupervisor(worker.supervisor)}</strong>
            </p>
          </div>
          <button type="button" onClick={onClose} className="hr-btn hr-btn-secondary hr-btn-sm" aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <Calendar size={16} />
          <label style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <span>Month</span>
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ width: "auto", minHeight: 36 }} />
          </label>
        </div>

        <div className="hr-grid-4" style={{ marginBottom: 16 }}>
          <div className="hr-card hr-st-present" style={{ padding: "10px 12px", textAlign: "center" }}>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{present}</div>
            <div style={{ fontSize: 11, fontWeight: 700 }}>Present (P)</div>
          </div>
          <div className="hr-card hr-st-absent" style={{ padding: "10px 12px", textAlign: "center" }}>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{absent}</div>
            <div style={{ fontSize: 11, fontWeight: 700 }}>Absent (A)</div>
          </div>
          <div className="hr-card hr-st-friday" style={{ padding: "10px 12px", textAlign: "center" }}>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{friday}</div>
            <div style={{ fontSize: 11, fontWeight: 700 }}>Friday (F)</div>
          </div>
          <div className="hr-card hr-st-holiday" style={{ padding: "10px 12px", textAlign: "center" }}>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{holiday}</div>
            <div style={{ fontSize: 11, fontWeight: 700 }}>Vacation (V)</div>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: 30, textAlign: "center", color: "var(--muted)" }}>Loading attendance…</div>
        ) : (
          <>
            <div className="hr-cal-grid" style={{ marginBottom: 6 }}>
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} style={{ textAlign: "center", fontSize: 11, fontWeight: 700, color: "var(--muted)" }}>{d}</div>
              ))}
            </div>
            <div className="hr-cal-grid">
              {Array.from({ length: firstDow }).map((_, i) => <div key={`e-${i}`} />)}
              {Array.from({ length: totalDays }, (_, i) => {
                const day = i + 1;
                const ymd = `${month}-${String(day).padStart(2, "0")}`;
                const st = byDay.get(day);
                const meta = st ? STATUS_META[st] : null;
                const isToday = ymd === today;
                return (
                  <div
                    key={day}
                    className="hr-cal-cell"
                    style={{
                      background: meta ? meta.bg : "#f3f4f6",
                      color: meta ? meta.color : "#6b7280",
                      border: isToday ? "2px solid var(--teal-dark)" : `1px solid ${meta ? meta.border : "#e5e7eb"}`,
                    }}
                  >
                    <span style={{ fontSize: 10, opacity: 0.75 }}>{day}</span>
                    <span style={{ fontSize: 13 }}>{meta ? meta.letter : "·"}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)", fontSize: 11 }}>
          <span className="hr-pill hr-st-present">P = Present</span>
          <span className="hr-pill hr-st-absent">A = Absent</span>
          <span className="hr-pill hr-st-friday">F = Friday</span>
          <span className="hr-pill hr-st-holiday">V = Vacation</span>
          <span className="hr-pill hr-st-unmarked">· = Unmarked</span>
        </div>
      </div>
    </div>
  );
}
