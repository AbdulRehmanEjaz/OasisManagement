"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Loader2,
  LogOut,
  Package,
  Plus,
  Search,
  Tag,
  Trash2,
  Users,
  Wrench,
} from "lucide-react";
import {
  ASSET_CATEGORIES,
  ASSET_STATUSES,
  emptyAssetForm,
  filterAssets,
  getSpecMode,
  nextAssetId,
  serialFieldLabel,
  sortAssetsByCode,
  statusClassName,
  type AssetEmployee,
  type AssetFilterState,
  type AssetFormValues,
  type AssetItem,
} from "@/lib/assets/helpers";
import { downloadLabelPng } from "@/lib/assets/qr-label";
import {
  downloadExcelReport,
  downloadFullExcelReport,
  downloadPdfReport,
} from "@/lib/assets/exports";
import { downloadAssetFormDocx } from "@/lib/assets/docx-forms";
import { CategoryBarChart, StatusDonutChart } from "./charts";
import AssetQrCard from "./qr-card";
import AssetForm from "./asset-form";
import HrDirectory from "./hr-directory";
import {
  LgHeroBanner,
  LgShell,
  LgSparkCard,
  type LgNavGroup,
} from "@/components/ui/liquid-glass";
import { SessionGuard, clearTabSession } from "@/components/ui/session-guard";

type Profile = { role: "admin" | "viewer"; full_name: string };
type View =
  | { kind: "dashboard" }
  | { kind: "list" }
  | { kind: "hr" }
  | { kind: "reports" }
  | { kind: "new" }
  | { kind: "detail"; id: string }
  | { kind: "edit"; id: string };

