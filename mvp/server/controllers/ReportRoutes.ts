import type { FastifyInstance, FastifyReply } from "fastify";
import {
  accountantPackageQuerySchema,
  auditTrailQuerySchema,
  catalogQuerySchema,
  customersQuerySchema,
  fiadoAgingQuerySchema,
  fiscalBooksQuerySchema,
  fiscalProductsQuerySchema,
  formatSchema,
  inventoryCutoffQuerySchema,
  periodQuerySchema,
  simpleSearchQuerySchema,
  stockMovementsQuerySchema,
  stockPositionQuerySchema,
  type ReportFormat,
} from "../../shared/reports.js";
import { z } from "zod";
import type { Database } from "../repositories/Database.js";
import type { AuthService } from "../services/authService.js";
import {
  buildCsv,
  buildPdf,
  buildXlsx,
  type ExportArtifact,
  type TabularReportSpec,
} from "../services/reportExporters.js";
import { ReportService } from "../services/reportService.js";
import { ReportPhase2Service } from "../services/reportPhase2Service.js";

function sendArtifact(reply: FastifyReply, artifact: ExportArtifact) {
  reply
    .header("Content-Type", artifact.contentType)
    .header("X-Fecho-SHA256", artifact.sha256)
    .header(
      "Content-Disposition",
      `attachment; filename="${artifact.filename}"`,
    );
  return reply.send(artifact.buffer);
}

async function sendReport<T>(
  reply: FastifyReply,
  format: ReportFormat,
  data: T,
  toSpec: () => TabularReportSpec,
) {
  if (format === "json") return data;
  const spec = toSpec();
  if (format === "csv") return sendArtifact(reply, buildCsv(spec));
  if (format === "xlsx") return sendArtifact(reply, await buildXlsx(spec));
  return sendArtifact(reply, await buildPdf(spec));
}

