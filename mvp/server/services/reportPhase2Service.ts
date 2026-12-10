import { businessDate, ensure, lineTotal, type Actor } from "../../shared/domain.js";
import type {
  AuditTrailReportResponse,
  AuditTrailRow,
  HourlySalesRow,
  InventoryCutoffReportResponse,
  InventoryCutoffRow,
  OperatorSalesRow,
  PayablesAgingReportResponse,
  PayablesAgingRow,
  PaymentReconciliationDayRow,
  PaymentReconciliationReportResponse,
  ProductionAccountingRow,
  ProductionConsumptionReportRow,
  ProductionOrderReportRow,
  ProductionOrdersReportResponse,
  PurchaseCostEvolutionRow,
  PurchasesCostReportResponse,
  RecipeReportRow,
  RecipesReportResponse,
  ReportSiteInfo,
  SalesHourlyOperatorReportResponse,
  ShiftPerformanceReportResponse,
  ShiftPerformanceRow,
  StockMovementKindSummary,
  StockMovementRow,
  StockMovementsReportResponse,
  SupplierReportRow,
  SuppliersReportResponse,
  TeamTerminalsReportResponse,
} from "../../shared/reports.js";
import type { Database } from "../repositories/Database.js";
import {
  diffDaysIso,
  PAYABLE_CATEGORY_LABELS,
  type PayableCategory,
} from "../../shared/payables.js";
import { formatOpNumber } from "../../shared/production.js";
import {
  formatDateBrIso,
  formatMoneyBr,
  type TabularReportSpec,
} from "./reportExporters.js";

function roundPct(num: number, den: number): number {
  if (!den) return 0;
  return Math.round((num / den) * 10000) / 100;
}

function toIsoDate(value: unknown): string {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const s = String(value);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function formatProductCode(productNumber: number | string): string {
  const n = Number(productNumber);
  if (!Number.isFinite(n)) return String(productNumber ?? "");
  return n < 10000 ? String(n).padStart(4, "0") : String(n);
}

function parsePurchaseLineCents(evidence: Record<string, unknown>): number {
  const qty = Number(evidence?.quantity ?? 0);
  const unit = Number(evidence?.unitValue ?? 0);
  if (!Number.isFinite(qty) || !Number.isFinite(unit)) return 0;
  return Math.max(0, Math.round(qty * unit * 100));
}

function extractHourSaoPaulo(value: unknown): number {
  const dt = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(dt.getTime())) return 0;
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    hour12: false,
  }).format(dt);
  const h = Number(hourStr);
  return Number.isFinite(h) ? h % 24 : 0;
}

export class ReportPhase2Service {
  constructor(private db: Database) {}

  private async getSite(): Promise<ReportSiteInfo> {
    const row = (
      await this.db.pool.query("SELECT name, issuer_cnpj FROM site WHERE id=1")
    ).rows[0];
    return row ?? { name: "Fechô ERP", issuer_cnpj: null };
  }

  private assertRole(actor: Actor, allowed: readonly Actor["role"][]) {
    ensure(
      allowed.includes(actor.role),
      "Sem permissão para acessar este relatório.",
      403,
    );
  }

  // 11. Cadastral: Fichas Técnicas / Explosão de Insumos
  async recipesReport(
    actor: Actor,
    filters: { q?: string },
  ): Promise<RecipesReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    const site = await this.getSite();
    const { rows } = await this.db.pool.query(
      `SELECT p.id AS product_id, p.product_number AS product_number, p.name AS product_name,
              p.price_cents AS product_price_cents,
              c.product_number AS component_number, c.name AS component_name,
              c.unit AS component_unit, c.active AS component_active,
              c.cost_cents AS component_cost_cents,
              (r.quantity * 1000)::bigint AS quantity_milli
         FROM recipe_components r
         JOIN products p ON p.id = r.product_id
         JOIN products c ON c.id = r.component_id
        WHERE ($1 = '' OR lower(p.name) LIKE '%' || lower($1) || '%' OR lower(c.name) LIKE '%' || lower($1) || '%')
        ORDER BY p.name, c.name`,
      [filters.q ?? ""],
    );

    const totalByProduct = new Map<string, number>();
    for (const r of rows) {
      const lineCost = lineTotal(Number(r.component_cost_cents), Number(r.quantity_milli));
      totalByProduct.set(
        r.product_id,
        (totalByProduct.get(r.product_id) ?? 0) + lineCost,
      );
    }

    const mapped: RecipeReportRow[] = rows.map((r) => {
      const quantityMilli = Number(r.quantity_milli);
      const componentCostCents = Number(r.component_cost_cents);
      const lineCostCents = lineTotal(componentCostCents, quantityMilli);
      const recipeTotalCostCents = totalByProduct.get(r.product_id) ?? 0;
      const productPriceCents = Number(r.product_price_cents);
      const marginPct = roundPct(
        productPriceCents - recipeTotalCostCents,
        productPriceCents,
      );
      return {
        productId: r.product_id,
        productCode: formatProductCode(r.product_number),
        productName: r.product_name,
        productPriceCents,
        componentCode: formatProductCode(r.component_number),
        componentName: r.component_name,
        componentUnit: r.component_unit,
        componentActive: Boolean(r.component_active),
        quantityMilli,
        componentCostCents,
        lineCostCents,
        recipeTotalCostCents,
        marginPct,
      };
    });

