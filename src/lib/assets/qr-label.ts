"use client";
import QRCode from "qrcode";
import { getPublicAssetUrl, shortAssetKey, type AssetItem } from "./helpers";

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
    errorCorrectionLevel: "L",
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });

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
  // Compact label: 31.6mm x 36.0mm at 24 px/mm (full 30mm QR + full-size fonts, minimal empty space)
  const pxPerMm = 24;
  const w = Math.round(31.6 * pxPerMm); // 758
  const h = Math.round(36.0 * pxPerMm); // 864
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  // Outer rounded border: 0.4mm stroke inset 0.35mm
  const inset = 0.35 * pxPerMm;
  const borderRadius = 1.0 * pxPerMm;
  drawRoundedRect(ctx, inset, inset, w - inset * 2, h - inset * 2, borderRadius);
  ctx.lineWidth = 0.4 * pxPerMm;
  ctx.strokeStyle = "#cbd5e1";
  ctx.stroke();

  // Full 30mm QR code starting tightly 0.8mm from top
  const qrSize = 30 * pxPerMm; // 720
  const qrX = (w - qrSize) / 2;
  const qrY = 0.8 * pxPerMm;
  const qrCanvas = await renderQrCanvas(shortAssetKey(asset), qrSize);
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

  const maxTextW = w - inset * 2 - 1.2 * pxPerMm;
  ctx.textBaseline = "middle";

  const idText = asset.asset_id || "ADV-AST-000";
  const caption = "Scan QR to get details";
  const idY = qrY + qrSize + 1.55 * pxPerMm;
  const capY = qrY + qrSize + 3.75 * pxPerMm;
  const textMidY = (idY + capY) / 2;

  let logo: HTMLImageElement | null = null;
  try {
    logo = await loadImage(LOGO_URL);
  } catch {
    logo = null;
  }

  const logoH = 4.4 * pxPerMm; // ~106px tall, big & bold next to the two text lines
  const logoW = logo
    ? (logo.naturalWidth / Math.max(1, logo.naturalHeight)) * logoH
    : 0;
  const logoGap = 1.1 * pxPerMm;

  // Measure both text lines so logo sits neatly right next to them on the left
  const textMaxW = logo ? maxTextW - logoW - logoGap : maxTextW;
  fitText(ctx, idText, textMaxW, 42, 18, "700");
  const idW = ctx.measureText(idText).width;
  fitText(ctx, caption, textMaxW, 28, 14, "400");
  const capW = ctx.measureText(caption).width;
  const textBlockW = Math.max(idW, capW);

  const totalW = (logo ? logoW + logoGap : 0) + textBlockW;
  const blockStartX = (w - totalW) / 2;
  const textCenterX = blockStartX + (logo ? logoW + logoGap : 0) + textBlockW / 2;

  if (logo) {
    ctx.drawImage(logo, blockStartX, textMidY - logoH / 2, logoW, logoH);
  }

  ctx.textAlign = "center";
  fitText(ctx, idText, textMaxW, 42, 18, "700");
  ctx.fillStyle = "#0f172a";
  ctx.fillText(idText, textCenterX, idY);

  fitText(ctx, caption, textMaxW, 28, 14, "400");
  ctx.fillStyle = "#154d30";
  ctx.fillText(caption, textCenterX, capY);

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
  const url = await generateQrDataUrl(shortAssetKey(asset), 800);
  triggerDownload(url, `QR-${asset.asset_id || asset.id}.png`);
}

export async function downloadLabelPng(asset: AssetItem) {
  const canvas = await renderPrintableLabelCanvas(asset);
  triggerDownload(
    canvas.toDataURL("image/png"),
    `Label-${asset.asset_id || asset.id}.png`,
  );
}
