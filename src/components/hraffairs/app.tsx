"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  FileBadge2,
  FileCheck2,
  FileText,
  Landmark,
  LayoutDashboard,
  Plane,
  Plus,
  Printer,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  VACATION_STATUSES,
  emptyVacationForm,
  formatDisplayDate,
  leaveTypeSummary,
  nextVacationCode,
  type DirectoryEmployee,
  type VacationRequestFormValues,
  type VacationRequestItem,
  type VacationStatus,
} from "@/lib/hraffairs/helpers";
import {
  LgHeroBanner,
  LgShell,
  LgSparkCard,
  type LgNavGroup,
} from "@/components/ui/liquid-glass";
import { SessionGuard, clearTabSession } from "@/components/ui/session-guard";
import VacationRequestForm from "./vacation-form";

type Profile = { role: "admin" | "viewer"; full_name: string };

type View =
  | { kind: "hub" }
  | { kind: "vacations" }
  | { kind: "vacation-form"; id: string | null };

function badgeClass(status: VacationStatus) {
  if (status === "Approved") return "hra-badge hra-badge-approved";
  if (status === "Rejected") return "hra-badge hra-badge-rejected";
  if (status === "Draft") return "hra-badge hra-badge-draft";
  return "hra-badge hra-badge-pending";
}

function itemToFormValues(item: VacationRequestItem): VacationRequestFormValues {
  const { id: _id, created_at: _c, updated_at: _u, ...rest } = item;
  return {
    ...rest,
    leave_types: [...item.leave_types],
    travel_rows: [
      { ...item.travel_rows[0] },
      { ...item.travel_rows[1] },
      { ...item.travel_rows[2] },
    ],
  };
}

