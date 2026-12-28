"use client";
import { useState } from "react";
import { Download, Upload } from "lucide-react";
import {
  HrEquipment,
  HrProject,
  HrWorker,
  daysInMonth,
  isWorkerActive,
  normalizeStatusInput,
  parseCsvLine,
  todayStr,
} from "@/lib/hr/types";
import { exportCsv } from "@/lib/hr/exports";

export function BulkImportView({
  isAdmin,
  projects,
  workers,
  equipment,
  onRefresh,
  toast,
}: {
  isAdmin: boolean;
  projects: HrProject[];
  workers: HrWorker[];
  equipment: HrEquipment[];
  onRefresh: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const [projectId, setProjectId] = useState(projects[0]?.id || "");
  const [date, setDate] = useState(todayStr());
  const [type, setType] = useState<"worker" | "equipment">("worker");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  function downloadTemplate() {
    if (type === "worker") {
      const list = workers.filter((w) => isWorkerActive(w) && (!projectId || w.project_id === projectId));
      exportCsv(
        ["worker_id", "name", "status"],
        list.map((w) => [w.worker_id, w.name, "present"]),
        `bulk-attendance-template-${date}.csv`,
      );
    } else {
      const list = equipment.filter((e) => e.status === "active" && (!projectId || e.project_id === projectId));
      exportCsv(
        ["plate_no", "name", "status"],
        list.map((e) => [e.plate_no || e.name, e.name, "present"]),
        `bulk-equipment-template-${date}.csv`,
      );
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !projectId) return;
    setBusy(true);
    setErrors([]);
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      const errs: string[] = [];
      const records: Array<{ target_id: string; project_id: string; date: string; status: string }> = [];

      const byCode = new Map<string, string>();
      if (type === "worker") {
        for (const w of workers) {
          byCode.set(w.worker_id.toLowerCase(), w.id);
          byCode.set(w.name.toLowerCase(), w.id);
        }
      } else {
        for (const eq of equipment) {
          if (eq.plate_no) byCode.set(eq.plate_no.toLowerCase(), eq.id);
          byCode.set(eq.name.toLowerCase(), eq.id);
        }
      }

      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const code = (cols[0] || "").toLowerCase();
        const name = (cols[1] || "").toLowerCase();
        const st = normalizeStatusInput(cols[2] || cols[1] || "");
        const targetId = byCode.get(code) || byCode.get(name);
        if (!targetId) { errs.push(`Row ${i + 1}: Unknown identifier "${cols[0]}"`); continue; }
        if (!st) { errs.push(`Row ${i + 1}: Invalid status "${cols[2] || cols[1]}"`); continue; }
        records.push({ target_id: targetId, project_id: projectId, date, status: st });
      }

      if (records.length > 0) {
        const res = await fetch("/api/hr/attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type, records }),
        });
        if (!res.ok) throw new Error("Upload failed");
        toast(`Imported ${records.length} attendance records`);
        onRefresh();
      }
      setErrors(errs);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Import error", true);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <div className="hr-card" style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <h2 style={{ fontSize: 19, fontWeight: 800 }}>Bulk Import Attendance</h2>
      <p style={{ fontSize: 13, color: "var(--muted)" }}>
        Upload a CSV with columns <code>worker_id, name, status</code> (P/A/F/V or present/absent/friday_holiday/national_holiday).
      </p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <select value={type} onChange={(e) => setType(e.target.value as "worker" | "equipment")} style={{ width: "auto" }}>
          <option value="worker">Workers</option>
          <option value="equipment">Equipment</option>
        </select>
        <select value={projectId} onChange={(e) => setProjectId(e.target.value)} style={{ width: "auto", minWidth: 180 }}>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: "auto" }} />
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="hr-btn hr-btn-secondary" onClick={downloadTemplate}><Download size={15} /> Download CSV Template</button>
        {isAdmin && (
          <label className="hr-btn" style={{ margin: 0, cursor: "pointer" }}>
            <Upload size={15} /> {busy ? "Importing..." : "Upload CSV"}
            <input type="file" accept=".csv" disabled={busy} onChange={handleFile} style={{ display: "none" }} />
          </label>
        )}
      </div>
      {errors.length > 0 && (
        <div className="hr-card hr-st-absent" style={{ fontSize: 12 }}>
          <strong>Row Errors ({errors.length}):</strong>
          <ul style={{ margin: "6px 0 0 18px" }}>{errors.slice(0, 20).map((er, i) => <li key={i}>{er}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

export function FullMonthImportView({
  isAdmin,
  projects,
  workers,
  onRefresh,
  toast,
}: {
  isAdmin: boolean;
  projects: HrProject[];
  workers: HrWorker[];
  onRefresh: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const [projectId, setProjectId] = useState(projects[0]?.id || "");
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  function downloadTemplate() {
    const totalDays = daysInMonth(month);
    const list = workers.filter((w) => isWorkerActive(w) && (!projectId || w.project_id === projectId));
    const headers = ["worker_id", "name", ...Array.from({ length: totalDays }, (_, i) => String(i + 1))];
    exportCsv(
      headers,
      list.map((w) => [w.worker_id, w.name, ...Array.from({ length: totalDays }, () => "P")]),
      `full-month-template-${month}.csv`,
    );
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !projectId) return;
    setBusy(true);
    setErrors([]);
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      const totalDays = daysInMonth(month);
      const byCode = new Map<string, string>();
      for (const w of workers) {
        byCode.set(w.worker_id.toLowerCase(), w.id);
        byCode.set(w.name.toLowerCase(), w.id);
      }

      const errs: string[] = [];
      const records: Array<{ target_id: string; project_id: string; date: string; status: string }> = [];

      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const targetId = byCode.get((cols[0] || "").toLowerCase()) || byCode.get((cols[1] || "").toLowerCase());
        if (!targetId) { errs.push(`Row ${i + 1}: Unknown worker "${cols[0]}"`); continue; }
        for (let d = 1; d <= totalDays; d++) {
          const raw = cols[d + 1];
          if (!raw) continue;
          const st = normalizeStatusInput(raw);
          if (!st) { errs.push(`Row ${i + 1} Day ${d}: Invalid "${raw}"`); continue; }
          records.push({ target_id: targetId, project_id: projectId, date: `${month}-${String(d).padStart(2, "0")}`, status: st });
        }
      }

      for (let i = 0; i < records.length; i += 500) {
        await fetch("/api/hr/attendance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "worker", records: records.slice(i, i + 500) }),
        });
      }
      toast(`Imported ${records.length} full-month records`);
      setErrors(errs);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Import error", true);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <div className="hr-card" style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <h2 style={{ fontSize: 19, fontWeight: 800 }}>Full Month Import</h2>
      <p style={{ fontSize: 13, color: "var(--muted)" }}>
        Download the template containing one row per active worker with day columns 1…{daysInMonth(month)}, fill with P/A/F/V, and upload to update the entire month in batches.
      </p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <select value={projectId} onChange={(e) => setProjectId(e.target.value)} style={{ width: "auto", minWidth: 180 }}>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ width: "auto" }} />
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="hr-btn hr-btn-secondary" onClick={downloadTemplate}><Download size={15} /> Download Month Template</button>
        {isAdmin && (
          <label className="hr-btn" style={{ margin: 0, cursor: "pointer" }}>
            <Upload size={15} /> {busy ? "Importing..." : "Upload Filled CSV"}
            <input type="file" accept=".csv" disabled={busy} onChange={handleFile} style={{ display: "none" }} />
          </label>
        )}
      </div>
      {errors.length > 0 && (
        <div className="hr-card hr-st-absent" style={{ fontSize: 12 }}>
          <strong>Errors ({errors.length}):</strong>
          <ul style={{ margin: "6px 0 0 18px" }}>{errors.slice(0, 20).map((er, i) => <li key={i}>{er}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
