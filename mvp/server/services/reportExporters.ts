import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import PDFDocument from "pdfkit";
import type { ReportSiteInfo } from "../../shared/reports.js";

export type ColumnFormat =
  | "text"
  | "money"
  | "percent"
  | "milli"
  | "integer"
  | "date"
  | "boolean";

export type ExportColumn<T extends Record<string, unknown> = Record<string, unknown>> = {
  key: keyof T & string;
  label: string;
  format?: ColumnFormat;
  width?: number;
  align?: "left" | "right" | "center";
  total?: boolean;
};

export type ExportSheet<T extends Record<string, unknown> = Record<string, unknown>> = {
  name: string;
  columns: ExportColumn<T>[];
  rows: T[];
};

export type ExportSummaryItem = {
  label: string;
  value: string;
};

export type TabularReportSpec = {
  filenameBase: string;
  title: string;
  subtitle: string;
  site: ReportSiteInfo;
  generatedAt: string;
  summary?: ExportSummaryItem[];
  sheets: ExportSheet[];
};

export type ExportArtifact = {
  buffer: Buffer;
  sha256: string;
  contentType: string;
  filename: string;
};

export function formatMoneyBr(cents: number): string {
  const value = Number(cents || 0) / 100;
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function formatMilliBr(milli: number): string {
  const value = Number(milli || 0) / 1000;
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 3,
    maximumFractionDigits: 3,
  });
}

export function formatPercentBr(pct: number): string {
  return `${Number(pct || 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  })}%`;
}

export function formatDateBrIso(iso: string): string {
  if (!iso) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }
  if (/^\d{4}-\d{2}$/.test(iso)) {
    const [y, m] = iso.split("-");
    return `${m}/${y}`;
  }
  return iso;
}

