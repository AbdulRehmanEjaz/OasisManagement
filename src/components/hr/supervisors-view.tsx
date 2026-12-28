"use client";
import { useState } from "react";
import { Plus, Lock, Unlock, KeyRound, Trash2, RefreshCw, X } from "lucide-react";
import { HrProject, HrRole, HrSubmission, HrSupervisor, HrWorker, todayStr } from "@/lib/hr/types";

export default function SupervisorsView({
  isAdmin,
  projects,
  workers,
  supervisors,
  submissions,
  onRefresh,
  toast,
}: {
  isAdmin: boolean;
  projects: HrProject[];
  workers: HrWorker[];
  supervisors: HrSupervisor[];
  submissions: HrSubmission[];
  onRefresh: () => void;
  toast: (msg: string, err?: boolean) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState<HrRole>("supervisor");
  const [pin, setPin] = useState("");
  const [projectId, setProjectId] = useState(projects[0]?.id || "");
  const [saving, setSaving] = useState(false);

  const today = todayStr();
  const projMap = new Map(projects.map((p) => [p.id, p.name]));

  function generateUniquePin() {
    const used = new Set(supervisors.map((s) => s.pin));
    for (let i = 0; i < 200; i++) {
      const candidate = String(Math.floor(100 + Math.random() * 900));
      if (!used.has(candidate)) { setPin(candidate); return; }
    }
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/hr/supervisors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, role, pin, project_id: role === "supervisor" ? projectId : "" }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed");
      toast("PIN user created");
      setAdding(false);
      setName("");
      setPin("");
      onRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error", true);
    } finally { setSaving(false); }
  }

  async function toggleLock(u: HrSupervisor, locked: boolean) {
    if (!isAdmin || !u.project_id) return;
    if (locked) {
      await fetch(`/api/hr/submissions?supervisor_name=${encodeURIComponent(u.name)}&project_id=${encodeURIComponent(u.project_id)}&date=${today}`, { method: "DELETE" });
      toast(`Unlocked ${u.name} for today`);
    } else {
      await fetch("/api/hr/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ supervisor_name: u.name, project_id: u.project_id, date: today, stats: { present: 0, absent: 0, friday: 0, holiday: 0, total: 0 }, lock_only: true }),
      });
      toast(`Locked ${u.name} for today`);
    }
    onRefresh();
  }

  async function changePin(u: HrSupervisor) {
    const next = prompt(`Enter new 3-digit PIN for ${u.name}:`, u.pin);
    if (!next || next === u.pin) return;
    const res = await fetch("/api/hr/supervisors", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, pin: next.trim() }),
    });
    const d = (await res.json()) as { error?: string; reauthenticate?: boolean };
    if (!res.ok) toast(d.error || "Failed", true);
    else if (d.reauthenticate) {
      try { sessionStorage.removeItem("advacon_tab_auth_hr"); } catch {}
      window.location.replace("/hr/login");
    } else {
      toast("PIN updated — active sessions for this user have been logged out");
      onRefresh();
    }
  }

  async function toggleActive(u: HrSupervisor) {
    await fetch("/api/hr/supervisors", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, active: !u.active }),
    });
    toast(u.active ? "User deactivated" : "User activated");
    onRefresh();
  }

  async function remove(u: HrSupervisor) {
    if (!confirm(`Delete PIN user "${u.name}"?`)) return;
    const res = await fetch(`/api/hr/supervisors?id=${encodeURIComponent(u.id)}`, { method: "DELETE" });
    if (res.ok) { toast("User deleted"); onRefresh(); } else toast("Cannot delete", true);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="hr-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ fontSize: 19, fontWeight: 800 }}>PIN Access &amp; Supervisors</h2>
          <p style={{ fontSize: 12, color: "var(--muted)" }}>
            Users sign in with a unique 3-digit numeric PIN. Managers see all projects; Supervisors see only their assigned project and team.
          </p>
        </div>
        {isAdmin && (
          <button type="button" className="hr-btn" onClick={() => { generateUniquePin(); setAdding(true); }}>
            <Plus size={16} /> Add PIN User
          </button>
        )}
      </div>

      <div className="hr-grid-2">
        {supervisors.map((u) => {
          const wCount = workers.filter((w) => w.supervisor === u.name).length;
          const locked = submissions.some((s) => s.supervisor_name === u.name && s.project_id === u.project_id && s.date === today);
          return (
            <div key={u.id} className="hr-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: "50%", background: u.role === "admin" ? "#6d28d9" : "var(--teal-dark)", color: "#fff", display: "grid", placeItems: "center", fontWeight: 800 }}>
                  {u.name.slice(0, 1).toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700 }}>{u.name}</div>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>
                    {u.role === "supervisor" ? projMap.get(u.project_id) || "No Project" : "All Projects"} · {wCount} workers
                  </div>
                </div>
                <span style={{ fontFamily: "monospace", fontSize: 18, fontWeight: 800, background: "var(--soft)", padding: "4px 10px", borderRadius: 10, border: "1px solid var(--line)" }}>
                  {u.pin}
                </span>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className="hr-pill" style={{ background: u.role === "admin" ? "#f3e8ff" : "#dcfce7", color: u.role === "admin" ? "#6d28d9" : "#15803d" }}>
                  {u.role === "admin" ? "Manager" : u.role === "viewer" ? "Viewer" : "Supervisor"}
                </span>
                {u.role === "supervisor" && (
                  <span className={`hr-pill ${locked ? "hr-st-absent" : "hr-st-present"}`}>
                    {locked ? "Locked Today" : "Unlocked"}
                  </span>
                )}
                {!u.active && <span className="hr-pill hr-pill-inactive">Inactive</span>}
              </div>
              {isAdmin && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", paddingTop: 8, borderTop: "1px solid var(--line)" }}>
                  {u.role === "supervisor" && (
                    <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => toggleLock(u, locked)}>
                      {locked ? <><Unlock size={13} /> Unlock</> : <><Lock size={13} /> Lock</>}
                    </button>
                  )}
                  <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => changePin(u)}><KeyRound size={13} /> Change PIN</button>
                  <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => toggleActive(u)}>{u.active ? "Deactivate" : "Activate"}</button>
                  <button type="button" className="hr-btn hr-btn-danger hr-btn-sm" onClick={() => remove(u)}><Trash2 size={13} /></button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {adding && (
        <div className="hr-modal-backdrop" onClick={() => setAdding(false)}>
          <form className="hr-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()} onSubmit={createUser}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700 }}>Add PIN User</h3>
              <button type="button" className="hr-btn hr-btn-secondary hr-btn-sm" onClick={() => setAdding(false)}><X size={15} /></button>
            </div>
            <label>Full Name *<input required value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label>Role
              <select value={role} onChange={(e) => setRole(e.target.value as HrRole)}>
                <option value="supervisor">Supervisor</option>
                <option value="admin">Manager (Admin)</option>
                <option value="viewer">Viewer (Read-Only)</option>
              </select>
            </label>
            {role === "supervisor" && (
              <label>Assigned Project *
                <select required value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                  <option value="">Select project...</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            )}
            <label>3-Digit PIN *
              <div style={{ display: "flex", gap: 8 }}>
                <input required maxLength={3} pattern="\d{3}" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 3))} />
                <button type="button" className="hr-btn hr-btn-secondary" onClick={generateUniquePin}><RefreshCw size={14} /> Generate</button>
              </div>
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 14 }}>
              <button type="button" className="hr-btn hr-btn-secondary" onClick={() => setAdding(false)}>Cancel</button>
              <button type="submit" className="hr-btn" disabled={saving}>{saving ? "Creating..." : "Create User"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
