import { businessDate, ensure, lineTotal, type Actor } from "../../shared/domain.js";
import type {
  AbcProductRow,
  AbcProductsReportResponse,
  AccountantPackagePreviewResponse,
  CatalogReportResponse,
  CatalogReportRow,
  CustomersReportResponse,
  CustomersReportRow,
  DreLine,
  DreReportResponse,
  FiadoAgingReportResponse,
  FiadoAgingRow,
  FiscalBooksReportResponse,
  FiscalEntryRow,
  FiscalExitRow,
  FiscalInutilizationRow,
  FiscalProductsReportResponse,
  FiscalProductsReportRow,
  ReportSiteInfo,
  SalesPeriodDayRow,
  SalesPeriodReportResponse,
  StockPositionReportResponse,
  StockPositionRow,
} from "../../shared/reports.js";
import type { Database } from "../repositories/Database.js";
import {
  buildAccountantZip,
  buildCsv,
  buildXlsx,
  formatDateBrIso,
  formatMoneyBr,
  formatPercentBr,
  type TabularReportSpec,
} from "./reportExporters.js";

function roundPct(num: number, den: number): number {
  if (!den) return 0;
  return Math.round((num / den) * 10000) / 100;
}

function monthBounds(month: string): { from: string; to: string } {
  const [yStr, mStr] = month.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    from: `${yStr}-${mStr}-01`,
    to: `${yStr}-${mStr}-${String(lastDay).padStart(2, "0")}`,
  };
}

