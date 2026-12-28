"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FolderKanban,
  Users,
  Wrench,
  ClipboardCheck,
  FileBarChart,
  CalendarRange,
  Receipt,
  Upload,
  Bell,
  Network,
  CalendarPlus,
  KeyRound,
  LogOut,
  ArrowLeft,
} from "lucide-react";
import {
  HrAttendance,
  HrCompany,
  HrEquipment,
  HrEquipmentAttendance,
  HrNotificationManager,
  HrProfile,
  HrProject,
  HrSubmission,
  HrSupervisor,
  HrWorker,
  todayStr,
} from "@/lib/hr/types";
import DashboardView from "./dashboard-view";
import ProjectsView from "./projects-view";
import WorkersView from "./workers-view";
import EquipmentView from "./equipment-view";
import AttendanceView from "./attendance-view";
import ReportsView from "./reports-view";
import TimesheetView from "./timesheet-view";
import InvoiceView from "./invoice-view";
import { BulkImportView, FullMonthImportView } from "./imports-view";
import NotificationsView from "./notifications-view";
import TeamStructureView from "./team-structure-view";
import SupervisorsView from "./supervisors-view";
import SupervisorAttendanceView from "./supervisor-attendance";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "workers", label: "Workers", icon: Users },
  { id: "equipment", label: "Equipment", icon: Wrench },
  { id: "attendance", label: "Attendance", icon: ClipboardCheck },
  { id: "reports", label: "Reports", icon: FileBarChart },
  { id: "timesheet", label: "Timesheet", icon: CalendarRange },
  { id: "invoice", label: "Invoice", icon: Receipt },
  { id: "bulk-import", label: "Bulk Import", icon: Upload },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "team-structure", label: "Team Structure", icon: Network },
  { id: "full-month-import", label: "Full Month Import", icon: CalendarPlus },
  { id: "supervisors", label: "Supervisors", icon: KeyRound },
] as const;