    return {
      reportId: "recipes",
      generatedAt: new Date().toISOString(),
      site,
      summary: {
        preparedProductsCount: totalByProduct.size,
        recipeLinesCount: mapped.length,
        zeroCostComponentsCount: mapped.filter((r) => r.componentCostCents === 0).length,
        inactiveComponentsCount: mapped.filter((r) => !r.componentActive).length,
      },
      rows: mapped,
    };
  }

  recipesToSpec(data: RecipesReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-fichas-tecnicas-${businessDate(data.generatedAt)}`,
      title: "Fichas Técnicas e Explosão de Insumos",
      subtitle: `${data.summary.preparedProductsCount} preparados · ${data.summary.recipeLinesCount} ingredientes`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Preparados", value: String(data.summary.preparedProductsCount) },
        { label: "Linhas de Receita", value: String(data.summary.recipeLinesCount) },
        { label: "Insumos Sem Custo", value: String(data.summary.zeroCostComponentsCount) },
        { label: "Insumos Inativos", value: String(data.summary.inactiveComponentsCount) },
      ],
      sheets: [
        {
          name: "Fichas Técnicas",
          columns: [
            { key: "productCode", label: "Cód.", width: 8 },
            { key: "productName", label: "Preparado", width: 24 },
            { key: "productPriceCents", label: "Preço Venda", format: "money", width: 13 },
            { key: "componentName", label: "Insumo", width: 22 },
            { key: "quantityMilli", label: "Qtd.", format: "milli", width: 9 },
            { key: "componentUnit", label: "Un", width: 6, align: "center" },
            { key: "componentCostCents", label: "Custo Unit.", format: "money", width: 12 },
            { key: "lineCostCents", label: "Custo Linha", format: "money", width: 12 },
            { key: "recipeTotalCostCents", label: "Custo Ficha", format: "money", width: 12 },
            { key: "marginPct", label: "Margem %", format: "percent", width: 10 },
          ],
          rows: data.rows,
        },
      ],
    };
  }

  // 12. Cadastral: Usuários, Perfis e Terminais
  async teamTerminalsReport(actor: Actor): Promise<TeamTerminalsReportResponse> {
    this.assertRole(actor, ["Gerente"]);
    const site = await this.getSite();
    const [usersRes, terminalsRes] = await Promise.all([
      this.db.pool.query(
        `SELECT id, username, name, role, active FROM users ORDER BY role, name`,
      ),
      this.db.pool.query(
        `SELECT id, name, active FROM terminals ORDER BY name`,
      ),
    ]);

    const users = usersRes.rows.map((u) => ({
      id: String(u.id),
      username: String(u.username),
      name: String(u.name),
      role: String(u.role),
      active: Boolean(u.active),
    }));
    const terminals = terminalsRes.rows.map((t) => ({
      id: String(t.id),
      name: String(t.name),
      active: Boolean(t.active),
    }));

    return {
      reportId: "team-terminals",
      generatedAt: new Date().toISOString(),
      site,
      summary: {
        totalUsers: users.length,
        activeUsers: users.filter((u) => u.active).length,
        totalTerminals: terminals.length,
        activeTerminals: terminals.filter((t) => t.active).length,
      },
      users,
      terminals,
    };
  }

  teamTerminalsToSpec(data: TeamTerminalsReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-equipe-terminais-${businessDate(data.generatedAt)}`,
      title: "Usuários, Perfis e Terminais Autorizados",
      subtitle: `${data.summary.activeUsers}/${data.summary.totalUsers} usuários ativos · ${data.summary.activeTerminals}/${data.summary.totalTerminals} terminais ativos`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Usuários Cadastrados", value: String(data.summary.totalUsers) },
        { label: "Usuários Ativos", value: String(data.summary.activeUsers) },
        { label: "Terminais", value: String(data.summary.totalTerminals) },
        { label: "Terminais Ativos", value: String(data.summary.activeTerminals) },
      ],
      sheets: [
        {
          name: "Usuários",
          columns: [
            { key: "name", label: "Nome", width: 26 },
            { key: "username", label: "Usuário", width: 18 },
            { key: "role", label: "Perfil", width: 14 },
            { key: "active", label: "Ativo", format: "boolean", width: 10, align: "center" },
          ],
          rows: data.users,
        },
        {
          name: "Terminais",
          columns: [
            { key: "name", label: "Terminal", width: 30 },
            { key: "active", label: "Ativo", format: "boolean", width: 10, align: "center" },
          ],
          rows: data.terminals,
        },
      ],
    };
  }

  // 13. Cadastral: Fornecedores (derivado de NF-e de Entrada)
  async suppliersReport(
    actor: Actor,
    filters: { q?: string },
  ): Promise<SuppliersReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    const site = await this.getSite();
    const { rows } = await this.db.pool.query(
      `SELECT p.issuer_cnpj, p.supplier_name, p.issued_date,
              COALESCE(
                (SELECT jsonb_agg(l.evidence) FROM fiscal_purchase_lines l WHERE l.purchase_id = p.id),
                '[]'::jsonb
              ) AS lines_evidence
         FROM fiscal_purchases p
        WHERE p.cancelled_at IS NULL
          AND ($1 = '' OR lower(p.supplier_name) LIKE '%' || lower($1) || '%' OR p.issuer_cnpj LIKE '%' || $1 || '%')
        ORDER BY p.issued_date DESC`,
      [filters.q ?? ""],
    );

    const byCnpj = new Map<string, SupplierReportRow>();
    for (const r of rows) {
      const cnpj = String(r.issuer_cnpj);
      const issued = toIsoDate(r.issued_date);
      const evidences = Array.isArray(r.lines_evidence) ? r.lines_evidence : [];
      const noteCents = evidences.reduce(
        (s: number, ev: Record<string, unknown>) => s + parsePurchaseLineCents(ev),
        0,
      );
      let cur = byCnpj.get(cnpj);
      if (!cur) {
        cur = {
          issuerCnpj: cnpj,
          supplierName: String(r.supplier_name),
          notesCount: 0,
          linesCount: 0,
          totalPurchasedCents: 0,
          firstIssuedDate: issued,
          lastIssuedDate: issued,
        };
        byCnpj.set(cnpj, cur);
      }
      cur.notesCount += 1;
      cur.linesCount += evidences.length;
      cur.totalPurchasedCents += noteCents;
      if (issued < cur.firstIssuedDate) cur.firstIssuedDate = issued;
      if (issued > cur.lastIssuedDate) cur.lastIssuedDate = issued;
    }

    const mapped = Array.from(byCnpj.values()).sort(
      (a, b) => b.totalPurchasedCents - a.totalPurchasedCents,
    );

    return {
      reportId: "suppliers",
      generatedAt: new Date().toISOString(),
      site,
      summary: {
        totalSuppliers: mapped.length,
        totalNotes: mapped.reduce((s, r) => s + r.notesCount, 0),
        totalPurchasedCents: mapped.reduce((s, r) => s + r.totalPurchasedCents, 0),
      },
      rows: mapped,
    };
  }

  suppliersToSpec(data: SuppliersReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-fornecedores-${businessDate(data.generatedAt)}`,
      title: "Fornecedores (Emitentes de NF-e)",
      subtitle: `${data.summary.totalSuppliers} fornecedor(es) · ${data.summary.totalNotes} nota(s)`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Fornecedores", value: String(data.summary.totalSuppliers) },
        { label: "Notas Importadas", value: String(data.summary.totalNotes) },
        { label: "Total Comprado", value: formatMoneyBr(data.summary.totalPurchasedCents) },
      ],
      sheets: [
        {
          name: "Fornecedores",
          columns: [
            { key: "supplierName", label: "Fornecedor", width: 28 },
            { key: "issuerCnpj", label: "CNPJ", width: 16 },
            { key: "notesCount", label: "Notas", format: "integer", width: 8, total: true },
            { key: "linesCount", label: "Itens", format: "integer", width: 8, total: true },
            { key: "totalPurchasedCents", label: "Total Comprado", format: "money", width: 15, total: true },
            { key: "firstIssuedDate", label: "1ª Compra", format: "date", width: 12 },
            { key: "lastIssuedDate", label: "Última Compra", format: "date", width: 12 },
          ],
          rows: data.rows,
        },
      ],
    };
  }

  // 14. Gerencial: Meios de Pagamento & Conciliação Multi-período
  async paymentReconciliationReport(
    actor: Actor,
    from: string,
    to: string,
  ): Promise<PaymentReconciliationReportResponse> {
    this.assertRole(actor, ["Gerente", "Caixa", "Contador"]);
    ensure(from <= to, "A data inicial não pode ser posterior à data final.");
    const site = await this.getSite();

    const [salesRes, receiptsRes, adjRes] = await Promise.all([
      this.db.pool.query(
        `SELECT business_date, cash_cents, credit_cents, payments
           FROM sales
          WHERE business_date BETWEEN $1 AND $2 AND reversed_at IS NULL`,
        [from, to],
      ),
      this.db.pool.query(
        `SELECT COALESCE(sh.business_date, r.business_date) AS business_date, r.method, r.amount_cents
           FROM credit_receipts r
           LEFT JOIN shifts sh ON sh.id = r.shift_id
          WHERE COALESCE(sh.business_date, r.business_date) BETWEEN $1 AND $2`,
        [from, to],
      ),
      this.db.pool.query(
        `SELECT business_date, cash_refund_cents
           FROM sale_adjustments
          WHERE business_date BETWEEN $1 AND $2`,
        [from, to],
      ),
    ]);

    const byDay = new Map<string, PaymentReconciliationDayRow>();
    const ensureDay = (date: string) => {
      let row = byDay.get(date);
      if (!row) {
        row = {
          date,
          salesCashCents: 0,
          salesCardCents: 0,
          salesPixCents: 0,
          salesCreditCents: 0,
          receiptsCashCents: 0,
          receiptsCardCents: 0,
          receiptsPixCents: 0,
          adjustmentsCashCents: 0,
          totalCashInCents: 0,
          totalCardCents: 0,
          totalPixCents: 0,
          totalReceivedCents: 0,
        };
        byDay.set(date, row);
      }
      return row;
    };

    for (const s of salesRes.rows) {
      const row = ensureDay(toIsoDate(s.business_date));
      row.salesCashCents += Number(s.cash_cents ?? 0);
      row.salesCreditCents += Number(s.credit_cents ?? 0);
      const payments = Array.isArray(s.payments) ? s.payments : [];
      for (const p of payments as Array<{ method?: string; amountCents?: number }>) {
        if (p.method === "cartao") row.salesCardCents += Number(p.amountCents ?? 0);
        if (p.method === "pix") row.salesPixCents += Number(p.amountCents ?? 0);
      }
    }

    for (const r of receiptsRes.rows) {
      const row = ensureDay(toIsoDate(r.business_date));
      const amt = Number(r.amount_cents ?? 0);
      if (r.method === "dinheiro") row.receiptsCashCents += amt;
      else if (r.method === "cartao") row.receiptsCardCents += amt;
      else if (r.method === "pix") row.receiptsPixCents += amt;
    }

    for (const a of adjRes.rows) {
      const row = ensureDay(toIsoDate(a.business_date));
      row.adjustmentsCashCents += Number(a.cash_refund_cents ?? 0);
    }

    const days = Array.from(byDay.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => {
        const totalCashInCents =
          d.salesCashCents + d.receiptsCashCents - d.adjustmentsCashCents;
        const totalCardCents = d.salesCardCents + d.receiptsCardCents;
        const totalPixCents = d.salesPixCents + d.receiptsPixCents;
        return {
          ...d,
          totalCashInCents,
          totalCardCents,
          totalPixCents,
          totalReceivedCents: totalCashInCents + totalCardCents + totalPixCents,
        };
      });

    return {
      reportId: "payment-reconciliation",
      generatedAt: new Date().toISOString(),
      site,
      from,
      to,
      summary: {
        totalCashInCents: days.reduce((s, d) => s + d.totalCashInCents, 0),
        totalCardCents: days.reduce((s, d) => s + d.totalCardCents, 0),
        totalPixCents: days.reduce((s, d) => s + d.totalPixCents, 0),
        totalNewCreditCents: days.reduce((s, d) => s + d.salesCreditCents, 0),
        totalCreditReceiptsCents: days.reduce(
          (s, d) => s + d.receiptsCashCents + d.receiptsCardCents + d.receiptsPixCents,
          0,
        ),
        totalAdjustmentsCashCents: days.reduce((s, d) => s + d.adjustmentsCashCents, 0),
        totalReceivedCents: days.reduce((s, d) => s + d.totalReceivedCents, 0),
      },
      days,
    };
  }

  paymentReconciliationToSpec(
    data: PaymentReconciliationReportResponse,
  ): TabularReportSpec {
    return {
      filenameBase: `fecho-conciliacao-pagamentos-${data.from}-a-${data.to}`,
      title: "Meios de Pagamento e Conciliação Multi-período",
      subtitle: `Período de ${formatDateBrIso(data.from)} até ${formatDateBrIso(data.to)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Total Recebido", value: formatMoneyBr(data.summary.totalReceivedCents) },
        { label: "Dinheiro Líquido", value: formatMoneyBr(data.summary.totalCashInCents) },
        { label: "Cartão + Pix", value: formatMoneyBr(data.summary.totalCardCents + data.summary.totalPixCents) },
        { label: "Fiado Novo / Recebido", value: `${formatMoneyBr(data.summary.totalNewCreditCents)} / ${formatMoneyBr(data.summary.totalCreditReceiptsCents)}` },
      ],
      sheets: [
        {
          name: "Conciliação",
          columns: [
            { key: "date", label: "Data", format: "date", width: 12 },
            { key: "salesCashCents", label: "Vendas Din.", format: "money", width: 12, total: true },
            { key: "receiptsCashCents", label: "Fiado Din.", format: "money", width: 12, total: true },
            { key: "adjustmentsCashCents", label: "Ajustes Din.", format: "money", width: 12, total: true },
            { key: "totalCashInCents", label: "Líq. Dinheiro", format: "money", width: 13, total: true },
            { key: "totalCardCents", label: "Total Cartão", format: "money", width: 13, total: true },
            { key: "totalPixCents", label: "Total Pix", format: "money", width: 13, total: true },
            { key: "salesCreditCents", label: "Fiado Novo", format: "money", width: 12, total: true },
            { key: "totalReceivedCents", label: "Total Recebido", format: "money", width: 14, total: true },
          ],
          rows: data.days,
        },
      ],
    };
  }

  // 15. Gerencial: Desempenho de Turnos & Quebras de Caixa
  async shiftPerformanceReport(
    actor: Actor,
    from: string,
    to: string,
  ): Promise<ShiftPerformanceReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    ensure(from <= to, "A data inicial não pode ser posterior à data final.");
    const site = await this.getSite();

    const { rows } = await this.db.pool.query(
      `SELECT s.id, s.business_date, u.name AS operator_name, s.opened_at, s.closed_at,
              s.opening_cents, s.expected_cents, s.counted_cents, s.difference_cents,
              s.retained_cents, s.remitted_cents, s.reason,
              COALESCE(m.supply_cents, 0)::bigint AS supply_cents,
              COALESCE(m.withdrawal_cents, 0)::bigint AS withdrawal_cents,
              COALESCE(c.status, 'pendente') AS conference_status
         FROM shifts s
         JOIN users u ON u.id = s.operator_id
         LEFT JOIN LATERAL (
           SELECT
             COALESCE(SUM(amount_cents) FILTER (WHERE kind = 'suprimento'), 0) AS supply_cents,
             COALESCE(SUM(amount_cents) FILTER (WHERE kind = 'sangria'), 0) AS withdrawal_cents
           FROM cash_movements
           WHERE shift_id = s.id
         ) m ON true
         LEFT JOIN LATERAL (
           SELECT status FROM shift_conferences WHERE shift_id = s.id ORDER BY revision DESC LIMIT 1
         ) c ON true
        WHERE s.closed_at IS NOT NULL
          AND s.business_date BETWEEN $1 AND $2
        ORDER BY s.closed_at DESC`,
      [from, to],
    );

    const mapped: ShiftPerformanceRow[] = rows.map((r) => ({
      shiftId: String(r.id),
      businessDate: toIsoDate(r.business_date),
      operatorName: String(r.operator_name),
      openedAt: r.opened_at instanceof Date ? r.opened_at.toISOString() : String(r.opened_at),
      closedAt: r.closed_at instanceof Date ? r.closed_at.toISOString() : String(r.closed_at),
      openingCents: Number(r.opening_cents ?? 0),
      expectedCents: Number(r.expected_cents ?? 0),
      countedCents: Number(r.counted_cents ?? 0),
      differenceCents: Number(r.difference_cents ?? 0),
      supplyCents: Number(r.supply_cents ?? 0),
      withdrawalCents: Number(r.withdrawal_cents ?? 0),
      retainedCents: Number(r.retained_cents ?? 0),
      remittedCents: Number(r.remitted_cents ?? 0),
      conferenceStatus: String(r.conference_status ?? "pendente"),
      reason: String(r.reason ?? ""),
    }));

    return {
      reportId: "shift-performance",
      generatedAt: new Date().toISOString(),
      site,
      from,
      to,
      summary: {
        closedShiftsCount: mapped.length,
        exactShiftsCount: mapped.filter((r) => r.differenceCents === 0).length,
        shortageShiftsCount: mapped.filter((r) => r.differenceCents < 0).length,
        surplusShiftsCount: mapped.filter((r) => r.differenceCents > 0).length,
        netDifferenceCents: mapped.reduce((s, r) => s + r.differenceCents, 0),
        totalRemittedCents: mapped.reduce((s, r) => s + r.remittedCents, 0),
        conferredShiftsCount: mapped.filter((r) => r.conferenceStatus !== "pendente").length,
      },
      rows: mapped,
    };
  }

  shiftPerformanceToSpec(data: ShiftPerformanceReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-turnos-quebras-${data.from}-a-${data.to}`,
      title: "Desempenho de Turnos e Quebras de Caixa",
      subtitle: `Período de ${formatDateBrIso(data.from)} até ${formatDateBrIso(data.to)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Turnos Fechados", value: String(data.summary.closedShiftsCount) },
        { label: "Sem Divergência", value: String(data.summary.exactShiftsCount) },
        { label: "Diferença Líquida", value: formatMoneyBr(data.summary.netDifferenceCents) },
        { label: "Total Recolhido", value: formatMoneyBr(data.summary.totalRemittedCents) },
      ],
      sheets: [
        {
          name: "Turnos",
          columns: [
            { key: "businessDate", label: "Data", format: "date", width: 11 },
            { key: "operatorName", label: "Operador", width: 20 },
            { key: "openingCents", label: "Abertura", format: "money", width: 12 },
            { key: "expectedCents", label: "Esperado", format: "money", width: 12 },
            { key: "countedCents", label: "Contado", format: "money", width: 12 },
            { key: "differenceCents", label: "Diferença", format: "money", width: 12, total: true },
            { key: "withdrawalCents", label: "Sangrias", format: "money", width: 11, total: true },
            { key: "remittedCents", label: "Recolhido", format: "money", width: 12, total: true },
            { key: "conferenceStatus", label: "Conferência", width: 12 },
          ],
          rows: data.rows,
        },
      ],
    };
  }

  // 16. Gerencial: Movimentação de Estoque, Perdas & Ajustes
  async stockMovementsReport(
    actor: Actor,
    filters: { from: string; to: string; kind: string; q?: string },
  ): Promise<StockMovementsReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    ensure(filters.from <= filters.to, "A data inicial não pode ser posterior à data final.");
    const site = await this.getSite();

    const { rows } = await this.db.pool.query(
      `SELECT m.id, m.ledger_number, m.recorded_at, m.kind, m.reason, m.cost_cents,
              (m.quantity * 1000)::bigint AS quantity_milli,
              COALESCE(m.unit, p.unit) AS unit,
              p.product_number, p.name AS product_name,
              COALESCE(u.name, 'Sistema') AS actor_name
         FROM stock_movements m
         JOIN products p ON p.id = m.product_id
         LEFT JOIN users u ON u.id = m.actor_id
        WHERE (m.recorded_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN $1 AND $2
          AND ($3 = 'all' OR m.kind = $3)
          AND ($4 = '' OR lower(p.name) LIKE '%' || lower($4) || '%' OR lower(m.reason) LIKE '%' || lower($4) || '%')
        ORDER BY m.ledger_number DESC
        LIMIT 1000`,
      [filters.from, filters.to, filters.kind, filters.q ?? ""],
    );

    const mapped: StockMovementRow[] = rows.map((r) => {
      const quantityMilli = Number(r.quantity_milli);
      const costCents = Number(r.cost_cents ?? 0);
      const absMilli = Math.abs(quantityMilli);
      const absVal = lineTotal(costCents, absMilli);
      const valueCents = quantityMilli < 0 ? -absVal : absVal;
      return {
        id: String(r.id),
        ledgerNumber: Number(r.ledger_number),
        recordedAt:
          r.recorded_at instanceof Date ? r.recorded_at.toISOString() : String(r.recorded_at),
        productCode: formatProductCode(r.product_number),
        productName: String(r.product_name),
        unit: String(r.unit),
        kind: String(r.kind),
        quantityMilli,
        costCents,
        valueCents,
        actorName: String(r.actor_name),
        reason: String(r.reason ?? ""),
      };
    });

    const kindMap = new Map<string, StockMovementKindSummary>();
    for (const m of mapped) {
      let cur = kindMap.get(m.kind);
      if (!cur) {
        cur = { kind: m.kind, count: 0, totalQuantityMilli: 0, totalValueCents: 0 };
        kindMap.set(m.kind, cur);
      }
      cur.count += 1;
      cur.totalQuantityMilli += m.quantityMilli;
      cur.totalValueCents += m.valueCents;
    }

    const byKind = Array.from(kindMap.values()).sort((a, b) => b.count - a.count);

    return {
      reportId: "stock-movements",
      generatedAt: new Date().toISOString(),
      site,
      from: filters.from,
      to: filters.to,
      summary: {
        totalMovements: mapped.length,
        inValueCents: mapped.filter((m) => m.valueCents > 0).reduce((s, m) => s + m.valueCents, 0),
        outValueCents: mapped.filter((m) => m.valueCents < 0).reduce((s, m) => s + Math.abs(m.valueCents), 0),
        adjustmentsCount: mapped.filter((m) =>
          ["ajuste", "perda", "inventario", "quebra"].includes(m.kind),
        ).length,
      },
      byKind,
      rows: mapped,
    };
  }

  stockMovementsToSpec(data: StockMovementsReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-movimentacao-estoque-${data.from}-a-${data.to}`,
      title: "Movimentação de Estoque, Perdas e Ajustes",
      subtitle: `Período de ${formatDateBrIso(data.from)} até ${formatDateBrIso(data.to)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Movimentos", value: String(data.summary.totalMovements) },
        { label: "Valor Entradas", value: formatMoneyBr(data.summary.inValueCents) },
        { label: "Valor Saídas", value: formatMoneyBr(data.summary.outValueCents) },
        { label: "Ajustes / Perdas", value: String(data.summary.adjustmentsCount) },
      ],
      sheets: [
        {
          name: "Movimentações",
          columns: [
            { key: "ledgerNumber", label: "Seq.", format: "integer", width: 8 },
            { key: "recordedAt", label: "Data/Hora", format: "date", width: 16 },
            { key: "productCode", label: "Cód.", width: 8 },
            { key: "productName", label: "Produto", width: 24 },
            { key: "kind", label: "Tipo", width: 12 },
            { key: "quantityMilli", label: "Qtd.", format: "milli", width: 10 },
            { key: "unit", label: "Un", width: 6, align: "center" },
            { key: "valueCents", label: "Valor", format: "money", width: 13 },
            { key: "actorName", label: "Usuário", width: 15 },
            { key: "reason", label: "Motivo", width: 22 },
          ],
          rows: data.rows,
        },
        {
          name: "Resumo por Tipo",
          columns: [
            { key: "kind", label: "Tipo", width: 18 },
            { key: "count", label: "Ocorrências", format: "integer", width: 12, total: true },
            { key: "totalQuantityMilli", label: "Qtd. Líquida", format: "milli", width: 14 },
            { key: "totalValueCents", label: "Valor Líquido", format: "money", width: 15, total: true },
          ],
          rows: data.byKind,
        },
      ],
    };
  }

  // 17. Gerencial: Compras & Evolução de Custo de Insumos
  async purchasesCostReport(
    actor: Actor,
    from: string,
    to: string,
  ): Promise<PurchasesCostReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    ensure(from <= to, "A data inicial não pode ser posterior à data final.");
    const site = await this.getSite();

    const { rows } = await this.db.pool.query(
      `SELECT p.id AS purchase_id, p.issued_date, p.supplier_name, l.evidence
         FROM fiscal_purchase_lines l
         JOIN fiscal_purchases p ON p.id = l.purchase_id
        WHERE p.cancelled_at IS NULL AND p.issued_date BETWEEN $1 AND $2
        ORDER BY p.issued_date ASC, p.imported_at ASC, l.line_number ASC`,
      [from, to],
    );

    const noteIds = new Set<string>();
    const byItem = new Map<string, PurchaseCostEvolutionRow>();

    for (const r of rows) {
      noteIds.add(String(r.purchase_id));
      const ev = (r.evidence ?? {}) as Record<string, unknown>;
      const description = String(ev.description ?? "Item sem descrição").trim();
      const ncm = String(ev.ncm ?? "");
      const unit = String(ev.unit ?? "UN");
      const qtyMilli = Math.max(0, Math.round(Number(ev.quantity ?? 0) * 1000));
      const unitCents = Math.max(0, Math.round(Number(ev.unitValue ?? 0) * 100));
      const lineCents = parsePurchaseLineCents(ev);
      const issued = toIsoDate(r.issued_date);
      const itemKey = `${ncm}|${description.toLowerCase()}`;

      let cur = byItem.get(itemKey);
      if (!cur) {
        cur = {
          itemKey,
          description,
          ncm,
          unit,
          occurrences: 0,
          totalQuantityMilli: 0,
          totalSpentCents: 0,
          firstUnitCents: unitCents,
          lastUnitCents: unitCents,
          minUnitCents: unitCents,
          maxUnitCents: unitCents,
          variationPct: 0,
          lastIssuedDate: issued,
          lastSupplier: String(r.supplier_name),
        };
        byItem.set(itemKey, cur);
      }
      cur.occurrences += 1;
      cur.totalQuantityMilli += qtyMilli;
      cur.totalSpentCents += lineCents;
      if (unitCents > 0) {
        if (cur.firstUnitCents === 0) cur.firstUnitCents = unitCents;
        cur.lastUnitCents = unitCents;
        cur.minUnitCents = cur.minUnitCents === 0 ? unitCents : Math.min(cur.minUnitCents, unitCents);
        cur.maxUnitCents = Math.max(cur.maxUnitCents, unitCents);
      }
      cur.lastIssuedDate = issued;
      cur.lastSupplier = String(r.supplier_name);
    }

    const mapped = Array.from(byItem.values())
      .map((item) => ({
        ...item,
        variationPct:
          item.firstUnitCents > 0
            ? roundPct(item.lastUnitCents - item.firstUnitCents, item.firstUnitCents)
            : 0,
      }))
      .sort((a, b) => b.totalSpentCents - a.totalSpentCents);

    return {
      reportId: "purchases-cost",
      generatedAt: new Date().toISOString(),
      site,
      from,
      to,
      summary: {
        notesCount: noteIds.size,
        distinctItemsCount: mapped.length,
        totalSpentCents: mapped.reduce((s, r) => s + r.totalSpentCents, 0),
        itemsWithIncreaseCount: mapped.filter((r) => r.variationPct > 0).length,
      },
      rows: mapped,
    };
  }

  purchasesCostToSpec(data: PurchasesCostReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-compras-custos-${data.from}-a-${data.to}`,
      title: "Compras e Evolução de Custo de Insumos",
      subtitle: `Período de ${formatDateBrIso(data.from)} até ${formatDateBrIso(data.to)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Notas de Entrada", value: String(data.summary.notesCount) },
        { label: "Itens Comprados", value: String(data.summary.distinctItemsCount) },
        { label: "Total Comprado", value: formatMoneyBr(data.summary.totalSpentCents) },
        { label: "Com Alta de Preço", value: String(data.summary.itemsWithIncreaseCount) },
      ],
      sheets: [
        {
          name: "Custos Compras",
          columns: [
            { key: "description", label: "Descrição na NF-e", width: 28 },
            { key: "ncm", label: "NCM", width: 10 },
            { key: "occurrences", label: "Compras", format: "integer", width: 8 },
            { key: "totalQuantityMilli", label: "Qtd. Total", format: "milli", width: 10 },
            { key: "firstUnitCents", label: "1º Custo", format: "money", width: 11 },
            { key: "lastUnitCents", label: "Últ. Custo", format: "money", width: 11 },
            { key: "variationPct", label: "Var. %", format: "percent", width: 10 },
            { key: "totalSpentCents", label: "Total Gasto", format: "money", width: 13, total: true },
            { key: "lastSupplier", label: "Últ. Fornecedor", width: 20 },
          ],
          rows: data.rows,
        },
      ],
    };
  }

  // 18. Gerencial: Vendas por Faixa Horária e Operador
  async salesHourlyOperatorReport(
    actor: Actor,
    from: string,
    to: string,
  ): Promise<SalesHourlyOperatorReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    ensure(from <= to, "A data inicial não pode ser posterior à data final.");
    const site = await this.getSite();

    const { rows } = await this.db.pool.query(
      `SELECT s.created_at, s.total_cents, s.snapshot, s.reversed_at,
              sh.operator_id, u.name AS operator_name
         FROM sales s
         JOIN shifts sh ON sh.id = s.shift_id
         JOIN users u ON u.id = sh.operator_id
        WHERE s.business_date BETWEEN $1 AND $2`,
      [from, to],
    );

    const byHour = new Map<number, HourlySalesRow>();
    const byOp = new Map<string, OperatorSalesRow>();

    for (const r of rows) {
      const opId = String(r.operator_id);
      let op = byOp.get(opId);
      if (!op) {
        op = {
          operatorId: opId,
          operatorName: String(r.operator_name),
          salesCount: 0,
          reversedCount: 0,
          totalCents: 0,
          serviceCents: 0,
          avgTicketCents: 0,
        };
        byOp.set(opId, op);
      }

      if (r.reversed_at) {
        op.reversedCount += 1;
        continue;
      }

      const totalCents = Number(r.total_cents ?? 0);
      const serviceCents = Number(r.snapshot?.serviceCents ?? 0);
      op.salesCount += 1;
      op.totalCents += totalCents;
      op.serviceCents += serviceCents;

      const hour = extractHourSaoPaulo(r.created_at);
      let hr = byHour.get(hour);
      if (!hr) {
        hr = {
          hour,
          hourLabel: `${String(hour).padStart(2, "0")}h`,
          salesCount: 0,
          totalCents: 0,
          avgTicketCents: 0,
        };
        byHour.set(hour, hr);
      }
      hr.salesCount += 1;
      hr.totalCents += totalCents;
    }

    const hours = Array.from(byHour.values())
      .sort((a, b) => a.hour - b.hour)
      .map((h) => ({
        ...h,
        avgTicketCents: h.salesCount > 0 ? Math.round(h.totalCents / h.salesCount) : 0,
      }));

    const operators = Array.from(byOp.values())
      .sort((a, b) => b.totalCents - a.totalCents)
      .map((o) => ({
        ...o,
        avgTicketCents: o.salesCount > 0 ? Math.round(o.totalCents / o.salesCount) : 0,
      }));

    const peak = hours.reduce<HourlySalesRow | null>(
      (best, cur) => (!best || cur.totalCents > best.totalCents ? cur : best),
      null,
    );

    return {
      reportId: "sales-hourly-operator",
      generatedAt: new Date().toISOString(),
      site,
      from,
      to,
      summary: {
        totalSalesCount: hours.reduce((s, h) => s + h.salesCount, 0),
        totalCents: hours.reduce((s, h) => s + h.totalCents, 0),
        peakHourLabel: peak?.hourLabel ?? "—",
        peakHourCents: peak?.totalCents ?? 0,
        activeOperatorsCount: operators.length,
      },
      hours,
      operators,
    };
  }

  salesHourlyOperatorToSpec(
    data: SalesHourlyOperatorReportResponse,
  ): TabularReportSpec {
    return {
      filenameBase: `fecho-vendas-horario-operador-${data.from}-a-${data.to}`,
      title: "Vendas por Faixa Horária e Operador",
      subtitle: `Período de ${formatDateBrIso(data.from)} até ${formatDateBrIso(data.to)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Total Vendido", value: formatMoneyBr(data.summary.totalCents) },
        { label: "Vendas Válidas", value: String(data.summary.totalSalesCount) },
        { label: "Horário de Pico", value: `${data.summary.peakHourLabel} (${formatMoneyBr(data.summary.peakHourCents)})` },
        { label: "Operadores Ativos", value: String(data.summary.activeOperatorsCount) },
      ],
      sheets: [
        {
          name: "Por Faixa Horária",
          columns: [
            { key: "hourLabel", label: "Faixa", width: 10 },
            { key: "salesCount", label: "Vendas", format: "integer", width: 10, total: true },
            { key: "totalCents", label: "Faturamento", format: "money", width: 15, total: true },
            { key: "avgTicketCents", label: "Ticket Médio", format: "money", width: 14 },
          ],
          rows: data.hours,
        },
        {
          name: "Por Operador",
          columns: [
            { key: "operatorName", label: "Operador", width: 24 },
            { key: "salesCount", label: "Vendas", format: "integer", width: 10, total: true },
            { key: "reversedCount", label: "Estornos", format: "integer", width: 10, total: true },
            { key: "totalCents", label: "Faturamento", format: "money", width: 15, total: true },
            { key: "serviceCents", label: "Serviço 10%", format: "money", width: 13, total: true },
            { key: "avgTicketCents", label: "Ticket Médio", format: "money", width: 14 },
          ],
          rows: data.operators,
        },
      ],
    };
  }

  // 19. Contábil: Inventário Valorizado na Data de Corte (Apoio ao Bloco H)
  async inventoryCutoffReport(
    actor: Actor,
    cutoffDate: string,
    onlyPositive: string,
  ): Promise<InventoryCutoffReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    const site = await this.getSite();

    // Reconstrói o saldo exato na data de corte: saldo atual - soma dos movimentos ocorridos APÓS a data de corte
    const { rows } = await this.db.pool.query(
      `SELECT p.id, p.product_number, p.name, p.kind, p.unit, p.cost_cents,
              (p.quantity * 1000)::bigint AS current_milli,
              COALESCE(after_mov.delta_milli, 0)::bigint AS after_delta_milli,
              COALESCE(f.ncm, '') AS ncm
         FROM products p
         LEFT JOIN LATERAL (
           SELECT (SUM(m.quantity) * 1000)::bigint AS delta_milli
             FROM stock_movements m
            WHERE m.product_id = p.id
              AND (m.recorded_at AT TIME ZONE 'America/Sao_Paulo')::date > $1::date
         ) after_mov ON true
         LEFT JOIN LATERAL (
           SELECT data->>'ncm' AS ncm
             FROM fiscal_product_profiles
            WHERE product_id = p.id AND status = 'approved'
            ORDER BY effective_from DESC, revision DESC
            LIMIT 1
         ) f ON true
        WHERE p.stock_control = true
        ORDER BY p.name, p.product_number`,
      [cutoffDate],
    );

    const mapped: InventoryCutoffRow[] = rows
      .map((r) => {
        const qtyAtCutoff = Math.max(
          0,
          Number(r.current_milli) - Number(r.after_delta_milli),
        );
        const costCents = Number(r.cost_cents ?? 0);
        return {
          productId: String(r.id),
          code: formatProductCode(r.product_number),
          name: String(r.name),
          kind: String(r.kind),
          unit: String(r.unit),
          ncm: String(r.ncm ?? ""),
          quantityMilliAtCutoff: qtyAtCutoff,
          costCents,
          totalValueCents: qtyAtCutoff > 0 ? lineTotal(costCents, qtyAtCutoff) : 0,
        };
      })
      .filter((r) => onlyPositive !== "true" || r.quantityMilliAtCutoff > 0);

    return {
      reportId: "inventory-cutoff",
      generatedAt: new Date().toISOString(),
      site,
      cutoffDate,
      summary: {
        itemsCount: mapped.length,
        totalQuantityItems: mapped.filter((r) => r.quantityMilliAtCutoff > 0).length,
        totalInventoryValueCents: mapped.reduce((s, r) => s + r.totalValueCents, 0),
      },
      rows: mapped,
    };
  }

  inventoryCutoffToSpec(data: InventoryCutoffReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-inventario-bloco-h-${data.cutoffDate}`,
      title: "Inventário Valorizado na Data de Corte (Apoio ao Bloco H)",
      subtitle: `Posição reconstruída em ${formatDateBrIso(data.cutoffDate)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Data de Corte", value: formatDateBrIso(data.cutoffDate) },
        { label: "Itens Inventariados", value: String(data.summary.itemsCount) },
        { label: "Valor Total (Bloco H)", value: formatMoneyBr(data.summary.totalInventoryValueCents) },
      ],
      sheets: [
        {
          name: "Inventário Bloco H",
          columns: [
            { key: "code", label: "Código", width: 10 },
            { key: "name", label: "Produto", width: 28 },
            { key: "ncm", label: "NCM", width: 11 },
            { key: "unit", label: "Un", width: 6, align: "center" },
            { key: "quantityMilliAtCutoff", label: "Qtd. na Data", format: "milli", width: 13 },
            { key: "costCents", label: "Custo Unit.", format: "money", width: 13 },
            { key: "totalValueCents", label: "Valor Total", format: "money", width: 15, total: true },
          ],
          rows: data.rows,
        },
      ],
    };
  }

  // 20. Contábil: Trilha de Auditoria Exportável
  async auditTrailReport(
    actor: Actor,
    filters: { from: string; to: string; action?: string; q?: string },
  ): Promise<AuditTrailReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    ensure(filters.from <= filters.to, "A data inicial não pode ser posterior à data final.");
    const site = await this.getSite();

    const { rows } = await this.db.pool.query(
      `SELECT a.id, a.created_at, a.action, a.entity_id, a.detail,
              u.name AS actor_name, u.role AS actor_role
         FROM audit a
         JOIN users u ON u.id = a.actor_id
        WHERE (a.created_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN $1 AND $2
          AND ($3 = '' OR a.action ILIKE '%' || $3 || '%')
          AND ($4 = '' OR lower(u.name) LIKE '%' || lower($4) || '%' OR lower(a.detail::text) LIKE '%' || lower($4) || '%')
        ORDER BY a.id DESC
        LIMIT 1000`,
      [filters.from, filters.to, filters.action ?? "", filters.q ?? ""],
    );

    const mapped: AuditTrailRow[] = rows.map((r) => {
      const detailStr =
        typeof r.detail === "string" ? r.detail : JSON.stringify(r.detail ?? {});
      return {
        id: Number(r.id),
        createdAt:
          r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
        actorName: String(r.actor_name),
        actorRole: String(r.actor_role),
        action: String(r.action),
        entityId: r.entity_id ? String(r.entity_id) : "",
        detailSummary: detailStr.length > 140 ? `${detailStr.slice(0, 137)}...` : detailStr,
      };
    });

    return {
      reportId: "audit-trail",
      generatedAt: new Date().toISOString(),
      site,
      from: filters.from,
      to: filters.to,
      summary: {
        totalEvents: mapped.length,
        distinctActors: new Set(mapped.map((r) => r.actorName)).size,
        distinctActions: new Set(mapped.map((r) => r.action)).size,
      },
      rows: mapped,
    };
  }

  auditTrailToSpec(data: AuditTrailReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-trilha-auditoria-${data.from}-a-${data.to}`,
      title: "Trilha de Auditoria Exportável",
      subtitle: `Período de ${formatDateBrIso(data.from)} até ${formatDateBrIso(data.to)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Eventos", value: String(data.summary.totalEvents) },
        { label: "Usuários Distintos", value: String(data.summary.distinctActors) },
        { label: "Tipos de Ação", value: String(data.summary.distinctActions) },
      ],
      sheets: [
        {
          name: "Auditoria",
          columns: [
            { key: "id", label: "ID", format: "integer", width: 8 },
            { key: "createdAt", label: "Data/Hora", format: "date", width: 16 },
            { key: "actorName", label: "Usuário", width: 18 },
            { key: "actorRole", label: "Perfil", width: 11 },
            { key: "action", label: "Ação", width: 20 },
            { key: "detailSummary", label: "Detalhes", width: 40 },
          ],
          rows: data.rows,
        },
      ],
    };
  }

  // 21. Gerencial: Contas a Pagar por Vencimento
  async payablesAgingReport(
    actor: Actor,
    referenceDate?: string,
  ): Promise<PayablesAgingReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    const site = await this.getSite();
    const refDate = referenceDate ?? businessDate(new Date());

    const { rows } = await this.db.pool.query(
      `SELECT id, supplier_name, document_number, description, category,
              due_date, status, amount_cents, paid_cents
         FROM payables
        WHERE status IN ('aberto', 'parcial')
        ORDER BY due_date ASC, created_at ASC`,
    );

    let overdueCents = 0;
    let due7DaysCents = 0;
    let due8To30DaysCents = 0;
    let dueOver30DaysCents = 0;
    const catMap = new Map<
      string,
      { category: string; label: string; count: number; remainingCents: number }
    >();

    const mapped: PayablesAgingRow[] = rows.map((r) => {
      const amountCents = Number(r.amount_cents);
      const paidCents = Number(r.paid_cents);
      const remainingCents = Math.max(0, amountCents - paidCents);
      const dueDate = toIsoDate(r.due_date);
      const daysUntilDue = diffDaysIso(refDate, dueDate);
      let bucket = "Acima de 30 dias";
      if (daysUntilDue < 0) {
        bucket = "Vencido";
        overdueCents += remainingCents;
      } else if (daysUntilDue <= 7) {
        bucket = daysUntilDue === 0 ? "Vence hoje" : "Próximos 7 dias";
        due7DaysCents += remainingCents;
      } else if (daysUntilDue <= 30) {
        bucket = "8 a 30 dias";
        due8To30DaysCents += remainingCents;
      } else {
        dueOver30DaysCents += remainingCents;
      }
      const cat = String(r.category) as PayableCategory;
      const catLabel = PAYABLE_CATEGORY_LABELS[cat] ?? cat;
      const cur = catMap.get(cat) ?? {
        category: cat,
        label: catLabel,
        count: 0,
        remainingCents: 0,
      };
      cur.count += 1;
      cur.remainingCents += remainingCents;
      catMap.set(cat, cur);

      return {
        id: String(r.id),
        supplierName: String(r.supplier_name),
        documentNumber: String(r.document_number ?? ""),
        description: String(r.description),
        category: cat,
        categoryLabel: catLabel,
        dueDate,
        daysUntilDue,
        bucket,
        status: String(r.status),
        amountCents,
        paidCents,
        remainingCents,
      };
    });

    const totalRemainingCents =
      overdueCents + due7DaysCents + due8To30DaysCents + dueOver30DaysCents;

    return {
      reportId: "payables-aging",
      generatedAt: new Date().toISOString(),
      site,
      referenceDate: refDate,
      summary: {
        openCount: mapped.length,
        totalRemainingCents,
        overdueCents,
        due7DaysCents,
        due8To30DaysCents,
        dueOver30DaysCents,
      },
      byCategory: Array.from(catMap.values()).sort(
        (a, b) => b.remainingCents - a.remainingCents,
      ),
      rows: mapped,
    };
  }

  payablesAgingToSpec(data: PayablesAgingReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-contas-a-pagar-${data.referenceDate}`,
      title: "Contas a Pagar por Vencimento",
      subtitle: `Data de referência: ${formatDateBrIso(data.referenceDate)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Títulos em Aberto", value: String(data.summary.openCount) },
        { label: "Total a Pagar", value: formatMoneyBr(data.summary.totalRemainingCents) },
        { label: "Vencidos", value: formatMoneyBr(data.summary.overdueCents) },
        { label: "Próx. 7 dias", value: formatMoneyBr(data.summary.due7DaysCents) },
        { label: "8 a 30 dias", value: formatMoneyBr(data.summary.due8To30DaysCents) },
      ],
      sheets: [
        {
          name: "Títulos em Aberto",
          columns: [
            { key: "dueDate", label: "Vencimento", format: "date", width: 12 },
            { key: "bucket", label: "Faixa", width: 16 },
            { key: "supplierName", label: "Fornecedor", width: 26 },
            { key: "documentNumber", label: "Documento", width: 16 },
            { key: "description", label: "Descrição", width: 28 },
            { key: "categoryLabel", label: "Categoria", width: 20 },
            { key: "amountCents", label: "Original", format: "money", width: 14, total: true },
            { key: "paidCents", label: "Pago", format: "money", width: 14, total: true },
            { key: "remainingCents", label: "Saldo", format: "money", width: 14, total: true },
          ],
          rows: data.rows,
        },
        {
          name: "Por Categoria",
          columns: [
            { key: "label", label: "Categoria", width: 26 },
            { key: "count", label: "Títulos", format: "integer", width: 10, total: true },
            { key: "remainingCents", label: "Saldo a Pagar", format: "money", width: 16, total: true },
          ],
          rows: data.byCategory,
        },
      ],
    };
  }

  // 22. Contábil/Fiscal: Produção e Consumo de Insumos (Bloco K230/K235 + Partidas Contábeis)
  async productionOrdersReport(
    actor: Actor,
    from: string,
    to: string,
  ): Promise<ProductionOrdersReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    const site = await this.getSite();

    const { rows: opRows } = await this.db.pool.query(
      `SELECT po.*, u.name AS actor_name
         FROM production_orders po
         JOIN users u ON u.id = po.actor_id
        WHERE po.production_date BETWEEN $1 AND $2
          AND po.status IN ('concluida', 'estornada')
        ORDER BY po.production_date ASC, po.order_number ASC`,
      [from, to],
    );

    const { rows: consRows } = await this.db.pool.query(
      `SELECT pc.*, po.order_number, po.production_date, po.product_name
         FROM production_consumptions pc
         JOIN production_orders po ON po.id = pc.production_order_id
        WHERE po.production_date BETWEEN $1 AND $2 AND po.status = 'concluida'
        ORDER BY po.production_date ASC, po.order_number ASC, pc.component_name ASC`,
      [from, to],
    );

    const orders: ProductionOrderReportRow[] = opRows.map((r) => {
      const planned = Number(r.planned_quantity_milli ?? r.quantity_milli);
      const qty = Number(r.quantity_milli);
      const loss = Number(r.loss_quantity_milli ?? 0);
      return {
        id: String(r.id),
        opNumber: formatOpNumber(Number(r.order_number)),
        productionDate: toIsoDate(r.production_date),
        batchCode: String(r.batch_code ?? ""),
        expiresAt: r.expires_at ? toIsoDate(r.expires_at) : "",
        productName: String(r.product_name),
        productUnit: String(r.product_unit),
        productNcm: String(r.product_ncm ?? ""),
        plannedQuantityMilli: planned,
        quantityMilli: qty,
        lossQuantityMilli: loss,
        yieldPct: planned > 0 ? Math.round((qty / planned) * 10000) / 100 : 100,
        unitCostCents: Number(r.unit_cost_cents),
        goodCostCents: Number(r.good_cost_cents ?? r.total_cost_cents),
        lossCostCents: Number(r.loss_cost_cents ?? 0),
        totalCostCents: Number(r.total_cost_cents),
        lossReason: String(r.loss_reason ?? ""),
        actorName: String(r.actor_name),
        status: r.reversed_at ? "Estornada" : "Confirmada",
      };
    });

    const consumptions: ProductionConsumptionReportRow[] = consRows.map((c) => ({
      opNumber: formatOpNumber(Number(c.order_number)),
      productionDate: toIsoDate(c.production_date),
      productName: String(c.product_name),
      componentName: String(c.component_name),
      componentUnit: String(c.component_unit),
      componentNcm: String(c.component_ncm ?? ""),
      plannedQuantityMilli: Number(c.planned_quantity_milli),
      actualQuantityMilli: Number(c.actual_quantity_milli),
      unitCostCents: Number(c.unit_cost_cents),
      totalCostCents: Number(c.total_cost_cents),
    }));

    const active = orders.filter((o) => o.status === "Confirmada");
    const accounting: ProductionAccountingRow[] = [];
    for (const o of active) {
      accounting.push({
        opNumber: o.opNumber,
        productionDate: o.productionDate,
        debitAccount: "1.1.04.03 Estoque de Produtos Acabados",
        creditAccount: "1.1.04.02 Estoque de Insumos / Matéria-Prima",
        amountCents: o.goodCostCents,
        history: `${o.opNumber} · Produção boa de ${(o.quantityMilli / 1000).toLocaleString("pt-BR")} ${o.productUnit} de ${o.productName} (${o.batchCode})`,
      });
      if (o.lossCostCents > 0) {
        accounting.push({
          opNumber: o.opNumber,
          productionDate: o.productionDate,
          debitAccount: "3.2.02 Perdas na Produção",
          creditAccount: "1.1.04.02 Estoque de Insumos / Matéria-Prima",
          amountCents: o.lossCostCents,
          history: `${o.opNumber} · Perda de ${(o.lossQuantityMilli / 1000).toLocaleString("pt-BR")} ${o.productUnit} de ${o.productName} (${o.lossReason})`,
        });
      }
    }

    return {
      reportId: "production-orders",
      generatedAt: new Date().toISOString(),
      site,
      from,
      to,
      summary: {
        activeOrdersCount: active.length,
        reversedOrdersCount: orders.length - active.length,
        totalPlannedUnitsMilli: active.reduce((s, o) => s + o.plannedQuantityMilli, 0),
        totalProducedUnitsMilli: active.reduce((s, o) => s + o.quantityMilli, 0),
        totalLossUnitsMilli: active.reduce((s, o) => s + o.lossQuantityMilli, 0),
        totalCostCents: active.reduce((s, o) => s + o.totalCostCents, 0),
        totalGoodCostCents: active.reduce((s, o) => s + o.goodCostCents, 0),
        totalLossCostCents: active.reduce((s, o) => s + o.lossCostCents, 0),
        distinctProductsCount: new Set(active.map((o) => o.productName)).size,
      },
      orders,
      consumptions,
      accounting,
    };
  }

  productionOrdersToSpec(data: ProductionOrdersReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-producao-bloco-k-${data.from}-a-${data.to}`,
      title: "Produção e Consumo de Insumos (Bloco K / Contábil)",
      subtitle: `Período de ${formatDateBrIso(data.from)} até ${formatDateBrIso(data.to)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "OPs Confirmadas", value: String(data.summary.activeOrdersCount) },
        { label: "OPs Estornadas", value: String(data.summary.reversedOrdersCount) },
        { label: "Custo Estoque Acabado", value: formatMoneyBr(data.summary.totalGoodCostCents) },
        { label: "Perdas na Produção", value: formatMoneyBr(data.summary.totalLossCostCents) },
      ],
      sheets: [
        {
          name: "K230 Itens Produzidos",
          columns: [
            { key: "opNumber", label: "OP", width: 10 },
            { key: "productionDate", label: "Data", format: "date", width: 12 },
            { key: "batchCode", label: "Lote", width: 16 },
            { key: "productName", label: "Produto Acabado", width: 26 },
            { key: "productNcm", label: "NCM", width: 10 },
            { key: "productUnit", label: "UN", width: 6 },
            { key: "plannedQuantityMilli", label: "Planejado", format: "milli", width: 11, total: true },
            { key: "quantityMilli", label: "Entregue", format: "milli", width: 11, total: true },
            { key: "lossQuantityMilli", label: "Perda", format: "milli", width: 10, total: true },
            { key: "yieldPct", label: "Rend. %", format: "percent", width: 9 },
            { key: "unitCostCents", label: "Custo Unit.", format: "money", width: 13 },
            { key: "goodCostCents", label: "Valor Acabado", format: "money", width: 14, total: true },
            { key: "lossCostCents", label: "Valor Perda", format: "money", width: 13, total: true },
            { key: "status", label: "Situação", width: 12 },
          ],
          rows: data.orders,
        },
        {
          name: "K235 Insumos Consumidos",
          columns: [
            { key: "opNumber", label: "OP", width: 10 },
            { key: "productionDate", label: "Data", format: "date", width: 12 },
            { key: "productName", label: "Produto Acabado", width: 24 },
            { key: "componentName", label: "Insumo", width: 24 },
            { key: "componentNcm", label: "NCM", width: 10 },
            { key: "componentUnit", label: "UN", width: 6 },
            { key: "plannedQuantityMilli", label: "Previsto", format: "milli", width: 12 },
            { key: "actualQuantityMilli", label: "Real", format: "milli", width: 12, total: true },
            { key: "unitCostCents", label: "Custo Unit.", format: "money", width: 13 },
            { key: "totalCostCents", label: "Custo Total", format: "money", width: 14, total: true },
          ],
          rows: data.consumptions,
        },
        {
          name: "Partidas Contabeis",
          columns: [
            { key: "opNumber", label: "OP", width: 10 },
            { key: "productionDate", label: "Data", format: "date", width: 12 },
            { key: "debitAccount", label: "Conta Débito", width: 32 },
            { key: "creditAccount", label: "Conta Crédito", width: 32 },
            { key: "amountCents", label: "Valor", format: "money", width: 14, total: true },
            { key: "history", label: "Histórico", width: 42 },
          ],
          rows: data.accounting,
        },
      ],
    };
  }
}
