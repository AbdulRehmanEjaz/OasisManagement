"use client";
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { serialFieldLabel, type AssetItem } from "./helpers";

const LOGO_URL = "/branding/advacon-alula-oasis-transparent.png";

async function fetchLogoBuffer(): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(LOGO_URL);
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
};

const THIN_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
};

function infoRow(label: string, value: string, bordered: boolean) {
  const borders = bordered ? THIN_BORDERS : NO_BORDERS;
  return new TableRow({
    children: [
      new TableCell({
        width: { size: 35, type: WidthType.PERCENTAGE },
        borders,
        margins: { top: 80, bottom: 80, left: 120, right: 120 },
        children: [
          new Paragraph({
            children: [new TextRun({ text: label, bold: true, size: 20 })],
          }),
        ],
      }),
      new TableCell({
        width: { size: 65, type: WidthType.PERCENTAGE },
        borders,
        margins: { top: 80, bottom: 80, left: 120, right: 120 },
        children: [
          new Paragraph({
            children: [new TextRun({ text: value || "—", size: 20 })],
          }),
        ],
      }),
    ],
  });
}

export async function downloadAssetFormDocx(
  asset: AssetItem,
  kind: "handover" | "return",
) {
  const isHandover = kind === "handover";
  const title = isHandover
    ? "Company Asset Handover Confirmation Form"
    : "Company Asset Returning Confirmation Form";
  const actionWord = isHandover ? "RECEIVING" : "RETURNING";
  const today = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const logoBuf = await fetchLogoBuffer();
  const children: (Paragraph | Table)[] = [];

  if (logoBuf) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [
          new ImageRun({
            data: logoBuf,
            transformation: { width: 220, height: 73 },
            type: "png",
          }),
        ],
      }),
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 280 },
      children: [
        new TextRun({
          text: title,
          bold: true,
          size: 28,
          color: "154D30",
        }),
      ],
    }),
  );

  // Borderless personal-info table
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        infoRow("Name", asset.assigned_to, false),
        infoRow("Iqama Number", asset.iqama_number, false),
        infoRow("Position", asset.position || "", false),
        infoRow("Site Location", asset.site, false),
      ],
    }),
  );

  children.push(new Paragraph({ spacing: { after: 200 } }));

  const ramStorage = [asset.ram, asset.storage].filter(Boolean).join(" / ");

  // Bordered asset table
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        infoRow("ASSET / BRAND", asset.name, true),
        infoRow("ASSET ID", asset.asset_id, true),
        infoRow(serialFieldLabel(asset.category).toUpperCase(), asset.serial_number, true),
        infoRow("PROCESSOR", asset.cpu, true),
        infoRow("MODEL / CATEGORY", asset.category, true),
        infoRow("RAM / STORAGE", ramStorage, true),
        infoRow("COLOR", "", true),
        infoRow("GRAPHICS", asset.gpu, true),
      ],
    }),
  );

  children.push(
    new Paragraph({
      spacing: { before: 280, after: 320 },
      children: [
        new TextRun({
          text: "I hereby confirm that I am ",
          size: 20,
        }),
        new TextRun({
          text: actionWord,
          bold: true,
          size: 20,
        }),
        new TextRun({
          text: " the company asset listed above in good working condition and accept responsibility in accordance with ADVACON company asset policy.",
          size: 20,
        }),
      ],
    }),
  );

  // Signature block
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              children: [
                new Paragraph({
                  children: [new TextRun({ text: "Employee", bold: true, size: 22 })],
                }),
                new Paragraph({
                  spacing: { before: 140 },
                  children: [
                    new TextRun({
                      text: `Name: ${asset.assigned_to || "________________________"}`,
                      size: 20,
                    }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 140 },
                  children: [
                    new TextRun({ text: "Signature: _____________________", size: 20 }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 140 },
                  children: [new TextRun({ text: `Date: ${today}`, size: 20 })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: NO_BORDERS,
              children: [
                new Paragraph({
                  children: [new TextRun({ text: "Admin / IT", bold: true, size: 22 })],
                }),
                new Paragraph({
                  spacing: { before: 140 },
                  children: [
                    new TextRun({ text: "Name: ________________________", size: 20 }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 140 },
                  children: [
                    new TextRun({ text: "Signature: _____________________", size: 20 }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 140 },
                  children: [new TextRun({ text: `Date: ${today}`, size: 20 })],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 420 },
      children: [
        new TextRun({
          text: "ADVACON Co. Ltd. — Operations Hub Asset Management  |  info@advacon.com.sa",
          size: 16,
          color: "64748B",
        }),
      ],
    }),
  );

  const doc = new Document({
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${isHandover ? "Handover" : "Return"}-Form-${asset.asset_id || asset.id}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
