"use client";
import type { AssetItem } from "@/lib/assets/helpers";

export function CategoryBarChart({ assets }: { assets: AssetItem[] }) {
  const counts = new Map<string, number>();
  for (const a of assets) {
    counts.set(a.category, (counts.get(a.category) ?? 0) + 1);
  }
  const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);

  if (!entries.length) {
    return <div className="ast-empty">No data yet</div>;
  }

  const maxVal = Math.max(...entries.map(([, v]) => v), 1);
  const yMax = Math.max(2, Math.ceil(maxVal));
  const width = 520;
  const height = 240;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 68;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const barStep = plotW / entries.length;
  const barW = Math.min(36, Math.max(14, barStep * 0.58));

  const ticks = Array.from(
    { length: Math.min(5, yMax + 1) },
    (_, i) => Math.round((yMax * i) / Math.min(4, yMax)),
  );
  const uniqueTicks = Array.from(new Set(ticks));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: "100%", height: "100%" }}
      role="img"
      aria-label="Assets by Category bar chart"
    >
      {uniqueTicks.map((t) => {
        const y = padTop + plotH - (t / yMax) * plotH;
        return (
          <g key={t}>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={y}
              y2={y}
              stroke="#e4dcc7"
              strokeDasharray="3 3"
            />
            <text
              x={padLeft - 8}
              y={y + 4}
              textAnchor="end"
              fontSize="11"
              fill="#64765d"
            >
              {t}
            </text>
          </g>
        );
      })}
      {entries.map(([cat, val], i) => {
        const h = (val / yMax) * plotH;
        const x = padLeft + i * barStep + (barStep - barW) / 2;
        const y = padTop + plotH - h;
        const labelX = x + barW / 2;
        const labelY = padTop + plotH + 14;
        return (
          <g key={cat}>
            <rect
              x={x}
              y={y}
              width={barW}
              height={Math.max(2, h)}
              rx={6}
              fill="#237c46"
            />
            <text
              x={labelX}
              y={y - 5}
              textAnchor="middle"
              fontSize="11"
              fontWeight="600"
              fill="#193b29"
            >
              {val}
            </text>
            <text
              x={labelX}
              y={labelY}
              textAnchor="end"
              fontSize="10.5"
              fill="#64765d"
              transform={`rotate(-28 ${labelX} ${labelY})`}
            >
              {cat}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const STATUS_COLORS: Record<string, string> = {
  Active: "#237c46",
  "Non-Active": "#64748b",
  "In Repair": "#d97706",
  Retired: "#94a3b8",
  Lost: "#b54532",
};

export function StatusDonutChart({ assets }: { assets: AssetItem[] }) {
  const counts = new Map<string, number>();
  for (const a of assets) {
    counts.set(a.status, (counts.get(a.status) ?? 0) + 1);
  }
  const entries = Array.from(counts.entries()).filter(([, v]) => v > 0);

  if (!entries.length) {
    return <div className="ast-empty">No data yet</div>;
  }

  const total = assets.length;
  const r = 68;
  const stroke = 24;
  const circumference = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 24,
        width: "100%",
        flexWrap: "wrap",
      }}
    >
      <svg
        width="180"
        height="180"
        viewBox="0 0 180 180"
        role="img"
        aria-label="Assets by Status donut chart"
      >
        <g transform="rotate(-90 90 90)">
          {entries.map(([status, val]) => {
            const frac = val / total;
            const dash = frac * circumference;
            const segOffset = offset;
            offset += dash;
            return (
              <circle
                key={status}
                cx="90"
                cy="90"
                r={r}
                fill="none"
                stroke={STATUS_COLORS[status] || "#64748b"}
                strokeWidth={stroke}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-segOffset}
              />
            );
          })}
        </g>
        <text
          x="90"
          y="86"
          textAnchor="middle"
          fontSize="24"
          fontWeight="750"
          fill="#193b29"
        >
          {total}
        </text>
        <text
          x="90"
          y="104"
          textAnchor="middle"
          fontSize="11"
          fill="#64765d"
        >
          Total
        </text>
      </svg>
      <div style={{ display: "grid", gap: 8, minWidth: 140 }}>
        {entries.map(([status, val]) => (
          <div
            key={status}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              fontSize: 13,
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  background: STATUS_COLORS[status] || "#64748b",
                  display: "inline-block",
                }}
              />
              {status}
            </span>
            <strong>{val}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
