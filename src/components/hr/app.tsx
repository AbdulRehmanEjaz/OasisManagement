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
  RefreshCw,
  Plus,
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
import { LgShell, type LgNavGroup } from "@/components/ui/liquid-glass";
import { SessionGuard, clearTabSession } from "@/components/ui/session-guard";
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

const NAV_META: Record<string, { label: string; subtitle: string }> = {
  dashboard: {
    label: "Attendance & Workforce",
    subtitle: "Real-time workforce & equipment presence intelligence · all projects",
  },
  projects: {
    label: "Projects",
    subtitle: "Manage active sites, client details, and project managers",
  },
  workers: {
    label: "Workers Directory",
    subtitle: "Active workforce roster, positions, supervisors, and companies",
  },
  equipment: {
    label: "Equipment Registry",
    subtitle: "Heavy machinery, drivers, plate numbers, and daily rental rates",
  },
  attendance: {
    label: "Daily Attendance",
    subtitle: "Mark, edit, and submit daily attendance for workers and equipment",
  },
  reports: {
    label: "Attendance Reports",
    subtitle: "A4 summary sheets, daily headcount breakdowns, and printable exports",
  },
  timesheet: {
    label: "Monthly Timesheet",
    subtitle: "Day-by-day monthly attendance matrix across workers and equipment",
  },
  invoice: {
    label: "Billing & Invoices",
    subtitle: "Automated monthly workforce and equipment billing statements",
  },
  "bulk-import": {
    label: "Bulk Import",
    subtitle: "Import workers and equipment in bulk from spreadsheets",
  },
  notifications: {
    label: "Notifications",
    subtitle: "Configure manager alerts via Email and WhatsApp",
  },
  "team-structure": {
    label: "Team Structure",
    subtitle: "Visual hierarchy of projects, supervisors, and assigned workers",
  },
  "full-month-import": {
    label: "Full Month Import",
    subtitle: "Import complete monthly attendance sheets at once",
  },
  supervisors: {
    label: "Supervisors & PINs",
    subtitle: "Manage supervisor PIN credentials and daily submission locks",
  },
};

export default function HrApp({ initialProfile }: { initialProfile: HrProfile }) {
  const router = useRouter();
  const [profile] = useState<HrProfile>(initialProfile);
  const [tab, setTab] = useState<string>("dashboard");
  const [month, setMonth] = useState<string>(todayStr().slice(0, 7));
  const [loading, setLoading] = useState(true);
  const [quickSearch, setQuickSearch] = useState("");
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

  const loadData = useCallback(
    async (m = month) => {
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
    },
    [month, router],
  );

  useEffect(() => {
    loadData(month);
  }, [month, loadData]);

  async function handleLogout() {
    clearTabSession("hr");
    await fetch("/api/hr/auth", { method: "DELETE" });
    try {
      localStorage.removeItem("advacon_hr_session");
    } catch {}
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
    const nonSupervisorNames = new Set<string>();
    const set = new Set<string>();
    for (const s of supervisors) {
      const name = s.name?.trim();
      if (!name) continue;
      if (s.role === "supervisor") set.add(name);
      else nonSupervisorNames.add(name.toLowerCase());
    }
    for (const w of workers) {
      const name = w.supervisor?.trim();
      if (name && !nonSupervisorNames.has(name.toLowerCase())) set.add(name);
    }
    for (const eq of equipment) {
      const name = eq.supervisor?.trim();
      if (name && !nonSupervisorNames.has(name.toLowerCase())) set.add(name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [supervisors, workers, equipment]);

  const navGroups: LgNavGroup[] = useMemo(
    () => [
      {
        title: "OVERVIEW",
        items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard }],
      },
      {
        title: "CORE WORKFORCE",
        items: [
          { id: "projects", label: "Projects", icon: FolderKanban },
          { id: "workers", label: "Workers", icon: Users },
          { id: "equipment", label: "Equipment", icon: Wrench },
          { id: "team-structure", label: "Team Structure", icon: Network },
        ],
      },
      {
        title: "TIME & ATTENDANCE",
        items: [
          { id: "attendance", label: "Attendance", icon: ClipboardCheck },
          { id: "timesheet", label: "Timesheet", icon: CalendarRange },
          { id: "reports", label: "Reports", icon: FileBarChart },
        ],
      },
      {
        title: "BILLING & IMPORTS",
        items: [
          { id: "invoice", label: "Invoice", icon: Receipt },
          { id: "bulk-import", label: "Bulk Import", icon: Upload },
          { id: "full-month-import", label: "Full Month Import", icon: CalendarPlus },
        ],
      },
      {
        title: "ADMINISTRATION",
        items: [
          { id: "supervisors", label: "Supervisors", icon: KeyRound },
          { id: "notifications", label: "Notifications", icon: Bell },
        ],
      },
    ],
    [],
  );

  if (profile.role === "supervisor") {
    return (
      <SessionGuard panel="hr">
        <div className="hr-shell">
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
          {toastMsg && (
            <div className={`hr-toast${toastMsg.err ? " error" : ""}`}>{toastMsg.text}</div>
          )}
        </div>
      </SessionGuard>
    );
  }

  const meta = NAV_META[tab] || NAV_META.dashboard;

  return (
    <SessionGuard panel="hr">
      <div className="hr-shell">
      <LgShell
        activePanel="hr"
        brandTitle="ADVACON HR"
        brandSub="MANPOWER & EQUIPMENT"
        navGroups={navGroups}
        activeNavId={tab}
        onSelectNav={setTab}
        userName={profile.name}
        userRole={profile.role === "admin" ? "HR Admin" : "Viewer (Read-Only)"}
        onLogout={handleLogout}
        searchPlaceholder="Search workers, projects, equipment…"
        searchValue={quickSearch}
        onSearchChange={(val) => {
          setQuickSearch(val);
        }}
        promoEyebrow="ACTIVE WORKFORCE"
        promoTitle={`${workers.length} Workers · ${projects.length} Projects`}
        promoActionLabel="Back to Operations Hub"
        promoHref="/"
      >
        <div className="lg-page-bar">
          <div className="lg-page-heading">
            <div className="lg-page-title-row">
              <h1>{meta.label} · Command Center</h1>
              <span className="lg-live-tag">LIVE · 2.0</span>
            </div>
            <p className="lg-page-subtitle">{meta.subtitle}</p>
          </div>
          <div className="lg-page-actions">
            <button
              type="button"
              className="lg-btn-glass"
              onClick={() => void loadData(month)}
            >
              <RefreshCw size={14} /> Refresh
            </button>
            <button
              type="button"
              className="lg-btn-primary"
              onClick={() => setTab("attendance")}
            >
              <Plus size={15} /> Mark Attendance
            </button>
          </div>
        </div>

        {loading ? (
          <div
            className="lg-glass-card"
            style={{ padding: 56, textAlign: "center", color: "var(--muted)" }}
          >
            Loading Manpower &amp; Equipment Command Center…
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
                globalSearch={quickSearch}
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
      </LgShell>
      {toastMsg && (
        <div className={`hr-toast${toastMsg.err ? " error" : ""}`}>{toastMsg.text}</div>
      )}
      </div>
    </SessionGuard>
  );
}
