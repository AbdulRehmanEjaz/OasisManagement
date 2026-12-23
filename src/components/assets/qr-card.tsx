"use client";
import { useEffect, useState } from "react";
import { Download, ExternalLink, QrCode, Tag } from "lucide-react";
import { getPublicAssetUrl, shortAssetKey, type AssetItem } from "@/lib/assets/helpers";
import {
  downloadLabelPng,
  downloadQrPng,
  generateQrDataUrl,
} from "@/lib/assets/qr-label";

export default function AssetQrCard({
  asset,
  onError,
}: {
  asset: AssetItem;
  onError?: (msg: string) => void;
}) {
  const [qrUrl, setQrUrl] = useState<string>("");
  const [busy, setBusy] = useState<"qr" | "label" | null>(null);

  const qrKey = shortAssetKey(asset);

  useEffect(() => {
    let active = true;
    generateQrDataUrl(qrKey, 480)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) onError?.("Failed to generate QR code.");
      });
    return () => {
      active = false;
    };
  }, [qrKey, onError]);

  async function handleQr() {
    setBusy("qr");
    try {
      await downloadQrPng(asset);
    } catch {
      onError?.("Failed to download QR PNG.");
    } finally {
      setBusy(null);
    }
  }

  async function handleLabel() {
    setBusy("label");
    try {
      await downloadLabelPng(asset);
    } catch {
      onError?.("Failed to download Label PNG.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="ast-card ast-qr-sticky">
      <div className="ast-card-title">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <QrCode size={18} /> QR Code
        </span>
        <a
          href={getPublicAssetUrl(qrKey)}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            fontSize: 12,
            color: "var(--teal)",
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            textDecoration: "none",
          }}
        >
          Public page <ExternalLink size={13} />
        </a>
      </div>

      <div className="ast-qr-frame">
        <div className="ast-qr-inner">
          {qrUrl ? (
            <img src={qrUrl} alt={`QR code for ${asset.asset_id}`} />
          ) : (
            <div
              style={{
                width: 210,
                height: 210,
                display: "grid",
                placeItems: "center",
                color: "var(--muted)",
                fontSize: 13,
              }}
            >
              Generating QR…
            </div>
          )}
        </div>
      </div>

      <p
        style={{
          fontSize: 12,
          color: "var(--muted)",
          textAlign: "center",
          marginBottom: 14,
        }}
      >
        This QR always reflects the latest asset data when scanned.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy !== null}
          onClick={handleQr}
          style={{ minHeight: 40, padding: "8px 12px", fontSize: 13 }}
        >
          <Download size={15} />
          {busy === "qr" ? "Saving…" : "QR PNG"}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy !== null}
          onClick={handleLabel}
          style={{ minHeight: 40, padding: "8px 12px", fontSize: 13 }}
        >
          <Tag size={15} />
          {busy === "label" ? "Saving…" : "Label PNG"}
        </button>
      </div>
    </div>
  );
}
