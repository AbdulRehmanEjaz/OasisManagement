"use client";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import {
  AttendanceStatus,
  STATUS_META,
  daysInMonth,
  displaySupervisor,
} from "./types";

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportCsv(headers: string[], rows: (string | number)[][], filename: string) {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\r\n");
  downloadBlob(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }), filename);
}

function addPdfHeaderAndSignatures(
  doc: jsPDF,
  title: string,
  subtitle: string,
  addSignatures = true,
) {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFillColor(4, 72, 133); // Company Primary #044885
  doc.rect(0, 0, pageW, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("ADVACON Contracting Co. — " + title, 12, 10);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(subtitle, 12, 17);
  doc.setTextColor(15, 23, 42);

  return () => {
    if (!addSignatures) return;
    const pageH = doc.internal.pageSize.getHeight();
    const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 40;
    let sigY = lastY + 18;
    if (sigY > pageH - 26) {
      doc.addPage();
      sigY = 28;
    }
    doc.setDrawColor(180, 180, 180);
    doc.line(14, sigY, 85, sigY);
    doc.line(pageW - 85, sigY, pageW - 14, sigY);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text("Supervisor / Al-Mushrif", 14, sigY + 5);
    doc.text("Administrator: AbdulRehman Ejaz", pageW - 85, sigY + 5);
  };
}

export function exportBrandedTablePdf(opts: {
  title: string;
  subtitle: string;
  headers: string[];
  rows: (string | number)[][];
  filename: string;
  landscape?: boolean;
}) {
  const doc = new jsPDF({ orientation: opts.landscape ? "landscape" : "portrait", unit: "mm", format: "a4" });
  const finish = addPdfHeaderAndSignatures(doc, opts.title, opts.subtitle, true);
  autoTable(doc, {
    startY: 27,
    head: [opts.headers],
    body: opts.rows,
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [4, 72, 133], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [243, 247, 252] },
    margin: { left: 10, right: 10 },
  });
  finish();
  doc.save(opts.filename);
}

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number" || typeof val === "boolean") return String(val).trim();
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === "object") {
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text || "").join("").trim();
    }
    if ("text" in val && typeof val.text === "string") return val.text.trim();
    if ("result" in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
  }
  return String(val).trim();
}

export async function readXlsxRows(file: File): Promise<string[][]> {
  const wb = new ExcelJS.Workbook();
  const buf = await file.arrayBuffer();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const rows: string[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const values: string[] = [];
    const colCount = Math.max(row.cellCount, row.actualCellCount);
    for (let c = 1; c <= colCount; c++) {
      values.push(cellToString(row.getCell(c).value));
    }
    if (values.some((v) => v.length > 0)) rows.push(values);
  });
  return rows;
}

export async function exportBrandedTableExcel(opts: {
  title: string;
  subtitle: string;
  headers: string[];
  rows: (string | number)[][];
  filename: string;
  sheetName?: string;
}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(opts.sheetName || "Workers", {
    views: [{ state: "frozen", ySplit: 3 }],
  });

  const titleRow = ws.addRow([`ADVACON Contracting Co. — ${opts.title}`]);
  titleRow.font = { bold: true, size: 13, color: { argb: "FF044885" } };

  const subRow = ws.addRow([opts.subtitle]);
  subRow.font = { size: 10, color: { argb: "FF64748B" } };

  const headerRow = ws.addRow(opts.headers);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF044885" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin", color: { argb: "FFD0D7E2" } },
      bottom: { style: "thin", color: { argb: "FFD0D7E2" } },
      left: { style: "thin", color: { argb: "FFD0D7E2" } },
      right: { style: "thin", color: { argb: "FFD0D7E2" } },
    };
  });

  opts.rows.forEach((r, idx) => {
    const row = ws.addRow(r);
    row.eachCell((cell) => {
      cell.font = { size: 10, color: { argb: "FF0F172A" } };
      if (idx % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F7FC" } };
      }
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
    });
  });

  opts.headers.forEach((h, i) => {
    let maxLen = h.length + 4;
    for (const r of opts.rows) {
      const len = String(r[i] ?? "").length + 3;
      if (len > maxLen) maxLen = len;
    }
    ws.getColumn(i + 1).width = Math.min(38, Math.max(8, maxLen));
  });

  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    opts.filename,
  );
}

