import { createHash } from "node:crypto";
import { reconcileDay } from "../../shared/reconciliation.js";
import { randomUUID } from "node:crypto";
import { Database } from "../repositories/Database.js";
import { ensure, type Actor } from "../../shared/domain.js";
import { hasPermission } from "../../shared/rbac.js";
export class QueryService {
  constructor(private db: Database) {}
  async state(actor: Actor) {
    return this.db.transaction(async (c) => {
      const financial =
        hasPermission(actor, "caixa.view") ||
        hasPermission(actor, "conference.view") ||
        hasPermission(actor, "reports.view") ||
        hasPermission(actor, "credit.manage");
      const operational =
        hasPermission(actor, "salao.view") ||
        hasPermission(actor, "order.manage") ||
        hasPermission(actor, "caixa.view") ||
        hasPermission(actor, "catalog.manage") ||
        hasPermission(actor, "inventory.manage");
      const canSeeCost =
        hasPermission(actor, "catalog.manage") ||
        hasPermission(actor, "reports.view");
      const products = operational
        ? (
            await c.query(
              `SELECT p.id,CASE WHEN p.product_number<10000 THEN lpad(p.product_number::text,4,'0') ELSE p.product_number::text END AS code,p.name,p.price_cents,p.unit,p.stock_control,p.active,p.version,p.quantity,p.kind,p.route,p.minimum_quantity${canSeeCost ? ",p.cost_cents" : ""},
                  COALESCE((
                    SELECT jsonb_agg(jsonb_build_object('barcode', pb.barcode, 'label', pb.label) ORDER BY pb.created_at, pb.barcode)
                    FROM product_barcodes pb
                    WHERE pb.product_id = p.id
                  ), '[]'::jsonb) AS barcodes
                 FROM products p ORDER BY p.name`,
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
  async closedShiftsRange(actor: Actor, from: string, to: string) {
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Sem acesso à conferência de caixas.",
      403,
    );
    ensure(from <= to, "A data inicial não pode ser posterior à data final.");
    const rows = (
      await this.db.pool.query(
        `SELECT s.id, s.business_date, u.name AS operator_name, s.opened_at, s.closed_at,
                s.opening_cents, s.expected_cents, s.counted_cents, s.difference_cents,
                s.retained_cents, s.remitted_cents, s.reason, s.handover,
                COALESCE(m.sales_cash_cents, 0)::bigint AS sales_cash_cents,
                COALESCE(m.credit_receipts_cash_cents, 0)::bigint AS credit_receipts_cash_cents,
                COALESCE(m.reversal_cash_cents, 0)::bigint AS reversal_cash_cents,
                COALESCE(m.supply_cents, 0)::bigint AS supply_cents,
                COALESCE(m.withdrawal_cents, 0)::bigint AS withdrawal_cents,
                COALESCE(m.other_cash_cents, 0)::bigint AS other_cash_cents,
                (s.opening_cents + COALESCE(m.total_movements_cents, 0))::bigint AS computed_expected_cents,
                (COALESCE(sp.sales_card_cents, 0) + COALESCE(cr.receipts_card_cents, 0))::bigint AS expected_card_cents,
                (COALESCE(sp.sales_pix_cents, 0) + COALESCE(cr.receipts_pix_cents, 0))::bigint AS expected_pix_cents,
                COALESCE(sp.sales_credit_cents, 0)::bigint AS expected_credit_cents,
                COALESCE(
                  (SELECT jsonb_agg(
                     jsonb_build_object(
                       'id', sc.id,
                       'shift_id', sc.shift_id,
                       'revision', sc.revision,
                       'reviewer_id', sc.reviewer_id,
                       'reviewer_name', ru.name,
                       'status', sc.status,
                       'cash_counted_cents', sc.cash_counted_cents,
                       'retained_cents', sc.retained_cents,
                       'remitted_cents', sc.remitted_cents,
                       'card_cents', sc.card_cents,
                       'pix_cents', sc.pix_cents,
                       'credit_cents', sc.credit_cents,
                       'notes', sc.notes,
                       'created_at', sc.created_at
                     ) ORDER BY sc.revision DESC
                   )
                   FROM shift_conferences sc
                   JOIN users ru ON ru.id = sc.reviewer_id
                   WHERE sc.shift_id = s.id),
                  '[]'::jsonb
                ) AS conferences
           FROM shifts s
           JOIN users u ON u.id = s.operator_id
           LEFT JOIN LATERAL (
             SELECT
               COALESCE(SUM(amount_cents) FILTER (WHERE kind = 'venda'), 0) AS sales_cash_cents,
               COALESCE(SUM(amount_cents) FILTER (WHERE kind = 'recebimento_fiado'), 0) AS credit_receipts_cash_cents,
               COALESCE(SUM(amount_cents) FILTER (WHERE kind = 'estorno'), 0) AS reversal_cash_cents,
               COALESCE(SUM(amount_cents) FILTER (WHERE kind = 'suprimento'), 0) AS supply_cents,
               COALESCE(SUM(amount_cents) FILTER (WHERE kind = 'sangria'), 0) AS withdrawal_cents,
               COALESCE(SUM(amount_cents) FILTER (WHERE kind NOT IN ('venda','recebimento_fiado','estorno','suprimento','sangria')), 0) AS other_cash_cents,
               COALESCE(SUM(amount_cents), 0) AS total_movements_cents
             FROM cash_movements
             WHERE shift_id = s.id
           ) m ON true
           LEFT JOIN LATERAL (
             SELECT
               COALESCE(SUM((p->>'amountCents')::bigint) FILTER (WHERE p->>'method' = 'cartao'), 0) AS sales_card_cents,
               COALESCE(SUM((p->>'amountCents')::bigint) FILTER (WHERE p->>'method' = 'pix'), 0) AS sales_pix_cents,
               COALESCE(SUM((p->>'amountCents')::bigint) FILTER (WHERE p->>'method' = 'fiado'), 0) AS sales_credit_cents
             FROM sales sa, jsonb_array_elements(sa.payments) AS p
             WHERE sa.shift_id = s.id AND sa.reversed_at IS NULL
           ) sp ON true
           LEFT JOIN LATERAL (
             SELECT
               COALESCE(SUM(amount_cents) FILTER (WHERE method = 'cartao'), 0) AS receipts_card_cents,
               COALESCE(SUM(amount_cents) FILTER (WHERE method = 'pix'), 0) AS receipts_pix_cents
             FROM credit_receipts
             WHERE shift_id = s.id
           ) cr ON true
          WHERE s.closed_at IS NOT NULL
            AND s.business_date BETWEEN $1 AND $2
          ORDER BY s.closed_at DESC
          LIMIT 200`,
        [from, to],
      )
    ).rows.map((r) => ({
      ...r,
      opening_cents: Number(r.opening_cents),
      expected_cents: r.expected_cents === null ? null : Number(r.expected_cents),
      counted_cents: r.counted_cents === null ? null : Number(r.counted_cents),
      difference_cents:
        r.difference_cents === null ? null : Number(r.difference_cents),
      retained_cents: r.retained_cents === null ? null : Number(r.retained_cents),
      remitted_cents: r.remitted_cents === null ? null : Number(r.remitted_cents),
      sales_cash_cents: Number(r.sales_cash_cents),
      credit_receipts_cash_cents: Number(r.credit_receipts_cash_cents),
      reversal_cash_cents: Number(r.reversal_cash_cents),
      supply_cents: Number(r.supply_cents),
      withdrawal_cents: Number(r.withdrawal_cents),
      other_cash_cents: Number(r.other_cash_cents),
      computed_expected_cents: Number(r.computed_expected_cents),
      expected_card_cents: Number(r.expected_card_cents),
      expected_pix_cents: Number(r.expected_pix_cents),
      expected_credit_cents: Number(r.expected_credit_cents),
      conferences: Array.isArray(r.conferences)
        ? r.conferences.map((c: Record<string, unknown>) => ({
            ...c,
            cash_counted_cents: Number(c.cash_counted_cents),
            retained_cents: Number(c.retained_cents),
            remitted_cents: Number(c.remitted_cents),
            card_cents: Number(c.card_cents),
            pix_cents: Number(c.pix_cents),
            credit_cents: Number(c.credit_cents),
          }))
        : [],
    }));
    return { from, to, shifts: rows };
  }
  async recordShiftConference(
    actor: Actor,
    shiftId: string,
    input: {
      status: "conferido" | "conferido_com_ajuste" | "divergencia_pendente";
      cashCountedCents: number;
      retainedCents: number;
      remittedCents: number;
      cardCents: number;
      pixCents: number;
      creditCents: number;
      notes: string;
    },
  ) {
    ensure(
      ["Gerente", "Contador"].includes(actor.role),
      "Somente Gerente ou Contador pode registrar conferência de caixa.",
      403,
    );
    ensure(
      input.retainedCents + input.remittedCents === input.cashCountedCents,
      "Fundo retido + recolhimento conferidos devem somar exatamente o dinheiro contado conferido.",
    );
    const notes = input.notes.trim();
    if (input.status !== "conferido") {
      ensure(
        notes.length >= 5,
        "Informe a justificativa do ajuste ou divergência (mínimo 5 caracteres).",
      );
    }
    return this.db.transaction(async (c) => {
      const shift = (
        await c.query(
          "SELECT id, closed_at, counted_cents, retained_cents, remitted_cents FROM shifts WHERE id=$1 FOR UPDATE",
          [shiftId],
        )
      ).rows[0];
      ensure(shift, "Turno não encontrado.", 404);
      ensure(
        shift.closed_at,
        "Somente turnos fechados podem receber conferência.",
        409,
      );
      const nextRev =
        Number(
          (
            await c.query<{ rev: number }>(
              "SELECT COALESCE(MAX(revision), 0)::int AS rev FROM shift_conferences WHERE shift_id=$1",
              [shiftId],
            )
          ).rows[0]?.rev ?? 0,
        ) + 1;
      const id = randomUUID();
      const inserted = (
        await c.query(
          `INSERT INTO shift_conferences
            (id, shift_id, revision, reviewer_id, status, cash_counted_cents, retained_cents, remitted_cents, card_cents, pix_cents, credit_cents, notes)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           RETURNING *`,
          [
            id,
            shiftId,
            nextRev,
            actor.id,
            input.status,
            input.cashCountedCents,
            input.retainedCents,
            input.remittedCents,
            input.cardCents,
            input.pixCents,
            input.creditCents,
            notes,
          ],
        )
      ).rows[0];
      await c.query(
        "INSERT INTO audit(actor_id,command_id,action,detail) VALUES($1,$2,'shift.conference',$3)",
        [
          actor.id,
          randomUUID(),
          JSON.stringify({
            shiftId,
            revision: nextRev,
            status: input.status,
            originalCountedCents: Number(shift.counted_cents ?? 0),
            conferredCashCents: input.cashCountedCents,
            cardCents: input.cardCents,
            pixCents: input.pixCents,
            creditCents: input.creditCents,
          }),
        ],
      );
      return {
        ...inserted,
        reviewer_name: actor.name,
        cash_counted_cents: Number(inserted.cash_counted_cents),
        retained_cents: Number(inserted.retained_cents),
        remitted_cents: Number(inserted.remitted_cents),
        card_cents: Number(inserted.card_cents),
        pix_cents: Number(inserted.pix_cents),
        credit_cents: Number(inserted.credit_cents),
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
          "SELECT r.*,COALESCE((SELECT jsonb_agg(jsonb_build_object('saleId',a.sale_id,'amountCents',a.amount_cents)) FROM credit_allocations a WHERE a.receipt_id=r.id),'[]') AS allocations,c.name AS customer_name FROM credit_receipts r JOIN customers c ON c.id=r.customer_id LEFT JOIN shifts s ON s.id=r.shift_id WHERE COALESCE(s.business_date, r.business_date)=$1 ORDER BY r.created_at",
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
    ensure(
      hasPermission(actor, "team.manage"),
      "Sem permissão para consultar usuários.",
      403,
    );
    return (
      await this.db.pool.query(
        `SELECT u.id, u.username, u.name, u.role, u.active,
                COUNT(s.token_hash) FILTER (WHERE s.expires_at > now())::int AS active_sessions,
                la.failures AS failed_attempts,
                la.locked_until
           FROM users u
           LEFT JOIN sessions s ON s.user_id = u.id
           LEFT JOIN login_attempts la ON la.username = u.username
          GROUP BY u.id, la.failures, la.locked_until
          ORDER BY u.active DESC, u.name ASC`,
      )
    ).rows;
  }
  async roles(actor: Actor) {
    ensure(
      hasPermission(actor, "team.manage"),
      "Sem permissão para consultar papéis e permissões.",
      403,
    );
    return (
      await this.db.pool.query(
        `SELECT r.name, r.description, r.is_system, r.is_admin, r.permissions,
                COUNT(u.id)::int AS users_count
           FROM rbac_roles r
           LEFT JOIN users u ON u.role = r.name
          GROUP BY r.name
          ORDER BY r.is_admin DESC, r.is_system DESC, r.name ASC`,
      )
    ).rows;
  }
  async audit(
    actor: Actor,
    filters: {
      from?: string;
      to?: string;
      actorId?: string;
      category?: string;
      q?: string;
      limit?: number;
      offset?: number;
    } = {},
  ) {
    ensure(
      hasPermission(actor, "team.manage") ||
        hasPermission(actor, "reports.view"),
      "Sem permissão.",
      403,
    );
    const conds: string[] = [];
    const params: unknown[] = [];
    if (filters.from) {
      params.push(filters.from);
      conds.push(
        `(a.created_at AT TIME ZONE 'America/Sao_Paulo')::date >= $${params.length}::date`,
      );
    }
    if (filters.to) {
      params.push(filters.to);
      conds.push(
        `(a.created_at AT TIME ZONE 'America/Sao_Paulo')::date <= $${params.length}::date`,
      );
    }
    if (filters.actorId) {
      params.push(filters.actorId);
      conds.push(`a.actor_id = $${params.length}`);
    }
    const categoryPrefixes: Record<string, string[]> = {
      vendas: ["order.", "sale.", "credit.", "customer."],
      caixa: ["shift.", "cash."],
      estoque: ["stock.", "inventory.", "product.", "recipe.", "catalog."],
      financeiro: [
        "payable.",
        "supplier.",
        "account.",
        "receivable.",
        "reconciliation.",
        "paymentMethod.",
      ],
      producao: ["production.", "ticket."],
      fiscal: ["fiscal."],
      acessos: ["user.", "role.", "terminal.", "site."],
    };
    if (filters.category && filters.category !== "all") {
      const prefixes = categoryPrefixes[filters.category];
      if (prefixes?.length) {
        const likes = prefixes.map((p) => {
          params.push(`${p}%`);
          return `a.action LIKE $${params.length}`;
        });
        conds.push(`(${likes.join(" OR ")})`);
      }
    }
    if (filters.q?.trim()) {
      params.push(`%${filters.q.trim().toLowerCase()}%`);
      conds.push(
        `(lower(a.action) LIKE $${params.length} OR lower(u.name) LIKE $${params.length} OR lower(a.detail::text) LIKE $${params.length})`,
      );
    }
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 1000);
    const offset = Math.max(filters.offset ?? 0, 0);

    const [eventsRes, countRes] = await Promise.all([
      this.db.pool.query(
        `SELECT a.*, u.name AS actor_name, u.role AS actor_role
           FROM audit a
           JOIN users u ON u.id = a.actor_id
          ${where}
          ORDER BY a.id DESC
          LIMIT ${limit} OFFSET ${offset}`,
        params,
      ),
      this.db.pool.query(
        `SELECT COUNT(*)::int AS total
           FROM audit a
           JOIN users u ON u.id = a.actor_id
          ${where}`,
        params,
      ),
    ]);
    return {
      events: eventsRes.rows,
      total: Number(countRes.rows[0]?.total ?? 0),
    };
  }
}
export function auditCSV(
  events: Array<{
    id: number;
    created_at: string | Date;
    actor_name: string;
    actor_role?: string;
    action: string;
    entity_id?: string | null;
    detail?: unknown;
  }>,
) {
  return csv([
    ["id", "data_hora", "operador", "papel", "acao", "entidade", "detalhes"],
    ...events.map((e) => [
      e.id,
      new Date(e.created_at).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
      }),
      e.actor_name,
      e.actor_role ?? "",
      e.action,
      e.entity_id ?? "",
      typeof e.detail === "string" ? e.detail : JSON.stringify(e.detail ?? {}),
    ]),
  ]);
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
