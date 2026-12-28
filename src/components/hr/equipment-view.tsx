"use client";
import { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import { HrEquipment, HrProject } from "@/lib/hr/types";

const EMPTY_EQ: Partial<HrEquipment> = {
  name: "", plate_no: "", driver_name: "", driver_id: "", supervisor: "", company: "", project_id: "", daily_rate: 0, status: "active",
};

export default function EquipmentView({
  isAdmin,
  projects,
  equipment,
  companyOptions,
  supervisorOptions,
  onRefresh,
  toast,
}: {
  isAdmin: boolean;
  projects: HrProject[];
  equipment: HrEquipment[];
  companyOptions: string[];
  supervisorOptions: string[];
  onRefresh: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const [search, setSearch] = useState("");
  const [projectF, setProjectF] = useState("all");
  const [companyF, setCompanyF] = useState("all");
  const [editing, setEditing] = useState<Partial<HrEquipment> | null>(null);
  const [saving, setSaving] = useState(false);

  const projMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const companies = useMemo(() => Array.from(new Set(equipment.map((e) => e.company).filter(Boolean))).sort(), [equipment]);

  const filtered = useMemo(() => {
    return equipment.filter((e) => {
      if (projectF !== "all" && e.project_id !== projectF) return false;
      if (companyF !== "all" && e.company !== companyF) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return [e.name, e.plate_no, e.driver_name, e.driver_id, e.supervisor, e.company].some((v) => (v || "").toLowerCase().includes(q));
      }
      return true;
    });
  }, [equipment, projectF, companyF, search]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing?.name?.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/hr/equipment", {
        method: editing.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      toast(editing.id ? "Equipment updated" : "Equipment added");
      setEditing(null);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", true);
    } finally {
      setSaving(false);
    }
  }

  async function remove(eq: HrEquipment) {
    if (!confirm(`Delete equipment "${eq.name}"?`)) return;
    const res = await fetch(`/api/hr/equipment?id=${encodeURIComponent(eq.id)}`, { method: "DELETE" });
    if (res.ok) { toast("Equipment deleted"); onRefresh(); }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ fontSize: 19, fontWeight: 800 }}>Equipment</h2>
          <p style={{ fontSize: 12, color: "var(--muted)" }}>{equipment.length} units registered · {filtered.length} shown</p>
        </div>
        {isAdmin && (
          <button type="button" className="hr-btn" onClick={() => setEditing({ ...EMPTY_EQ })}><Plus size={16} /> Add Equipment</button>
        )}
      </div>

      <div className="hr-card" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <input placeholder="Search equipment, plate, driver..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: "1 1 220px" }} />
        <select value={projectF} onChange={(e) => setProjectF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={companyF} onChange={(e) => setCompanyF(e.target.value)} style={{ width: "auto" }}>
          <option value="all">All Companies</option>
          {companies.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      <div className="hr-table-wrap">
        <table className="hr-table">
          <thead>
            <tr><th>Name</th><th>Plate No</th><th>Driver</th><th>Driver ID</th><th>Supervisor</th><th>Company</th><th>Project</th><th>Daily Rate</th><th>Status</th>{isAdmin && <th>Actions</th>}</tr>
          </thead>
          <tbody>
            {filtered.map((eq) => (
              <tr key={eq.id}>
                <td><strong>{eq.name}</strong></td>
                <td>{eq.plate_no || "—"}</td>
                <td>{eq.driver_name || "—"}</td>
                <td>{eq.driver_id || "—"}</td>
                <td>{eq.supervisor || "—"}</td>
                <td>{eq.company || "—"}</td>
                <td>{projMap.get(eq.project_id) || "—"}</td>
                <td><strong>{eq.daily_rate} SAR</strong></td>
                <td><span className={`hr-pill ${eq.status === "active" ? "hr-pill-active" : "hr-pill-inactive"}`}>{eq.status}</span></td>
                {isAdmin && (
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => setEditing({ ...eq })}><Pencil size={12} /></button>
                      <button type="button" className="hr-btn hr-btn-danger hr-btn-sm" onClick={() => remove(eq)}><Trash2 size={12} /></button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={10} style={{ textAlign: "center", color: "var(--muted)" }}>No equipment found.</td></tr>}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="hr-modal-backdrop" onClick={() => setEditing(null)}>
          <form className="hr-modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700 }}>{editing.id ? "Edit Equipment" : "Add Equipment"}</h3>
              <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => setEditing(null)}><X size={15} /></button>
            </div>
            <div className="hr-grid-2">
              <label>Equipment Name *<input required value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
              <label>Plate No<input value={editing.plate_no || ""} onChange={(e) => setEditing({ ...editing, plate_no: e.target.value })} /></label>
              <label>Driver Name<input value={editing.driver_name || ""} onChange={(e) => setEditing({ ...editing, driver_name: e.target.value })} /></label>
              <label>Driver ID<input value={editing.driver_id || ""} onChange={(e) => setEditing({ ...editing, driver_id: e.target.value })} /></label>
              <label>Supervisor
                <select value={editing.supervisor || ""} onChange={(e) => setEditing({ ...editing, supervisor: e.target.value })}>
                  <option value="">Unassigned</option>
                  {editing.supervisor && !supervisorOptions.includes(editing.supervisor) && (
                    <option value={editing.supervisor}>{editing.supervisor}</option>
                  )}
                  {supervisorOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label>Company
                <select value={editing.company || ""} onChange={(e) => setEditing({ ...editing, company: e.target.value })}>
                  <option value="">Unassigned</option>
                  {editing.company && !companyOptions.includes(editing.company) && (
                    <option value={editing.company}>{editing.company}</option>
                  )}
                  {companyOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label>Project
                <select value={editing.project_id || ""} onChange={(e) => setEditing({ ...editing, project_id: e.target.value })}>
                  <option value="">Unassigned</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <label>Daily Rate (SAR)<input type="number" min={0} step="any" value={editing.daily_rate ?? 0} onChange={(e) => setEditing({ ...editing, daily_rate: Number(e.target.value) })} /></label>
              <label>Status
                <select value={editing.status || "active"} onChange={(e) => setEditing({ ...editing, status: e.target.value as "active" | "inactive" })}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 12 }}>
              <button type="button" className="hr-btn hr-btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="hr-btn" disabled={saving}>{saving ? "Saving..." : "Save Equipment"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