function addReferenceSheet(
  wb: ExcelJS.Workbook,
  opts: { projects: string[]; companies: string[]; supervisors: string[] },
) {
  const ref = wb.addWorksheet("Reference Lists");
  const header = ref.addRow(["Projects", "Companies", "Supervisors", "Valid Status"]);
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF044885" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });
  const statuses = ["active", "inactive"];
  const maxRows = Math.max(
    opts.projects.length,
    opts.companies.length,
    opts.supervisors.length,
    statuses.length,
    1,
  );
  for (let i = 0; i < maxRows; i++) {
    ref.addRow([
      opts.projects[i] || "",
      opts.companies[i] || "",
      opts.supervisors[i] || "",
      statuses[i] || "",
    ]);
  }
  ref.getColumn(1).width = 28;
  ref.getColumn(2).width = 26;
  ref.getColumn(3).width = 24;
  ref.getColumn(4).width = 16;
}

export async function downloadWorkersTemplateXlsx(opts: {
  projects: string[];
  companies: string[];
  supervisors: string[];
}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Workers", { views: [{ state: "frozen", ySplit: 1 }] });
  const headers = [
    "Full Name *",
    "Worker ID *",
    "Position *",
    "Company",
    "Project",
    "Supervisor",
    "Status",
  ];
  const headerRow = ws.addRow(headers);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF044885" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });

  // 1 sample row (replace or add rows below)
  const sample = ws.addRow([
    "Muhammad Ali",
    "257820693",
    "Labour",
    opts.companies[0] || "ADVACON",
    opts.projects[0] || "",
    opts.supervisors[0] || "",
    "active",
  ]);
  sample.eachCell((cell) => {
    cell.font = { size: 10, italic: true, color: { argb: "FF475569" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F7FC" } };
  });

  addReferenceSheet(wb, opts);

  // Add Excel dropdown validations for rows 2..500
  for (let r = 2; r <= 500; r++) {
    if (opts.companies.length > 0) {
      ws.getCell(`D${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`'Reference Lists'!$B$2:$B$${opts.companies.length + 1}`],
      };
    }
    if (opts.projects.length > 0) {
      ws.getCell(`E${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`'Reference Lists'!$A$2:$A$${opts.projects.length + 1}`],
      };
    }
    if (opts.supervisors.length > 0) {
      ws.getCell(`F${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`'Reference Lists'!$C$2:$C$${opts.supervisors.length + 1}`],
      };
    }
    ws.getCell(`G${r}`).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [`'Reference Lists'!$D$2:$D$3`],
    };
  }

  ws.columns = [
    { width: 26 },
    { width: 16 },
    { width: 18 },
    { width: 22 },
    { width: 26 },
    { width: 22 },
    { width: 12 },
  ];

  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    "advacon-workers-template.xlsx",
  );
}

export async function downloadEquipmentTemplateXlsx(opts: {
  projects: string[];
  companies: string[];
  supervisors: string[];
}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Equipment", { views: [{ state: "frozen", ySplit: 1 }] });
  const headers = [
    "Equipment Name *",
    "Plate No",
    "Driver Name",
    "Driver ID",
    "Supervisor",
    "Company",
    "Project",
    "Daily Rate (SAR)",
    "Status",
  ];
  const headerRow = ws.addRow(headers);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF044885" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });

  const sample = ws.addRow([
    "Wheel Loader",
    "ABC 1234",
    "Khalid Ahmad",
    "2386922625",
    opts.supervisors[0] || "",
    opts.companies[0] || "ADVACON",
    opts.projects[0] || "",
    650,
    "active",
  ]);
  sample.eachCell((cell) => {
    cell.font = { size: 10, italic: true, color: { argb: "FF475569" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F7FC" } };
  });

  addReferenceSheet(wb, opts);

  for (let r = 2; r <= 500; r++) {
    if (opts.supervisors.length > 0) {
      ws.getCell(`E${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`'Reference Lists'!$C$2:$C$${opts.supervisors.length + 1}`],
      };
    }
    if (opts.companies.length > 0) {
      ws.getCell(`F${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`'Reference Lists'!$B$2:$B$${opts.companies.length + 1}`],
      };
    }
    if (opts.projects.length > 0) {
      ws.getCell(`G${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`'Reference Lists'!$A$2:$A$${opts.projects.length + 1}`],
      };
    }
    ws.getCell(`I${r}`).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [`'Reference Lists'!$D$2:$D$3`],
    };
  }

  ws.columns = [
    { width: 24 },
    { width: 15 },
    { width: 22 },
    { width: 16 },
    { width: 22 },
    { width: 22 },
    { width: 26 },
    { width: 16 },
    { width: 12 },
  ];

  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    "advacon-equipment-template.xlsx",
  );
}

