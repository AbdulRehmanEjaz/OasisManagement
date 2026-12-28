"use client";
import { useState } from "react";
import { Plus, Pencil, Trash2, MapPin, Building2, User, Calendar, X } from "lucide-react";
import { HrEquipment, HrProject, HrWorker } from "@/lib/hr/types";

const EMPTY: Partial<HrProject> = {
  name: "", location: "", client: "", project_manager: "", project_manager_designation: "", start_date: "", end_date: "", status: "active",
};

export default function ProjectsView({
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
  const [editing, setEditing] = useState<Partial<HrProject> | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing?.name?.trim()) return;
    setSaving(true);
    try {
      const method = editing.id ? "PATCH" : "POST";
      const res = await fetch("/api/hr/projects", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      toast(editing.id ? "Project updated" : "Project created");
      setEditing(null);
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", true);
    } finally {
      setSaving(false);
    }
  }

  async function remove(p: HrProject) {
    if (!confirm(`Delete project "${p.name}"?`)) return;
    const res = await fetch(`/api/hr/projects?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
    if (res.ok) { toast("Project deleted"); onRefresh(); } else toast("Failed to delete", true);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ fontSize: 19, fontWeight: 800 }}>Projects</h2>
          <p style={{ fontSize: 12, color: "var(--muted)" }}>{projects.length} projects registered</p>
        </div>
        {isAdmin && (
          <button type="button" className="hr-btn" onClick={() => setEditing({ ...EMPTY })}>
            <Plus size={16} /> Add Project
          </button>
        )}
      </div>

      <div className="hr-grid-3">
        {projects.map((p) => {
          const wCount = workers.filter((w) => w.project_id === p.id).length;
          const eCount = equipment.filter((e) => e.project_id === p.id).length;
          return (
            <div key={p.id} className="hr-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                <h3 style={{ fontSize: 16, fontWeight: 700 }}>{p.name}</h3>
                <span className={`hr-pill ${p.status === "active" ? "hr-pill-active" : p.status === "on_hold" ? "hr-pill-inactive" : "hr-st-unmarked"}`}>
                  {p.status}
                </span>
              </div>
              {p.location && <div style={{ fontSize: 12, color: "var(--muted)", display: "flex", gap: 6, alignItems: "center" }}><MapPin size={13} /> {p.location}</div>}
              {p.client && <div style={{ fontSize: 12, color: "var(--muted)", display: "flex", gap: 6, alignItems: "center" }}><Building2 size={13} /> {p.client}</div>}
              {p.project_manager && <div style={{ fontSize: 12, color: "var(--muted)", display: "flex", gap: 6, alignItems: "center" }}><User size={13} /> {p.project_manager} {p.project_manager_designation ? `(${p.project_manager_designation})` : ""}</div>}
              {(p.start_date || p.end_date) && <div style={{ fontSize: 12, color: "var(--muted)", display: "flex", gap: 6, alignItems: "center" }}><Calendar size={13} /> {p.start_date || "—"} → {p.end_date || "—"}</div>}
              <div style={{ display: "flex", gap: 8, marginTop: 6, paddingTop: 10, borderTop: "1px solid var(--line)", alignItems: "center" }}>
                <span className="hr-pill hr-st-present">{wCount} Workers</span>
                <span className="hr-pill hr-st-friday">{eCount} Equipment</span>
                {isAdmin && (
                  <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
                    <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => setEditing({ ...p })}><Pencil size={13} /></button>
                    <button type="button" className="hr-btn hr-btn-danger hr-btn-sm" onClick={() => remove(p)}><Trash2 size={13} /></button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {projects.length === 0 && <div className="hr-card">No projects yet. Click &quot;Add Project&quot; to create one.</div>}
      </div>

      {editing && (
        <div className="hr-modal-backdrop" onClick={() => setEditing(null)}>
          <form className="hr-modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700 }}>{editing.id ? "Edit Project" : "Add Project"}</h3>
              <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => setEditing(null)}><X size={15} /></button>
            </div>
            <div className="hr-grid-2">
              <label>Project Name *<input required value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
              <label>Status
                <select value={editing.status || "active"} onChange={(e) => setEditing({ ...editing, status: e.target.value as HrProject["status"] })}>
                  <option value="active">Active</option>
                  <option value="on_hold">On Hold</option>
                  <option value="completed">Completed</option>
                </select>
              </label>
              <label>Location<input value={editing.location || ""} onChange={(e) => setEditing({ ...editing, location: e.target.value })} /></label>
              <label>Client<input value={editing.client || ""} onChange={(e) => setEditing({ ...editing, client: e.target.value })} /></label>
              <label>Project Manager<input value={editing.project_manager || ""} onChange={(e) => setEditing({ ...editing, project_manager: e.target.value })} /></label>
              <label>Manager Designation<input value={editing.project_manager_designation || ""} onChange={(e) => setEditing({ ...editing, project_manager_designation: e.target.value })} /></label>
              <label>Start Date<input type="date" value={editing.start_date || ""} onChange={(e) => setEditing({ ...editing, start_date: e.target.value })} /></label>
              <label>End Date<input type="date" value={editing.end_date || ""} onChange={(e) => setEditing({ ...editing, end_date: e.target.value })} /></label>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 12 }}>
              <button type="button" className="hr-btn hr-btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="hr-btn" disabled={saving}>{saving ? "Saving..." : "Save Project"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
