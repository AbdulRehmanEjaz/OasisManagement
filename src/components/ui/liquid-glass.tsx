"use client";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Bell,
  LogOut,
  Menu,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";

export type PanelId =
  | "hub"
  | "survey"
  | "kpi"
  | "hr"
  | "fleet"
  | "assets"
  | "hraffairs";

const PANELS: Array<{ id: PanelId; label: string; href: string }> = [
  { id: "hub", label: "Hub", href: "/" },
  { id: "survey", label: "Survey", href: "/survey" },
  { id: "kpi", label: "KPIs", href: "/kpi" },
  { id: "hr", label: "Workforce", href: "/hr" },
  { id: "fleet", label: "Fleet", href: "/fleet" },
  { id: "assets", label: "Assets", href: "/assets" },
  { id: "hraffairs", label: "HR Affairs", href: "/hraffairs" },
];

export type LgNavItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number | string;
};

export type LgNavGroup = {
  title: string;
  items: LgNavItem[];
};

export function getInitials(name: string): string {
  const parts = (name || "AD").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function LgLiveClock({ timezone = "AST" }: { timezone?: string }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);

  const timeStr = now
    ? now.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "--:--";

  const dateStr = now
    ? now.toLocaleDateString("en-GB", {
        weekday: "long",
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Loading date…";

  return (
    <div className="lg-hero-clock">
      <time>{timeStr}</time>
      <span>
        {dateStr} · {timezone}
      </span>
    </div>
  );
}

export function LgDonutRing({
  value,
  label,
  color = "#044885",
  suffix = "%",
}: {
  value: number;
  label: string;
  color?: string;
  suffix?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const r = 27;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="lg-ring-item">
      <div className="lg-ring-wrap">
        <svg viewBox="0 0 68 68" aria-hidden="true">
          <circle
            cx="34"
            cy="34"
            r={r}
            fill="none"
            stroke="rgba(15, 23, 42, 0.08)"
            strokeWidth="6"
          />
          <circle
            cx="34"
            cy="34"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 0.55s ease" }}
          />
        </svg>
        <span className="lg-ring-val">
          {clamped}
          {suffix}
        </span>
      </div>
      <span className="lg-ring-label">{label}</span>
    </div>
  );
}

export function LgHeroBanner({
  liveText = "LIVE · UPDATED JUST NOW",
  headline,
  subtitle,
  rings = [],
}: {
  liveText?: string;
  headline: string;
  subtitle: string;
  rings?: Array<{ value: number; label: string; color: string; suffix?: string }>;
}) {
  const hasRings = rings.length > 0;
  return (
    <section
      className={`lg-hero${hasRings ? "" : " no-rings"}`}
      aria-label="Live Command Overview"
    >
      <div>
        <div className="lg-hero-live">
          <span className="lg-pulse-dot" />
          <span>{liveText}</span>
        </div>
        <h2 className="lg-hero-headline">{headline}</h2>
        <p className="lg-hero-sub">{subtitle}</p>
      </div>

      <LgLiveClock />

      {hasRings && (
        <div className="lg-hero-rings">
          {rings.map((ring) => (
            <LgDonutRing
              key={ring.label}
              value={ring.value}
              label={ring.label}
              color={ring.color}
              suffix={ring.suffix}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export type SparkTone =
  | "emerald"
  | "amber"
  | "rose"
  | "blue"
  | "indigo"
  | "teal";

const SPARK_STROKE: Record<SparkTone, string> = {
  emerald: "#16a34a",
  amber: "#eab308",
  rose: "#ef4444",
  blue: "#044885",
  indigo: "#7c3aed",
  teal: "#14b8a6",
};

function buildSparkPath(points: number[]): string {
  const safe = points.length >= 2 ? points : [2, 3, 2, 4, 3, 5];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = Math.max(1, max - min);
  const w = 120;
  const h = 22;
  const step = w / (safe.length - 1);
  return safe
    .map((v, i) => {
      const x = (i * step).toFixed(1);
      const y = (h - 3 - ((v - min) / span) * (h - 6)).toFixed(1);
      return `${i === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");
}

export function LgSparkCard({
  label,
  value,
  subtitle,
  tone = "blue",
  icon: Icon,
  points,
  onClick,
}: {
  label: string;
  value: string | number;
  subtitle: string;
  tone?: SparkTone;
  icon: LucideIcon;
  points?: number[];
  onClick?: () => void;
}) {
  const path = buildSparkPath(
    points ||
      (tone === "rose"
        ? [8, 7, 6, 6.5, 5, 4.5, 4]
        : tone === "amber"
          ? [5, 6, 5.5, 6, 5.8, 6.4, 6.2]
          : [3, 4, 4.5, 5.2, 6, 7.2, 8]),
  );

  const Tag = onClick ? "button" : "div";

  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`lg-spark-card tone-${tone}${onClick ? " clickable" : ""}`}
    >
      <div className="lg-spark-top">
        <span className="lg-spark-label">{label}</span>
        <span className="lg-spark-icon" aria-hidden="true">
          <Icon size={14} />
        </span>
      </div>
      <div className="lg-spark-value">{value}</div>
      <div className="lg-spark-sub">{subtitle}</div>
      <svg
        className="lg-spark-wave"
        viewBox="0 0 120 22"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d={path}
          fill="none"
          stroke={SPARK_STROKE[tone]}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </Tag>
  );
}

export function LgDensityChart({
  title,
  peakLabel,
  bars,
  legendPrimary = "Daily Volume",
  legendPeak = "Peak",
  updatedLabel = "Live synced",
}: {
  title: string;
  peakLabel?: string;
  bars: Array<{ label: string; value: number; isPeak?: boolean }>;
  legendPrimary?: string;
  legendPeak?: string;
  updatedLabel?: string;
}) {
  const maxVal = Math.max(1, ...bars.map((b) => b.value));

  return (
    <section className="lg-glass-card">
      <div className="lg-card-head">
        <div className="lg-card-head-left">
          <h3>{title}</h3>
        </div>
        {peakLabel && (
          <span style={{ fontSize: 11.5, fontWeight: 700, color: "#044885" }}>
            {peakLabel}
          </span>
        )}
      </div>

      <div
        className="lg-density-bars"
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, bars.length)}, minmax(0, 1fr))`,
        }}
      >
        {bars.map((bar) => {
          const pct = Math.max(8, Math.round((bar.value / maxVal) * 100));
          return (
            <div key={bar.label} className="lg-density-col">
              <span className="lg-density-val">{bar.value}</span>
              <div
                className={`lg-density-bar${bar.isPeak ? " is-peak" : ""}`}
                style={{ height: `${pct}%` }}
                title={`${bar.label}: ${bar.value}`}
              />
              <span className="lg-density-label">{bar.label}</span>
            </div>
          );
        })}
      </div>

      <div className="lg-density-footer">
        <div className="lg-legend-group">
          <span className="lg-legend-item">
            <span className="lg-legend-swatch" style={{ background: "#044885" }} />
            {legendPrimary}
          </span>
          <span className="lg-legend-item">
            <span className="lg-legend-swatch" style={{ background: "#f59e0b" }} />
            {legendPeak}
          </span>
        </div>
        <span>{updatedLabel}</span>
      </div>
    </section>
  );
}

export function LgPanelSwitcher({ active }: { active: PanelId }) {
  return (
    <nav className="lg-panel-switcher" aria-label="Switch dashboard panel">
      {PANELS.map((p) => (
        <a
          key={p.id}
          href={p.href}
          className={active === p.id ? "active" : undefined}
        >
          {p.label}
        </a>
      ))}
    </nav>
  );
}

export function LgShell({
  activePanel,
  brandTitle,
  brandSub = "POWERED BY ADVACON",
  navGroups,
  activeNavId,
  onSelectNav,
  userName,
  userRole,
  onLogout,
  searchPlaceholder = "Search workspace…",
  searchValue,
  onSearchChange,
  promoEyebrow = "OPERATIONS CONTROL",
  promoTitle = "6 Connected Panels",
  promoActionLabel = "Open Operations Hub",
  promoHref = "/",
  topbarExtra,
  children,
}: {
  activePanel: PanelId;
  brandTitle: string;
  brandSub?: string;
  navGroups: LgNavGroup[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  userName: string;
  userRole: string;
  onLogout: () => void;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  promoEyebrow?: string;
  promoTitle?: string;
  promoActionLabel?: string;
  promoHref?: string;
  topbarExtra?: ReactNode;
  children: ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="lg-shell">
      {drawerOpen && (
        <div
          className="lg-drawer-backdrop"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`lg-sidebar${drawerOpen ? " is-open" : ""}`}
        aria-label={`${brandTitle} navigation`}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <a href="/" className="lg-brand-row" style={{ flex: 1 }}>
            <div className="lg-brand-mark" aria-hidden="true">
              A
            </div>
            <div className="lg-brand-text">
              <span className="lg-brand-name">{brandTitle}</span>
              <span className="lg-brand-sub">{brandSub}</span>
            </div>
          </a>
          {drawerOpen && (
            <button
              type="button"
              className="lg-user-logout"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              style={{ marginBottom: 12 }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        <nav className="lg-nav">
          {navGroups.map((group) => (
            <div key={group.title} className="lg-nav-group">
              <div className="lg-nav-group-label">{group.title}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeNavId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`lg-nav-item${isActive ? " active" : ""}`}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => {
                      onSelectNav(item.id);
                      setDrawerOpen(false);
                    }}
                  >
                    <Icon size={16} />
                    <span>{item.label}</span>
                    {item.badge !== undefined && Number(item.badge) > 0 && (
                      <span className="lg-nav-badge">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="lg-sidebar-promo">
          <div className="lg-sidebar-promo-eyebrow">{promoEyebrow}</div>
          <div className="lg-sidebar-promo-title">{promoTitle}</div>
          <a href={promoHref} className="lg-sidebar-promo-btn">
            <span>{promoActionLabel}</span>
            <ArrowUpRight size={13} />
          </a>
        </div>

        <div className="lg-sidebar-user">
          <div className="lg-user-avatar" aria-hidden="true">
            {getInitials(userName)}
          </div>
          <div className="lg-user-meta">
            <strong>{userName}</strong>
            <small>{userRole}</small>
          </div>
          <button
            type="button"
            className="lg-user-logout"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={15} />
          </button>
        </div>
      </aside>

      <div className="lg-main-col">
        <header className="lg-topbar">
          <button
            type="button"
            className="lg-menu-btn"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-label="Open menu"
          >
            <Menu size={19} />
          </button>

          {onSearchChange && (
            <div className="lg-search-box">
              <Search size={15} />
              <input
                type="search"
                value={searchValue ?? ""}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
              />
              <span className="lg-search-kbd">⌘K</span>
            </div>
          )}

          <LgPanelSwitcher active={activePanel} />

          <div className="lg-topbar-right">
            {topbarExtra}
            <div className="lg-loc-pill">
              <span className="lg-loc-dot" />
              <span>AlUla · ADVACON</span>
            </div>
            <button
              type="button"
              className="lg-topbar-icon-btn"
              onClick={onLogout}
              title={`Sign out (${userName})`}
              aria-label="Sign out"
            >
              <Bell size={16} style={{ display: "none" }} />
              <LogOut size={15} />
            </button>
            <div
              className="lg-user-avatar"
              title={`${userName} · ${userRole}`}
              style={{ width: 34, height: 34, fontSize: 11.5 }}
            >
              {getInitials(userName)}
            </div>
          </div>
        </header>

        <main className="lg-stage">{children}</main>
      </div>
    </div>
  );
}
