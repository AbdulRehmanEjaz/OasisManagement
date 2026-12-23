"use client";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import type { AssetFilterState, AssetItem } from "./helpers";

function todayStamp() {
  return new Date().toISOString().slice(0, 10);
}

function formatFilterSummary(filters: AssetFilterState): string {
  const parts: string[] = [];
  if (filters.query.trim()) parts.push(`Search: "${filters.query.trim()}"`);
  if (filters.category && filters.category !== "all")
    parts.push(`Category: ${filters.category}`);
  if (filters.site && filters.site !== "all")
    parts.push(`Site: ${filters.site}`);
  if (filters.status && filters.status !== "all")
    parts.push(`Status: ${filters.status}`);
  return parts.length ? parts.join("  |  ") : "All assets (no filters applied)";
}

export function downloadPdfReport(
  assets: AssetItem[],
  filters: AssetFilterState,
) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // Header band (Oasis dark green)
  doc.setFillColor(21, 77, 48);
  doc.rect(0, 0, pageW, 24, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Asset & Inventory Report", 14, 11);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    `Generated: ${new Date().toLocaleString()}`,
    pageW - 14,
    11,
    { align: "right" },
  );
  doc.text("ADVACON Operations Hub — Asset Management", 14, 18);

  const total = assets.length;
  const active = assets.filter((a) => a.status === "Active").length;
  const repair = assets.filter((a) => a.status === "In Repair").length;
  const lost = assets.filter((a) => a.status === "Lost").length;

  doc.setTextColor(25, 59, 41);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(
    `Total: ${total}   |   Active: ${active}   |   In Repair: ${repair}   |   Lost: ${lost}`,
    14,
    32,
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 118, 93);
  doc.text(`Filters: ${formatFilterSummary(filters)}`, 14, 38);

  autoTable(doc, {
    startY: 43,
    head: [
      [
        "Asset ID",
        "Name",
        "Category",
        "Site",
        "Assigned To",
        "Serial / IMEI",
        "Status",
        "Notes",
      ],
    ],
    body: assets.map((a) => [
      a.asset_id,
      a.name,
      a.category,
      a.site || "—",
      a.assigned_to || "—",
      a.serial_number || "—",
      a.status,
      a.notes || "",
    ]),
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      lineColor: [220, 226, 213],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [35, 124, 70],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: [247, 240, 223],
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(100, 118, 93);
      doc.text(
        "ADVACON — Asset & Inventory Management",
        14,
        pageH - 7,
      );
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        pageW - 14,
        pageH - 7,
        { align: "right" },
      );
    },
  });

  doc.save(`asset-report-${todayStamp()}.pdf`);
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function styleHeaderRow(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF154D30" },
    };
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = {
      top: { style: "thin", color: { argb: "FFDCE2D5" } },
      bottom: { style: "thin", color: { argb: "FFDCE2D5" } },
      left: { style: "thin", color: { argb: "FFDCE2D5" } },
      right: { style: "thin", color: { argb: "FFDCE2D5" } },
    };
  });
  row.height = 24;
}

function styleDataRow(row: ExcelJS.Row, idx: number) {
  row.eachCell((cell) => {
    if (idx % 2 === 1) {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF7F0DF" },
      };
    }
    cell.font = { size: 10, color: { argb: "FF193B29" } };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: "FFE4DCC7" } },
      bottom: { style: "thin", color: { argb: "FFE4DCC7" } },
      left: { style: "thin", color: { argb: "FFE4DCC7" } },
      right: { style: "thin", color: { argb: "FFE4DCC7" } },
    };
  });
}

export async function downloadExcelReport(
  assets: AssetItem[],
  filters: AssetFilterState,
) {
  const wb = new ExcelJS.Workbook();
  const summary = wb.addWorksheet("Summary");
  summary.columns = [
    { width: 26 },
    { width: 42 },
  ];
  summary.addRow(["ADVACON Asset & Inventory Report", ""]);
  summary.getRow(1).font = { bold: true, size: 14, color: { argb: "FF154D30" } };
  summary.addRow(["Generated", new Date().toLocaleString()]);
  summary.addRow(["Applied Filters", formatFilterSummary(filters)]);
  summary.addRow([]);
  const metricHeader = summary.addRow(["Metric", "Value"]);
  styleHeaderRow(metricHeader);

  const metrics: [string, number][] = [
    ["Matching Assets", assets.length],
    ["Active", assets.filter((a) => a.status === "Active").length],
    ["Non-Active", assets.filter((a) => a.status === "Non-Active").length],
    ["In Repair", assets.filter((a) => a.status === "In Repair").length],
    ["Retired", assets.filter((a) => a.status === "Retired").length],
    ["Lost", assets.filter((a) => a.status === "Lost").length],
  ];
  metrics.forEach(([k, v], i) => {
    const r = summary.addRow([k, v]);
    styleDataRow(r, i);
  });

  const sheet = wb.addWorksheet("Assets");
  sheet.columns = [
    { header: "Asset ID", key: "asset_id", width: 16 },
    { header: "Name", key: "name", width: 28 },
    { header: "Category", key: "category", width: 18 },
    { header: "Site", key: "site", width: 18 },
    { header: "Assigned To", key: "assigned_to", width: 22 },
    { header: "Iqama No.", key: "iqama_number", width: 16 },
    { header: "Serial / IMEI", key: "serial_number", width: 22 },
    { header: "Status", key: "status", width: 14 },
    { header: "Notes", key: "notes", width: 32 },
  ];
  styleHeaderRow(sheet.getRow(1));
  assets.forEach((a, i) => {
    const r = sheet.addRow(a);
    styleDataRow(r, i);
  });

  const buf = await wb.xlsx.writeBuffer();
  saveBlob(
    new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `asset-report-${todayStamp()}.xlsx`,
  );
}

export async function downloadFullExcelReport(allAssets: AssetItem[]) {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("All Assets");
  sheet.columns = [
    { header: "Asset ID", key: "asset_id", width: 16 },
    { header: "Name", key: "name", width: 28 },
    { header: "Category", key: "category", width: 18 },
    { header: "Site", key: "site", width: 18 },
    { header: "Status", key: "status", width: 14 },
    { header: "Assigned To", key: "assigned_to", width: 22 },
    { header: "Iqama No.", key: "iqama_number", width: 16 },
    { header: "Serial / IMEI", key: "serial_number", width: 22 },
    { header: "Processor", key: "cpu", width: 20 },
    { header: "RAM", key: "ram", width: 14 },
    { header: "Storage", key: "storage", width: 16 },
    { header: "GPU", key: "gpu", width: 20 },
    { header: "Refresh Rate", key: "refresh_rate", width: 14 },
    { header: "Size", key: "display_size", width: 14 },
    { header: "Notes", key: "notes", width: 34 },
  ];
  styleHeaderRow(sheet.getRow(1));
  allAssets.forEach((a, i) => {
    const r = sheet.addRow(a);
    styleDataRow(r, i);
  });

  const buf = await wb.xlsx.writeBuffer();
  saveBlob(
    new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `full-asset-report-${todayStamp()}.xlsx`,
  );
}
