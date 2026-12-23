"use client";
import QRCode from "qrcode";
import { getPublicAssetUrl, type AssetItem } from "./helpers";

const LOGO_URL = "/branding/advacon-qr-logo.png";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function renderQrCanvas(
  assetIdOrUuid: string,
  sizePx = 720,
): Promise<HTMLCanvasElement> {
  const url = getPublicAssetUrl(assetIdOrUuid);
  const canvas = document.createElement("canvas");
  canvas.width = sizePx;
  canvas.height = sizePx;

  await QRCode.toCanvas(canvas, url, {
    width: sizePx,
    margin: 1,
    errorCorrectionLevel: "Q",
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });

  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  try {
    const logo = await loadImage(LOGO_URL);
    const boxSize = Math.round(sizePx * 0.24);
    const boxX = Math.round((sizePx - boxSize) / 2);
    const boxY = Math.round((sizePx - boxSize) / 2);
    const radius = Math.round(boxSize * 0.18);

    ctx.save();
    drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, radius);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = Math.max(2, Math.round(sizePx * 0.004));
    ctx.strokeStyle = "#e2e8f0";
    ctx.stroke();

    const pad = Math.round(boxSize * 0.08);
    const availW = boxSize - pad * 2;
    const availH = boxSize - pad * 2;
    const ratio = logo.naturalWidth / Math.max(1, logo.naturalHeight);
    let drawW = availW;
    let drawH = availW / ratio;
    if (drawH > availH) {
      drawH = availH;
      drawW = availH * ratio;
    }
    const drawX = boxX + (boxSize - drawW) / 2;
    const drawY = boxY + (boxSize - drawH) / 2;
    ctx.drawImage(logo, drawX, drawY, drawW, drawH);
    ctx.restore();
  } catch {
    // If logo fails to load, return clean QR without overlay
  }

  return canvas;
}

export async function generateQrDataUrl(
  assetIdOrUuid: string,
  sizePx = 560,
): Promise<string> {
  const canvas = await renderQrCanvas(assetIdOrUuid, sizePx);
  return canvas.toDataURL("image/png");
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startPx: number,
  minPx: number,
  weight: "400" | "700",
): number {
  let size = startPx;
  while (size > minPx) {
    ctx.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 1;
  }
  ctx.font = `${weight} ${minPx}px "Segoe UI", Arial, sans-serif`;
  return minPx;
}

export async function renderPrintableLabelCanvas(
  asset: AssetItem,
): Promise<HTMLCanvasElement> {
  // 32mm x 39mm at 24 px/mm
  const pxPerMm = 24;
  const w = 32 * pxPerMm; // 768
  const h = 39 * pxPerMm; // 936
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  // Outer rounded border: 0.4mm stroke inset 0.5mm
  const inset = 0.5 * pxPerMm;
  const borderRadius = 1.2 * pxPerMm;
  drawRoundedRect(ctx, inset, inset, w - inset * 2, h - inset * 2, borderRadius);
  ctx.lineWidth = 0.4 * pxPerMm;
  ctx.strokeStyle = "#cbd5e1";
  ctx.stroke();

  // QR code: 30mm wide starting 1.2mm from top
  const qrSize = 30 * pxPerMm; // 720
  const qrX = (w - qrSize) / 2;
  const qrY = 1.2 * pxPerMm;
  const qrCanvas = await renderQrCanvas(asset.asset_id || asset.id, qrSize);
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

  const maxTextW = w - inset * 2 - 1.6 * pxPerMm;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Asset ID (regular)
  const idText = asset.asset_id || "ADV-AST-000";
  fitText(ctx, idText, maxTextW, 38, 16, "400");
  ctx.fillStyle = "#193b29";
  ctx.fillText(idText, w / 2, qrY + qrSize + 1.8 * pxPerMm);

  // Asset Name (bold)
  const nameText = asset.name || "Asset";
  fitText(ctx, nameText, maxTextW, 42, 16, "700");
  ctx.fillStyle = "#0f172a";
  ctx.fillText(nameText, w / 2, qrY + qrSize + 4.1 * pxPerMm);

  // Caption
  const caption = "Scan QR to get details";
  fitText(ctx, caption, maxTextW, 28, 14, "400");
  ctx.fillStyle = "#154d30";
  ctx.fillText(caption, w / 2, qrY + qrSize + 6.2 * pxPerMm);

  return canvas;
}

function triggerDownload(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function downloadQrPng(asset: AssetItem) {
  const url = await generateQrDataUrl(asset.asset_id || asset.id, 800);
  triggerDownload(url, `QR-${asset.asset_id || asset.id}.png`);
}

export async function downloadLabelPng(asset: AssetItem) {
  const canvas = await renderPrintableLabelCanvas(asset);
  triggerDownload(
    canvas.toDataURL("image/png"),
    `Label-${asset.asset_id || asset.id}.png`,
  );
}