export default function HrAffairsApp({ profile }: { profile: Profile }) {
  const isAdmin = profile.role === "admin";
  const [requests, setRequests] = useState<VacationRequestItem[]>([]);
  const [employees, setEmployees] = useState<DirectoryEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>({ kind: "hub" });
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [formValues, setFormValues] = useState<VacationRequestFormValues>(() =>
    emptyVacationForm("VAC-001"),
  );
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<VacationRequestItem | null>(
    null,
  );
  const [toast, setToast] = useState<{
    type: "ok" | "err";
    msg: string;
  } | null>(null);

  const showToast = useCallback((type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 3400);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [vacRes, empRes] = await Promise.all([
        fetch("/api/hraffairs/vacations", { cache: "no-store" }),
        fetch("/api/hraffairs/employees", { cache: "no-store" }),
      ]);
      if (vacRes.status === 401) {
        location.href = "/hraffairs/login";
        return;
      }
      const vacData = await vacRes.json();
      if (!vacRes.ok) {
        throw new Error(vacData.error || "Failed to load vacation requests.");
      }
      setRequests(vacData.requests || []);
      if (empRes.ok) {
        const empData = await empRes.json();
        setEmployees(empData.employees || []);
      }
    } catch (e) {
      showToast("err", (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const total = requests.length;
    const pending = requests.filter((r) => r.status === "Pending").length;
    const approved = requests.filter((r) => r.status === "Approved").length;
    const rejected = requests.filter((r) => r.status === "Rejected").length;
    const draft = requests.filter((r) => r.status === "Draft").length;
    const totalDays = requests.reduce((sum, r) => {
      const n = Number(r.number_of_days);
      return Number.isFinite(n) && n > 0 ? sum + n : sum;
    }, 0);
    return { total, pending, approved, rejected, draft, totalDays };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        r.request_code,
        r.employee_name,
        r.employee_name_ar,
        r.employee_id,
        r.job_title,
        r.department_site,
        r.reason_for_leave,
        leaveTypeSummary(r.leave_types, r.other_leave_type),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [requests, searchQuery, statusFilter]);

  function openNewVacationForm() {
    setFormValues(emptyVacationForm(nextVacationCode(requests)));
    setView({ kind: "vacation-form", id: null });
  }

  function openExistingVacationForm(item: VacationRequestItem) {
    setFormValues(itemToFormValues(item));
    setView({ kind: "vacation-form", id: item.id });
  }

  function openDuplicateVacationForm(item: VacationRequestItem) {
    const copy = itemToFormValues(item);
    copy.request_code = nextVacationCode(requests);
    copy.status = "Pending";
    copy.employee_sign = "";
    copy.employee_sign_img = "";
    copy.employee_sign_date = "";
    copy.supervisor_sign = "";
    copy.supervisor_sign_img = "";
    copy.supervisor_sign_date = "";
    copy.manager_approval = "";
    copy.manager_approval_img = "";
    copy.manager_approval_date = "";
    setFormValues(copy);
    setView({ kind: "vacation-form", id: null });
    showToast("ok", `Duplicated from ${item.request_code} as ${copy.request_code}`);
  }

  function openAndPrint(item: VacationRequestItem) {
    setFormValues(itemToFormValues(item));
    setView({ kind: "vacation-form", id: item.id });
    setTimeout(() => window.print(), 220);
  }

  async function handleSaveForm() {
    if (!isAdmin) return;
    setSaving(true);
    try {
      const isEditing = view.kind === "vacation-form" && Boolean(view.id);
      const payload = isEditing
        ? { action: "update", id: view.id, request: formValues }
        : { action: "create", request: formValues };

      const res = await fetch("/api/hraffairs/vacations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save vacation request.");

      const saved: VacationRequestItem = data.request;
      setRequests((prev) => {
        const exists = prev.some((r) => r.id === saved.id);
        return exists
          ? prev.map((r) => (r.id === saved.id ? saved : r))
          : [saved, ...prev];
      });
      setFormValues(itemToFormValues(saved));
      setView({ kind: "vacation-form", id: saved.id });
      showToast(
        "ok",
        isEditing
          ? `Updated ${saved.request_code}`
          : `Saved ${saved.request_code}`,
      );
    } catch (e) {
      showToast("err", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(
    item: VacationRequestItem,
    status: VacationStatus,
  ) {
    if (!isAdmin) return;
    const prevSnapshot = requests;
    setRequests((prev) =>
      prev.map((r) => (r.id === item.id ? { ...r, status } : r)),
    );
    try {
      const res = await fetch("/api/hraffairs/vacations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "status", id: item.id, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status.");
      setRequests((prev) =>
        prev.map((r) => (r.id === item.id ? data.request : r)),
      );
      showToast("ok", `${item.request_code} marked ${status}`);
    } catch (e) {
      setRequests(prevSnapshot);
      showToast("err", (e as Error).message);
    }
  }

  async function handleDeleteConfirmed() {
    if (!deleteTarget || !isAdmin) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      const res = await fetch("/api/hraffairs/vacations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: target.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete request.");
      setRequests((prev) => prev.filter((r) => r.id !== target.id));
      showToast("ok", `Deleted ${target.request_code}`);
      if (view.kind === "vacation-form" && view.id === target.id) {
        setView({ kind: "vacations" });
      }
    } catch (e) {
      showToast("err", (e as Error).message);
    }
  }

  async function handleLogout() {
    clearTabSession("hraffairs");
    await fetch("/api/hraffairs/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    location.href = "/hraffairs/login";
  }

  const navGroups: LgNavGroup[] = [
    {
      title: "Employee Affairs",
      items: [
        { id: "hub", label: "Affairs Hub", icon: LayoutDashboard },
        {
          id: "vacations",
          label: "Vacation Requests",
          icon: Plane,
          badge: stats.pending || undefined,
        },
        ...(isAdmin
          ? [
              {
                id: "new-vacation",
                label: "New Leave Form",
                icon: FileText,
              },
            ]
          : []),
      ],
    },
    {
      title: "Upcoming Modules",
      items: [
        { id: "loans-soon", label: "Loan Requests (Soon)", icon: Landmark },
        { id: "noc-soon", label: "Salary / NOC (Soon)", icon: FileBadge2 },
      ],
    },
  ];

  const activeNavId =
    view.kind === "hub"
      ? "hub"
      : view.kind === "vacations"
        ? "vacations"
        : view.id === null
          ? "new-vacation"
          : "vacations";

  function handleSelectNav(id: string) {
    if (id === "hub") {
      setView({ kind: "hub" });
    } else if (id === "vacations") {
      setView({ kind: "vacations" });
    } else if (id === "new-vacation") {
      openNewVacationForm();
    } else if (id === "loans-soon" || id === "noc-soon") {
      setView({ kind: "hub" });
      showToast("ok", "Loan & Certificate modules are planned next in HR Affairs.");
    }
  }

  const approvalRate =
    stats.total > 0 ? Math.round((stats.approved / stats.total) * 100) : 0;
  const pendingRate =
    stats.total > 0 ? Math.round((stats.pending / stats.total) * 100) : 0;

  return (
    <SessionGuard panel="hraffairs">
      <LgShell
        activePanel="hraffairs"
        brandTitle="HR Affairs"
        brandSub="EMPLOYEE SERVICES · ADVACON"
        navGroups={navGroups}
        activeNavId={activeNavId}
        onSelectNav={handleSelectNav}
        userName={profile.full_name}
        userRole={isAdmin ? "Administrator" : "Read-Only Viewer"}
        onLogout={handleLogout}
        searchPlaceholder="Search employee, ref code, leave type…"
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          if (val.trim() && view.kind === "hub") {
            setView({ kind: "vacations" });
          }
        }}
        promoEyebrow="OPERATIONS CONTROL"
        promoTitle="6 Connected Panels"
      >
        {/* ================= HUB OVERVIEW ================= */}
        {view.kind === "hub" && (
          <>
            <div className="lg-page-bar">
              <div className="lg-page-heading">
                <div className="lg-page-title-row">
                  <h1>HR &amp; Employee Affairs</h1>
                  <span className="lg-live-tag">PANEL 06 · LIVE</span>
                </div>
                <p className="lg-page-subtitle">
                  Digital bilingual employee request forms — Leave &amp; Travel Requests, Loans, Certificates &amp; Approvals.
                </p>
              </div>
              <div className="lg-page-actions">
                <button
                  type="button"
                  className="lg-btn-glass"
                  onClick={() => setView({ kind: "vacations" })}
                >
                  <Plane size={15} /> All Vacation Requests
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    className="lg-btn-primary"
                    onClick={openNewVacationForm}
                  >
                    <Plus size={15} /> New Vacation Form
                  </button>
                )}
              </div>
            </div>

            <LgHeroBanner
              liveText="LIVE · EMPLOYEE AFFAIRS COMMAND CENTER"
              headline="Employee Affairs & Official Digital Forms"
              subtitle="Fill, digitally sign, store in D1, and print 100% exact bilingual ADVACON Contracting forms on single-page A4."
              rings={[
                { value: approvalRate, label: "Approved", color: "#16a34a" },
                { value: pendingRate, label: "Pending", color: "#f59e0b" },
              ]}
            />

            {/* Employee Affairs Service Cards — Vacation Requests Card FIRST */}
            <section aria-label="Employee Affairs Services">
              <div className="lg-card-head" style={{ marginBottom: 10 }}>
                <div className="lg-card-head-left">
                  <h3>Employee Affairs Forms &amp; Services</h3>
                  <span className="lg-realtime-pill">1 ACTIVE · 3 PLANNED</span>
                </div>
              </div>

              <div className="hra-services-grid">
                {/* CARD 1: VACATION REQUESTS CARD (FIRST & ACTIVE) */}
                <article
                  className="hra-service-card is-active"
                  onClick={() => setView({ kind: "vacations" })}
                >
                  <div
                    className="hra-service-strip"
                    style={{
                      background:
                        "linear-gradient(135deg, #be123c 0%, #e11d48 100%)",
                    }}
                  />
                  <div className="hra-service-body">
                    <div className="hra-service-top">
                      <div
                        className="hra-service-icon"
                        style={{ background: "#ffe4e6", color: "#be123c" }}
                      >
                        <Plane size={20} />
                      </div>
                      <span className="hra-service-pill live">● Live Form</span>
                    </div>
                    <h4 className="hra-service-title">Vacation Requests</h4>
                    <div className="hra-service-ar" dir="rtl">
                      طلب إجازة — Leave &amp; Travel Request
                    </div>
                    <p className="hra-service-desc">
                      100% exact digital ADVACON Contracting Leave &amp; Travel Request form with bilingual fields, travel sector, digital signatures &amp; A4 PDF print.
                    </p>
                    <div className="hra-service-stats">
                      <span className="hra-service-chip">
                        {stats.total} Total
                      </span>
                      <span className="hra-service-chip pending">
                        {stats.pending} Pending
                      </span>
                      <span className="hra-service-chip approved">
                        {stats.approved} Approved
                      </span>
                    </div>
                    <div
                      className="hra-service-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isAdmin && (
                        <button
                          type="button"
                          className="lg-btn-primary"
                          style={{ flex: 1, minHeight: 34, padding: "5px 12px" }}
                          onClick={openNewVacationForm}
                        >
                          <Plus size={14} /> Open Digital Form
                        </button>
                      )}
                      <button
                        type="button"
                        className="lg-btn-glass"
                        style={{ minHeight: 34, padding: "5px 12px" }}
                        onClick={() => setView({ kind: "vacations" })}
                      >
                        View ({stats.total})
                      </button>
                    </div>
                  </div>
                </article>

                {/* CARD 2: EMPLOYEE LOAN FORM (UPCOMING) */}
                <article className="hra-service-card is-soon">
                  <div
                    className="hra-service-strip"
                    style={{
                      background:
                        "linear-gradient(135deg, #044885 0%, #0d69bd 100%)",
                    }}
                  />
                  <div className="hra-service-body">
                    <div className="hra-service-top">
                      <div
                        className="hra-service-icon"
                        style={{ background: "#dbeafe", color: "#044885" }}
                      >
                        <Landmark size={20} />
                      </div>
                      <span className="hra-service-pill soon">Coming Soon</span>
                    </div>
                    <h4 className="hra-service-title">Loan Requests</h4>
                    <div className="hra-service-ar" dir="rtl">
                      طلب سلفة / قرض موظف
                    </div>
                    <p className="hra-service-desc">
                      Employee salary advance and personal loan digital forms with installment schedules and finance approval.
                    </p>
                  </div>
                </article>

                {/* CARD 3: SALARY CERTIFICATE / NOC (UPCOMING) */}
                <article className="hra-service-card is-soon">
                  <div
                    className="hra-service-strip"
                    style={{
                      background:
                        "linear-gradient(135deg, #0f766e 0%, #14b8a6 100%)",
                    }}
                  />
                  <div className="hra-service-body">
                    <div className="hra-service-top">
                      <div
                        className="hra-service-icon"
                        style={{ background: "#ccfbf1", color: "#0f766e" }}
                      >
                        <FileBadge2 size={20} />
                      </div>
                      <span className="hra-service-pill soon">Coming Soon</span>
                    </div>
                    <h4 className="hra-service-title">
                      Salary Certificate &amp; NOC
                    </h4>
                    <div className="hra-service-ar" dir="rtl">
                      تعريف بالراتب وشهادة عدم ممانعة
                    </div>
                    <p className="hra-service-desc">
                      Official HR letters, bank salary introductions, embassy letters, and No Objection Certificates.
                    </p>
                  </div>
                </article>

                {/* CARD 4: CLEARANCE & EXIT (UPCOMING) */}
                <article className="hra-service-card is-soon">
                  <div
                    className="hra-service-strip"
                    style={{
                      background:
                        "linear-gradient(135deg, #6d28d9 0%, #8b5cf6 100%)",
                    }}
                  />
                  <div className="hra-service-body">
                    <div className="hra-service-top">
                      <div
                        className="hra-service-icon"
                        style={{ background: "#ede9fe", color: "#6d28d9" }}
                      >
                        <Briefcase size={20} />
                      </div>
                      <span className="hra-service-pill soon">Coming Soon</span>
                    </div>
                    <h4 className="hra-service-title">
                      Clearance &amp; Handover
                    </h4>
                    <div className="hra-service-ar" dir="rtl">
                      نموذج إخلاء طرف
                    </div>
                    <p className="hra-service-desc">
                      Department clearance checklists, final exit / re-entry authorizations, and end-of-service settlements.
                    </p>
                  </div>
                </article>
              </div>
            </section>

            {/* Quick Recent Vacation Requests */}
            <section className="lg-glass-card">
              <div className="lg-card-head">
                <div className="lg-card-head-left">
                  <h3>Recent Vacation Requests</h3>
                  <span className="lg-realtime-pill">{stats.total} SAVED</span>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  {isAdmin && (
                    <button
                      type="button"
                      className="lg-btn-primary"
                      onClick={openNewVacationForm}
                    >
                      <Plus size={14} /> New Leave Form
                    </button>
                  )}
                </div>
              </div>

              {loading ? (
                <div className="hra-empty">Loading vacation requests…</div>
              ) : requests.length === 0 ? (
                <div className="hra-empty">
                  No vacation requests saved yet. Click{" "}
                  <strong>Open Digital Form</strong> above to fill and print your
                  first Leave &amp; Travel Request.
                </div>
              ) : (
                <div className="hra-table-wrap">
                  <table className="hra-table">
                    <thead>
                      <tr>
                        <th>Ref</th>
                        <th>Employee</th>
                        <th>Leave Type</th>
                        <th>Dates</th>
                        <th>Days</th>
                        <th>Status</th>
                        <th style={{ textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {requests.slice(0, 8).map((r) => (
                        <tr key={r.id}>
                          <td className="hra-mono">{r.request_code}</td>
                          <td>
                            <strong>
                              {r.employee_name || r.employee_name_ar || "Untitled Request"}
                            </strong>
                            {(r.employee_id || r.department_site) && (
                              <div style={{ fontSize: 11.5, color: "#64748b" }}>
                                {[r.employee_id, r.department_site]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </div>
                            )}
                          </td>
                          <td>{leaveTypeSummary(r.leave_types, r.other_leave_type)}</td>
                          <td>
                            {r.leave_start_date || r.leave_end_date
                              ? `${formatDisplayDate(r.leave_start_date) || "—"} → ${formatDisplayDate(r.leave_end_date) || "—"}`
                              : "—"}
                          </td>
                          <td>
                            <strong>{r.number_of_days || "—"}</strong>
                          </td>
                          <td>
                            <span className={badgeClass(r.status)}>{r.status}</span>
                          </td>
                          <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                            <div style={{ display: "inline-flex", gap: 6 }}>
                              <button
                                type="button"
                                className="hra-icon-btn"
                                title="Open Digital Form"
                                onClick={() => openExistingVacationForm(r)}
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                className="hra-icon-btn"
                                title="Print / Save PDF"
                                onClick={() => openAndPrint(r)}
                              >
                                <Printer size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {/* ================= VACATION REQUESTS LIST VIEW ================= */}
        {view.kind === "vacations" && (
          <>
            <div className="lg-page-bar">
              <div className="lg-page-heading">
                <div className="lg-page-title-row">
                  <h1>Vacation &amp; Travel Requests</h1>
                  <span className="lg-live-tag">طلب إجازة · DIGITAL FORMS</span>
                </div>
                <p className="lg-page-subtitle">
                  Create, manage, approve, and print exact ADVACON Contracting Leave &amp; Travel Request forms.
                </p>
              </div>
              <div className="lg-page-actions">
                <button
                  type="button"
                  className="lg-btn-glass"
                  onClick={() => setView({ kind: "hub" })}
                >
                  <LayoutDashboard size={14} /> Affairs Hub
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    className="lg-btn-primary"
                    onClick={openNewVacationForm}
                  >
                    <Plus size={15} /> New Leave &amp; Travel Form
                  </button>
                )}
              </div>
            </div>

            <div className="lg-spark-grid cols-4">
              <LgSparkCard
                label="Total Requests"
                value={stats.total}
                subtitle={`${stats.totalDays} total leave days`}
                tone="blue"
                icon={FileCheck2}
                onClick={() => setStatusFilter("all")}
              />
              <LgSparkCard
                label="Pending Approval"
                value={stats.pending}
                subtitle="Awaiting manager / HR review"
                tone="amber"
                icon={Clock}
                onClick={() => setStatusFilter("Pending")}
              />
              <LgSparkCard
                label="Approved"
                value={stats.approved}
                subtitle={`${approvalRate}% approval rate`}
                tone="emerald"
                icon={CheckCircle2}
                onClick={() => setStatusFilter("Approved")}
              />
              <LgSparkCard
                label="Rejected / Draft"
                value={stats.rejected + stats.draft}
                subtitle={`${stats.rejected} rejected · ${stats.draft} draft`}
                tone="rose"
                icon={XCircle}
                onClick={() => setStatusFilter("Rejected")}
              />
            </div>

            <section className="lg-glass-card">
              <div className="hra-filter-bar">
                <input
                  type="search"
                  placeholder="Search by ref code, employee name, ID, department, reason…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ flex: "1 1 260px" }}
                />
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  style={{ width: "auto", minWidth: 160 }}
                >
                  <option value="all">All Statuses</option>
                  {VACATION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                {isAdmin && (
                  <button
                    type="button"
                    className="lg-btn-primary"
                    onClick={openNewVacationForm}
                  >
                    <Plus size={14} /> New Form
                  </button>
                )}
              </div>

              {loading ? (
                <div className="hra-empty">Loading vacation requests…</div>
              ) : filteredRequests.length === 0 ? (
                <div className="hra-empty">
                  {requests.length === 0
                    ? "No vacation requests created yet. Click New Leave & Travel Form to open the exact digital PDF form."
                    : "No vacation requests match your current search or filter."}
                </div>
              ) : (
                <div className="hra-table-wrap">
                  <table className="hra-table">
                    <thead>
                      <tr>
                        <th>Ref</th>
                        <th>Employee &amp; ID</th>
                        <th>Department / Site</th>
                        <th>Type of Leave</th>
                        <th>Leave Dates</th>
                        <th>Days</th>
                        <th>Status</th>
                        <th style={{ textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRequests.map((r) => (
                        <tr key={r.id}>
                          <td className="hra-mono">{r.request_code}</td>
                          <td>
                            <strong>
                              {r.employee_name || r.employee_name_ar || "Untitled"}
                            </strong>
                            <div style={{ fontSize: 11.5, color: "#64748b" }}>
                              {[r.employee_id, r.job_title]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </div>
                          </td>
                          <td>{r.department_site || r.department_site_ar || "—"}</td>
                          <td>{leaveTypeSummary(r.leave_types, r.other_leave_type)}</td>
                          <td>
                            {r.leave_start_date || r.leave_end_date
                              ? `${formatDisplayDate(r.leave_start_date) || "—"} → ${formatDisplayDate(r.leave_end_date) || "—"}`
                              : "—"}
                          </td>
                          <td>
                            <strong>{r.number_of_days || "—"}</strong>
                          </td>
                          <td>
                            {isAdmin ? (
                              <select
                                aria-label={`Status for ${r.request_code}`}
                                value={r.status}
                                onChange={(e) =>
                                  handleStatusChange(
                                    r,
                                    e.target.value as VacationStatus,
                                  )
                                }
                                style={{
                                  width: "auto",
                                  minHeight: 30,
                                  padding: "2px 8px",
                                  fontSize: 12,
                                  fontWeight: 700,
                                  borderRadius: 999,
                                }}
                              >
                                {VACATION_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className={badgeClass(r.status)}>
                                {r.status}
                              </span>
                            )}
                          </td>
                          <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                            <div style={{ display: "inline-flex", gap: 6 }}>
                              <button
                                type="button"
                                className="hra-icon-btn"
                                title={isAdmin ? "Edit Form" : "View Form"}
                                onClick={() => openExistingVacationForm(r)}
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                className="hra-icon-btn"
                                title="Print / Save PDF"
                                onClick={() => openAndPrint(r)}
                              >
                                <Printer size={14} />
                              </button>
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    className="hra-icon-btn"
                                    title="Duplicate Request"
                                    onClick={() => openDuplicateVacationForm(r)}
                                  >
                                    <Copy size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    className="hra-icon-btn danger"
                                    title="Delete Request"
                                    onClick={() => setDeleteTarget(r)}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {/* ================= EXACT DIGITAL VACATION FORM VIEW ================= */}
        {view.kind === "vacation-form" && (
          <VacationRequestForm
            values={formValues}
            onChange={setFormValues}
            employees={employees}
            isAdmin={isAdmin}
            isEditing={Boolean(view.id)}
            saving={saving}
            onSave={handleSaveForm}
            onBack={() => setView({ kind: "vacations" })}
            onResetBlank={() => {
              setFormValues(
                emptyVacationForm(
                  view.id ? formValues.request_code : nextVacationCode(requests),
                ),
              );
              showToast("ok", "Cleared form to blank state.");
            }}
          />
        )}

        {/* Delete Confirmation Modal */}
        {deleteTarget && (
          <div
            className="hra-sig-backdrop no-print"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDeleteTarget(null);
            }}
          >
            <div className="hra-sig-modal" style={{ maxWidth: 420 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <BadgeCheck size={22} color="#dc2626" />
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
                  Delete {deleteTarget.request_code}?
                </h3>
              </div>
              <p style={{ fontSize: 13.5, color: "#475569", margin: 0 }}>
                This will remove the vacation request for{" "}
                <strong>
                  {deleteTarget.employee_name ||
                    deleteTarget.employee_name_ar ||
                    deleteTarget.request_code}
                </strong>{" "}
                from the active list.
              </p>
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 8,
                  marginTop: 6,
                }}
              >
                <button
                  type="button"
                  className="lg-btn-glass"
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="lg-btn-primary"
                  style={{ background: "#dc2626" }}
                  onClick={handleDeleteConfirmed}
                >
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            </div>
          </div>
        )}

        {toast && (
          <div className={`hra-toast ${toast.type} no-print`} role="status">
            {toast.msg}
          </div>
        )}
      </LgShell>
    </SessionGuard>
  );
}