export function formatCnpjBr(cnpj: string | null | undefined): string {
  if (!cnpj) return "";
  const digits = cnpj.replace(/\D/g, "");
  if (digits.length !== 14) return cnpj;
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

function formatDateDisplay(value: unknown): string {
  if (!value) return "";
  const raw = value instanceof Date ? value.toISOString() : String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-");
    return `${d}/${m}/${y}`;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

export function formatCellText(value: unknown, format: ColumnFormat = "text"): string {
  if (value === null || value === undefined) return "";
  switch (format) {
    case "money":
      return formatMoneyBr(Number(value));
    case "percent":
      return formatPercentBr(Number(value));
    case "milli":
      return formatMilliBr(Number(value));
    case "integer":
      return Number(value).toLocaleString("pt-BR");
    case "date":
      return formatDateDisplay(value);
    case "boolean":
      return value ? "Sim" : "Não";
    default:
      return String(value);
  }
}

function sanitizeCsvCell(value: unknown): string {
  const str = String(value instanceof Date ? value.toISOString() : (value ?? ""));
  const safe = str.replace(/^(?=\s*[=+@-])/u, "'").replaceAll('"', '""');
  return `"${safe}"`;
}

export function buildCsv(spec: TabularReportSpec): ExportArtifact {
  const sheet = spec.sheets[0];
  const header = sheet.columns.map((c) => sanitizeCsvCell(c.label)).join(";");
  const lines = sheet.rows.map((row) =>
    sheet.columns
      .map((col) => {
        const raw = row[col.key];
        if (col.format === "money") {
          return sanitizeCsvCell((Number(raw || 0) / 100).toFixed(2).replace(".", ","));
        }
        if (col.format === "milli") {
          return sanitizeCsvCell((Number(raw || 0) / 1000).toFixed(3).replace(".", ","));
        }
        if (col.format === "percent") {
          return sanitizeCsvCell(Number(raw || 0).toFixed(2).replace(".", ","));
        }
        if (col.format === "boolean") {
          return sanitizeCsvCell(raw ? "Sim" : "Não");
        }
        if (col.format === "date") {
          return sanitizeCsvCell(formatDateDisplay(raw));
        }
        return sanitizeCsvCell(raw ?? "");
      })
      .join(";"),
  );
  const csv = "\ufeff" + [header, ...lines].join("\r\n");
  const buffer = Buffer.from(csv, "utf8");
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  return {
    buffer,
    sha256,
    contentType: "text/csv; charset=utf-8",
    filename: `${spec.filenameBase}.csv`,
  };
}

function safeSheetName(name: string): string {
  return name.replace(/[\\/*?:[\]]/g, " ").trim().slice(0, 31) || "Relatorio";
}

export async function buildXlsx(spec: TabularReportSpec): Promise<ExportArtifact> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Fechô ERP";
  workbook.created = new Date(spec.generatedAt);

  for (const sheetSpec of spec.sheets) {
    const ws = workbook.addWorksheet(safeSheetName(sheetSpec.name), {
      views: [{ state: "frozen", ySplit: 4 }],
    });

    const colCount = Math.max(sheetSpec.columns.length, 1);
    const formattedCnpj = formatCnpjBr(spec.site.issuer_cnpj);
    const titleRow = ws.addRow([`${spec.site.name}${formattedCnpj ? ` · CNPJ ${formattedCnpj}` : ""}`]);
    titleRow.font = { bold: true, size: 12, color: { argb: "FF1F2937" } };
    ws.mergeCells(1, 1, 1, colCount);

    const subRow = ws.addRow([`${spec.title} — ${spec.subtitle}`]);
    subRow.font = { italic: true, size: 10, color: { argb: "FF4B5563" } };
    ws.mergeCells(2, 1, 2, colCount);

    ws.addRow([]);

    const headerRow = ws.addRow(sheetSpec.columns.map((c) => c.label));
    headerRow.height = 22;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF1E293B" },
      };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });

    for (const row of sheetSpec.rows) {
      const values = sheetSpec.columns.map((col) => {
        const raw = row[col.key];
        if (raw === null || raw === undefined) return "";
        if (col.format === "money") return Number(raw) / 100;
        if (col.format === "milli") return Number(raw) / 1000;
        if (col.format === "percent") return Number(raw) / 100;
        if (col.format === "integer") return Number(raw);
        if (col.format === "boolean") return raw ? "Sim" : "Não";
        if (col.format === "date") return formatDateDisplay(raw);
        return String(raw);
      });
      const added = ws.addRow(values);
      sheetSpec.columns.forEach((col, idx) => {
        const cell = added.getCell(idx + 1);
        if (col.format === "money") {
          cell.numFmt = 'R$ #,##0.00';
          cell.alignment = { horizontal: "right" };
        } else if (col.format === "milli") {
          cell.numFmt = "#,##0.###";
          cell.alignment = { horizontal: "right" };
        } else if (col.format === "percent") {
          cell.numFmt = "0.00%";
          cell.alignment = { horizontal: "right" };
        } else if (col.format === "integer") {
          cell.numFmt = "#,##0";
          cell.alignment = { horizontal: "right" };
        } else if (col.align) {
          cell.alignment = { horizontal: col.align };
        }
      });
    }

    const hasTotals = sheetSpec.columns.some((c) => c.total);
    if (hasTotals && sheetSpec.rows.length > 0) {
      const totalValues = sheetSpec.columns.map((col, idx) => {
        if (idx === 0) return "TOTAL";
        if (!col.total) return "";
        const sum = sheetSpec.rows.reduce((acc, r) => acc + Number(r[col.key] ?? 0), 0);
        if (col.format === "money") return sum / 100;
        if (col.format === "milli") return sum / 1000;
        return sum;
      });
      const totalRow = ws.addRow(totalValues);
      totalRow.font = { bold: true };
      totalRow.eachCell((cell, colNumber) => {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF1F5F9" },
        };
        const col = sheetSpec.columns[colNumber - 1];
        if (col?.format === "money") {
          cell.numFmt = 'R$ #,##0.00';
          cell.alignment = { horizontal: "right" };
        } else if (col?.format === "milli") {
          cell.numFmt = "#,##0.###";
          cell.alignment = { horizontal: "right" };
        } else if (col?.format === "integer") {
          cell.numFmt = "#,##0";
          cell.alignment = { horizontal: "right" };
        }
      });
    }

    sheetSpec.columns.forEach((col, idx) => {
      const column = ws.getColumn(idx + 1);
      const maxLen = Math.max(
        col.label.length + 2,
        ...sheetSpec.rows.slice(0, 100).map((r) => formatCellText(r[col.key], col.format).length + 2),
      );
      column.width = Math.min(Math.max(col.width ?? maxLen, 10), 42);
    });

    ws.autoFilter = {
      from: { row: 4, column: 1 },
      to: { row: 4 + sheetSpec.rows.length, column: colCount },
    };
  }

  const raw = await workbook.xlsx.writeBuffer();
  const buffer = Buffer.from(raw);
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  return {
    buffer,
    sha256,
    contentType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    filename: `${spec.filenameBase}.xlsx`,
  };
}

export async function buildPdf(spec: TabularReportSpec): Promise<ExportArtifact> {
  const maxCols = Math.max(...spec.sheets.map((s) => s.columns.length), 1);
  const landscape = maxCols > 6;

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: landscape ? "landscape" : "portrait",
      margin: 36,
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const left = doc.page.margins.left;

    const drawHeader = (sheetTitle?: string) => {
      doc
        .fillColor("#0f172a")
        .font("Helvetica-Bold")
        .fontSize(13)
        .text(spec.site.name, left, doc.y);
      const formattedCnpj = formatCnpjBr(spec.site.issuer_cnpj);
      const cnpjText = formattedCnpj ? `CNPJ: ${formattedCnpj}  ·  ` : "";
      doc
        .fillColor("#475569")
        .font("Helvetica")
        .fontSize(8.5)
        .text(`${cnpjText}Gerado em ${formatDateDisplay(spec.generatedAt)}`, left, doc.y + 1);
      doc
        .fillColor("#0f172a")
        .font("Helvetica-Bold")
        .fontSize(11)
        .text(sheetTitle ? `${spec.title} — ${sheetTitle}` : spec.title, left, doc.y + 6);
      doc
        .fillColor("#475569")
        .font("Helvetica")
        .fontSize(9)
        .text(spec.subtitle, left, doc.y + 1);
      doc.moveDown(0.5);
      doc
        .moveTo(left, doc.y)
        .lineTo(left + pageWidth, doc.y)
        .strokeColor("#cbd5e1")
        .lineWidth(0.75)
        .stroke();
      doc.moveDown(0.5);
    };

    drawHeader();

    if (spec.summary && spec.summary.length > 0) {
      const cols = Math.min(spec.summary.length, 4);
      const boxW = (pageWidth - (cols - 1) * 8) / cols;
      let startY = doc.y;
      spec.summary.forEach((item, idx) => {
        const colIdx = idx % cols;
        if (idx > 0 && colIdx === 0) {
          startY += 36;
        }
        const x = left + colIdx * (boxW + 8);
        doc
          .roundedRect(x, startY, boxW, 30, 4)
          .fillColor("#f8fafc")
          .strokeColor("#e2e8f0")
          .lineWidth(0.5)
          .fillAndStroke();
        doc
          .fillColor("#64748b")
          .font("Helvetica")
          .fontSize(7)
          .text(item.label, x + 6, startY + 5, { width: boxW - 12, ellipsis: true });
        doc
          .fillColor("#0f172a")
          .font("Helvetica-Bold")
          .fontSize(9.5)
          .text(item.value, x + 6, startY + 15, { width: boxW - 12, ellipsis: true });
      });
      doc.y = startY + 40;
    }

    spec.sheets.forEach((sheet, sheetIdx) => {
      if (sheetIdx > 0) {
        doc.addPage();
        drawHeader(sheet.name);
      } else if (spec.sheets.length > 1) {
        doc
          .fillColor("#1e293b")
          .font("Helvetica-Bold")
          .fontSize(10)
          .text(sheet.name, left, doc.y);
        doc.moveDown(0.3);
      }

      const totalWeight = sheet.columns.reduce((s, c) => s + (c.width ?? 14), 0);
      const widths = sheet.columns.map((c) => ((c.width ?? 14) / totalWeight) * pageWidth);
      const rowHeight = 16;

      const drawTableHeader = () => {
        const y = doc.y;
        doc.rect(left, y, pageWidth, rowHeight + 2).fill("#1e293b");
        let x = left;
        sheet.columns.forEach((col, i) => {
          const align =
            col.align ??
            (col.format === "money" ||
            col.format === "percent" ||
            col.format === "milli" ||
            col.format === "integer"
              ? "right"
              : "left");
          doc
            .fillColor("#ffffff")
            .font("Helvetica-Bold")
            .fontSize(7.5)
            .text(col.label, x + 3, y + 4, {
              width: widths[i] - 6,
              align,
              ellipsis: true,
              lineBreak: false,
            });
          x += widths[i];
        });
        doc.y = y + rowHeight + 2;
      };

      drawTableHeader();

      if (sheet.rows.length === 0) {
        doc
          .fillColor("#64748b")
          .font("Helvetica-Oblique")
          .fontSize(8.5)
          .text("Nenhum registro encontrado para os filtros selecionados.", left, doc.y + 8);
        return;
      }

      sheet.rows.forEach((row, rIdx) => {
        if (doc.y + rowHeight > doc.page.height - doc.page.margins.bottom - 20) {
          doc.addPage();
          drawHeader(spec.sheets.length > 1 ? sheet.name : undefined);
          drawTableHeader();
        }
        const y = doc.y;
        if (rIdx % 2 === 1) {
          doc.rect(left, y, pageWidth, rowHeight).fill("#f8fafc");
        }
        let x = left;
        sheet.columns.forEach((col, i) => {
          const align =
            col.align ??
            (col.format === "money" ||
            col.format === "percent" ||
            col.format === "milli" ||
            col.format === "integer"
              ? "right"
              : "left");
          const text = formatCellText(row[col.key], col.format);
          doc
            .fillColor("#0f172a")
            .font("Helvetica")
            .fontSize(7.5)
            .text(text, x + 3, y + 4, {
              width: widths[i] - 6,
              align,
              ellipsis: true,
              lineBreak: false,
            });
          x += widths[i];
        });
        doc.y = y + rowHeight;
      });
    });

    const pages = doc.bufferedPageRange();
    for (let i = 0; i < pages.count; i++) {
      doc.switchToPage(i);
      const footerY = doc.page.height - doc.page.margins.bottom - 10;
      doc
        .fillColor("#64748b")
        .font("Helvetica")
        .fontSize(7.5)
        .text(
          `Fechô ERP · ${spec.title} · Página ${i + 1} de ${pages.count}`,
          left,
          footerY,
          { width: pageWidth, align: "right", lineBreak: false },
        );
    }

    doc.end();
  });

  const sha256 = createHash("sha256").update(buffer).digest("hex");
  return {
    buffer,
    sha256,
    contentType: "application/pdf",
    filename: `${spec.filenameBase}.pdf`,
  };
}

export async function buildAccountantZip(params: {
  filenameBase: string;
  month: string;
  site: ReportSiteInfo;
  generatedAt: string;
  entries: Array<{ path: string; content: Buffer | string }>;
  summary: Record<string, unknown>;
  warnings: string[];
}): Promise<ExportArtifact> {
  const zip = new JSZip();
  const manifestFiles: Array<{ path: string; bytes: number; sha256: string }> = [];

  for (const entry of params.entries) {
    const buf =
      typeof entry.content === "string"
        ? Buffer.from(entry.content, "utf8")
        : entry.content;
    zip.file(entry.path, buf);
    manifestFiles.push({
      path: entry.path,
      bytes: buf.length,
      sha256: createHash("sha256").update(buf).digest("hex"),
    });
  }

  const manifest = {
    generator: "Fechô ERP",
    month: params.month,
    site: params.site,
    generatedAt: params.generatedAt,
    summary: params.summary,
    warnings: params.warnings,
    files: manifestFiles,
  };
  zip.file("manifest.json", JSON.stringify(manifest, null, 2));

  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  return {
    buffer,
    sha256,
    contentType: "application/zip",
    filename: `${params.filenameBase}.zip`,
  };
}
