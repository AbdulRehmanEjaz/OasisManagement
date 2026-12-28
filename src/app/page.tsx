import HubClock from "@/components/hub-clock";
import { LgHeroBanner } from "@/components/ui/liquid-glass";
import {
  ArrowUpRight,
  Recycle,
  Sprout,
  HardHat,
  MapPin,
  Truck,
  Package,
} from "lucide-react";
import { redirect } from "next/navigation";

export const metadata = {
  title: "ADVACON Operations Hub",
  description:
    "Unified Liquid Glass workspace for field operations, farm KPIs, workforce, fleet, and asset management.",
};

const WORKSPACES = [
  {
    index: "01",
    href: "/survey",
    title: "Oasis Domestic Waste & Site Survey",
    desc: "Report waste, document site facilities, capture date palms, and inspect every verified GPS observation on the map.",
    tags: ["Waste reporting", "Site survey", "GPS Maps"],
    accent: "linear-gradient(135deg, #044885 0%, #0d69bd 100%)",
    tint: "rgba(239, 246, 255, 0.92)",
    icon: "survey",
  },
  {
    index: "02",
    href: "/kpi",
    title: "Oasis Active Farms KPIs & Performance",
    desc: "Track weekly and monthly farm performance indicators, irrigation, pruning, and operational targets in real time.",
    tags: ["Farm KPIs", "Scorecards", "Excel Import"],
    accent: "linear-gradient(135deg, #0f766e 0%, #14b8a6 100%)",
    tint: "rgba(240, 253, 250, 0.92)",
    icon: "kpi",
  },
  {
    index: "03",
    href: "/hr",
    title: "Manpower & Equipment Management",
    desc: "Command center for live daily attendance, project teams, equipment tracking, timesheets, and billing invoices.",
    tags: ["Attendance", "Workforce", "Timesheets"],
    accent: "linear-gradient(135deg, #1d4ed8 0%, #3b82f6 100%)",
    tint: "rgba(239, 246, 255, 0.92)",
    icon: "hr",
  },
  {
    index: "04",
    href: "/fleet",
    title: "Vehicles & Fleet Management",
    desc: "Monitor fleet vehicles, driver assignments, monthly rental costs, project allocations, and fuel card limits.",
    tags: ["Fleet Registry", "Fuel Cards", "Rent Tracking"],
    accent: "linear-gradient(135deg, #d97706 0%, #f59e0b 100%)",
    tint: "rgba(255, 251, 235, 0.92)",
    icon: "fleet",
  },
  {
    index: "05",
    href: "/assets",
    title: "Company Asset Management",
    desc: "Manage company inventory, employee handovers, QR code asset labels, condition audits, and exportable reports.",
    tags: ["Inventory", "QR Labels", "Handover Forms"],
    accent: "linear-gradient(135deg, #6d28d9 0%, #8b5cf6 100%)",
    tint: "rgba(245, 243, 255, 0.92)",
    icon: "assets",
  },
] as const;

function WorkspaceIcon({ kind }: { kind: (typeof WORKSPACES)[number]["icon"] }) {
  if (kind === "survey")
    return (
      <>
        <Recycle size={21} />
        <MapPin size={14} />
      </>
    );
  if (kind === "kpi") return <Sprout size={22} />;
  if (kind === "hr") return <HardHat size={22} />;
  if (kind === "fleet") return <Truck size={22} />;
  return <Package size={22} />;
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  if (
    typeof query.view === "string" &&
    [
      "waste",
      "facilities",
      "inspections",
      "dashboard",
      "users",
      "settings",
      "notifications",
    ].includes(query.view)
  ) {
    const params = new URLSearchParams({ view: query.view });
    if (typeof query.record === "string") params.set("record", query.record);
    redirect("/survey?" + params);
  }

  return (
    <main className="operations-hub" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <header className="hub-header">
        <a href="/" className="hub-brand">
          <img
            src="/branding/advacon-alula-oasis-transparent.png"
            width="280"
            height="92"
            alt="ADVACON and AlUla Oasis Management"
          />
          <div>
            OPERATIONS HUB
            <span style={{ color: "#044885" }}>ADVACON COMMAND CENTER</span>
          </div>
        </a>
        <HubClock />
      </header>

      <LgHeroBanner
        liveText="LIVE · ADVACON CLOUD COMMAND CENTER"
        headline="Clarity for every part of the field."
        subtitle="All 5 operational dashboards connected in one unified Liquid Glass workspace — real-time field surveys, farm KPIs, manpower attendance, fleet registry, and asset tracking."
        rings={[
          { value: 100, label: "UPTIME", color: "#16a34a" },
          { value: 100, label: "5 PANELS", color: "#044885" },
          { value: 100, label: "LIVE SYNC", color: "#0ea5e9" },
        ]}
      />

      <section className="hub-cards" aria-label="Operations dashboards">
        {WORKSPACES.map((w) => (
          <a key={w.href} className="hub-card hub-card-active" href={w.href}>
            <div
              style={{
                height: 6,
                background: w.accent,
                width: "100%",
              }}
            />
            <div
              className="hub-card-content"
              style={{
                background: `linear-gradient(180deg, ${w.tint} 0%, rgba(255,255,255,0.92) 48%)`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 16,
                }}
              >
                <div className="hub-icon" style={{ marginBottom: 0 }}>
                  <WorkspaceIcon kind={w.icon} />
                </div>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: "rgba(255,255,255,0.9)",
                    border: "1px solid rgba(4,72,133,0.12)",
                    fontSize: 10.5,
                    fontWeight: 700,
                    color: "#044885",
                  }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      background: "#16a34a",
                    }}
                  />
                  Live · {w.index}
                </span>
              </div>

              <h2 style={{ color: "#0f172a" }}>{w.title}</h2>
              <p style={{ color: "#475569" }}>{w.desc}</p>

              <div className="hub-tags">
                {w.tags.map((tag) => (
                  <span
                    key={tag}
                    style={{
                      background: "rgba(4, 72, 133, 0.06)",
                      borderColor: "rgba(4, 72, 133, 0.12)",
                      color: "#044885",
                      fontWeight: 600,
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <footer>
                <span style={{ color: "#044885", fontWeight: 700 }}>
                  Open Command Center
                </span>
                <span className="hub-open">
                  <ArrowUpRight size={19} />
                </span>
              </footer>
            </div>
          </a>
        ))}
      </section>

      <footer className="hub-footer">
        <small className="hub-credits">©AbdulRehman Ejaz - ADVACON Co. Ltd.®</small>
      </footer>
    </main>
  );
}
