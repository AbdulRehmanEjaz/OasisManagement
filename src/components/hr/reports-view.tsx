"use client";
import { useMemo, useRef, useState } from "react";
import { Printer, Image as ImageIcon } from "lucide-react";
import {
  AttendanceStatus,
  HrAttendance,
  HrEquipment,
  HrEquipmentAttendance,
  HrProject,
  HrWorker,
  displaySupervisor,
  isWorkerActive,
  todayStr,
} from "@/lib/hr/types";
import { exportElementAsPng } from "@/lib/hr/exports";

export default function ReportsView({
  projects,
  workers,
  equipment,
  attendance,
  equipmentAttendance,
}: {
  projects: HrProject[];
  workers: HrWorker[];
  equipment: HrEquipment[];
  attendance: HrAttendance[];
  equipmentAttendance: HrEquipmentAttendance[];
}) {
  const [date, setDate] = useState(todayStr());
  const [projectF, setProjectF] = useState("all");
  const [supF, setSupF] = useState("all");
  const [compF, setCompF] = useState("all");
  const [search, setSearch] = useState("");
  const reportRef = useRef<HTMLDivElement>(null);

  const supervisors = useMemo(() => Array.from(new Set(workers.map((w) => w.supervisor).filter(Boolean))).sort(), [workers]);
  const companies = useMemo(() => Array.from(new Set(workers.map((w) => w.company).filter(Boolean))).sort(), [workers]);

  const targetProjects = useMemo(
    () => (projectF === "all" ? projects : projects.filter((p) => p.id === projectF)),
    [projects, projectF],
  );

  const dayWorkerMap = useMemo(() => {
    const m = new Map<string, AttendanceStatus>();
    for (const a of attendance) if (a.date === date) m.set(`${a.project_id}:${a.worker_id}`, a.status);
    return m;
  }, [attendance, date]);

  const dayEqMap = useMemo(() => {
    const m = new Map<string, AttendanceStatus>();
    for (const a of equipmentAttendance) if (a.date === date) m.set(`${a.project_id}:${a.equipment_id}`, a.status);
    return m;
  }, [equipmentAttendance, date]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="hr-card hr-no-print" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: "auto" }} />
        <select value={projectF} onChange={(e) => setProjectF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={supF} onChange={(e) => setSupF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Supervisors</option>
          {supervisors.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={compF} onChange={(e) => setCompF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Companies</option>
          {companies.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: "1 1 160px" }} />
        <button type="button" className="hr-btn" onClick={() => window.print()}><Printer size={15} /> Print / PDF</button>
        <button
          type="button"
          className="hr-btn hr-btn-secondary"
          onClick={() => reportRef.current && exportElementAsPng(reportRef.current, `daily-report-${date}.png`, 794)}
        >
          <ImageIcon size={15} /> Download PNG
        </button>
      </div>

      <div ref={reportRef} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {targetProjects.map((proj) => {
          const pWorkers = workers.filter((w) => {
            if (!isWorkerActive(w) || w.project_id !== proj.id) return false;
            if (supF !== "all" && w.supervisor !== supF) return false;
            if (compF !== "all" && w.company !== compF) return false;
            if (search.trim() && !w.name.toLowerCase().includes(search.toLowerCase())) return false;
            return true;
          });
          const pEq = equipment.filter((e) => e.status === "active" && e.project_id === proj.id);

          let present = 0, absent = 0, friday = 0, holiday = 0, unmarked = 0;
          const bySup = new Map<string, { present: number; absent: number; friday: number; holiday: number; unmarked: number; total: number }>();

          for (const w of pWorkers) {
            const st = dayWorkerMap.get(`${proj.id}:${w.id}`);
            const sup = displaySupervisor(w.supervisor);
            const cur = bySup.get(sup) || { present: 0, absent: 0, friday: 0, holiday: 0, unmarked: 0, total: 0 };
            cur.total++;
            if (st === "present") { present++; cur.present++; }
            else if (st === "absent") { absent++; cur.absent++; }
            else if (st === "friday_holiday") { friday++; cur.friday++; }
            else if (st === "national_holiday") { holiday++; cur.holiday++; }
            else { unmarked++; cur.unmarked++; }
            bySup.set(sup, cur);
          }

          let eqPresent = 0, eqAbsent = 0;
          for (const eq of pEq) {
            const st = dayEqMap.get(`${proj.id}:${eq.id}`);
            if (st === "present") eqPresent++;
            else if (st === "absent") eqAbsent++;
          }

          return (
            <div key={proj.id} className="hr-card hr-a4-report" style={{ maxWidth: 820, width: "100%", margin: "0 auto" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "2px solid var(--teal-dark)", paddingBottom: 12, marginBottom: 14 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", letterSpacing: 1 }}>ADVACON CONTRACTING CO.</div>
                  <h2 style={{ fontSize: 20, fontWeight: 800, color: "var(--teal-dark)" }}>Daily Attendance Report — {proj.name}</h2>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>{proj.location || ""} {proj.client ? `· Client: ${proj.client}` : ""}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: "var(--teal-dark)" }}>{date}</div>
                  <div style={{ fontSize: 11, color: "var(--muted)" }}>Total Active: {pWorkers.length}</div>
                </div>
              </div>

              <div className="hr-grid-5" style={{ marginBottom: 16 }}>
                <div className="hr-card hr-st-present" style={{ padding: 10, textAlign: "center" }}><strong style={{ fontSize: 18 }}>{present}</strong><div style={{ fontSize: 11 }}>Present</div></div>
                <div className="hr-card hr-st-absent" style={{ padding: 10, textAlign: "center" }}><strong style={{ fontSize: 18 }}>{absent}</strong><div style={{ fontSize: 11 }}>Absent</div></div>
                <div className="hr-card hr-st-friday" style={{ padding: 10, textAlign: "center" }}><strong style={{ fontSize: 18 }}>{friday}</strong><div style={{ fontSize: 11 }}>Friday</div></div>
                <div className="hr-card hr-st-holiday" style={{ padding: 10, textAlign: "center" }}><strong style={{ fontSize: 18 }}>{holiday}</strong><div style={{ fontSize: 11 }}>Vacation</div></div>
                <div className="hr-card hr-st-unmarked" style={{ padding: 10, textAlign: "center" }}><strong style={{ fontSize: 18 }}>{unmarked}</strong><div style={{ fontSize: 11 }}>Unmarked</div></div>
              </div>

              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Supervisors Breakdown</h3>
              <div className="hr-table-wrap" style={{ marginBottom: 16 }}>
                <table className="hr-table">
                  <thead>
                    <tr><th>Supervisor</th><th>Present</th><th>Absent</th><th>Friday</th><th>Vacation</th><th>Unmarked</th><th>Total</th><th>Rate</th></tr>
                  </thead>
                  <tbody>
                    {Array.from(bySup.entries()).map(([sup, s]) => {
                      const rate = s.present + s.absent > 0 ? Math.round((s.present / (s.present + s.absent)) * 100) : 0;
                      return (
                        <tr key={sup}>
                          <td><strong>{sup}</strong></td>
                          <td>{s.present}</td><td>{s.absent}</td><td>{s.friday}</td><td>{s.holiday}</td><td>{s.unmarked}</td>
                          <td><strong>{s.total}</strong></td><td><strong>{rate}%</strong></td>
                        </tr>
                      );
                    })}
                    {bySup.size === 0 && <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--muted)" }}>No active workers.</td></tr>}
                  </tbody>
                </table>
              </div>

              <div style={{ background: "var(--soft)", border: "1px solid var(--line)", borderRadius: 14, padding: "10px 14px", marginBottom: 14, display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <strong>Equipment Summary ({pEq.length} active units)</strong>
                <span>Present: <strong style={{ color: "#15803d" }}>{eqPresent}</strong> · Absent: <strong style={{ color: "#b91c1c" }}>{eqAbsent}</strong></span>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--muted)", borderTop: "1px solid var(--line)", paddingTop: 10 }}>
                <span>Supervisor / المشرف: ___________________</span>
                <span>Administrator: Mohammed Al-Tayeb</span>
              </div>
            </div>
          );
        })}
        {targetProjects.length === 0 && <div className="hr-card">No projects found.</div>}
      </div>
    </div>
  );
}
