"use client";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Hash,
  Layers,
  Loader2,
  MapPin,
  Package,
  User,
} from "lucide-react";
import {
  getSpecMode,
  serialFieldLabel,
  statusClassName,
  type AssetItem,
} from "@/lib/assets/helpers";

export default function PublicAssetView({ id }: { id: string }) {
  const [asset, setAsset] = useState<AssetItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/assets/public/${encodeURIComponent(id)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Not found");
        const data = await res.json();
        if (active) setAsset(data.asset);
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  return (
    <div className="ast-public-shell">
      <header className="ast-public-header">
        <div className="ast-public-header-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img
              src="/branding/advacon-alula-oasis-transparent.png"
              alt="ADVACON"
              height={34}
              style={{ height: 34, width: "auto" }}
            />
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>
              ADVACON AssetTrack
            </div>
            <div style={{ fontSize: 11, color: "var(--muted)" }}>
              Asset Lookup
            </div>
          </div>
        </div>
      </header>

      <main className="ast-public-main">
        {loading ? (
          <div className="ast-card ast-empty">
            <Loader2
              size={26}
              className="animate-spin"
              style={{ margin: "0 auto 10px", display: "block" }}
            />
            Loading live asset details…
          </div>
        ) : notFound || !asset ? (
          <div className="ast-card ast-empty">
            <AlertTriangle
              size={30}
              color="#b54532"
              style={{ margin: "0 auto 10px", display: "block" }}
            />
            <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 6 }}>
              Asset not found
            </h1>
            <p style={{ fontSize: 14, color: "var(--muted)" }}>
              This asset may have been removed or the link is invalid.
            </p>
          </div>
        ) : (
          <div>
            <div className="ast-public-hero">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                  marginBottom: 8,
                }}
              >
                <span
                  className="ast-mono"
                  style={{
                    fontSize: 12,
                    letterSpacing: 1,
                    textTransform: "uppercase",
                    opacity: 0.9,
                  }}
                >
                  {asset.asset_id}
                </span>
                <span className={statusClassName(asset.status)}>
                  {asset.status}
                </span>
              </div>
              <h1 style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.25 }}>
                {asset.name}
              </h1>
            </div>

            <div className="ast-public-body">
              <div className="ast-public-row">
                <span className="ast-public-icon">
                  <Layers size={18} />
                </span>
                <div>
                  <div className="ast-field-label">Category</div>
                  <div className="ast-field-value">{asset.category}</div>
                </div>
              </div>

              <div className="ast-public-row">
                <span className="ast-public-icon">
                  <MapPin size={18} />
                </span>
                <div>
                  <div className="ast-field-label">Site</div>
                  <div className="ast-field-value">{asset.site || "—"}</div>
                </div>
              </div>

              <div className="ast-public-row">
                <span className="ast-public-icon">
                  <User size={18} />
                </span>
                <div>
                  <div className="ast-field-label">Assigned To</div>
                  <div className="ast-field-value">
                    {asset.assigned_to || "—"}
                  </div>
                </div>
              </div>

              <div className="ast-public-row">
                <span className="ast-public-icon">
                  <Hash size={18} />
                </span>
                <div>
                  <div className="ast-field-label">
                    {serialFieldLabel(asset.category)}
                  </div>
                  <div className="ast-field-value ast-mono">
                    {asset.serial_number || "—"}
                  </div>
                </div>
              </div>

              {getSpecMode(asset.category) === "system" && (
                <div className="ast-spec-block">
                  <div className="ast-card-title">
                    <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                      <Package size={16} /> System Specs
                    </span>
                  </div>
                  <div className="ast-detail-fields">
                    <div>
                      <div className="ast-field-label">CPU</div>
                      <div className="ast-field-value">{asset.cpu || "—"}</div>
                    </div>
                    <div>
                      <div className="ast-field-label">RAM</div>
                      <div className="ast-field-value">{asset.ram || "—"}</div>
                    </div>
                    <div>
                      <div className="ast-field-label">Storage</div>
                      <div className="ast-field-value">
                        {asset.storage || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="ast-field-label">GPU</div>
                      <div className="ast-field-value">{asset.gpu || "—"}</div>
                    </div>
                  </div>
                </div>
              )}

              {getSpecMode(asset.category) === "tablet" && (
                <div className="ast-spec-block">
                  <div className="ast-card-title">Tablet Specs</div>
                  <div className="ast-detail-fields">
                    <div>
                      <div className="ast-field-label">Processor</div>
                      <div className="ast-field-value">{asset.cpu || "—"}</div>
                    </div>
                    <div>
                      <div className="ast-field-label">RAM</div>
                      <div className="ast-field-value">{asset.ram || "—"}</div>
                    </div>
                    <div>
                      <div className="ast-field-label">Storage</div>
                      <div className="ast-field-value">
                        {asset.storage || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="ast-field-label">Size</div>
                      <div className="ast-field-value">
                        {asset.display_size || "—"}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {getSpecMode(asset.category) === "display" && (
                <div className="ast-spec-block">
                  <div className="ast-card-title">Display Specs</div>
                  <div className="ast-detail-fields">
                    <div>
                      <div className="ast-field-label">Refresh Rate</div>
                      <div className="ast-field-value">
                        {asset.refresh_rate || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="ast-field-label">Size</div>
                      <div className="ast-field-value">
                        {asset.display_size || "—"}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {asset.notes && (
                <div className="ast-spec-block">
                  <div className="ast-field-label">Notes</div>
                  <p
                    style={{
                      marginTop: 6,
                      whiteSpace: "pre-wrap",
                      fontSize: 14,
                    }}
                  >
                    {asset.notes}
                  </p>
                </div>
              )}

              <div
                style={{
                  marginTop: 20,
                  paddingTop: 14,
                  borderTop: "1px solid var(--line)",
                  textAlign: "center",
                  fontSize: 12,
                  color: "var(--muted)",
                }}
              >
                Data is live and reflects the latest updates.
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