export function registerReports(
  app: FastifyInstance,
  db: Database,
  auth: AuthService,
) {
  const service = new ReportService(db);
  const phase2 = new ReportPhase2Service(db);
  const schema = { security: [{ session: [] }] };

  app.get("/v1/reports/catalog", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = catalogQuerySchema.parse(req.query);
    const data = await service.catalogReport(actor, query);
    return sendReport(reply, query.format, data, () =>
      service.catalogToSpec(data),
    );
  });

  app.get("/v1/reports/customers", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = customersQuerySchema.parse(req.query);
    const data = await service.customersReport(actor, query);
    return sendReport(reply, query.format, data, () =>
      service.customersToSpec(data),
    );
  });

  app.get("/v1/reports/fiscal-products", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = fiscalProductsQuerySchema.parse(req.query);
    const data = await service.fiscalProductsReport(actor, query);
    return sendReport(reply, query.format, data, () =>
      service.fiscalProductsToSpec(data),
    );
  });

  app.get("/v1/reports/sales-period", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = periodQuerySchema.parse(req.query);
    const data = await service.salesPeriodReport(actor, query.from, query.to);
    return sendReport(reply, query.format, data, () =>
      service.salesPeriodToSpec(data),
    );
  });

  app.get("/v1/reports/abc-products", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = periodQuerySchema.parse(req.query);
    const data = await service.abcProductsReport(actor, query.from, query.to);
    return sendReport(reply, query.format, data, () =>
      service.abcProductsToSpec(data),
    );
  });

  app.get("/v1/reports/stock-position", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = stockPositionQuerySchema.parse(req.query);
    const data = await service.stockPositionReport(actor, query);
    return sendReport(reply, query.format, data, () =>
      service.stockPositionToSpec(data),
    );
  });

  app.get("/v1/reports/fiado-aging", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = fiadoAgingQuerySchema.parse(req.query);
    const data = await service.fiadoAgingReport(actor, query.referenceDate);
    return sendReport(reply, query.format, data, () =>
      service.fiadoAgingToSpec(data),
    );
  });

  app.get("/v1/reports/dre", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = periodQuerySchema.parse(req.query);
    const data = await service.dreReport(actor, query.from, query.to);
    return sendReport(reply, query.format, data, () => service.dreToSpec(data));
  });

  app.get("/v1/reports/fiscal-books", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = fiscalBooksQuerySchema.parse(req.query);
    const data = await service.fiscalBooksReport(
      actor,
      query.from,
      query.to,
      query.kind,
    );
    return sendReport(reply, query.format, data, () =>
      service.fiscalBooksToSpec(data, query.kind),
    );
  });

  app.get("/v1/reports/accountant-package", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = accountantPackageQuerySchema.parse(req.query);
    if (query.format === "zip") {
      const artifact = await service.accountantPackageZip(actor, query.month);
      return sendArtifact(reply, artifact);
    }
    return service.accountantPackagePreview(actor, query.month);
  });

  // === Fase 2 ===
  app.get("/v1/reports/recipes", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = simpleSearchQuerySchema.parse(req.query);
    const data = await phase2.recipesReport(actor, query);
    return sendReport(reply, query.format, data, () =>
      phase2.recipesToSpec(data),
    );
  });

  app.get("/v1/reports/team-terminals", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = z.object({ format: formatSchema }).parse(req.query);
    const data = await phase2.teamTerminalsReport(actor);
    return sendReport(reply, query.format, data, () =>
      phase2.teamTerminalsToSpec(data),
    );
  });

  app.get("/v1/reports/suppliers", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = simpleSearchQuerySchema.parse(req.query);
    const data = await phase2.suppliersReport(actor, query);
    return sendReport(reply, query.format, data, () =>
      phase2.suppliersToSpec(data),
    );
  });

  app.get("/v1/reports/payment-reconciliation", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = periodQuerySchema.parse(req.query);
    const data = await phase2.paymentReconciliationReport(
      actor,
      query.from,
      query.to,
    );
    return sendReport(reply, query.format, data, () =>
      phase2.paymentReconciliationToSpec(data),
    );
  });

  app.get("/v1/reports/shift-performance", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = periodQuerySchema.parse(req.query);
    const data = await phase2.shiftPerformanceReport(
      actor,
      query.from,
      query.to,
    );
    return sendReport(reply, query.format, data, () =>
      phase2.shiftPerformanceToSpec(data),
    );
  });

  app.get("/v1/reports/stock-movements", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = stockMovementsQuerySchema.parse(req.query);
    const data = await phase2.stockMovementsReport(actor, query);
    return sendReport(reply, query.format, data, () =>
      phase2.stockMovementsToSpec(data),
    );
  });

  app.get("/v1/reports/purchases-cost", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = periodQuerySchema.parse(req.query);
    const data = await phase2.purchasesCostReport(actor, query.from, query.to);
    return sendReport(reply, query.format, data, () =>
      phase2.purchasesCostToSpec(data),
    );
  });

  app.get("/v1/reports/sales-hourly-operator", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = periodQuerySchema.parse(req.query);
    const data = await phase2.salesHourlyOperatorReport(
      actor,
      query.from,
      query.to,
    );
    return sendReport(reply, query.format, data, () =>
      phase2.salesHourlyOperatorToSpec(data),
    );
  });

  app.get("/v1/reports/inventory-cutoff", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = inventoryCutoffQuerySchema.parse(req.query);
    const data = await phase2.inventoryCutoffReport(
      actor,
      query.cutoffDate,
      query.onlyPositive,
    );
    return sendReport(reply, query.format, data, () =>
      phase2.inventoryCutoffToSpec(data),
    );
  });

  app.get("/v1/reports/audit-trail", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = auditTrailQuerySchema.parse(req.query);
    const data = await phase2.auditTrailReport(actor, query);
    return sendReport(reply, query.format, data, () =>
      phase2.auditTrailToSpec(data),
    );
  });

  app.get("/v1/reports/payables-aging", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = fiadoAgingQuerySchema.parse(req.query);
    const data = await phase2.payablesAgingReport(actor, query.referenceDate);
    return sendReport(reply, query.format, data, () =>
      phase2.payablesAgingToSpec(data),
    );
  });

  app.get("/v1/reports/production-orders", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const query = periodQuerySchema.parse(req.query);
    const data = await phase2.productionOrdersReport(
      actor,
      query.from,
      query.to,
    );
    return sendReport(reply, query.format, data, () =>
      phase2.productionOrdersToSpec(data),
    );
  });
}
