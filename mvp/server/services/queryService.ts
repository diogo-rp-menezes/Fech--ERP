import { createHash } from "node:crypto";
import { reconcileDay } from "../../shared/reconciliation.js";
import { Database } from "../repositories/Database.js";
import { ensure, type Actor } from "../../shared/domain.js";
export class QueryService {
  constructor(private db: Database) {}
  async state(actor: Actor) {
    return this.db.transaction(async (c) => {
      const financial = ["Gerente", "Caixa", "Contador"].includes(actor.role);
      const operational = ["Gerente", "Caixa", "Garçom"].includes(actor.role);
      const products =
        operational || actor.role === "Gerente"
          ? (
              await c.query(
                `SELECT id,CASE WHEN product_number<10000 THEN lpad(product_number::text,4,'0') ELSE product_number::text END AS code,name,price_cents,unit,stock_control,active,version,quantity,kind,route,minimum_quantity${actor.role === "Gerente" ? ",cost_cents" : ""} FROM products ORDER BY name`,
              )
            ).rows
          : [];
      const orders = operational
        ? (
            await c.query(
              "SELECT o.*,c.name AS customer_name FROM orders o LEFT JOIN customers c ON c.id=o.customer_id WHERE o.status='aberta' ORDER BY o.table_number,o.order_number",
            )
          ).rows
        : [];
      const tickets =
        actor.role !== "Contador"
          ? (
              await c.query(
                "SELECT t.id,t.order_id,t.table_number,t.items,t.status,t.version,t.created_at,t.updated_at,t.station,o.order_number FROM tickets t JOIN orders o ON o.id=t.order_id WHERE t.status NOT IN ('entregue','cancelado') ORDER BY t.created_at",
              )
            ).rows.map((t) => ({
              ...t,
              items: t.items.map((i: Record<string, unknown>) => ({
                name: i.name,
                quantityMilli: i.quantityMilli,
                note: i.note,
              })),
            }))
          : [];
      const shifts = financial
        ? (
            await c.query(
              "SELECT s.*,u.name AS operator_name FROM shifts s JOIN users u ON u.id=s.operator_id ORDER BY s.opened_at DESC LIMIT 30",
            )
          ).rows
        : [];
      // Contagem cega: expectativa só aparece depois da confirmação do fechamento.
      const customers = financial
        ? (await c.query("SELECT * FROM customers ORDER BY name")).rows
        : [];
      const revision = (
        await c.query("SELECT COALESCE(MAX(id),0) AS id FROM events")
      ).rows[0].id;
      const recipes =
        actor.role === "Gerente"
          ? (
              await c.query(
                "SELECT * FROM recipe_components ORDER BY product_id",
              )
            ).rows
          : [];
      const site = (
        await c.query("SELECT name,issuer_cnpj FROM site WHERE id=1")
      ).rows[0];
      return {
        actor,
        site,
        products,
        orders,
        tickets,
        shifts,
        customers,
        recipes,
        revision,
      };
    });
  }
  async salesRange(actor: Actor, from: string, to: string) {
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Sem acesso à consulta de vendas.",
      403,
    );
    ensure(from <= to, "A data inicial não pode ser posterior à data final.");
    const rows = (
      await this.db.pool.query(
        `SELECT s.id,s.order_id,s.shift_id,s.total_cents,s.cash_cents,s.change_cents,s.credit_cents,s.credit_remaining_cents,s.snapshot,s.payments,s.reversed_at,s.reversal_reason,s.created_at,
                d.id AS document_id,d.access_key,d.status AS fiscal_status,d.reason AS fiscal_reason,
                n.status AS nfce_status,n.series AS nfce_series,n.number AS nfce_number,n.protocol AS nfce_protocol,n.access_key AS nfce_access_key,n.xmotivo AS nfce_xmotivo,n.environment AS nfce_environment,n.tp_emis AS nfce_tp_emis,n.cancel_protocol AS nfce_cancel_protocol
         FROM sales s
         LEFT JOIN fiscal_documents d ON d.sale_id=s.id
         LEFT JOIN fiscal_nfce_emissions n ON n.sale_id=s.id
         WHERE s.business_date BETWEEN $1 AND $2
         ORDER BY s.created_at DESC
         LIMIT 500`,
        [from, to],
      )
    ).rows;
    return { from, to, sales: rows };
  }
  async report(actor: Actor, date: string) {
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Sem acesso aos relatórios financeiros.",
      403,
    );
    return this.db.transaction(async (c) => {
      const sales = (
        await c.query(
          `SELECT s.id,s.order_id,s.shift_id,s.total_cents,s.cash_cents,s.change_cents,s.credit_cents,s.credit_remaining_cents,s.snapshot,s.payments,s.reversed_at,s.reversal_reason,s.created_at,
        d.id AS document_id,d.access_key,d.status AS fiscal_status,d.reason AS fiscal_reason,
        n.status AS nfce_status,n.series AS nfce_series,n.number AS nfce_number,n.protocol AS nfce_protocol,n.access_key AS nfce_access_key,n.xmotivo AS nfce_xmotivo,n.environment AS nfce_environment,n.tp_emis AS nfce_tp_emis,n.cancel_protocol AS nfce_cancel_protocol
        FROM sales s
        LEFT JOIN fiscal_documents d ON d.sale_id=s.id
        LEFT JOIN fiscal_nfce_emissions n ON n.sale_id=s.id
        WHERE s.business_date=$1 ORDER BY s.created_at`,
          [date],
        )
      ).rows;
      const receipts = (
        await c.query(
          "SELECT r.*,COALESCE((SELECT jsonb_agg(jsonb_build_object('saleId',a.sale_id,'amountCents',a.amount_cents)) FROM credit_allocations a WHERE a.receipt_id=r.id),'[]') AS allocations,c.name AS customer_name FROM credit_receipts r JOIN customers c ON c.id=r.customer_id JOIN shifts s ON s.id=r.shift_id WHERE s.business_date=$1 ORDER BY r.created_at",
          [date],
        )
      ).rows;
      const closedShifts = (
        await c.query(
          `SELECT s.id,u.name AS operator_name,s.opened_at,s.closed_at,s.opening_cents,
                  s.expected_cents,s.counted_cents,s.difference_cents,s.retained_cents,s.remitted_cents,s.reason,s.handover,
                  COALESCE(SUM(m.amount_cents) FILTER (WHERE m.kind='venda'),0)::bigint AS sales_cash_cents,
                  COALESCE(SUM(m.amount_cents) FILTER (WHERE m.kind='recebimento_fiado'),0)::bigint AS credit_receipts_cash_cents,
                  COALESCE(SUM(m.amount_cents) FILTER (WHERE m.kind='estorno'),0)::bigint AS reversal_cash_cents,
                  COALESCE(SUM(m.amount_cents) FILTER (WHERE m.kind='suprimento'),0)::bigint AS supply_cents,
                  COALESCE(SUM(m.amount_cents) FILTER (WHERE m.kind='sangria'),0)::bigint AS withdrawal_cents,
                  COALESCE(SUM(m.amount_cents) FILTER (WHERE m.kind NOT IN ('venda','recebimento_fiado','estorno','suprimento','sangria')),0)::bigint AS other_cash_cents,
                  (s.opening_cents + COALESCE(SUM(m.amount_cents),0))::bigint AS computed_expected_cents
             FROM shifts s
             JOIN users u ON u.id=s.operator_id
             LEFT JOIN cash_movements m ON m.shift_id=s.id
            WHERE s.business_date=$1 AND s.closed_at IS NOT NULL
            GROUP BY s.id,u.name
            ORDER BY s.closed_at,s.id`,
          [date],
        )
      ).rows;
      const site = (
        await c.query("SELECT name,issuer_cnpj FROM site WHERE id=1")
      ).rows[0];
      const adjustments = (
        await c.query(
          `SELECT a.*, u.name AS actor_name, s.total_cents AS sale_total_cents
           FROM sale_adjustments a
           JOIN users u ON u.id=a.actor_id
           JOIN sales s ON s.id=a.sale_id
           WHERE a.business_date=$1
           ORDER BY a.created_at, a.id`,
          [date],
        )
      ).rows;
      const active = sales.filter((s) => !s.reversed_at);
      const sum = (key: string) =>
        active.reduce((s, row) => s + Number(row.snapshot[key] ?? 0), 0);
      return {
        date,
        site,
        sales,
        receipts,
        closedShifts,
        adjustments,
        summary: {
          ...reconcileDay(sales, receipts),
          salesCount: active.length,
          totalCents: sum("totalCents"),
          goodsNetCents: sum("grossCents") - sum("discountCents"),
          serviceCents: sum("serviceCents"),
          fiscalPending: active.filter(
            (s) =>
              s.fiscal_status !== "conferido_manualmente" &&
              s.nfce_status !== "authorized",
          ).length,
        },
      };
    });
  }
  async users(actor: Actor) {
    ensure(actor.role === "Gerente", "Sem permissão.", 403);
    return (
      await this.db.pool.query(
        "SELECT id,username,name,role,active FROM users ORDER BY name",
      )
    ).rows;
  }
  async audit(actor: Actor) {
    ensure(["Gerente", "Contador"].includes(actor.role), "Sem permissão.", 403);
    return (
      await this.db.pool.query(
        "SELECT a.*,u.name AS actor_name FROM audit a JOIN users u ON u.id=a.actor_id ORDER BY a.id DESC LIMIT 200",
      )
    ).rows;
  }
}
const csvCell = (v: unknown) =>
  '"' +
  String(v instanceof Date ? v.toISOString() : (v ?? ""))
    .replace(/^(?=\s*[=+@\-])/u, "'")
    .replaceAll('"', '""') +
  '"';
