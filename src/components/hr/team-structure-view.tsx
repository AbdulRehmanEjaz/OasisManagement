"use client";
import { useMemo, useRef, useState } from "react";
import { Image as ImageIcon, X } from "lucide-react";
import { HrProject, HrWorker, isWorkerActive } from "@/lib/hr/types";
import { exportElementAsPng } from "@/lib/hr/exports";

const TEAM_COLORS = ["#154d30", "#1d4ed8", "#7c3aed", "#b45309", "#0f766e", "#be123c"];

export default function TeamStructureView({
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
  const [projectF, setProjectF] = useState("all");
  const [companyF, setCompanyF] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<HrWorker | null>(null);
  const [targetSup, setTargetSup] = useState("");
  const boardRef = useRef<HTMLDivElement>(null);

  const companies = useMemo(() => Array.from(new Set(workers.map((w) => w.company).filter(Boolean))).sort(), [workers]);
  const allSupervisors = useMemo(() => Array.from(new Set(workers.map((w) => w.supervisor).filter(Boolean))).sort(), [workers]);

  const filtered = useMemo(() => {
    return workers.filter((w) => {
      if (projectF !== "all" && w.project_id !== projectF) return false;
      if (companyF !== "all" && w.company !== companyF) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return w.name.toLowerCase().includes(q) || w.worker_id.toLowerCase().includes(q) || w.position.toLowerCase().includes(q);
      }
      return true;
    });
  }, [workers, projectF, companyF, search]);

  const teams = useMemo(() => {
    const map = new Map<string, HrWorker[]>();
    for (const w of filtered) {
      const key = w.supervisor?.trim() || "Unassigned";
      map.set(key, [...(map.get(key) || []), w]);
    }
    const entries = Array.from(map.entries()).sort((a, b) => {
      if (a[0] === "Unassigned") return 1;
      if (b[0] === "Unassigned") return -1;
      return a[0].localeCompare(b[0]);
    });
    return entries;
  }, [filtered]);

  const activeCount = filtered.filter(isWorkerActive).length;
  const inactiveCount = filtered.length - activeCount;

  async function inactivateWorker() {
    if (!selected || !isAdmin) return;
    await fetch("/api/hr/workers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selected.id, supervisor: "", status: "inactive" }),
    });
    toast(`${selected.name} inactivated`);
    setSelected(null);
    onRefresh();
  }

  async function moveWorker() {
    if (!selected || !isAdmin || !targetSup.trim()) return;
    await fetch("/api/hr/workers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selected.id, supervisor: targetSup.trim(), status: "active" }),
    });
    toast(`Moved ${selected.name} to ${targetSup.trim()}`);
    setSelected(null);
    setTargetSup("");
    onRefresh();
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ fontSize: 19, fontWeight: 800 }}>Team Structure</h2>
          <p style={{ fontSize: 12, color: "var(--muted)" }}>
            {activeCount} active workers · {inactiveCount} inactive · {teams.length} teams
          </p>
        </div>
        <button
          type="button"
          className="hr-btn hr-btn-secondary"
          onClick={() => boardRef.current && exportElementAsPng(boardRef.current, "advacon-team-structure.png", 1100)}
        >
          <ImageIcon size={15} /> Download PNG
        </button>
      </div>

      <div className="hr-card" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <input placeholder="Search worker..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: "1 1 200px" }} />
        <select value={projectF} onChange={(e) => setProjectF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={companyF} onChange={(e) => setCompanyF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Companies</option>
          {companies.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      <div ref={boardRef} className="hr-grid-3">
        {teams.map(([sup, list], idx) => {
          const color = sup === "Unassigned" ? "#6b7280" : TEAM_COLORS[idx % TEAM_COLORS.length];
          return (
            <div key={sup} className="hr-card" style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ background: color, color: "#fff", padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 15 }}>{sup}</div>
                  <div style={{ fontSize: 11, opacity: 0.85 }}>{sup === "Unassigned" ? "No Supervisor" : "Supervisor"}</div>
                </div>
                <span style={{ background: "rgba(255,255,255,0.2)", padding: "3px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700 }}>{list.length}</span>
              </div>
              <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 6, maxHeight: 360, overflowY: "auto" }}>
                {list.map((w) => (
                  <div
                    key={w.id}
                    onClick={() => isAdmin && setSelected(w)}
                    style={{
                      padding: "8px 10px",
                      borderRadius: 12,
                      background: "var(--soft)",
                      border: "1px solid var(--line)",
                      cursor: isAdmin ? "pointer" : "default",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontSize: 12,
                    }}
                  >
                    <div>
                      <strong>{w.name}</strong>
                      <div style={{ fontSize: 11, color: "var(--muted)" }}>{w.worker_id} · {w.position}</div>
                    </div>
                    <span className={`hr-pill ${isWorkerActive(w) ? "hr-pill-active" : "hr-pill-inactive"}`}>
                      {isWorkerActive(w) ? "Active" : "Inactive"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {selected && (
        <div className="hr-modal-backdrop" onClick={() => setSelected(null)}>
          <div className="hr-modal" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ fontSize: 17, fontWeight: 700 }}>{selected.name}</h3>
              <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => setSelected(null)}><X size={14} /></button>
            </div>
            <p style={{ fontSize: 12, color: "var(--muted)", marginBottom: 14 }}>
              Current Team: <strong>{selected.supervisor || "Unassigned"}</strong>
            </p>
            <label>
              Move to Team (Supervisor Name)
              <input
                list="hr-sup-list"
                value={targetSup}
                onChange={(e) => setTargetSup(e.target.value)}
                placeholder="Select or type supervisor name..."
              />
              <datalist id="hr-sup-list">
                {allSupervisors.map((s) => <option key={s} value={s} />)}
              </datalist>
            </label>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 14 }}>
              <button type="button" className="hr-btn hr-btn-danger" onClick={inactivateWorker}>Inactivate Worker</button>
              <button type="button" className="hr-btn" disabled={!targetSup.trim()} onClick={moveWorker}>Move to Team</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
