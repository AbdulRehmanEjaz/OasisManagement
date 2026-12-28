"use client";
import { useState } from "react";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import { HrNotificationManager, HrProject } from "@/lib/hr/types";

const EMPTY_N: Partial<HrNotificationManager> = {
  name: "", email: "", whatsapp_number: "", notify_via: "email", project_ids: [], active: true,
};

export default function NotificationsView({
  isAdmin,
  projects,
  notifications,
  onRefresh,
  toast,
}: {
  isAdmin: boolean;
  projects: HrProject[];
  notifications: HrNotificationManager[];
  onRefresh: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const [editing, setEditing] = useState<Partial<HrNotificationManager> | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing?.name?.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/hr/notifications", {
        method: editing.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing),
      });
      if (!res.ok) throw new Error("Failed");
      toast(editing.id ? "Manager updated" : "Manager added");
      setEditing(null);
      onRefresh();
    } catch {
      toast("Save failed", true);
    } finally { setSaving(false); }
  }

  async function toggleActive(m: HrNotificationManager) {
    if (!isAdmin) return;
    await fetch("/api/hr/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: m.id, active: !m.active }),
    });
    onRefresh();
  }

  async function remove(m: HrNotificationManager) {
    if (!confirm(`Delete notification manager "${m.name}"?`)) return;
    await fetch(`/api/hr/notifications?id=${encodeURIComponent(m.id)}`, { method: "DELETE" });
    toast("Deleted");
    onRefresh();
  }

  function toggleProj(id: string) {
    if (!editing) return;
    const cur = editing.project_ids || [];
    setEditing({ ...editing, project_ids: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ fontSize: 19, fontWeight: 800 }}>Notification Managers</h2>
          <p style={{ fontSize: 12, color: "var(--muted)" }}>Receive email &amp; WhatsApp summaries when attendance is submitted.</p>
        </div>
        {isAdmin && (
          <button type="button" className="hr-btn" onClick={() => setEditing({ ...EMPTY_N })}><Plus size={16} /> Add Manager</button>
        )}
      </div>

      <div className="hr-grid-2">
        {notifications.map((m) => (
          <div key={m.id} className="hr-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>{m.name}</strong>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <span className={`hr-pill ${m.active ? "hr-pill-active" : "hr-pill-inactive"}`}>{m.active ? "Active" : "Paused"}</span>
                {isAdmin && (
                  <>
                    <button type="button" className={`hr-switch${m.active ? " on" : ""}`} onClick={() => toggleActive(m)} />
                    <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => setEditing({ ...m })}><Pencil size={12} /></button>
                    <button type="button" className="hr-btn hr-btn-danger hr-btn-sm" onClick={() => remove(m)}><Trash2 size={12} /></button>
                  </>
                )}
              </div>
            </div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>
              Email: <strong>{m.email || "—"}</strong> · WhatsApp: <strong>{m.whatsapp_number || "—"}</strong> · Channel: <strong>{m.notify_via}</strong>
            </div>
            <div style={{ fontSize: 11, color: "var(--muted)" }}>
              Projects: {m.project_ids.length === 0 ? "All Projects" : m.project_ids.map((pid) => projects.find((p) => p.id === pid)?.name || pid).join(", ")}
            </div>
          </div>
        ))}
        {notifications.length === 0 && <div className="hr-card">No notification managers configured yet.</div>}
      </div>

      {editing && (
        <div className="hr-modal-backdrop" onClick={() => setEditing(null)}>
          <form className="hr-modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700 }}>{editing.id ? "Edit Manager" : "Add Manager"}</h3>
              <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => setEditing(null)}><X size={15} /></button>
            </div>
            <div className="hr-grid-2">
              <label>Name *<input required value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
              <label>Channel
                <select value={editing.notify_via || "email"} onChange={(e) => setEditing({ ...editing, notify_via: e.target.value as "email" | "whatsapp" | "both" })}>
                  <option value="email">Email</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="both">Both</option>
                </select>
              </label>
              <label>Email<input type="email" value={editing.email || ""} onChange={(e) => setEditing({ ...editing, email: e.target.value })} /></label>
              <label>WhatsApp Number<input placeholder="+966..." value={editing.whatsapp_number || ""} onChange={(e) => setEditing({ ...editing, whatsapp_number: e.target.value })} /></label>
            </div>
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Assigned Projects (leave empty for All Projects)</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {projects.map((p) => {
                  const sel = (editing.project_ids || []).includes(p.id);
                  return (
                    <button key={p.id} type="button" className={`hr-btn hr-btn-sm ${sel ? "" : "hr-btn-secondary"}`} onClick={() => toggleProj(p.id)}>
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
              <button type="button" className="hr-btn hr-btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="hr-btn" disabled={saving}>{saving ? "Saving..." : "Save"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
