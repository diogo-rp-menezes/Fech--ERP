import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import type { Actor } from "../shared/domain.js";
import type { Database } from "../server/repositories/Database.js";
import {
  buildAccountantZip,
  buildCsv,
  buildPdf,
  buildXlsx,
  type TabularReportSpec,
} from "../server/services/reportExporters.js";
import { ReportService } from "../server/services/reportService.js";

const gerente: Actor = { id: "u-gerente", name: "Gerente", role: "Gerente" };
const caixa: Actor = { id: "u-caixa", name: "Caixa", role: "Caixa" };
const garcom: Actor = { id: "u-garcom", name: "Garçom", role: "Garçom" };
const contador: Actor = { id: "u-contador", name: "Contador", role: "Contador" };

function mockDb(
  handler: (sql: string, params?: unknown[]) => { rows: Record<string, unknown>[] },
): Database {
  return {
    pool: {
      query: async (sql: string, params?: unknown[]) => handler(sql, params),
    },
  } as unknown as Database;
}

test("exportadores geram CSV seguro, XLSX legível, PDF A4 válido e ZIP com manifesto SHA-256", async () => {
  const spec: TabularReportSpec = {
    filenameBase: "fecho-teste-relatorio",
    title: "Relatório de Teste",
    subtitle: "Período 2026-12-01 a 2026-12-10",
    site: { name: "Bar do Fechô", issuer_cnpj: "12345678000199" },
    generatedAt: "2026-12-10T10:00:00.000Z",
    summary: [
      { label: "Total", value: "R$ 150,00" },
      { label: "Itens", value: "2" },
    ],
    sheets: [
      {
        name: "Dados",
        columns: [
          { key: "name", label: "Nome", width: 20 },
          { key: "amount", label: "Valor", format: "money", width: 14, total: true },
          { key: "pct", label: "Margem", format: "percent", width: 10 },
        ],
        rows: [
          { name: "=HYPERLINK(\"x\")", amount: 10000, pct: 45.5 },
          { name: "Cerveja Artesanal", amount: 5000, pct: 32.0 },
        ],
      },
    ],
  };

  // CSV: UTF-8 BOM, separador ';', proteção contra CSV injection e SHA-256
  const csv = buildCsv(spec);
  const csvText = csv.buffer.toString("utf8");
  assert.equal(csvText.startsWith("\ufeff"), true);
  assert.match(csvText, /"'=HYPERLINK\(""x""\)"/);
  assert.equal(csv.sha256.length, 64);

  // XLSX: arquivo válido carregável pelo ExcelJS
  const xlsx = await buildXlsx(spec);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsx.buffer as unknown as ArrayBuffer);
  assert.equal(wb.worksheets.length, 1);
  assert.equal(wb.worksheets[0].name, "Dados");
  assert.equal(xlsx.sha256.length, 64);

  // PDF: assinatura %PDF-
  const pdf = await buildPdf(spec);
  assert.equal(pdf.buffer.subarray(0, 5).toString("ascii"), "%PDF-");
  assert.equal(pdf.sha256.length, 64);

  // ZIP do contador: arquivos + manifest.json com SHA-256
  const zipArtifact = await buildAccountantZip({
    filenameBase: "fecho-pacote-contador-2026-12",
    month: "2026-12",
    site: spec.site,
    generatedAt: spec.generatedAt,
    entries: [
      { path: "xml-nfce/autorizadas/nfce-123.xml", content: "<nfeProc/>" },
      { path: "planilhas/dre.xlsx", content: xlsx.buffer },
    ],
    summary: { salesCount: 2 },
    warnings: [],
  });
  const loadedZip = await JSZip.loadAsync(zipArtifact.buffer);
  assert.ok(loadedZip.file("xml-nfce/autorizadas/nfce-123.xml"));
  assert.ok(loadedZip.file("planilhas/dre.xlsx"));
  const manifestRaw = await loadedZip.file("manifest.json")?.async("string");
  assert.ok(manifestRaw);
  const manifest = JSON.parse(manifestRaw);
  assert.equal(manifest.month, "2026-12");
  assert.equal(manifest.files.length, 2);
  assert.equal(manifest.files[0].sha256.length, 64);
});