export default function HrApp({ initialProfile }: { initialProfile: HrProfile }) {
  const router = useRouter();
  const [profile] = useState<HrProfile>(initialProfile);
  const [tab, setTab] = useState<string>("dashboard");
  const [month, setMonth] = useState<string>(todayStr().slice(0, 7));
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState<{ text: string; err?: boolean } | null>(null);

  const [projects, setProjects] = useState<HrProject[]>([]);
  const [companies, setCompanies] = useState<HrCompany[]>([]);
  const [workers, setWorkers] = useState<HrWorker[]>([]);
  const [equipment, setEquipment] = useState<HrEquipment[]>([]);
  const [attendance, setAttendance] = useState<HrAttendance[]>([]);
  const [equipmentAttendance, setEquipmentAttendance] = useState<HrEquipmentAttendance[]>([]);
  const [supervisors, setSupervisors] = useState<HrSupervisor[]>([]);
  const [notifications, setNotifications] = useState<HrNotificationManager[]>([]);
  const [submissions, setSubmissions] = useState<HrSubmission[]>([]);

  const toast = useCallback((text: string, err?: boolean) => {
    setToastMsg({ text, err });
    setTimeout(() => setToastMsg((prev) => (prev?.text === text ? null : prev)), 3200);
  }, []);

  const loadData = useCallback(async (m = month) => {
    try {
      const res = await fetch(`/api/hr/bootstrap?month=${encodeURIComponent(m)}`);
      if (res.status === 401) {
        router.push("/hr/login");
        return;
      }
      if (!res.ok) return;
      const d = (await res.json()) as {
        projects: HrProject[];
        companies: HrCompany[];
        workers: HrWorker[];
        equipment: HrEquipment[];
        attendance: HrAttendance[];
        equipmentAttendance: HrEquipmentAttendance[];
        supervisors: HrSupervisor[];
        notifications: HrNotificationManager[];
        submissions: HrSubmission[];
      };
      setProjects(d.projects || []);
      setCompanies(d.companies || []);
      setWorkers(d.workers || []);
      setEquipment(d.equipment || []);
      setAttendance(d.attendance || []);
      setEquipmentAttendance(d.equipmentAttendance || []);
      setSupervisors(d.supervisors || []);
      setNotifications(d.notifications || []);
      setSubmissions(d.submissions || []);
    } finally {
      setLoading(false);
    }
  }, [month, router]);

  useEffect(() => {
    loadData(month);
  }, [month, loadData]);

  async function handleLogout() {
    await fetch("/api/hr/auth", { method: "DELETE" });
    try { localStorage.removeItem("advacon_hr_session"); } catch {}
    router.push("/hr/login");
    router.refresh();
  }

  const isAdmin = profile.role === "admin";

  const companyOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of companies) if (c.name?.trim()) set.add(c.name.trim());
    for (const w of workers) if (w.company?.trim()) set.add(w.company.trim());
    for (const eq of equipment) if (eq.company?.trim()) set.add(eq.company.trim());
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [companies, workers, equipment]);

  const supervisorOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of supervisors) if (s.name?.trim()) set.add(s.name.trim());
    for (const w of workers) if (w.supervisor?.trim()) set.add(w.supervisor.trim());
    for (const eq of equipment) if (eq.supervisor?.trim()) set.add(eq.supervisor.trim());
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [supervisors, workers, equipment]);

  if (profile.role === "supervisor") {
    return (
      <div className="hr-shell">
        <div className="hr-watermark" />
        <SupervisorAttendanceView
          profile={profile}
          projects={projects}
          workers={workers}
          equipment={equipment}
          attendance={attendance}
          equipmentAttendance={equipmentAttendance}
          submissions={submissions}
          loading={loading}
          onRefresh={() => loadData(month)}
          onLogout={handleLogout}
          toast={toast}
        />
        {toastMsg && <div className={`hr-toast${toastMsg.err ? " error" : ""}`}>{toastMsg.text}</div>}
      </div>
    );
  }

  const firstName = profile.name.split(" ")[0] || profile.name;
  const activeNav = NAV_ITEMS.find((n) => n.id === tab);

  return (
    <div className="hr-shell">
      <div className="hr-watermark" />
      <div className="kpi-app">
        <header className="kpi-app-header">
          <a href="/" className="kpi-brand" title="Back to Operations Hub">
            <img src="/branding/advacon-alula-oasis-transparent.png" alt="ADVACON" />
          </a>
          <div className="kpi-app-title">
            <span>MANPOWER &amp; EQUIPMENT MANAGEMENT</span>
            <h1>{activeNav?.label || "Dashboard"}</h1>
            <p>Welcome back, {firstName} · ADVACON Workforce &amp; Equipment Attendance</p>
          </div>
          <div className="kpi-account">
            <strong>{profile.name}</strong>
            <small>{profile.role === "admin" ? "Manager (Admin)" : "Viewer (Read-Only)"}</small>
            <button type="button" onClick={handleLogout} title="Logout">
              <LogOut size={16} /> Logout
            </button>
          </div>
        </header>

        <nav className="kpi-app-nav" aria-label="Manpower & Equipment navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={tab === item.id ? "page" : undefined}
                onClick={() => setTab(item.id)}
              >
                <Icon size={16} /> {item.label}
              </button>
            );
          })}
          <div className="kpi-nav-actions">
            <button type="button" onClick={() => router.push("/")}>
              <ArrowLeft size={15} /> Operations Hub
            </button>
          </div>
        </nav>

        <main>
          {loading ? (
            <div className="hr-card" style={{ padding: 50, textAlign: "center", color: "var(--muted)" }}>
              Loading Manpower &amp; Equipment workspace…
            </div>
          ) : (
            <>
              {tab === "dashboard" && (
                <DashboardView
                  isAdmin={isAdmin}
                  projects={projects}
                  companies={companies}
                  workers={workers}
                  equipment={equipment}
                  attendance={attendance}
                  equipmentAttendance={equipmentAttendance}
                  onNavigate={setTab}
                  onRefresh={() => loadData(month)}
                  toast={toast}
                />
              )}
              {tab === "projects" && (
                <ProjectsView
                  isAdmin={isAdmin}
                  projects={projects}
                  workers={workers}
                  equipment={equipment}
                  onRefresh={() => loadData(month)}
                  toast={toast}
                />
              )}
              {tab === "workers" && (
                <WorkersView
                  isAdmin={isAdmin}
                  projects={projects}
                  workers={workers}
                  attendance={attendance}
                  companyOptions={companyOptions}
                  supervisorOptions={supervisorOptions}
                  onRefresh={() => loadData(month)}
                  toast={toast}
                />
              )}
              {tab === "equipment" && (
                <EquipmentView
                  isAdmin={isAdmin}
                  projects={projects}
                  equipment={equipment}
                  companyOptions={companyOptions}
                  supervisorOptions={supervisorOptions}
                  onRefresh={() => loadData(month)}
                  toast={toast}
                />
              )}
              {tab === "attendance" && (
                <AttendanceView
                  isAdmin={isAdmin}
                  projects={projects}
                  workers={workers}
                  equipment={equipment}
                  attendance={attendance}
                  equipmentAttendance={equipmentAttendance}
                  onRefresh={() => loadData(month)}
                  toast={toast}
                />
              )}
              {tab === "reports" && (
                <ReportsView
                  projects={projects}
                  workers={workers}
                  equipment={equipment}
                  attendance={attendance}
                  equipmentAttendance={equipmentAttendance}
                />
              )}
              {tab === "timesheet" && (
                <TimesheetView
                  projects={projects}
                  workers={workers}
                  equipment={equipment}
                  attendance={attendance}
                  equipmentAttendance={equipmentAttendance}
                  month={month}
                  onMonthChange={setMonth}
                />
              )}
              {tab === "invoice" && (
                <InvoiceView
                  isAdmin={isAdmin}
                  projects={projects}
                  workers={workers}
                  equipment={equipment}
                  attendance={attendance}
                  equipmentAttendance={equipmentAttendance}
                  month={month}
                  onMonthChange={setMonth}
                  onRefresh={() => loadData(month)}
                  toast={toast}
                />
              )}
              {tab === "bulk-import" && (
                <BulkImportView
                  isAdmin={isAdmin}
                  projects={projects}
                  workers={workers}
                  equipment={equipment}
                  onRefresh={() => loadData(month)}
                  toast={toast}
                />
              )}
              {tab === "notifications" && (
                <NotificationsView
                  isAdmin={isAdmin}
                  projects={projects}
                  notifications={notifications}
                  onRefresh={() => loadData(month)}
                  toast={toast}
                />
              )}
              {tab === "team-structure" && (
                <TeamStructureView
                  isAdmin={isAdmin}
                  projects={projects}
                  workers={workers}
                  onRefresh={() => loadData(month)}
                  toast={toast}
                />
              )}
              {tab === "full-month-import" && (
                <FullMonthImportView
                  isAdmin={isAdmin}
                  projects={projects}
                  workers={workers}
                  onRefresh={() => loadData(month)}
                  toast={toast}
                />
              )}
              {tab === "supervisors" && (
                <SupervisorsView
                  isAdmin={isAdmin}
                  projects={projects}
                  workers={workers}
                  supervisors={supervisors}
                  submissions={submissions}
                  onRefresh={() => loadData(month)}
                  toast={toast}
                />
              )}
            </>
          )}
        </main>
      </div>
      {toastMsg && <div className={`hr-toast${toastMsg.err ? " error" : ""}`}>{toastMsg.text}</div>}
    </div>
  );
}