function daysBetweenIso(olderIso: string, refIso: string): number {
  const a = Date.parse(`${olderIso}T00:00:00Z`);
  const b = Date.parse(`${refIso}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.floor((b - a) / 86_400_000));
}

function toIsoDate(value: unknown): string {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const s = String(value);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function parsePurchaseLineCents(evidence: Record<string, unknown>): number {
  const qty = Number(evidence?.quantity ?? 0);
  const unit = Number(evidence?.unitValue ?? 0);
  if (!Number.isFinite(qty) || !Number.isFinite(unit)) return 0;
  return Math.max(0, Math.round(qty * unit * 100));
}

function formatProductCode(productNumber: number | string): string {
  const n = Number(productNumber);
  if (!Number.isFinite(n)) return String(productNumber ?? "");
  return n < 10000 ? String(n).padStart(4, "0") : String(n);
}

export class ReportService {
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

  // 1. Cadastral: Catálogo de Produtos, Preços & Margens
  async catalogReport(
    actor: Actor,
    filters: { q?: string; kind: string; active: string },
  ): Promise<CatalogReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    const site = await this.getSite();
    const { rows } = await this.db.pool.query(
      `SELECT id, product_number, name, kind, unit, route, price_cents, cost_cents,
              stock_control, (quantity * 1000)::bigint AS quantity_milli,
              (minimum_quantity * 1000)::bigint AS minimum_quantity_milli, active
         FROM products
        WHERE ($1 = 'all' OR kind = $1)
          AND ($2 = 'all' OR active = ($2 = 'true'))
          AND ($3 = '' OR lower(name) LIKE '%' || lower($3) || '%' OR product_number::text LIKE '%' || $3 || '%')
        ORDER BY name, product_number`,
      [filters.kind, filters.active, filters.q ?? ""],
    );

    const mapped: CatalogReportRow[] = rows.map((r) => {
      const priceCents = Number(r.price_cents);
      const costCents = Number(r.cost_cents);
      const marginCents = priceCents - costCents;
      const marginPct = priceCents > 0 ? roundPct(marginCents, priceCents) : 0;
      return {
        id: r.id,
        code: formatProductCode(r.product_number),
        name: r.name,
        kind: r.kind,
        unit: r.unit,
        route: r.route,
        priceCents,
        costCents,
        marginCents,
        marginPct,
        stockControl: Boolean(r.stock_control),
        quantityMilli: Number(r.quantity_milli),
        minimumQuantityMilli: Number(r.minimum_quantity_milli),
        active: Boolean(r.active),
      };
    });

    const priced = mapped.filter((r) => r.priceCents > 0);
    const averageMarginPct =
      priced.length > 0
        ? Math.round(
            (priced.reduce((s, r) => s + r.marginPct, 0) / priced.length) * 100,
          ) / 100
        : 0;

    return {
      reportId: "catalog",
      generatedAt: new Date().toISOString(),
      site,
      summary: {
        totalProducts: mapped.length,
        activeProducts: mapped.filter((r) => r.active).length,
        inactiveProducts: mapped.filter((r) => !r.active).length,
        zeroCostCount: mapped.filter((r) => r.costCents === 0 && r.kind !== "servico").length,
        averageMarginPct,
      },
      rows: mapped,
    };
  }

  catalogToSpec(data: CatalogReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-catalogo-produtos-${businessDate(data.generatedAt)}`,
      title: "Catálogo de Produtos, Preços e Margens",
      subtitle: `${data.summary.totalProducts} produtos (${data.summary.activeProducts} ativos)`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Total de Produtos", value: String(data.summary.totalProducts) },
        { label: "Ativos", value: String(data.summary.activeProducts) },
        { label: "Sem Custo Informado", value: String(data.summary.zeroCostCount) },
        { label: "Margem Média", value: formatPercentBr(data.summary.averageMarginPct) },
      ],
      sheets: [
        {
          name: "Catálogo",
          columns: [
            { key: "code", label: "Código", width: 10 },
            { key: "name", label: "Produto", width: 28 },
            { key: "kind", label: "Tipo", width: 12 },
            { key: "unit", label: "Un", width: 6, align: "center" },
            { key: "priceCents", label: "Preço", format: "money", width: 13 },
            { key: "costCents", label: "Custo", format: "money", width: 13 },
            { key: "marginCents", label: "Margem R$", format: "money", width: 13 },
            { key: "marginPct", label: "Margem %", format: "percent", width: 11 },
            { key: "quantityMilli", label: "Estoque", format: "milli", width: 11 },
            { key: "active", label: "Ativo", format: "boolean", width: 8, align: "center" },
          ],
          rows: data.rows,
        },
      ],
    };
  }

  // 2. Cadastral: Clientes & Limites de Fiado
  async customersReport(
    actor: Actor,
    filters: { q?: string; active: string; onlyWithDebt: string },
  ): Promise<CustomersReportResponse> {
    this.assertRole(actor, ["Gerente", "Caixa", "Contador"]);
    const site = await this.getSite();
    const { rows } = await this.db.pool.query(
      `SELECT id, name, phone, email, active, credit_limit_cents, debt_cents, notes
         FROM customers
        WHERE ($1 = 'all' OR active = ($1 = 'true'))
          AND ($2 = 'false' OR debt_cents > 0)
          AND ($3 = '' OR lower(name) LIKE '%' || lower($3) || '%' OR phone LIKE '%' || $3 || '%')
        ORDER BY debt_cents DESC, name`,
      [filters.active, filters.onlyWithDebt, filters.q ?? ""],
    );

    const mapped: CustomersReportRow[] = rows.map((r) => {
      const creditLimitCents = Number(r.credit_limit_cents);
      const debtCents = Number(r.debt_cents);
      const availableCreditCents = creditLimitCents - debtCents;
      const utilizationPct =
        creditLimitCents > 0 ? roundPct(debtCents, creditLimitCents) : debtCents > 0 ? 100 : 0;
      return {
        id: r.id,
        name: r.name,
        phone: r.phone ?? "",
        email: r.email ?? "",
        active: Boolean(r.active),
        creditLimitCents,
        debtCents,
        availableCreditCents,
        utilizationPct,
        notes: r.notes ?? "",
      };
    });

    return {
      reportId: "customers",
      generatedAt: new Date().toISOString(),
      site,
      summary: {
        totalCustomers: mapped.length,
        activeCustomers: mapped.filter((r) => r.active).length,
        customersWithDebt: mapped.filter((r) => r.debtCents > 0).length,
        totalLimitCents: mapped.reduce((s, r) => s + r.creditLimitCents, 0),
        totalDebtCents: mapped.reduce((s, r) => s + r.debtCents, 0),
        overLimitCount: mapped.filter((r) => r.debtCents > r.creditLimitCents).length,
      },
      rows: mapped,
    };
  }

  customersToSpec(data: CustomersReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-clientes-fiado-${businessDate(data.generatedAt)}`,
      title: "Clientes e Limites de Fiado",
      subtitle: `${data.summary.totalCustomers} clientes (${data.summary.customersWithDebt} com saldo em aberto)`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Total de Clientes", value: String(data.summary.totalCustomers) },
        { label: "Com Saldo Devedor", value: String(data.summary.customersWithDebt) },
        { label: "Limite Total", value: formatMoneyBr(data.summary.totalLimitCents) },
        { label: "Saldo Devedor Total", value: formatMoneyBr(data.summary.totalDebtCents) },
      ],
      sheets: [
        {
          name: "Clientes",
          columns: [
            { key: "name", label: "Cliente", width: 26 },
            { key: "phone", label: "Telefone", width: 15 },
            { key: "email", label: "E-mail", width: 22 },
            { key: "creditLimitCents", label: "Limite", format: "money", width: 14, total: true },
            { key: "debtCents", label: "Saldo Devedor", format: "money", width: 14, total: true },
            { key: "availableCreditCents", label: "Disponível", format: "money", width: 14 },
            { key: "utilizationPct", label: "Uso %", format: "percent", width: 10 },
            { key: "active", label: "Ativo", format: "boolean", width: 8, align: "center" },
          ],
          rows: data.rows,
        },
      ],
    };
  }

  // 3. Cadastral: Enquadramento Fiscal de Produtos
  async fiscalProductsReport(
    actor: Actor,
    filters: { q?: string; status: string },
  ): Promise<FiscalProductsReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    const site = await this.getSite();
    const { rows } = await this.db.pool.query(
      `SELECT p.id, p.product_number, p.name, p.kind, p.active,
              f.status AS profile_status, f.revision, f.effective_from, f.data, f.review_reference
         FROM products p
         LEFT JOIN LATERAL (
           SELECT status, revision, effective_from, data, review_reference
             FROM fiscal_product_profiles
            WHERE product_id = p.id
            ORDER BY revision DESC
            LIMIT 1
         ) f ON true
        WHERE p.kind <> 'servico'
          AND ($1 = '' OR lower(p.name) LIKE '%' || lower($1) || '%' OR p.product_number::text LIKE '%' || $1 || '%')
        ORDER BY p.name, p.product_number`,
      [filters.q ?? ""],
    );

    const allMapped: FiscalProductsReportRow[] = rows.map((r) => {
      const data = (r.data ?? {}) as Record<string, string | undefined>;
      const profileStatus: "approved" | "draft" | "pending" =
        r.profile_status === "approved"
          ? "approved"
          : r.profile_status === "draft"
            ? "draft"
            : "pending";
      return {
        productId: r.id,
        code: formatProductCode(r.product_number),
        name: r.name,
        kind: r.kind,
        active: Boolean(r.active),
        profileStatus,
        revision: r.revision === null ? null : Number(r.revision),
        effectiveFrom: r.effective_from ? toIsoDate(r.effective_from) : null,
        ncm: data.ncm ?? "",
        cest: data.cest ?? "",
        gtin: data.gtin ?? "",
        origin: data.origin ?? "",
        taxUnit: data.taxUnit ?? "",
        reviewReference: r.review_reference ?? "",
      };
    });

    const filtered =
      filters.status === "all"
        ? allMapped
        : allMapped.filter((r) => r.profileStatus === filters.status);

    return {
      reportId: "fiscal-products",
      generatedAt: new Date().toISOString(),
      site,
      summary: {
        totalProducts: filtered.length,
        approvedCount: filtered.filter((r) => r.profileStatus === "approved").length,
        draftCount: filtered.filter((r) => r.profileStatus === "draft").length,
        pendingCount: filtered.filter((r) => r.profileStatus === "pending").length,
      },
      rows: filtered,
    };
  }

  fiscalProductsToSpec(data: FiscalProductsReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-enquadramento-fiscal-${businessDate(data.generatedAt)}`,
      title: "Enquadramento Fiscal de Produtos",
      subtitle: `${data.summary.approvedCount} aprovados · ${data.summary.draftCount} rascunhos · ${data.summary.pendingCount} pendentes`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Total Avaliados", value: String(data.summary.totalProducts) },
        { label: "Aprovados", value: String(data.summary.approvedCount) },
        { label: "Rascunhos", value: String(data.summary.draftCount) },
        { label: "Sem Perfil Fiscal", value: String(data.summary.pendingCount) },
      ],
      sheets: [
        {
          name: "Fiscal Produtos",
          columns: [
            { key: "code", label: "Código", width: 10 },
            { key: "name", label: "Produto", width: 26 },
            { key: "kind", label: "Tipo", width: 11 },
            { key: "profileStatus", label: "Status", width: 11 },
            { key: "ncm", label: "NCM", width: 12 },
            { key: "cest", label: "CEST", width: 10 },
            { key: "gtin", label: "GTIN", width: 15 },
            { key: "origin", label: "Origem", width: 8, align: "center" },
            { key: "effectiveFrom", label: "Vigência", format: "date", width: 12 },
            { key: "reviewReference", label: "Ref. Revisão", width: 18 },
          ],
          rows: data.rows,
        },
      ],
    };
  }

  // 4. Gerencial: Vendas por Período
  async salesPeriodReport(
    actor: Actor,
    from: string,
    to: string,
  ): Promise<SalesPeriodReportResponse> {
    this.assertRole(actor, ["Gerente", "Caixa", "Contador"]);
    ensure(from <= to, "A data inicial não pode ser posterior à data final.");
    const site = await this.getSite();

    const { rows: sales } = await this.db.pool.query(
      `SELECT id, business_date, total_cents, cash_cents, credit_cents, snapshot, payments, reversed_at
         FROM sales
        WHERE business_date BETWEEN $1 AND $2
        ORDER BY business_date, created_at`,
      [from, to],
    );

    const { rows: adjRows } = await this.db.pool.query(
      `SELECT COALESCE(SUM(cash_refund_cents), 0)::bigint AS cash_refund_cents
         FROM sale_adjustments
        WHERE business_date BETWEEN $1 AND $2`,
      [from, to],
    );
    const adjustmentsCashCents = Number(adjRows[0]?.cash_refund_cents ?? 0);

    const byDay = new Map<string, SalesPeriodDayRow>();
    for (const s of sales) {
      const date = toIsoDate(s.business_date);
      let bucket = byDay.get(date);
      if (!bucket) {
        bucket = {
          date,
          salesCount: 0,
          reversedCount: 0,
          grossCents: 0,
          discountCents: 0,
          serviceCents: 0,
          netGoodsCents: 0,
          totalCents: 0,
          reversedCents: 0,
          avgTicketCents: 0,
          cashCents: 0,
          cardCents: 0,
          pixCents: 0,
          creditCents: 0,
        };
        byDay.set(date, bucket);
      }
      const totalCents = Number(s.total_cents);
      if (s.reversed_at) {
        bucket.reversedCount += 1;
        bucket.reversedCents += totalCents;
        continue;
      }
      const snap = (s.snapshot ?? {}) as Record<string, unknown>;
      const grossCents = Number(snap.grossCents ?? totalCents);
      const discountCents = Number(snap.discountCents ?? 0);
      const serviceCents = Number(snap.serviceCents ?? 0);
      bucket.salesCount += 1;
      bucket.grossCents += grossCents;
      bucket.discountCents += discountCents;
      bucket.serviceCents += serviceCents;
      bucket.netGoodsCents += grossCents - discountCents;
      bucket.totalCents += totalCents;
      bucket.cashCents += Number(s.cash_cents ?? 0);
      bucket.creditCents += Number(s.credit_cents ?? 0);
      const payments = Array.isArray(s.payments) ? s.payments : [];
      for (const p of payments as Array<{ method?: string; amountCents?: number }>) {
        if (p.method === "cartao") bucket.cardCents += Number(p.amountCents ?? 0);
        if (p.method === "pix") bucket.pixCents += Number(p.amountCents ?? 0);
      }
    }

    const days = Array.from(byDay.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({
        ...d,
        avgTicketCents: d.salesCount > 0 ? Math.round(d.totalCents / d.salesCount) : 0,
      }));

    const salesCount = days.reduce((s, d) => s + d.salesCount, 0);
    const totalCents = days.reduce((s, d) => s + d.totalCents, 0);

    return {
      reportId: "sales-period",
      generatedAt: new Date().toISOString(),
      site,
      from,
      to,
      summary: {
        salesCount,
        reversedCount: days.reduce((s, d) => s + d.reversedCount, 0),
        grossCents: days.reduce((s, d) => s + d.grossCents, 0),
        discountCents: days.reduce((s, d) => s + d.discountCents, 0),
        serviceCents: days.reduce((s, d) => s + d.serviceCents, 0),
        netGoodsCents: days.reduce((s, d) => s + d.netGoodsCents, 0),
        totalCents,
        reversedCents: days.reduce((s, d) => s + d.reversedCents, 0),
        adjustmentsCashCents,
        avgTicketCents: salesCount > 0 ? Math.round(totalCents / salesCount) : 0,
        cashCents: days.reduce((s, d) => s + d.cashCents, 0),
        cardCents: days.reduce((s, d) => s + d.cardCents, 0),
        pixCents: days.reduce((s, d) => s + d.pixCents, 0),
        creditCents: days.reduce((s, d) => s + d.creditCents, 0),
      },
      days,
    };
  }

  salesPeriodToSpec(data: SalesPeriodReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-vendas-periodo-${data.from}-a-${data.to}`,
      title: "Vendas por Período",
      subtitle: `Período de ${formatDateBrIso(data.from)} até ${formatDateBrIso(data.to)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Vendas Válidas", value: String(data.summary.salesCount) },
        { label: "Total Vendido", value: formatMoneyBr(data.summary.totalCents) },
        { label: "Ticket Médio", value: formatMoneyBr(data.summary.avgTicketCents) },
        { label: "Estornos", value: formatMoneyBr(data.summary.reversedCents) },
      ],
      sheets: [
        {
          name: "Vendas Diárias",
          columns: [
            { key: "date", label: "Data", format: "date", width: 12 },
            { key: "salesCount", label: "Vendas", format: "integer", width: 9, total: true },
            { key: "grossCents", label: "Bruto", format: "money", width: 13, total: true },
            { key: "discountCents", label: "Descontos", format: "money", width: 12, total: true },
            { key: "serviceCents", label: "Serviço 10%", format: "money", width: 12, total: true },
            { key: "totalCents", label: "Total Líq.", format: "money", width: 13, total: true },
            { key: "avgTicketCents", label: "Ticket Médio", format: "money", width: 13 },
            { key: "cashCents", label: "Dinheiro", format: "money", width: 12, total: true },
            { key: "cardCents", label: "Cartão", format: "money", width: 12, total: true },
            { key: "pixCents", label: "Pix", format: "money", width: 12, total: true },
            { key: "creditCents", label: "Fiado", format: "money", width: 12, total: true },
          ],
          rows: data.days,
        },
      ],
    };
  }

  // 5. Gerencial: Curva ABC & Ranking de Produtos (com CMV e Margem)
  async abcProductsReport(
    actor: Actor,
    from: string,
    to: string,
  ): Promise<AbcProductsReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    ensure(from <= to, "A data inicial não pode ser posterior à data final.");
    const site = await this.getSite();

    const [{ rows: sales }, { rows: products }] = await Promise.all([
      this.db.pool.query(
        `SELECT snapshot
           FROM sales
          WHERE business_date BETWEEN $1 AND $2
            AND reversed_at IS NULL`,
        [from, to],
      ),
      this.db.pool.query(
        `SELECT id, product_number, name, cost_cents FROM products`,
      ),
    ]);

    const productMeta = new Map<
      string,
      { code: string; name: string; costCents: number }
    >();
    for (const p of products) {
      productMeta.set(p.id, {
        code: formatProductCode(p.product_number),
        name: p.name,
        costCents: Number(p.cost_cents ?? 0),
      });
    }

    const acc = new Map<
      string,
      {
        productId: string;
        code: string;
        name: string;
        quantityMilli: number;
        revenueCents: number;
        cmvCents: number;
      }
    >();

    for (const s of sales) {
      const items = Array.isArray(s.snapshot?.items) ? s.snapshot.items : [];
      for (const item of items as Array<{
        productId?: string;
        name?: string;
        unitCents?: number;
        costCents?: number;
        quantityMilli?: number;
      }>) {
        const pid = String(item.productId ?? item.name ?? "desconhecido");
        const meta = productMeta.get(pid);
        const qtyMilli = Math.max(0, Math.round(Number(item.quantityMilli ?? 0)));
        const unitCents = Math.max(0, Math.round(Number(item.unitCents ?? 0)));
        const unitCost =
          Number(item.costCents ?? 0) > 0
            ? Math.round(Number(item.costCents))
            : (meta?.costCents ?? 0);
        const rev = lineTotal(unitCents, qtyMilli);
        const cmv = lineTotal(unitCost, qtyMilli);

        let cur = acc.get(pid);
        if (!cur) {
          cur = {
            productId: pid,
            code: meta?.code ?? "-",
            name: meta?.name ?? String(item.name ?? "Item"),
            quantityMilli: 0,
            revenueCents: 0,
            cmvCents: 0,
          };
          acc.set(pid, cur);
        }
        cur.quantityMilli += qtyMilli;
        cur.revenueCents += rev;
        cur.cmvCents += cmv;
      }
    }

    const sorted = Array.from(acc.values()).sort(
      (a, b) => b.revenueCents - a.revenueCents || a.name.localeCompare(b.name),
    );
    const totalRevenueCents = sorted.reduce((s, r) => s + r.revenueCents, 0);
    const totalCmvCents = sorted.reduce((s, r) => s + r.cmvCents, 0);
    const totalMarginCents = totalRevenueCents - totalCmvCents;

    let runningShare = 0;
    const rows: AbcProductRow[] = sorted.map((item, idx) => {
      const sharePct = roundPct(item.revenueCents, totalRevenueCents);
      const prevRunning = runningShare;
      runningShare = Math.min(100, Math.round((runningShare + sharePct) * 100) / 100);
      const abcClass: "A" | "B" | "C" =
        prevRunning < 80 ? "A" : prevRunning < 95 ? "B" : "C";
      const marginCents = item.revenueCents - item.cmvCents;
      return {
        rank: idx + 1,
        productId: item.productId,
        code: item.code,
        name: item.name,
        quantityMilli: item.quantityMilli,
        revenueCents: item.revenueCents,
        cmvCents: item.cmvCents,
        marginCents,
        marginPct: roundPct(marginCents, item.revenueCents),
        sharePct,
        cumulativeSharePct: runningShare,
        abcClass,
      };
    });

    return {
      reportId: "abc-products",
      generatedAt: new Date().toISOString(),
      site,
      from,
      to,
      summary: {
        distinctProducts: rows.length,
        totalRevenueCents,
        totalCmvCents,
        totalMarginCents,
        marginPct: roundPct(totalMarginCents, totalRevenueCents),
        classACount: rows.filter((r) => r.abcClass === "A").length,
        classBCount: rows.filter((r) => r.abcClass === "B").length,
        classCCount: rows.filter((r) => r.abcClass === "C").length,
      },
      rows,
    };
  }

  abcProductsToSpec(data: AbcProductsReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-curva-abc-${data.from}-a-${data.to}`,
      title: "Curva ABC e Ranking de Produtos",
      subtitle: `Período de ${formatDateBrIso(data.from)} até ${formatDateBrIso(data.to)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Receita de Itens", value: formatMoneyBr(data.summary.totalRevenueCents) },
        { label: "CMV Estimado", value: formatMoneyBr(data.summary.totalCmvCents) },
        { label: "Margem Bruta", value: `${formatMoneyBr(data.summary.totalMarginCents)} (${formatPercentBr(data.summary.marginPct)})` },
        { label: "Classes A / B / C", value: `${data.summary.classACount} / ${data.summary.classBCount} / ${data.summary.classCCount}` },
      ],
      sheets: [
        {
          name: "Curva ABC",
          columns: [
            { key: "rank", label: "#", format: "integer", width: 6 },
            { key: "abcClass", label: "Classe", width: 8, align: "center" },
            { key: "code", label: "Código", width: 10 },
            { key: "name", label: "Produto", width: 26 },
            { key: "quantityMilli", label: "Qtd.", format: "milli", width: 10, total: true },
            { key: "revenueCents", label: "Faturamento", format: "money", width: 14, total: true },
            { key: "cmvCents", label: "CMV", format: "money", width: 13, total: true },
            { key: "marginCents", label: "Margem R$", format: "money", width: 13, total: true },
            { key: "marginPct", label: "Margem %", format: "percent", width: 11 },
            { key: "sharePct", label: "Part. %", format: "percent", width: 10 },
            { key: "cumulativeSharePct", label: "Acum. %", format: "percent", width: 10 },
          ],
          rows: data.rows,
        },
      ],
    };
  }

  // 6. Gerencial: Posição de Estoque & Ruptura (Valorizado)
  async stockPositionReport(
    actor: Actor,
    filters: { q?: string; status: string; onlyControlled: string },
  ): Promise<StockPositionReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    const site = await this.getSite();

    const { rows } = await this.db.pool.query(
      `SELECT p.id, p.product_number, p.name, p.kind, p.unit, p.stock_control, p.active,
              p.cost_cents, (p.quantity * 1000)::bigint AS quantity_milli,
              (p.minimum_quantity * 1000)::bigint AS minimum_quantity_milli,
              EXISTS (
                SELECT 1 FROM inventory_counts ic
                 WHERE ic.product_id = p.id AND ic.status IN ('counting', 'recorded')
              ) AS open_inventory
         FROM products p
        WHERE ($1 = 'false' OR p.stock_control = true)
          AND ($2 = '' OR lower(p.name) LIKE '%' || lower($2) || '%' OR p.product_number::text LIKE '%' || $2 || '%')
        ORDER BY p.name, p.product_number`,
      [filters.onlyControlled, filters.q ?? ""],
    );

    const allMapped: StockPositionRow[] = rows.map((r) => {
      const quantityMilli = Number(r.quantity_milli);
      const minimumQuantityMilli = Number(r.minimum_quantity_milli);
      const costCents = Number(r.cost_cents);
      const stockControl = Boolean(r.stock_control);
      const stockValueCents =
        stockControl && quantityMilli > 0 ? lineTotal(costCents, quantityMilli) : 0;
      let status: StockPositionRow["status"] = "sem_controle";
      if (stockControl) {
        if (quantityMilli <= 0) status = "ruptura";
        else if (minimumQuantityMilli > 0 && quantityMilli <= minimumQuantityMilli) status = "baixo";
        else status = "ok";
      }
      return {
        productId: r.id,
        code: formatProductCode(r.product_number),
        name: r.name,
        kind: r.kind,
        unit: r.unit,
        stockControl,
        quantityMilli,
        minimumQuantityMilli,
        costCents,
        stockValueCents,
        status,
        openInventory: Boolean(r.open_inventory),
        active: Boolean(r.active),
      };
    });

    const filtered =
      filters.status === "all"
        ? allMapped
        : allMapped.filter((r) => r.status === filters.status);

    return {
      reportId: "stock-position",
      generatedAt: new Date().toISOString(),
      site,
      summary: {
        totalItems: filtered.length,
        rupturaCount: filtered.filter((r) => r.status === "ruptura").length,
        baixoCount: filtered.filter((r) => r.status === "baixo").length,
        okCount: filtered.filter((r) => r.status === "ok").length,
        openInventoryCount: filtered.filter((r) => r.openInventory).length,
        totalStockValueCents: filtered.reduce((s, r) => s + r.stockValueCents, 0),
      },
      rows: filtered,
    };
  }

  stockPositionToSpec(data: StockPositionReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-posicao-estoque-${businessDate(data.generatedAt)}`,
      title: "Posição de Estoque e Ruptura",
      subtitle: `${data.summary.totalItems} itens · Valorizado em ${formatMoneyBr(data.summary.totalStockValueCents)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Valor Total em Estoque", value: formatMoneyBr(data.summary.totalStockValueCents) },
        { label: "Em Ruptura (Zerado)", value: String(data.summary.rupturaCount) },
        { label: "Abaixo do Mínimo", value: String(data.summary.baixoCount) },
        { label: "Inventários Abertos", value: String(data.summary.openInventoryCount) },
      ],
      sheets: [
        {
          name: "Posição Estoque",
          columns: [
            { key: "code", label: "Código", width: 10 },
            { key: "name", label: "Produto", width: 26 },
            { key: "kind", label: "Tipo", width: 11 },
            { key: "unit", label: "Un", width: 6, align: "center" },
            { key: "quantityMilli", label: "Saldo", format: "milli", width: 11 },
            { key: "minimumQuantityMilli", label: "Mínimo", format: "milli", width: 11 },
            { key: "costCents", label: "Custo Unit.", format: "money", width: 13 },
            { key: "stockValueCents", label: "Valor Estoque", format: "money", width: 15, total: true },
            { key: "status", label: "Situação", width: 12 },
            { key: "openInventory", label: "Inv. Aberto", format: "boolean", width: 10, align: "center" },
          ],
          rows: data.rows,
        },
      ],
    };
  }

  // 7. Gerencial: Fiado — Contas a Receber & Inadimplência (Aging)
  async fiadoAgingReport(
    actor: Actor,
    referenceDate?: string,
  ): Promise<FiadoAgingReportResponse> {
    this.assertRole(actor, ["Gerente", "Caixa", "Contador"]);
    const site = await this.getSite();
    const refDate = referenceDate ?? businessDate(new Date());

    const [{ rows: customers }, { rows: openSales }] = await Promise.all([
      this.db.pool.query(
        `SELECT id, name, phone, credit_limit_cents, debt_cents
           FROM customers
          WHERE debt_cents > 0
          ORDER BY debt_cents DESC, name`,
      ),
      this.db.pool.query(
        `SELECT customer_id, business_date, credit_remaining_cents
           FROM sales
          WHERE reversed_at IS NULL
            AND credit_remaining_cents > 0
            AND customer_id IS NOT NULL
          ORDER BY business_date ASC`,
      ),
    ]);

    const byCustomer = new Map<string, FiadoAgingRow>();
    for (const c of customers) {
      byCustomer.set(c.id, {
        customerId: c.id,
        customerName: c.name,
        phone: c.phone ?? "",
        creditLimitCents: Number(c.credit_limit_cents),
        totalDebtCents: Number(c.debt_cents),
        bucket0to15Cents: 0,
        bucket16to30Cents: 0,
        bucket31to60Cents: 0,
        bucket60PlusCents: 0,
        oldestSaleDate: null,
        maxDaysOpen: 0,
        openSalesCount: 0,
      });
    }

    for (const s of openSales) {
      const row = byCustomer.get(s.customer_id);
      if (!row) continue;
      const saleDate = toIsoDate(s.business_date);
      const remaining = Number(s.credit_remaining_cents);
      const days = daysBetweenIso(saleDate, refDate);
      if (days <= 15) row.bucket0to15Cents += remaining;
      else if (days <= 30) row.bucket16to30Cents += remaining;
      else if (days <= 60) row.bucket31to60Cents += remaining;
      else row.bucket60PlusCents += remaining;
      row.openSalesCount += 1;
      if (!row.oldestSaleDate || saleDate < row.oldestSaleDate) {
        row.oldestSaleDate = saleDate;
        row.maxDaysOpen = days;
      }
    }

    const rows = Array.from(byCustomer.values()).sort(
      (a, b) => b.bucket60PlusCents - a.bucket60PlusCents || b.totalDebtCents - a.totalDebtCents,
    );

    return {
      reportId: "fiado-aging",
      generatedAt: new Date().toISOString(),
      site,
      referenceDate: refDate,
      summary: {
        customersWithDebt: rows.length,
        totalDebtCents: rows.reduce((s, r) => s + r.totalDebtCents, 0),
        bucket0to15Cents: rows.reduce((s, r) => s + r.bucket0to15Cents, 0),
        bucket16to30Cents: rows.reduce((s, r) => s + r.bucket16to30Cents, 0),
        bucket31to60Cents: rows.reduce((s, r) => s + r.bucket31to60Cents, 0),
        bucket60PlusCents: rows.reduce((s, r) => s + r.bucket60PlusCents, 0),
      },
      rows,
    };
  }

  fiadoAgingToSpec(data: FiadoAgingReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-fiado-aging-${data.referenceDate}`,
      title: "Fiado — Contas a Receber e Inadimplência (Aging)",
      subtitle: `Data-base: ${formatDateBrIso(data.referenceDate)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Total a Receber", value: formatMoneyBr(data.summary.totalDebtCents) },
        { label: "0–15 dias", value: formatMoneyBr(data.summary.bucket0to15Cents) },
        { label: "16–60 dias", value: formatMoneyBr(data.summary.bucket16to30Cents + data.summary.bucket31to60Cents) },
        { label: "Acima de 60 dias", value: formatMoneyBr(data.summary.bucket60PlusCents) },
      ],
      sheets: [
        {
          name: "Aging Fiado",
          columns: [
            { key: "customerName", label: "Cliente", width: 24 },
            { key: "phone", label: "Telefone", width: 14 },
            { key: "totalDebtCents", label: "Total Aberto", format: "money", width: 14, total: true },
            { key: "bucket0to15Cents", label: "0–15d", format: "money", width: 12, total: true },
            { key: "bucket16to30Cents", label: "16–30d", format: "money", width: 12, total: true },
            { key: "bucket31to60Cents", label: "31–60d", format: "money", width: 12, total: true },
            { key: "bucket60PlusCents", label: "60+d", format: "money", width: 12, total: true },
            { key: "oldestSaleDate", label: "Mais Antigo", format: "date", width: 12 },
            { key: "maxDaysOpen", label: "Dias", format: "integer", width: 8 },
          ],
          rows: data.rows,
        },
      ],
    };
  }

  // 8. Contábil: DRE Simplificado (Receita, Estornos, CMV, Margem Bruta)
  async dreReport(
    actor: Actor,
    from: string,
    to: string,
  ): Promise<DreReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    ensure(from <= to, "A data inicial não pode ser posterior à data final.");
    const site = await this.getSite();

    const [
      { rows: sales },
      { rows: products },
      { rows: adjRows },
      { rows: purchaseLines },
      { rows: cardFeeRows },
    ] = await Promise.all([
      this.db.pool.query(
        `SELECT total_cents, snapshot, reversed_at
           FROM sales
          WHERE business_date BETWEEN $1 AND $2`,
        [from, to],
      ),
      this.db.pool.query(`SELECT id, cost_cents FROM products`),
      this.db.pool.query(
        `SELECT COALESCE(SUM(cash_refund_cents + credit_cancelled_cents + credit_refunded_cents), 0)::bigint AS total_adj
           FROM sale_adjustments
          WHERE business_date BETWEEN $1 AND $2`,
        [from, to],
      ),
      this.db.pool.query(
        `SELECT l.evidence
           FROM fiscal_purchase_lines l
           JOIN fiscal_purchases p ON p.id = l.purchase_id
          WHERE p.cancelled_at IS NULL AND p.issued_date BETWEEN $1 AND $2`,
        [from, to],
      ),
      this.db.pool.query(
        `SELECT COALESCE(SUM(fee_cents + anticipation_fee_cents), 0)::bigint AS total_fees
           FROM card_receivables
          WHERE status <> 'estornado' AND sale_date BETWEEN $1 AND $2`,
        [from, to],
      ),
    ]);

    const costByProduct = new Map<string, number>();
    for (const p of products) costByProduct.set(p.id, Number(p.cost_cents ?? 0));

    let grossGoodsCents = 0;
    let discountsCents = 0;
    let reversalsCents = 0;
    let serviceCents = 0;
    let cmvCents = 0;

    for (const s of sales) {
      const snap = (s.snapshot ?? {}) as Record<string, unknown>;
      const gross = Number(snap.grossCents ?? s.total_cents ?? 0);
      const disc = Number(snap.discountCents ?? 0);
      const serv = Number(snap.serviceCents ?? 0);
      grossGoodsCents += gross;

      if (s.reversed_at) {
        reversalsCents += gross;
        continue;
      }
      discountsCents += disc;
      serviceCents += serv;

      const items = Array.isArray(snap.items) ? snap.items : [];
      for (const item of items as Array<{
        productId?: string;
        costCents?: number;
        quantityMilli?: number;
      }>) {
        const qtyMilli = Math.max(0, Math.round(Number(item.quantityMilli ?? 0)));
        const itemCost =
          Number(item.costCents ?? 0) > 0
            ? Math.round(Number(item.costCents))
            : (costByProduct.get(String(item.productId ?? "")) ?? 0);
        cmvCents += lineTotal(itemCost, qtyMilli);
      }
    }

    const adjustmentsCents = Number(adjRows[0]?.total_adj ?? 0);
    const cardFeesCents = Number(cardFeeRows[0]?.total_fees ?? 0);
    const netRevenueCents = grossGoodsCents - discountsCents - reversalsCents;
    const grossProfitCents = netRevenueCents - cmvCents;
    const resultAfterCardFeesCents = grossProfitCents - cardFeesCents;
    const grossMarginPct = roundPct(grossProfitCents, netRevenueCents);
    const purchasesTotalCents = purchaseLines.reduce(
      (sum, row) => sum + parsePurchaseLineCents(row.evidence ?? {}),
      0,
    );

    const pct = (val: number) => roundPct(val, grossGoodsCents);
    const lines: DreLine[] = [
      {
        code: "1.0",
        label: "(+) Receita Bruta de Mercadorias e Produtos",
        amountCents: grossGoodsCents,
        pctOfGross: pct(grossGoodsCents),
        kind: "revenue",
      },
      {
        code: "2.1",
        label: "(-) Descontos Concedidos",
        amountCents: -discountsCents,
        pctOfGross: pct(-discountsCents),
        kind: "deduction",
      },
      {
        code: "2.2",
        label: "(-) Vendas Estornadas no Período",
        amountCents: -reversalsCents,
        pctOfGross: pct(-reversalsCents),
        kind: "deduction",
      },
      {
        code: "3.0",
        label: "(=) Receita Operacional Líquida",
        amountCents: netRevenueCents,
        pctOfGross: pct(netRevenueCents),
        kind: "subtotal",
      },
      {
        code: "4.0",
        label: "(-) CMV — Custo das Mercadorias Vendidas",
        amountCents: -cmvCents,
        pctOfGross: pct(-cmvCents),
        kind: "cost",
      },
      {
        code: "5.0",
        label: "(=) Lucro Bruto / Margem de Contribuição",
        amountCents: grossProfitCents,
        pctOfGross: pct(grossProfitCents),
        kind: "subtotal",
      },
      {
        code: "5.1",
        label: "(-) Taxas de Cartão / Adquirentes (MDR e Antecipação)",
        amountCents: -cardFeesCents,
        pctOfGross: pct(-cardFeesCents),
        kind: "cost",
      },
      {
        code: "6.0",
        label: "(=) Resultado Operacional após Taxas de Cartão",
        amountCents: resultAfterCardFeesCents,
        pctOfGross: pct(resultAfterCardFeesCents),
        kind: "result",
      },
      {
        code: "M.1",
        label: "(Memo) Taxa de Serviço 10% (Repasse Equipe)",
        amountCents: serviceCents,
        pctOfGross: pct(serviceCents),
        kind: "memo",
      },
      {
        code: "M.2",
        label: "(Memo) Compensações / Ajustes Pós-Venda no Período",
        amountCents: adjustmentsCents,
        pctOfGross: pct(adjustmentsCents),
        kind: "memo",
      },
      {
        code: "M.3",
        label: "(Memo) Compras de Mercadorias (NF-e de Entrada)",
        amountCents: purchasesTotalCents,
        pctOfGross: pct(purchasesTotalCents),
        kind: "memo",
      },
    ];

    return {
      reportId: "dre",
      generatedAt: new Date().toISOString(),
      site,
      from,
      to,
      summary: {
        grossGoodsCents,
        discountsCents,
        reversalsCents,
        adjustmentsCents,
        netRevenueCents,
        cmvCents,
        grossProfitCents,
        grossMarginPct,
        cardFeesCents,
        resultAfterCardFeesCents,
        serviceCents,
        purchasesTotalCents,
      },
      lines,
    };
  }

  dreToSpec(data: DreReportResponse): TabularReportSpec {
    return {
      filenameBase: `fecho-dre-simplificado-${data.from}-a-${data.to}`,
      title: "DRE Simplificado (Receita, CMV e Margem Bruta)",
      subtitle: `Competência de ${formatDateBrIso(data.from)} até ${formatDateBrIso(data.to)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Receita Líquida", value: formatMoneyBr(data.summary.netRevenueCents) },
        { label: "CMV", value: formatMoneyBr(data.summary.cmvCents) },
        { label: "Lucro Bruto", value: formatMoneyBr(data.summary.grossProfitCents) },
        { label: "Margem Bruta", value: formatPercentBr(data.summary.grossMarginPct) },
      ],
      sheets: [
        {
          name: "DRE Simplificado",
          columns: [
            { key: "code", label: "Conta", width: 10 },
            { key: "label", label: "Descrição", width: 42 },
            { key: "amountCents", label: "Valor (R$)", format: "money", width: 16 },
            { key: "pctOfGross", label: "AV %", format: "percent", width: 12 },
          ],
          rows: data.lines,
        },
      ],
    };
  }

  // 9. Contábil: Livros Fiscais — Saídas (NFC-e) & Entradas (NF-e)
  async fiscalBooksReport(
    actor: Actor,
    from: string,
    to: string,
    kind: "all" | "saidas" | "entradas" = "all",
  ): Promise<FiscalBooksReportResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    ensure(from <= to, "A data inicial não pode ser posterior à data final.");
    const site = await this.getSite();

    const [exitsRes, entriesRes, inutRes] = await Promise.all([
      kind === "entradas"
        ? Promise.resolve({ rows: [] as Record<string, unknown>[] })
        : this.db.pool.query(
            `SELECT s.id AS sale_id, s.business_date, s.created_at, s.total_cents, s.reversed_at,
                    n.series AS nfce_series, n.number AS nfce_number, n.access_key AS nfce_key,
                    n.status AS nfce_status, n.protocol AS nfce_protocol, n.cstat AS nfce_cstat,
                    n.tp_emis AS nfce_tp_emis,
                    d.access_key AS doc_key, d.status AS doc_status, d.protocol AS doc_protocol
               FROM sales s
               LEFT JOIN fiscal_nfce_emissions n ON n.sale_id = s.id
               LEFT JOIN fiscal_documents d ON d.sale_id = s.id
              WHERE s.business_date BETWEEN $1 AND $2
              ORDER BY s.business_date, s.created_at`,
            [from, to],
          ),
      kind === "saidas"
        ? Promise.resolve({ rows: [] as Record<string, unknown>[] })
        : this.db.pool.query(
            `SELECT p.id, p.issued_date, p.imported_at, p.supplier_name, p.issuer_cnpj,
                    p.access_key, p.protocol,
                    COALESCE(
                      (SELECT jsonb_agg(l.evidence) FROM fiscal_purchase_lines l WHERE l.purchase_id = p.id),
                      '[]'::jsonb
                    ) AS lines_evidence,
                    (SELECT COUNT(DISTINCT r.line_number) FROM fiscal_purchase_line_reviews r WHERE r.purchase_id = p.id)::int AS reviewed_lines
               FROM fiscal_purchases p
              WHERE p.cancelled_at IS NULL AND p.issued_date BETWEEN $1 AND $2
              ORDER BY p.issued_date, p.imported_at`,
            [from, to],
          ),
      kind === "entradas"
        ? Promise.resolve({ rows: [] as Record<string, unknown>[] })
        : this.db.pool.query(
            `SELECT id, environment, series, start_number, end_number, protocol, cstat, reason, created_at
               FROM fiscal_nfce_inutilizations
              WHERE created_at::date BETWEEN $1 AND $2
              ORDER BY created_at`,
            [from, to],
          ),
    ]);

    const exits: FiscalExitRow[] = exitsRes.rows.map((r) => {
      const hasNfce = Boolean(r.nfce_key);
      const hasExt = !hasNfce && Boolean(r.doc_key);
      const source: FiscalExitRow["source"] = hasNfce
        ? "nfce"
        : hasExt
          ? "externo"
          : "sem_documento";
      return {
        saleId: String(r.sale_id),
        businessDate: toIsoDate(r.business_date),
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
        source,
        series: r.nfce_series === null || r.nfce_series === undefined ? null : Number(r.nfce_series),
        number: r.nfce_number === null || r.nfce_number === undefined ? null : Number(r.nfce_number),
        accessKey: String(r.nfce_key ?? r.doc_key ?? ""),
        status: String(r.nfce_status ?? r.doc_status ?? "sem_documento"),
        protocol: String(r.nfce_protocol ?? r.doc_protocol ?? ""),
        cstat: String(r.nfce_cstat ?? ""),
        totalCents: Number(r.total_cents),
        reversed: Boolean(r.reversed_at),
        contingency: Number(r.nfce_tp_emis ?? 1) === 9 || r.nfce_status === "contingency",
      };
    });

    const entries: FiscalEntryRow[] = entriesRes.rows.map((r) => {
      const evidences = Array.isArray(r.lines_evidence) ? r.lines_evidence : [];
      const totalCents = evidences.reduce(
        (s: number, ev: Record<string, unknown>) => s + parsePurchaseLineCents(ev),
        0,
      );
      return {
        purchaseId: String(r.id),
        issuedDate: toIsoDate(r.issued_date),
        importedAt:
          r.imported_at instanceof Date ? r.imported_at.toISOString() : String(r.imported_at),
        supplierName: String(r.supplier_name),
        issuerCnpj: String(r.issuer_cnpj),
        accessKey: String(r.access_key),
        protocol: String(r.protocol),
        linesCount: evidences.length,
        reviewedLinesCount: Number(r.reviewed_lines ?? 0),
        totalCents,
      };
    });

    const inutilizations: FiscalInutilizationRow[] = inutRes.rows.map((r) => ({
      id: String(r.id),
      environment: String(r.environment),
      series: Number(r.series),
      startNumber: Number(r.start_number),
      endNumber: Number(r.end_number),
      protocol: String(r.protocol ?? ""),
      cstat: String(r.cstat ?? ""),
      reason: String(r.reason),
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    }));

    const authorizedExits = exits.filter(
      (e) =>
        e.status === "authorized" || e.status === "conferido_manualmente",
    );

    return {
      reportId: "fiscal-books",
      generatedAt: new Date().toISOString(),
      site,
      from,
      to,
      summary: {
        exitsAuthorizedCount: authorizedExits.length,
        exitsCancelledCount: exits.filter((e) => e.status === "cancelled").length,
        exitsContingencyCount: exits.filter((e) => e.contingency).length,
        exitsWithoutDocCount: exits.filter((e) => e.source === "sem_documento" && !e.reversed).length,
        exitsAuthorizedTotalCents: authorizedExits.reduce((s, e) => s + e.totalCents, 0),
        inutilizationsCount: inutilizations.length,
        entriesCount: entries.length,
        entriesTotalCents: entries.reduce((s, e) => s + e.totalCents, 0),
      },
      exits,
      entries,
      inutilizations,
    };
  }

  fiscalBooksToSpec(
    data: FiscalBooksReportResponse,
    kind: "all" | "saidas" | "entradas" = "all",
  ): TabularReportSpec {
    const sheets: TabularReportSpec["sheets"] = [];
    if (kind !== "entradas") {
      sheets.push({
        name: "Saídas NFC-e",
        columns: [
          { key: "businessDate", label: "Data", format: "date", width: 12 },
          { key: "source", label: "Origem", width: 13 },
          { key: "series", label: "Série", format: "integer", width: 7 },
          { key: "number", label: "Número", format: "integer", width: 10 },
          { key: "status", label: "Status", width: 14 },
          { key: "cstat", label: "cStat", width: 8 },
          { key: "protocol", label: "Protocolo", width: 18 },
          { key: "accessKey", label: "Chave de Acesso", width: 32 },
          { key: "totalCents", label: "Valor", format: "money", width: 13, total: true },
        ],
        rows: data.exits,
      });
    }
    if (kind !== "saidas") {
      sheets.push({
        name: "Entradas NF-e",
        columns: [
          { key: "issuedDate", label: "Emissão", format: "date", width: 12 },
          { key: "supplierName", label: "Fornecedor", width: 26 },
          { key: "issuerCnpj", label: "CNPJ", width: 16 },
          { key: "linesCount", label: "Itens", format: "integer", width: 8 },
          { key: "reviewedLinesCount", label: "Revisados", format: "integer", width: 10 },
          { key: "protocol", label: "Protocolo", width: 18 },
          { key: "accessKey", label: "Chave de Acesso", width: 32 },
          { key: "totalCents", label: "Valor Total", format: "money", width: 14, total: true },
        ],
        rows: data.entries,
      });
    }
    if (kind !== "entradas" && data.inutilizations.length > 0) {
      sheets.push({
        name: "Inutilizações",
        columns: [
          { key: "createdAt", label: "Data", format: "date", width: 16 },
          { key: "series", label: "Série", format: "integer", width: 8 },
          { key: "startNumber", label: "De", format: "integer", width: 10 },
          { key: "endNumber", label: "Até", format: "integer", width: 10 },
          { key: "cstat", label: "cStat", width: 8 },
          { key: "protocol", label: "Protocolo", width: 18 },
          { key: "reason", label: "Justificativa", width: 32 },
        ],
        rows: data.inutilizations,
      });
    }

    return {
      filenameBase: `fecho-livros-fiscais-${data.from}-a-${data.to}`,
      title: "Livros Fiscais — Saídas (NFC-e) e Entradas (NF-e)",
      subtitle: `Período de ${formatDateBrIso(data.from)} até ${formatDateBrIso(data.to)}`,
      site: data.site,
      generatedAt: data.generatedAt,
      summary: [
        { label: "Saídas Autorizadas", value: `${data.summary.exitsAuthorizedCount} (${formatMoneyBr(data.summary.exitsAuthorizedTotalCents)})` },
        { label: "Vendas sem Doc. Fiscal", value: String(data.summary.exitsWithoutDocCount) },
        { label: "Entradas NF-e", value: `${data.summary.entriesCount} (${formatMoneyBr(data.summary.entriesTotalCents)})` },
        { label: "Inutilizações", value: String(data.summary.inutilizationsCount) },
      ],
      sheets,
    };
  }

  // 10. Contábil: Pacote Mensal do Contador (Prévia + ZIP)
  async accountantPackagePreview(
    actor: Actor,
    month: string,
  ): Promise<AccountantPackagePreviewResponse> {
    this.assertRole(actor, ["Gerente", "Contador"]);
    const { from, to } = monthBounds(month);
    const [site, dre, books, shiftsRes, auditRes, nfceCountRes, extCountRes] =
      await Promise.all([
        this.getSite(),
        this.dreReport(actor, from, to),
        this.fiscalBooksReport(actor, from, to, "all"),
        this.db.pool.query(
          `SELECT COUNT(*)::int AS cnt FROM shifts WHERE business_date BETWEEN $1 AND $2 AND closed_at IS NOT NULL`,
          [from, to],
        ),
        this.db.pool.query(
          `SELECT COUNT(*)::int AS cnt FROM audit WHERE created_at::date BETWEEN $1 AND $2`,
          [from, to],
        ),
        this.db.pool.query(
          `SELECT
             COUNT(*) FILTER (WHERE n.status IN ('authorized','contingency'))::int AS emitted_cnt,
             COUNT(*) FILTER (WHERE n.status = 'cancelled' AND n.cancel_xml IS NOT NULL)::int AS cancelled_cnt
           FROM fiscal_nfce_emissions n
           JOIN sales s ON s.id = n.sale_id
          WHERE s.business_date BETWEEN $1 AND $2`,
          [from, to],
        ),
        this.db.pool.query(
          `SELECT COUNT(*)::int AS cnt
             FROM fiscal_documents d
             JOIN sales s ON s.id = d.sale_id
            WHERE s.business_date BETWEEN $1 AND $2`,
          [from, to],
        ),
      ]);

    const salesCount = books.exits.filter((e) => !e.reversed).length;
    const warnings: string[] = [];
    if (books.summary.exitsWithoutDocCount > 0) {
      warnings.push(
        `${books.summary.exitsWithoutDocCount} venda(s) válida(s) no mês sem documento fiscal vinculado.`,
      );
    }
    if (books.summary.exitsContingencyCount > 0) {
      warnings.push(
        `${books.summary.exitsContingencyCount} NFC-e(s) em contingência pendente(s) de transmissão.`,
      );
    }
    const unreviewedEntries = books.entries.filter(
      (e) => e.reviewedLinesCount < e.linesCount,
    ).length;
    if (unreviewedEntries > 0) {
      warnings.push(
        `${unreviewedEntries} nota(s) de entrada possuem itens sem revisão fiscal completa.`,
      );
    }

    return {
      reportId: "accountant-package",
      generatedAt: new Date().toISOString(),
      site,
      month,
      from,
      to,
      summary: {
        salesCount,
        netRevenueCents: dre.summary.netRevenueCents,
        serviceCents: dre.summary.serviceCents,
        nfceXmlCount: Number(nfceCountRes.rows[0]?.emitted_cnt ?? 0),
        nfceCancelledXmlCount: Number(nfceCountRes.rows[0]?.cancelled_cnt ?? 0),
        inutilizationXmlCount: books.summary.inutilizationsCount,
        externalDocXmlCount: Number(extCountRes.rows[0]?.cnt ?? 0),
        purchaseXmlCount: books.summary.entriesCount,
        salesWithoutFiscalCount: books.summary.exitsWithoutDocCount,
        closedShiftsCount: Number(shiftsRes.rows[0]?.cnt ?? 0),
        auditEventsCount: Number(auditRes.rows[0]?.cnt ?? 0),
      },
      warnings,
    };
  }

  async accountantPackageZip(actor: Actor, month: string) {
    this.assertRole(actor, ["Gerente", "Contador"]);
    const { from, to } = monthBounds(month);

    const [preview, salesPeriod, dre, books, nfceXmls, extXmls, purchaseXmls, inutXmls] =
      await Promise.all([
        this.accountantPackagePreview(actor, month),
        this.salesPeriodReport(actor, from, to),
        this.dreReport(actor, from, to),
        this.fiscalBooksReport(actor, from, to, "all"),
        this.db.pool.query(
          `SELECT n.access_key, n.status, n.authorized_xml, n.signed_xml, n.cancel_xml
             FROM fiscal_nfce_emissions n
             JOIN sales s ON s.id = n.sale_id
            WHERE s.business_date BETWEEN $1 AND $2`,
          [from, to],
        ),
        this.db.pool.query(
          `SELECT d.access_key, d.xml
             FROM fiscal_documents d
             JOIN sales s ON s.id = d.sale_id
            WHERE s.business_date BETWEEN $1 AND $2`,
          [from, to],
        ),
        this.db.pool.query(
          `SELECT access_key, xml
             FROM fiscal_purchases
            WHERE cancelled_at IS NULL AND issued_date BETWEEN $1 AND $2`,
          [from, to],
        ),
        this.db.pool.query(
          `SELECT series, start_number, end_number, response_xml, signed_xml
             FROM fiscal_nfce_inutilizations
            WHERE created_at::date BETWEEN $1 AND $2`,
          [from, to],
        ),
      ]);

    const entries: Array<{ path: string; content: Buffer | string }> = [];

    for (const row of nfceXmls.rows) {
      const xml = row.authorized_xml || row.signed_xml;
      if (xml) {
        const folder =
          row.status === "cancelled"
            ? "xml-nfce/canceladas"
            : row.status === "contingency"
              ? "xml-nfce/contingencia"
              : "xml-nfce/autorizadas";
        entries.push({ path: `${folder}/nfce-${row.access_key}.xml`, content: xml });
      }
      if (row.cancel_xml) {
        entries.push({
          path: `xml-nfce/eventos-cancelamento/canc-${row.access_key}.xml`,
          content: row.cancel_xml,
        });
      }
    }

    for (const row of extXmls.rows) {
      if (row.xml) {
        entries.push({
          path: `xml-nfce/externos/doc-${row.access_key}.xml`,
          content: row.xml,
        });
      }
    }

    for (const row of inutXmls.rows) {
      const xml = row.response_xml || row.signed_xml;
      if (xml) {
        entries.push({
          path: `xml-nfce/inutilizacoes/inut-s${row.series}-${row.start_number}-${row.end_number}.xml`,
          content: xml,
        });
      }
    }

    for (const row of purchaseXmls.rows) {
      if (row.xml) {
        entries.push({
          path: `xml-nfe-entradas/nfe-${row.access_key}.xml`,
          content: row.xml,
        });
      }
    }

    const salesSpec = this.salesPeriodToSpec(salesPeriod);
    const dreSpec = this.dreToSpec(dre);
    const booksSpec = this.fiscalBooksToSpec(books, "all");

    const [salesXlsx, dreXlsx, booksXlsx] = await Promise.all([
      buildXlsx(salesSpec),
      buildXlsx(dreSpec),
      buildXlsx(booksSpec),
    ]);

    entries.push(
      { path: `planilhas/${salesXlsx.filename}`, content: salesXlsx.buffer },
      { path: `planilhas/${dreXlsx.filename}`, content: dreXlsx.buffer },
      { path: `planilhas/${booksXlsx.filename}`, content: booksXlsx.buffer },
      { path: `planilhas/${buildCsv(salesSpec).filename}`, content: buildCsv(salesSpec).buffer },
      { path: `planilhas/${buildCsv(dreSpec).filename}`, content: buildCsv(dreSpec).buffer },
      { path: `planilhas/${buildCsv(booksSpec).filename}`, content: buildCsv(booksSpec).buffer },
    );

    return buildAccountantZip({
      filenameBase: `fecho-pacote-contador-${month}`,
      month,
      site: preview.site,
      generatedAt: preview.generatedAt,
      entries,
      summary: preview.summary,
      warnings: preview.warnings,
    });
  }
}
