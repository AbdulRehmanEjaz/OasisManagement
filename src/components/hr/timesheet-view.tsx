"use client";
import { useMemo, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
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
import { exportBrandedTablePdf, exportTimesheetExcel } from "@/lib/hr/exports";

export default function TimesheetView({
  projects,
  workers,
  equipment,
  attendance,
  equipmentAttendance,
  month,
  onMonthChange,
}: {
  projects: HrProject[];
  workers: HrWorker[];
  equipment: HrEquipment[];
  attendance: HrAttendance[];
  equipmentAttendance: HrEquipmentAttendance[];
  month: string;
  onMonthChange: (m: string) => void;
}) {
  const [tab, setTab] = useState<"manpower" | "equipment">("manpower");
  const [projectF, setProjectF] = useState("all");
  const [selectedCompanies, setSelectedCompanies] = useState<string[]>([]);
  const [supF, setSupF] = useState("all");
  const [showSup, setShowSup] = useState(true);

  const totalDays = daysInMonth(month);
  const allCompanies = useMemo(
    () => Array.from(new Set([...workers.map((w) => w.company), ...equipment.map((e) => e.company)].filter(Boolean))).sort(),
    [workers, equipment],
  );
  const allSupervisors = useMemo(
    () => Array.from(new Set([...workers.map((w) => w.supervisor), ...equipment.map((e) => e.supervisor)].filter(Boolean))).sort(),
    [workers, equipment],
  );

  function toggleCompany(c: string) {
    setSelectedCompanies((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  }

  const workerRows = useMemo(() => {
    const byWorker = new Map<string, Record<number, AttendanceStatus>>();
    for (const a of attendance) {
      if (!a.date.startsWith(month)) continue;
      if (projectF !== "all" && a.project_id !== projectF) continue;
      const d = Number(a.date.slice(8, 10));
      const rec = byWorker.get(a.worker_id) || {};
      rec[d] = a.status;
      byWorker.set(a.worker_id, rec);
    }

    return workers
      .filter((w) => {
        if (!byWorker.has(w.id)) return false;
        if (projectF !== "all" && w.project_id !== projectF) return false;
        if (selectedCompanies.length > 0 && !selectedCompanies.includes(w.company)) return false;
        if (supF !== "all" && w.supervisor !== supF) return false;
        return true;
      })
      .map((w) => {
        const days = byWorker.get(w.id) || {};
        const presentCount = Object.values(days).filter((s) => s === "present").length;
        return {
          id: w.id,
          name: w.name,
          code: w.worker_id,
          position: w.position,
          company: w.company || "—",
          supervisor: displaySupervisor(w.supervisor),
          active: isWorkerActive(w),
          days,
          presentCount,
        };
      })
      .sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        if (a.supervisor !== b.supervisor) return a.supervisor.localeCompare(b.supervisor);
        if (a.presentCount !== b.presentCount) return b.presentCount - a.presentCount;
        return a.name.localeCompare(b.name);
      });
  }, [workers, attendance, month, projectF, selectedCompanies, supF]);

  const eqRows = useMemo(() => {
    const byEq = new Map<string, Record<number, AttendanceStatus>>();
    for (const a of equipmentAttendance) {
      if (!a.date.startsWith(month)) continue;
      if (projectF !== "all" && a.project_id !== projectF) continue;
      const d = Number(a.date.slice(8, 10));
      const rec = byEq.get(a.equipment_id) || {};
      rec[d] = a.status;
      byEq.set(a.equipment_id, rec);
    }

    return equipment
      .filter((e) => {
        if (!byEq.has(e.id)) return false;
        if (projectF !== "all" && e.project_id !== projectF) return false;
        if (selectedCompanies.length > 0 && !selectedCompanies.includes(e.company)) return false;
        if (supF !== "all" && e.supervisor !== supF) return false;
        return true;
      })
      .map((e) => {
        const days = byEq.get(e.id) || {};
        const presentCount = Object.values(days).filter((s) => s === "present").length;
        return {
          id: e.id,
          name: e.name,
          code: e.plate_no || "—",
          position: e.driver_name || "Equipment",
          company: e.company || "—",
          supervisor: displaySupervisor(e.supervisor),
          active: e.status === "active",
          days,
          presentCount,
        };
      })
      .sort((a, b) => b.presentCount - a.presentCount || a.name.localeCompare(b.name));
  }, [equipment, equipmentAttendance, month, projectF, selectedCompanies, supF]);

  const rows = tab === "manpower" ? workerRows : eqRows;
  const totalPresentDays = rows.reduce((s, r) => s + r.presentCount, 0);

  const dayTotals = useMemo(() => {
    const arr: number[] = [];
    for (let d = 1; d <= totalDays; d++) {
      arr.push(rows.filter((r) => r.days[d] === "present").length);
    }
    return arr;
  }, [rows, totalDays]);

  function handlePdf() {
    const headers = ["#", "Name", "ID", "Position", ...(showSup ? ["Supervisor"] : []), ...Array.from({ length: totalDays }, (_, i) => String(i + 1)), "P"];
    exportBrandedTablePdf({
      title: `${tab === "manpower" ? "Manpower" : "Equipment"} Timesheet (${month})`,
      subtitle: `Matched: ${rows.length} · Total Present Days: ${totalPresentDays} · Generated ${todayStr()}`,
      headers,
      rows: rows.map((r, i) => [
        i + 1, r.name, r.code, r.position, ...(showSup ? [r.supervisor] : []),
        ...Array.from({ length: totalDays }, (_, d) => (r.days[d + 1] ? STATUS_META[r.days[d + 1]].letter : "")),
        r.presentCount,
      ]),
      filename: `advacon-timesheet-${tab}-${month}.pdf`,
      landscape: true,
    });
  }

  function handleExcel() {
    exportTimesheetExcel({
      title: `ADVACON ${tab === "manpower" ? "Manpower" : "Equipment"} Timesheet`,
      month,
      showSupervisor: showSup,
      rows,
      filename: `advacon-timesheet-${tab}-${month}.xlsx`,
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div className="hr-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "manpower"} onClick={() => setTab("manpower")}>Manpower ({workerRows.length})</button>
          <button type="button" role="tab" aria-selected={tab === "equipment"} onClick={() => setTab("equipment")}>Equipment ({eqRows.length})</button>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="hr-btn hr-btn-secondary" onClick={handlePdf}><Download size={15} /> Export PDF</button>
          <button type="button" className="hr-btn" onClick={handleExcel}><FileSpreadsheet size={15} /> Export Excel</button>
        </div>
      </div>

      <div className="hr-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <input type="month" value={month} onChange={(e) => onMonthChange(e.target.value)} style={{ width: "auto" }} />
          <select value={projectF} onChange={(e) => setProjectF(e.target.value)} style={{ width: "auto" }}>
            <option value="all">All Projects</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select value={supF} onChange={(e) => setSupF(e.target.value)} style={{ width: "auto" }}>
            <option value="all">All Supervisors</option>
            {allSupervisors.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <label style={{ margin: 0, display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input type="checkbox" checked={showSup} onChange={(e) => setShowSup(e.target.checked)} style={{ width: 16, minHeight: 16 }} />
            Display Supervisor Name
          </label>
        </div>
        {allCompanies.length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 12 }}>
            <strong style={{ color: "var(--muted)" }}>Companies:</strong>
            <button
              type="button"
              className={`hr-btn hr-btn-sm ${selectedCompanies.length === 0 ? "" : "hr-btn-secondary"}`}
              onClick={() => setSelectedCompanies([])}
            >
              All Companies
            </button>
            {allCompanies.map((c) => (
              <button
                key={c}
                type="button"
                className={`hr-btn hr-btn-sm ${selectedCompanies.includes(c) ? "" : "hr-btn-secondary"}`}
                onClick={() => toggleCompany(c)}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="hr-grid-2">
        <div className="hr-stat-card">
          <span className="hr-stat-label">Matched {tab === "manpower" ? "Workers" : "Equipment"}</span>
          <div className="hr-stat-val">{rows.length}</div>
        </div>
        <div className="hr-stat-card">
          <span className="hr-stat-label">Total Present Days ({month})</span>
          <div className="hr-stat-val" style={{ color: "#15803d" }}>{totalPresentDays}</div>
        </div>
      </div>

      <div className="hr-table-wrap">
        <table className="hr-table" style={{ fontSize: 11 }}>
          <thead>
            <tr>
              <th className="hr-sticky-col" style={{ minWidth: 170 }}>Name / ID</th>
              {showSup && <th>Supervisor</th>}
              {Array.from({ length: totalDays }, (_, i) => (
                <th key={i + 1} style={{ textAlign: "center", padding: "6px 3px", minWidth: 26 }}>{i + 1}</th>
              ))}
              <th style={{ textAlign: "center" }}>P</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="hr-sticky-col">
                  <div style={{ fontWeight: 700 }}>{r.name}</div>
                  <div style={{ fontSize: 10, color: "var(--muted)" }}>{r.code} · {r.position}</div>
                </td>
                {showSup && <td>{r.supervisor}</td>}
                {Array.from({ length: totalDays }, (_, i) => {
                  const st = r.days[i + 1];
                  const m = st ? STATUS_META[st] : null;
                  return (
                    <td
                      key={i + 1}
                      style={{
                        textAlign: "center",
                        padding: "4px 2px",
                        background: m?.bg,
                        color: m?.color,
                        fontWeight: 800,
                      }}
                    >
                      {m ? m.letter : ""}
                    </td>
                  );
                })}
                <td style={{ textAlign: "center", fontWeight: 800, color: "#15803d" }}>{r.presentCount}</td>
              </tr>
            ))}
            {rows.length > 0 && (
              <tr style={{ background: "var(--soft)", fontWeight: 800 }}>
                <td className="hr-sticky-col">Present Totals</td>
                {showSup && <td />}
                {dayTotals.map((t, i) => <td key={i} style={{ textAlign: "center", padding: "6px 2px" }}>{t}</td>)}
                <td style={{ textAlign: "center", color: "#15803d" }}>{totalPresentDays}</td>
              </tr>
            )}
            {rows.length === 0 && (
              <tr><td colSpan={totalDays + 3} style={{ textAlign: "center", padding: 24, color: "var(--muted)" }}>No attendance records found for {month}.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
