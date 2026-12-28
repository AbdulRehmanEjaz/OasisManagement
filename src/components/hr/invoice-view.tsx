"use client";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import {
  HrAttendance,
  HrEquipment,
  HrEquipmentAttendance,
  HrProject,
  HrWorker,
  defaultWorkerRate,
  todayStr,
} from "@/lib/hr/types";
import { exportBrandedTablePdf, exportCsv } from "@/lib/hr/exports";

export default function InvoiceView({
  isAdmin,
  projects,
  workers,
  equipment,
  attendance,
  equipmentAttendance,
  month,
  onMonthChange,
  onRefresh,
  toast,
}: {
  isAdmin: boolean;
  projects: HrProject[];
  workers: HrWorker[];
  equipment: HrEquipment[];
  attendance: HrAttendance[];
  equipmentAttendance: HrEquipmentAttendance[];
  month: string;
  onMonthChange: (m: string) => void;
  onRefresh: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const [tab, setTab] = useState<"daily" | "monthly">("daily");
  const [date, setDate] = useState(todayStr());
  const [companyF, setCompanyF] = useState("all");
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  const [workerRates, setWorkerRates] = useState<Record<string, number>>({});

  const projMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const companies = useMemo(() => Array.from(new Set(workers.map((w) => w.company).filter(Boolean))).sort(), [workers]);

  function toggleProj(id: string) {
    setSelectedProjects((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function getRate(w: HrWorker) {
    return workerRates[w.id] ?? defaultWorkerRate(w.position);
  }

  async function saveEqRate(eq: HrEquipment, rate: number) {
    if (!isAdmin) return;
    const res = await fetch("/api/hr/equipment", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: eq.id, daily_rate: rate }),
    });
    if (res.ok) { toast(`Updated ${eq.name} rate to ${rate} SAR`); onRefresh(); }
  }

  // Daily workers present
  const dailyRows = useMemo(() => {
    const presentIds = new Set<string>();
    for (const a of attendance) {
      if (a.date === date && a.status === "present") {
        if (selectedProjects.length === 0 || selectedProjects.includes(a.project_id)) presentIds.add(a.worker_id);
      }
    }
    return workers
      .filter((w) => presentIds.has(w.id) && (companyF === "all" || w.company === companyF))
      .map((w) => ({ worker: w, days: 1, rate: getRate(w), salary: getRate(w) }));
  }, [attendance, date, selectedProjects, workers, companyF, workerRates]);

  // Monthly workers present
  const monthlyRows = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of attendance) {
      if (a.date.startsWith(month) && a.status === "present") {
        if (selectedProjects.length === 0 || selectedProjects.includes(a.project_id)) {
          counts.set(a.worker_id, (counts.get(a.worker_id) || 0) + 1);
        }
      }
    }
    return workers
      .filter((w) => (counts.get(w.id) || 0) > 0 && (companyF === "all" || w.company === companyF))
      .map((w) => {
        const days = counts.get(w.id) || 0;
        const rate = getRate(w);
        return { worker: w, days, rate, salary: days * rate };
      });
  }, [attendance, month, selectedProjects, workers, companyF, workerRates]);

  const activeRows = tab === "daily" ? dailyRows : monthlyRows;

  // Group by company
  const grouped = useMemo(() => {
    const m = new Map<string, typeof activeRows>();
    for (const r of activeRows) {
      const c = r.worker.company || "Unassigned";
      m.set(c, [...(m.get(c) || []), r]);
    }
    return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [activeRows]);

  // Equipment costs
  const eqCostRows = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of equipmentAttendance) {
      const match = tab === "daily" ? a.date === date : a.date.startsWith(month);
      if (match && a.status === "present") {
        if (selectedProjects.length === 0 || selectedProjects.includes(a.project_id)) {
          counts.set(a.equipment_id, (counts.get(a.equipment_id) || 0) + 1);
        }
      }
    }
    return equipment
      .filter((e) => e.status === "active" && (counts.get(e.id) || 0) > 0 && (companyF === "all" || e.company === companyF))
      .map((e) => {
        const days = counts.get(e.id) || 0;
        return { eq: e, days, total: days * (e.daily_rate || 0) };
      });
  }, [equipment, equipmentAttendance, tab, date, month, selectedProjects, companyF]);

  const workerTotal = activeRows.reduce((s, r) => s + r.salary, 0);
  const eqTotal = eqCostRows.reduce((s, r) => s + r.total, 0);
  const grandTotal = workerTotal + eqTotal;

  function handleExportCsv() {
    exportCsv(
      ["Company", "Name", "ID", "Position", "Project", "Days", "Rate (SAR)", "Total (SAR)"],
      activeRows.map((r) => [
        r.worker.company || "Unassigned", r.worker.name, r.worker.worker_id, r.worker.position,
        projMap.get(r.worker.project_id) || "—", r.days, r.rate, r.salary,
      ]),
      `advacon-invoice-${tab}-${tab === "daily" ? date : month}.csv`,
    );
  }

  function handleExportPdf() {
    exportBrandedTablePdf({
      title: `${tab === "daily" ? "Daily" : "Monthly"} Invoice (${tab === "daily" ? date : month})`,
      subtitle: `Workforce: ${workerTotal.toLocaleString()} SAR · Equipment: ${eqTotal.toLocaleString()} SAR · Grand Total: ${grandTotal.toLocaleString()} SAR`,
      headers: ["Company", "Name", "ID", "Position", "Project", "Days", "Rate", "Total (SAR)"],
      rows: [
        ...activeRows.map((r) => [
          r.worker.company || "Unassigned", r.worker.name, r.worker.worker_id, r.worker.position,
          projMap.get(r.worker.project_id) || "—", r.days, r.rate, r.salary.toLocaleString(),
        ]),
        ...eqCostRows.map((r) => [
          r.eq.company || "Equipment", r.eq.name, r.eq.plate_no || "—", "Equipment",
          projMap.get(r.eq.project_id) || "—", r.days, r.eq.daily_rate, r.total.toLocaleString(),
        ]),
      ],
      filename: `advacon-invoice-${tab}-${tab === "daily" ? date : month}.pdf`,
      landscape: true,
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div className="hr-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "daily"} onClick={() => setTab("daily")}>Daily Invoice</button>
          <button type="button" role="tab" aria-selected={tab === "monthly"} onClick={() => setTab("monthly")}>Monthly Invoice</button>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="hr-btn hr-btn-secondary" onClick={handleExportCsv}><Download size={15} /> CSV</button>
          <button type="button" className="hr-btn" onClick={handleExportPdf}><Download size={15} /> PDF</button>
        </div>
      </div>

      <div className="hr-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          {tab === "daily" ? (
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: "auto" }} />
          ) : (
            <input type="month" value={month} onChange={(e) => onMonthChange(e.target.value)} style={{ width: "auto" }} />
          )}
          <select value={companyF} onChange={(e) => setCompanyF(e.target.value)} style={{ width: "auto" }}>
            <option value="all">All Companies</option>
            {companies.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", fontSize: 12 }}>
          <strong style={{ color: "var(--muted)" }}>Projects:</strong>
          <button type="button" className={`hr-btn hr-btn-sm ${selectedProjects.length === 0 ? "" : "hr-btn-secondary"}`} onClick={() => setSelectedProjects([])}>All Projects</button>
          {projects.map((p) => (
            <button key={p.id} type="button" className={`hr-btn hr-btn-sm ${selectedProjects.includes(p.id) ? "" : "hr-btn-secondary"}`} onClick={() => toggleProj(p.id)}>
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="hr-card" style={{ background: "var(--teal-dark)", color: "#fff", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ fontSize: 12, opacity: 0.85 }}>Grand Total Payable ({tab === "daily" ? date : month})</div>
          <div style={{ fontSize: 28, fontWeight: 800 }}>{grandTotal.toLocaleString()} SAR</div>
        </div>
        <div style={{ display: "flex", gap: 20, fontSize: 13 }}>
          <div><strong>{activeRows.length}</strong> Workers ({workerTotal.toLocaleString()} SAR)</div>
          <div><strong>{eqCostRows.length}</strong> Equipment ({eqTotal.toLocaleString()} SAR)</div>
          <div><strong>{grouped.length}</strong> Companies</div>
        </div>
      </div>

      {grouped.map(([comp, list]) => {
        const compTotal = list.reduce((s, r) => s + r.salary, 0);
        const compDays = list.reduce((s, r) => s + r.days, 0);
        return (
          <div key={comp} className="hr-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700 }}>{comp} ({list.length} workers · {compDays} days)</h3>
              <strong style={{ color: "var(--teal-dark)", fontSize: 16 }}>{compTotal.toLocaleString()} SAR</strong>
            </div>
            <div className="hr-table-wrap">
              <table className="hr-table">
                <thead>
                  <tr><th>Name</th><th>ID</th><th>Position</th><th>Project</th><th>Present Days</th><th>Rate (SAR)</th><th>Salary (SAR)</th></tr>
                </thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.worker.id}>
                      <td><strong>{r.worker.name}</strong></td>
                      <td>{r.worker.worker_id}</td>
                      <td>{r.worker.position}</td>
                      <td>{projMap.get(r.worker.project_id) || "—"}</td>
                      <td>{r.days}</td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          value={r.rate}
                          onChange={(e) => setWorkerRates((prev) => ({ ...prev, [r.worker.id]: Number(e.target.value) || 0 }))}
                          style={{ width: 90, minHeight: 32, padding: "4px 8px" }}
                        />
                      </td>
                      <td><strong>{r.salary.toLocaleString()}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}

      {eqCostRows.length > 0 && (
        <div className="hr-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700 }}>Equipment Costs ({eqCostRows.length} units)</h3>
            <strong style={{ color: "var(--teal-dark)", fontSize: 16 }}>{eqTotal.toLocaleString()} SAR</strong>
          </div>
          <div className="hr-table-wrap">
            <table className="hr-table">
              <thead>
                <tr><th>Equipment</th><th>Plate</th><th>Company</th><th>Project</th><th>Present Days</th><th>Daily Rate (SAR)</th><th>Total (SAR)</th></tr>
              </thead>
              <tbody>
                {eqCostRows.map((r) => (
                  <tr key={r.eq.id}>
                    <td><strong>{r.eq.name}</strong></td>
                    <td>{r.eq.plate_no || "—"}</td>
                    <td>{r.eq.company || "—"}</td>
                    <td>{projMap.get(r.eq.project_id) || "—"}</td>
                    <td>{r.days}</td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        defaultValue={r.eq.daily_rate}
                        disabled={!isAdmin}
                        onBlur={(e) => {
                          const v = Number(e.target.value) || 0;
                          if (v !== r.eq.daily_rate) saveEqRate(r.eq, v);
                        }}
                        style={{ width: 95, minHeight: 32, padding: "4px 8px" }}
                      />
                    </td>
                    <td><strong>{r.total.toLocaleString()}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