const csv = (rows: unknown[][]) =>
  "\ufeff" + rows.map((row) => row.map(csvCell).join(";")).join("\r\n");
export function receiptsCSV(
  report: Awaited<ReturnType<QueryService["report"]>>,
) {
  return csv([
    [
      "recebimento",
      "data_operacional",
      "cliente_id",
      "cliente",
      "turno",
      "criado_em",
      "forma",
      "valor_centavos",
      "referencia_externa",
      "alocacoes_json",
    ],
    ...report.receipts.map((r) => [
      r.id,
      report.date,
      r.customer_id,
      r.customer_name,
      r.shift_id,
      r.created_at,
      r.method,
      r.amount_cents,
      r.reference,
      JSON.stringify(r.allocations),
    ]),
  ]);
}
export function salesCSV(report: Awaited<ReturnType<QueryService["report"]>>) {
  const cell = csvCell;
  return (
    "\ufeff" +
    [
      [
        "venda",
        "data_operacional",
        "total_centavos",
        "servico_centavos",
        "dinheiro_liquido_centavos",
        "estornada",
        "chave_externa",
        "conferencia",
        "turno",
        "criado_em",
        "mesa",
        "comanda",
        "cliente_id",
        "troco_centavos",
        "cartao_centavos",
        "pix_centavos",
        "fiado_novo_centavos",
        "referencia_cartao",
        "referencia_pix",
      ],
      ...report.sales.map((s) => [
        s.id,
        report.date,
        s.total_cents,
        s.snapshot.serviceCents,
        s.cash_cents,
        s.reversed_at ? "sim" : "não",
        s.access_key,
        s.fiscal_status ?? "pendente",
        s.shift_id,
        s.created_at,
        s.snapshot.tableNumber,
        s.snapshot.orderNumber,
        s.snapshot.customerId,
        s.change_cents,
        s.payments.find((p: { method: string }) => p.method === "cartao")
          ?.amountCents ?? 0,
        s.payments.find((p: { method: string }) => p.method === "pix")
          ?.amountCents ?? 0,
        s.credit_cents,
        s.payments.find((p: { method: string }) => p.method === "cartao")
          ?.reference,
        s.payments.find((p: { method: string }) => p.method === "pix")
          ?.reference,
      ]),
    ]
      .map((row) => row.map(cell).join(";"))
      .join("\r\n")
  );
}
export function shiftsCSV(report: Awaited<ReturnType<QueryService["report"]>>) {
  return csv([
    [
      "turno",
      "data_operacional",
      "operador",
      "aberto_em",
      "fechado_em",
      "fundo_inicial_centavos",
      "esperado_centavos",
      "contado_centavos",
      "diferenca_centavos",
      "retido_centavos",
      "recolhido_centavos",
      "vendas_dinheiro_centavos",
      "recebimentos_fiado_centavos",
      "estornos_dinheiro_centavos",
      "suprimentos_centavos",
      "sangrias_centavos",
      "motivo_diferenca",
    ],
    ...report.closedShifts.map((s) => [
      s.id,
      report.date,
      s.operator_name,
      s.opened_at,
      s.closed_at,
      s.opening_cents,
      s.expected_cents,
      s.counted_cents,
      s.difference_cents,
      s.retained_cents,
      s.remitted_cents,
      s.sales_cash_cents,
      s.credit_receipts_cash_cents,
      s.reversal_cash_cents,
      s.supply_cents,
      s.withdrawal_cents,
      s.reason,
    ]),
  ]);
}
const sha256Text = (content: string) =>
  createHash("sha256").update(content).digest("hex");

export function dailyPackage(
  report: Awaited<ReturnType<QueryService["report"]>>,
) {
  const files = {
    [`fecho-vendas-${report.date}.csv`]: salesCSV(report),
    [`fecho-recebimentos-${report.date}.csv`]: receiptsCSV(report),
    [`fecho-turnos-${report.date}.csv`]: shiftsCSV(report),
  };
  const entries = Object.entries(files).map(([filename, content]) => ({
    filename,
    bytes: Buffer.byteLength(content, "utf8"),
    sha256: sha256Text(content),
    content,
  }));
  const packageSha256 = sha256Text(
    entries.map((entry) => `${entry.filename}:${entry.sha256}`).join("\n"),
  );
  return {
    schemaVersion: "1.0",
    date: report.date,
    generatedAt: new Date().toISOString(),
    site: report.site,
    summary: report.summary,
    files: entries,
    packageSha256,
  };
}