test("controle de acesso por perfil bloqueia Garçom e limita Caixa", async () => {
  const db = mockDb((sql) => {
    if (sql.includes("FROM site")) return { rows: [{ name: "Loja", issuer_cnpj: null }] };
    return { rows: [] };
  });
  const service = new ReportService(db);

  await assert.rejects(
    () => service.salesPeriodReport(garcom, "2026-12-01", "2026-12-10"),
    /Sem permissão/,
  );
  await assert.rejects(
    () => service.dreReport(caixa, "2026-12-01", "2026-12-10"),
    /Sem permissão/,
  );
  await assert.rejects(
    () => service.abcProductsReport(caixa, "2026-12-01", "2026-12-10"),
    /Sem permissão/,
  );

  // Caixa pode consultar vendas por período e aging de fiado
  const salesRes = await service.salesPeriodReport(caixa, "2026-12-01", "2026-12-10");
  assert.equal(salesRes.reportId, "sales-period");
});

test("Curva ABC, DRE Simplificado e Fiado Aging calculam métricas corretamente", async () => {
  const db = mockDb((sql) => {
    if (sql.includes("FROM site")) {
      return { rows: [{ name: "Fechô Bar", issuer_cnpj: "11222333000181" }] };
    }
    if (sql.includes("FROM sales") && sql.includes("credit_remaining_cents")) {
      return {
        rows: [
          { customer_id: "c1", business_date: "2026-12-05", credit_remaining_cents: 2000 }, // 5d
          { customer_id: "c1", business_date: "2026-11-15", credit_remaining_cents: 3000 }, // 25d
          { customer_id: "c1", business_date: "2026-09-01", credit_remaining_cents: 5000 }, // 100d
        ],
      };
    }
    if (sql.includes("FROM customers")) {
      return {
        rows: [
          {
            id: "c1",
            name: "João da Silva",
            phone: "61999990000",
            credit_limit_cents: 20000,
            debt_cents: 10000,
          },
        ],
      };
    }
    if (sql.includes("FROM sales")) {
      return {
        rows: [
          {
            total_cents: 10500,
            reversed_at: null,
            snapshot: {
              grossCents: 10000,
              discountCents: 500,
              serviceCents: 1000,
              items: [
                { productId: "p1", name: "Picanha", unitCents: 8000, costCents: 4000, quantityMilli: 1000 },
                { productId: "p2", name: "Chopp", unitCents: 2000, costCents: 600, quantityMilli: 1000 },
              ],
            },
          },
          {
            total_cents: 3000,
            reversed_at: "2026-12-02T12:00:00Z",
            snapshot: { grossCents: 3000, discountCents: 0, serviceCents: 0, items: [] },
          },
        ],
      };
    }
    if (sql.includes("FROM products")) {
      return {
        rows: [
          { id: "p1", product_number: 1, name: "Picanha", cost_cents: 4000 },
          { id: "p2", product_number: 2, name: "Chopp", cost_cents: 600 },
        ],
      };
    }
    if (sql.includes("FROM sale_adjustments")) {
      return { rows: [{ total_adj: 0 }] };
    }
    if (sql.includes("FROM fiscal_purchase_lines")) {
      return {
        rows: [{ evidence: { quantity: "10", unitValue: "15.50" } }],
      };
    }
    return { rows: [] };
  });

  const service = new ReportService(db);

  // Curva ABC
  const abc = await service.abcProductsReport(gerente, "2026-12-01", "2026-12-10");
  assert.equal(abc.rows.length, 2);
  assert.equal(abc.rows[0].name, "Picanha");
  assert.equal(abc.rows[0].abcClass, "A");
  assert.equal(abc.rows[0].sharePct, 80);
  assert.equal(abc.rows[1].abcClass, "B");
  assert.equal(abc.summary.totalRevenueCents, 10000);
  assert.equal(abc.summary.totalCmvCents, 4600);
  assert.equal(abc.summary.totalMarginCents, 5400);

  // DRE Simplificado (também acessível para Contador)
  const dre = await service.dreReport(contador, "2026-12-01", "2026-12-10");
  assert.equal(dre.summary.grossGoodsCents, 13000);
  assert.equal(dre.summary.discountsCents, 500);
  assert.equal(dre.summary.reversalsCents, 3000);
  assert.equal(dre.summary.netRevenueCents, 9500);
  assert.equal(dre.summary.cmvCents, 4600);
  assert.equal(dre.summary.grossProfitCents, 4900);
  assert.equal(dre.summary.serviceCents, 1000);
  assert.equal(dre.summary.purchasesTotalCents, 15500);

  // Fiado Aging
  const aging = await service.fiadoAgingReport(gerente, "2026-12-10");
  assert.equal(aging.rows.length, 1);
  assert.equal(aging.rows[0].bucket0to15Cents, 2000);
  assert.equal(aging.rows[0].bucket16to30Cents, 3000);
  assert.equal(aging.rows[0].bucket31to60Cents, 0);
  assert.equal(aging.rows[0].bucket60PlusCents, 5000);
  assert.equal(aging.rows[0].maxDaysOpen, 100);
});