export async function exportTimesheetExcel(opts: {
  title: string;
  month: string;
  showSupervisor: boolean;
  rows: Array<{
    name: string;
    code: string;
    position: string;
    company: string;
    supervisor: string;
    days: Record<number, AttendanceStatus>;
    presentCount: number;
  }>;
  filename: string;
}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Timesheet", { views: [{ state: "frozen", xSplit: 3, ySplit: 2 }] });
  const totalDays = daysInMonth(opts.month);

  const baseHeaders = ["#", "Name", "ID / Plate", "Position", "Company"];
  if (opts.showSupervisor) baseHeaders.push("Supervisor");
  const dayHeaders = Array.from({ length: totalDays }, (_, i) => String(i + 1));
  const headers = [...baseHeaders, ...dayHeaders, "Present"];

  ws.addRow([`${opts.title} — ${opts.month}`]);
  ws.getRow(1).font = { bold: true, size: 13, color: { argb: "FF154D30" } };

  const headerRow = ws.addRow(headers);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF154D30" } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin", color: { argb: "FFD0D0D0" } },
      bottom: { style: "thin", color: { argb: "FFD0D0D0" } },
      left: { style: "thin", color: { argb: "FFD0D0D0" } },
      right: { style: "thin", color: { argb: "FFD0D0D0" } },
    };
  });

  opts.rows.forEach((r, idx) => {
    const base = [idx + 1, r.name, r.code, r.position, r.company || "—"];
    if (opts.showSupervisor) base.push(displaySupervisor(r.supervisor));
    const dayCells = Array.from({ length: totalDays }, (_, i) => {
      const st = r.days[i + 1];
      return st ? STATUS_META[st].letter : "";
    });
    const row = ws.addRow([...base, ...dayCells, r.presentCount]);
    const dayStartCol = base.length + 1;
    for (let d = 1; d <= totalDays; d++) {
      const st = r.days[d];
      const cell = row.getCell(dayStartCol + d - 1);
      cell.alignment = { horizontal: "center", vertical: "middle" };
      if (st) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: STATUS_META[st].hex } };
        cell.font = { bold: true, size: 9 };
      }
    }
    const totCell = row.getCell(dayStartCol + totalDays);
    totCell.font = { bold: true };
    totCell.alignment = { horizontal: "center", vertical: "middle" };
  });

  // Set column widths — day columns fixed ~35px (ExcelJS width ~5)
  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 24;
  ws.getColumn(3).width = 14;
  ws.getColumn(4).width = 18;
  ws.getColumn(5).width = 18;
  if (opts.showSupervisor) ws.getColumn(6).width = 18;
  const dayStart = opts.showSupervisor ? 7 : 6;
  for (let i = 0; i < totalDays; i++) {
    ws.getColumn(dayStart + i).width = 5;
  }
  ws.getColumn(dayStart + totalDays).width = 10;

  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), opts.filename);
}

export async function exportElementAsPng(el: HTMLElement, filename: string, width = 794) {
  const rect = el.getBoundingClientRect();
  const h = Math.max(rect.height, 400);
  const clone = el.cloneNode(true) as HTMLElement;
  clone.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 2}" height="${h * 2}" viewBox="0 0 ${width} ${h}">
    <foreignObject width="100%" height="100%">
      <div xmlns="http://www.w3.org/1999/xhtml" style="background:#fffdf7;color:#193b29;font-family:Segoe UI,Arial,sans-serif;width:${width}px;">
        ${clone.outerHTML}
      </div>
    </foreignObject>
  </svg>`;
  const img = new Image();
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = (e) => reject(e);
    img.src = url;
  });
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#fffdf7";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, filename);
    }, "image/png");
  }
  URL.revokeObjectURL(url);
}