export default function AssetsApp({ profile }: { profile: Profile }) {
  const isAdmin = profile.role === "admin";
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [employees, setEmployees] = useState<AssetEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>({ kind: "dashboard" });
  const [filters, setFilters] = useState<AssetFilterState>({
    query: "",
    category: "all",
    site: "all",
    status: "all",
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AssetItem | null>(null);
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

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const [res, empRes] = await Promise.all([
        fetch("/api/assets", { cache: "no-store" }),
        fetch("/api/assets/employees", { cache: "no-store" }),
      ]);
      if (res.status === 401) {
        location.href = "/assets/login";
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load assets.");
      setAssets(sortAssetsByCode(data.assets || []));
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
    loadAssets();
  }, [loadAssets]);

  const sites = useMemo(() => {
    const set = new Set<string>();
    for (const a of assets) {
      if (a.site.trim()) set.add(a.site.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [assets]);

  const filtered = useMemo(
    () => filterAssets(assets, filters),
    [assets, filters],
  );

  const recentAssets = useMemo(() => {
    return [...assets]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 5);
  }, [assets]);

  const stats = useMemo(
    () => ({
      total: assets.length,
      active: assets.filter((a) => a.status === "Active").length,
      repair: assets.filter((a) => a.status === "In Repair").length,
      lost: assets.filter((a) => a.status === "Lost").length,
    }),
    [assets],
  );

  const filteredStats = useMemo(
    () => ({
      total: filtered.length,
      active: filtered.filter((a) => a.status === "Active").length,
      lost: filtered.filter((a) => a.status === "Lost").length,
    }),
    [filtered],
  );

  const activeAsset = useMemo(() => {
    if (view.kind === "detail" || view.kind === "edit") {
      return assets.find((a) => a.id === view.id) || null;
    }
    return null;
  }, [assets, view]);

  async function handleLogout() {
    clearTabSession("assets");
    await fetch("/api/assets/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    location.href = "/assets/login";
  }

  async function handleCreate(values: AssetFormValues) {
    if (!values.name.trim()) {
      showToast("err", "Asset name is required.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", asset: values }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create asset.");
      setAssets((prev) => sortAssetsByCode([...prev, data.asset]));
      showToast("ok", `Created ${data.asset.asset_id}`);
      setView({ kind: "list" });
    } catch (e) {
      showToast("err", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(id: string, values: AssetFormValues) {
    if (!values.name.trim()) {
      showToast("err", "Asset name is required.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update", id, asset: values }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update asset.");
      setAssets((prev) =>
        sortAssetsByCode(prev.map((a) => (a.id === id ? data.asset : a))),
      );
      showToast("ok", `Updated ${data.asset.asset_id}`);
      setView({ kind: "list" });
    } catch (e) {
      showToast("err", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(asset: AssetItem) {
    if (!isAdmin) return;
    const nextStatus = asset.status === "Active" ? "Non-Active" : "Active";
    const snapshot = assets;
    setAssets((prev) =>
      prev.map((a) =>
        a.id === asset.id
          ? {
              ...a,
              status: nextStatus,
              assigned_to: nextStatus === "Non-Active" ? "" : a.assigned_to,
              iqama_number: nextStatus === "Non-Active" ? "" : a.iqama_number,
            }
          : a,
      ),
    );
    try {
      const res = await fetch("/api/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle",
          id: asset.id,
          status: nextStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status.");
      setAssets((prev) =>
        sortAssetsByCode(prev.map((a) => (a.id === asset.id ? data.asset : a))),
      );
      showToast("ok", `${asset.asset_id} set to ${nextStatus}`);
    } catch (e) {
      setAssets(snapshot);
      showToast("err", (e as Error).message);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch("/api/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: deleteTarget.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete asset.");
      setAssets((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      showToast("ok", `Deleted ${deleteTarget.asset_id}`);
      setDeleteTarget(null);
      setView({ kind: "list" });
    } catch (e) {
      showToast("err", (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function renderFilterPanel() {
    return (
      <div className="ast-card ast-filters">
        <div className="ast-search-wrap">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search by name, ID, serial, employee or Iqama No..."
            value={filters.query}
            onChange={(e) =>
              setFilters((f) => ({ ...f, query: e.target.value }))
            }
          />
        </div>
        <div className="ast-filters-row">
          <select
            aria-label="Filter by category"
            value={filters.category}
            onChange={(e) =>
              setFilters((f) => ({ ...f, category: e.target.value }))
            }
          >
            <option value="all">All Categories</option>
            {ASSET_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by site"
            value={filters.site}
            onChange={(e) =>
              setFilters((f) => ({ ...f, site: e.target.value }))
            }
          >
            <option value="all">All Sites</option>
            {sites.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={filters.status}
            onChange={(e) =>
              setFilters((f) => ({ ...f, status: e.target.value }))
            }
          >
            <option value="all">All Statuses</option>
            {ASSET_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>
    );
  }

  const activeNavId =
    view.kind === "dashboard"
      ? "dashboard"
      : view.kind === "hr"
        ? "hr"
        : view.kind === "reports"
          ? "reports"
          : "list";

  const navGroups: LgNavGroup[] = useMemo(
    () => [
      {
        title: "OVERVIEW",
        items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard }],
      },
      {
        title: "ASSET REGISTRY",
        items: [
          { id: "list", label: "All Assets", icon: Package },
          { id: "hr", label: "HR Directory", icon: Users },
        ],
      },
      {
        title: "ANALYTICS",
        items: [{ id: "reports", label: "Reports & Export", icon: FileSpreadsheet }],
      },
    ],
    [],
  );

  const assignedCount = useMemo(
    () => assets.filter((a) => Boolean(a.assigned_to && a.assigned_to.trim())).length,
    [assets],
  );
  const activePct = stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 0;
  const assignedPct = stats.total > 0 ? Math.round((assignedCount / stats.total) * 100) : 0;
  const healthyPct =
    stats.total > 0
      ? Math.round(((stats.total - stats.repair - stats.lost) / stats.total) * 100)
      : 100;

  return (
    <SessionGuard panel="assets">
    <div className="ast-shell">
      <LgShell
        activePanel="assets"
        brandTitle="ADVACON Assets"
        brandSub="INVENTORY & QR TRACKER"
        navGroups={navGroups}
        activeNavId={activeNavId}
        onSelectNav={(id) => {
          if (id === "dashboard") setView({ kind: "dashboard" });
          else if (id === "list") setView({ kind: "list" });
          else if (id === "hr") setView({ kind: "hr" });
          else if (id === "reports") setView({ kind: "reports" });
        }}
        userName={profile.full_name}
        userRole={isAdmin ? "Asset Admin" : "Viewer"}
        onLogout={handleLogout}
        searchPlaceholder="Search assets, serials, employees…"
        searchValue={filters.query}
        onSearchChange={(q) => {
          setFilters((f) => ({ ...f, query: q }));
          if (q.trim() && view.kind === "dashboard") setView({ kind: "list" });
        }}
        promoEyebrow="ASSET INVENTORY"
        promoTitle={`${stats.total} Assets · ${sites.length} Sites`}
        promoActionLabel="Back to Operations Hub"
        promoHref="/"
      >
        <div className="lg-page-bar">
          <div className="lg-page-heading">
            <div className="lg-page-title-row">
              <h1>
                {view.kind === "dashboard"
                  ? "Asset Management · Command Center"
                  : view.kind === "hr"
                    ? "HR Directory"
                    : view.kind === "reports"
                      ? "Asset Reports & Exports"
                      : "Company Asset Registry"}
              </h1>
              <span className="lg-live-tag">LIVE · 2.0</span>
            </div>
            <p className="lg-page-subtitle">
              Real-time company inventory, employee handovers, QR tracking &amp; condition audits
            </p>
          </div>
          <div className="lg-page-actions">
            <button type="button" className="lg-btn-glass" onClick={() => void loadAssets()}>
              Refresh
            </button>
            {isAdmin && (
              <button
                type="button"
                className="lg-btn-primary"
                onClick={() => setView({ kind: "new" })}
              >
                <Plus size={15} /> Add Asset
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="lg-glass-card ast-empty">
            <Loader2
              size={28}
              className="animate-spin"
              style={{ margin: "0 auto 10px", display: "block" }}
            />
            Loading assets…
          </div>
        ) : view.kind === "dashboard" ? (
          <>
            <LgHeroBanner
              liveText="LIVE · COMPANY INVENTORY INTELLIGENCE"
              headline={`${stats.active} of ${stats.total} assets active across ${sites.length || 1} sites`}
              subtitle={`${assignedCount} assigned to personnel · ${stats.repair} in repair · ${stats.lost} flagged lost`}
              rings={[
                { value: activePct, label: "ACTIVE", color: "#16a34a" },
                { value: assignedPct, label: "ASSIGNED", color: "#044885" },
                { value: healthyPct, label: "HEALTH", color: "#0ea5e9" },
              ]}
            />

            <div className="lg-spark-grid cols-4">
              <LgSparkCard
                label="TOTAL ASSETS"
                value={stats.total}
                subtitle={`${sites.length} locations`}
                tone="blue"
                icon={Package}
                onClick={() => setView({ kind: "list" })}
              />
              <LgSparkCard
                label="ACTIVE"
                value={stats.active}
                subtitle={`${activePct}% operational`}
                tone="emerald"
                icon={CheckCircle2}
                onClick={() => {
                  setFilters((f) => ({ ...f, status: "Active" }));
                  setView({ kind: "list" });
                }}
              />
              <LgSparkCard
                label="IN REPAIR"
                value={stats.repair}
                subtitle="Maintenance queue"
                tone="amber"
                icon={Wrench}
                onClick={() => {
                  setFilters((f) => ({ ...f, status: "In Repair" }));
                  setView({ kind: "list" });
                }}
              />
              <LgSparkCard
                label="LOST / MISSING"
                value={stats.lost}
                subtitle="Requires audit"
                tone="rose"
                icon={AlertTriangle}
                onClick={() => {
                  setFilters((f) => ({ ...f, status: "Lost" }));
                  setView({ kind: "list" });
                }}
              />
            </div>

            <div className="ast-charts-grid">
              <div className="ast-card">
                <div className="ast-card-title">Assets by Category</div>
                <div className="ast-chart-box">
                  <CategoryBarChart assets={assets} />
                </div>
              </div>
              <div className="ast-card">
                <div className="ast-card-title">Assets by Status</div>
                <div className="ast-chart-box">
                  <StatusDonutChart assets={assets} />
                </div>
              </div>
            </div>

            <div className="ast-card">
              <div className="ast-card-title">
                <span>Recently Added</span>
                <button
                  type="button"
                  onClick={() => setView({ kind: "list" })}
                  style={{
                    background: "transparent",
                    color: "var(--teal)",
                    fontSize: 13,
                    fontWeight: 600,
                    padding: 0,
                  }}
                >
                  View all →
                </button>
              </div>
              {recentAssets.length === 0 ? (
                <div className="ast-empty">
                  No assets yet. Click &quot;Add Asset&quot; to get started.
                </div>
              ) : (
                <div className="ast-recent-list">
                  {recentAssets.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className="ast-recent-row"
                      onClick={() => setView({ kind: "detail", id: a.id })}
                    >
                      <div>
                        <div style={{ fontWeight: 650, fontSize: 14 }}>
                          {a.name}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--muted)",
                            marginTop: 2,
                          }}
                        >
                          <span className="ast-mono">{a.asset_id}</span> ·{" "}
                          {a.category}
                        </div>
                      </div>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        {a.status === "Lost" && (
                          <AlertTriangle size={16} color="#b91c1c" />
                        )}
                        <span className={statusClassName(a.status)}>
                          {a.status}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : view.kind === "list" ? (
          <>
            <div className="ast-header">
              <div>
                <h1>Assets</h1>
                <p>
                  {filtered.length} of {assets.length} assets
                </p>
              </div>
            </div>

            {renderFilterPanel()}

            <div className="ast-card" style={{ padding: 0, overflow: "hidden" }}>
              {filtered.length === 0 ? (
                <div className="ast-empty">No assets found.</div>
              ) : (
                <div className="ast-table-wrap">
                  <table className="ast-table">
                    <thead>
                      <tr>
                        <th>Asset ID</th>
                        <th>Name</th>
                        <th>Category</th>
                        <th>Site</th>
                        <th>Assigned To</th>
                        <th>Status</th>
                        {isAdmin && <th>Active</th>}
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((a) => (
                        <tr key={a.id}>
                          <td className="ast-mono">{a.asset_id}</td>
                          <td style={{ fontWeight: 600 }}>{a.name}</td>
                          <td>{a.category}</td>
                          <td>{a.site || "—"}</td>
                          <td>
                            <div>{a.assigned_to || "—"}</div>
                            {a.iqama_number && (
                              <div
                                className="ast-mono"
                                style={{ color: "var(--muted)", fontSize: 11 }}
                              >
                                {a.iqama_number}
                              </div>
                            )}
                          </td>
                          <td>
                            <span className={statusClassName(a.status)}>
                              {a.status}
                            </span>
                          </td>
                          {isAdmin && (
                            <td>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={a.status === "Active"}
                                aria-label={`Toggle ${a.asset_id} active`}
                                className={`ast-switch ${a.status === "Active" ? "on" : ""}`}
                                onClick={() => handleToggleActive(a)}
                              />
                            </td>
                          )}
                          <td>
                            <div
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 8,
                              }}
                            >
                              <button
                                type="button"
                                className="btn btn-secondary"
                                style={{
                                  minHeight: 34,
                                  padding: "6px 12px",
                                  fontSize: 12,
                                }}
                                onClick={() =>
                                  setView({ kind: "detail", id: a.id })
                                }
                              >
                                View
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                style={{
                                  minHeight: 34,
                                  padding: "6px 10px",
                                  fontSize: 12,
                                }}
                                onClick={() =>
                                  downloadLabelPng(a).catch(() =>
                                    showToast("err", "Failed to download label."),
                                  )
                                }
                              >
                                <Tag size={13} /> Label
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : view.kind === "hr" ? (
          <HrDirectory
            employees={employees}
            isAdmin={isAdmin}
            onImported={setEmployees}
            onToast={showToast}
          />
        ) : view.kind === "new" ? (
          <AssetForm
            mode="create"
            initial={emptyAssetForm(nextAssetId(assets))}
            employees={employees}
            busy={saving}
            onCancel={() => setView({ kind: "list" })}
            onSubmit={handleCreate}
          />
        ) : view.kind === "edit" ? (
          activeAsset ? (
            <AssetForm
              mode="edit"
              initial={{
                asset_id: activeAsset.asset_id,
                name: activeAsset.name,
                category: activeAsset.category,
                site: activeAsset.site,
                assigned_to: activeAsset.assigned_to,
                iqama_number: activeAsset.iqama_number,
                position: activeAsset.position || "",
                status: activeAsset.status,
                serial_number: activeAsset.serial_number,
                cpu: activeAsset.cpu,
                ram: activeAsset.ram,
                storage: activeAsset.storage,
                gpu: activeAsset.gpu,
                refresh_rate: activeAsset.refresh_rate,
                display_size: activeAsset.display_size,
                notes: activeAsset.notes,
              }}
              employees={employees}
              busy={saving}
              onCancel={() => setView({ kind: "detail", id: activeAsset.id })}
              onSubmit={(vals) => handleUpdate(activeAsset.id, vals)}
            />
          ) : (
            <div className="ast-card ast-empty">Asset not found.</div>
          )
        ) : view.kind === "detail" ? (
          activeAsset ? (
            <>
              <button
                type="button"
                onClick={() => setView({ kind: "list" })}
                style={{
                  background: "transparent",
                  color: "var(--muted)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 13,
                  fontWeight: 600,
                  marginBottom: 14,
                  padding: 0,
                }}
              >
                <ArrowLeft size={16} /> Back to Assets
              </button>

              <div className="ast-header">
                <div>
                  <h1>{activeAsset.name}</h1>
                  <p className="ast-mono">{activeAsset.asset_id}</p>
                </div>
                {isAdmin && (
                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() =>
                        setView({ kind: "edit", id: activeAsset.id })
                      }
                    >
                      <Edit3 size={16} /> Edit
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ background: "#fee2e2", color: "#b91c1c" }}
                      onClick={() => setDeleteTarget(activeAsset)}
                    >
                      <Trash2 size={16} /> Delete
                    </button>
                  </div>
                )}
              </div>

              <div className="ast-detail-grid">
                <div style={{ display: "grid", gap: 18 }}>
                  <div className="ast-card">
                    <div className="ast-card-title">
                      <span>Asset Details</span>
                      <span className={statusClassName(activeAsset.status)}>
                        {activeAsset.status}
                      </span>
                    </div>

                    <div className="ast-detail-fields">
                      <div>
                        <div className="ast-field-label">Asset ID</div>
                        <div className="ast-field-value ast-mono">
                          {activeAsset.asset_id}
                        </div>
                      </div>
                      <div>
                        <div className="ast-field-label">Category</div>
                        <div className="ast-field-value">
                          {activeAsset.category}
                        </div>
                      </div>
                      <div>
                        <div className="ast-field-label">Site</div>
                        <div className="ast-field-value">
                          {activeAsset.site || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="ast-field-label">Assigned To</div>
                        <div className="ast-field-value">
                          {activeAsset.assigned_to || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="ast-field-label">Iqama No.</div>
                        <div className="ast-field-value ast-mono">
                          {activeAsset.iqama_number || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="ast-field-label">Position</div>
                        <div className="ast-field-value">
                          {activeAsset.position || "—"}
                        </div>
                      </div>
                      <div>
                        <div className="ast-field-label">
                          {serialFieldLabel(activeAsset.category)}
                        </div>
                        <div className="ast-field-value ast-mono">
                          {activeAsset.serial_number || "—"}
                        </div>
                      </div>
                    </div>

                    {getSpecMode(activeAsset.category) === "system" && (
                      <div className="ast-spec-block">
                        <div className="ast-card-title">System Specs</div>
                        <div className="ast-detail-fields">
                          <div>
                            <div className="ast-field-label">CPU</div>
                            <div className="ast-field-value">
                              {activeAsset.cpu || "—"}
                            </div>
                          </div>
                          <div>
                            <div className="ast-field-label">RAM</div>
                            <div className="ast-field-value">
                              {activeAsset.ram || "—"}
                            </div>
                          </div>
                          <div>
                            <div className="ast-field-label">Storage</div>
                            <div className="ast-field-value">
                              {activeAsset.storage || "—"}
                            </div>
                          </div>
                          <div>
                            <div className="ast-field-label">GPU</div>
                            <div className="ast-field-value">
                              {activeAsset.gpu || "—"}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {getSpecMode(activeAsset.category) === "tablet" && (
                      <div className="ast-spec-block">
                        <div className="ast-card-title">Tablet Specs</div>
                        <div className="ast-detail-fields">
                          <div>
                            <div className="ast-field-label">Processor</div>
                            <div className="ast-field-value">
                              {activeAsset.cpu || "—"}
                            </div>
                          </div>
                          <div>
                            <div className="ast-field-label">RAM</div>
                            <div className="ast-field-value">
                              {activeAsset.ram || "—"}
                            </div>
                          </div>
                          <div>
                            <div className="ast-field-label">Storage</div>
                            <div className="ast-field-value">
                              {activeAsset.storage || "—"}
                            </div>
                          </div>
                          <div>
                            <div className="ast-field-label">Size</div>
                            <div className="ast-field-value">
                              {activeAsset.display_size || "—"}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {getSpecMode(activeAsset.category) === "display" && (
                      <div className="ast-spec-block">
                        <div className="ast-card-title">Display Specs</div>
                        <div className="ast-detail-fields">
                          <div>
                            <div className="ast-field-label">Refresh Rate</div>
                            <div className="ast-field-value">
                              {activeAsset.refresh_rate || "—"}
                            </div>
                          </div>
                          <div>
                            <div className="ast-field-label">Size</div>
                            <div className="ast-field-value">
                              {activeAsset.display_size || "—"}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {activeAsset.notes && (
                      <div className="ast-spec-block">
                        <div className="ast-field-label">Notes</div>
                        <p
                          style={{
                            marginTop: 6,
                            whiteSpace: "pre-wrap",
                            fontSize: 14,
                            lineHeight: 1.65,
                          }}
                        >
                          {activeAsset.notes}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="ast-card">
                    <div className="ast-card-title">Documents</div>
                    <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() =>
                          downloadAssetFormDocx(activeAsset, "handover").catch(
                            () =>
                              showToast(
                                "err",
                                "Failed to generate Handover Form.",
                              ),
                          )
                        }
                      >
                        <FileText size={16} /> Handover Form (.docx)
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() =>
                          downloadAssetFormDocx(activeAsset, "return").catch(
                            () =>
                              showToast(
                                "err",
                                "Failed to generate Return Form.",
                              ),
                          )
                        }
                      >
                        <FileText size={16} /> Return Form (.docx)
                      </button>
                    </div>
                  </div>
                </div>

                <AssetQrCard
                  asset={activeAsset}
                  onError={(m) => showToast("err", m)}
                />
              </div>
            </>
          ) : (
            <div className="ast-card ast-empty">Asset not found.</div>
          )
        ) : (
          <>
            <div className="ast-header">
              <div>
                <h1>Reports &amp; Exports</h1>
                <p>
                  Generate professional PDF and Excel reports from your asset
                  data
                </p>
              </div>
            </div>

            {renderFilterPanel()}

            <div
              className="ast-stats"
              style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}
            >
              <div className="ast-stat">
                <div>
                  <div className="ast-stat-label">Matching Assets</div>
                  <div className="ast-stat-value">{filteredStats.total}</div>
                </div>
                <span className="ast-stat-icon ast-tone-total">
                  <Package size={22} />
                </span>
              </div>
              <div className="ast-stat">
                <div>
                  <div className="ast-stat-label">Active</div>
                  <div className="ast-stat-value">{filteredStats.active}</div>
                </div>
                <span className="ast-stat-icon ast-tone-active">
                  <CheckCircle2 size={22} />
                </span>
              </div>
              <div className="ast-stat">
                <div>
                  <div className="ast-stat-label">Lost</div>
                  <div className="ast-stat-value">{filteredStats.lost}</div>
                </div>
                <span className="ast-stat-icon ast-tone-lost">
                  <AlertTriangle size={22} />
                </span>
              </div>
            </div>

            {filtered.length === 0 && (
              <p
                style={{
                  fontSize: 13,
                  color: "var(--danger)",
                  marginBottom: 14,
                  fontWeight: 600,
                }}
              >
                No assets match the current filters.
              </p>
            )}

            <div className="ast-reports-grid">
              <div className="ast-card">
                <div className="ast-card-title">PDF Report</div>
                <p
                  style={{
                    fontSize: 13,
                    color: "var(--muted)",
                    marginBottom: 16,
                  }}
                >
                  Landscape A4 report with summary totals, applied filters, and
                  a formatted asset table.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={filtered.length === 0}
                  onClick={() => downloadPdfReport(filtered, filters)}
                >
                  <Download size={16} /> Download PDF
                </button>
              </div>

              <div className="ast-card">
                <div className="ast-card-title">Excel Report</div>
                <p
                  style={{
                    fontSize: 13,
                    color: "var(--muted)",
                    marginBottom: 16,
                  }}
                >
                  Styled .xlsx workbook with Summary and Assets sheets matching
                  your current filters.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={filtered.length === 0}
                  onClick={() =>
                    downloadExcelReport(filtered, filters).catch(() =>
                      showToast("err", "Failed to export Excel report."),
                    )
                  }
                >
                  <FileSpreadsheet size={16} /> Download Excel
                </button>
              </div>
            </div>

            <div className="ast-card" style={{ marginTop: 18 }}>
              <div className="ast-card-title">Download Full Report</div>
              <p
                style={{
                  fontSize: 13,
                  color: "var(--muted)",
                  marginBottom: 16,
                }}
              >
                Exports every asset in the system regardless of filters into a
                single styled .xlsx sheet with all technical specifications and
                assignment fields.
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={assets.length === 0}
                onClick={() =>
                  downloadFullExcelReport(assets).catch(() =>
                    showToast("err", "Failed to export full report."),
                  )
                }
              >
                <FileSpreadsheet size={16} /> Download Full Report (
                {assets.length})
              </button>
            </div>
          </>
        )}
        <footer className="ast-footer">
          ADVACON Operations Hub — Asset Management
        </footer>
      </LgShell>

      {deleteTarget && (
        <div
          className="ast-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-asset-title"
        >
          <div className="ast-modal">
            <h2
              id="delete-asset-title"
              style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}
            >
              Delete this asset?
            </h2>
            <p style={{ fontSize: 14, color: "var(--muted)", marginBottom: 20 }}>
              This will permanently delete &quot;{deleteTarget.name}&quot;. This
              action cannot be undone.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={saving}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn"
                style={{ background: "var(--danger)", color: "#fff" }}
                disabled={saving}
                onClick={handleConfirmDelete}
              >
                {saving ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`ast-toast ${toast.type === "ok" ? "ast-toast-ok" : "ast-toast-err"}`}
        >
          {toast.msg}
        </div>
      )}
    </div>
    </SessionGuard>
  );
}
