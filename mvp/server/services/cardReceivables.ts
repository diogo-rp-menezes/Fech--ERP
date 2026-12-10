import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { Command } from "../../shared/commands.js";
import { businessDate, ensure, type Actor, type Payment } from "../../shared/domain.js";
import {
  buildCardReceivableInstallments,
  type CardReceivableRow,
  type CardReceivablesSummary,
  type ReceivableStatus,
} from "../../shared/cardReceivables.js";
import { addDaysIsoDate } from "../../shared/paymentMethods.js";
import type { OperationRepository } from "../repositories/OperationRepository.js";
import { recordBankTransaction } from "./banking.js";

export type CardReceivableCommand = Extract<
  Command,
  { type: "receivable.settleBatch" }
>;

function isoDate(val: unknown): string {
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val ?? "").slice(0, 10);
}

function mapRow(r: Record<string, unknown>): CardReceivableRow {
  return {
    id: String(r.id),
    sale_id: String(r.sale_id),
    payment_index: Number(r.payment_index),
    payment_method_id: r.payment_method_id ? String(r.payment_method_id) : null,
    payment_method_name: String(r.payment_method_name ?? ""),
    destination_account_id: r.destination_account_id
      ? String(r.destination_account_id)
      : null,
    destination_account_name: r.destination_account_name
      ? String(r.destination_account_name)
      : null,
    acquirer: String(r.acquirer ?? ""),
    brand: String(r.brand ?? ""),
    installment_number: Number(r.installment_number),
    installment_total: Number(r.installment_total),
    sale_date: isoDate(r.sale_date),
    expected_settlement_date: isoDate(r.expected_settlement_date),
    gross_cents: Number(r.gross_cents),
    fee_bps: Number(r.fee_bps),
    fee_cents: Number(r.fee_cents),
    net_cents: Number(r.net_cents),
    nsu_reference: String(r.nsu_reference ?? ""),
    status: String(r.status) as ReceivableStatus,
    settled_at: r.settled_at
      ? r.settled_at instanceof Date
        ? r.settled_at.toISOString()
        : String(r.settled_at)
      : null,
    settled_date: r.settled_date ? isoDate(r.settled_date) : null,
    settled_amount_cents:
      r.settled_amount_cents != null ? Number(r.settled_amount_cents) : null,
    anticipation_fee_cents: Number(r.anticipation_fee_cents ?? 0),
    bank_transaction_id: r.bank_transaction_id
      ? String(r.bank_transaction_id)
      : null,
    version: Number(r.version ?? 1),
    created_at:
      r.created_at instanceof Date
        ? r.created_at.toISOString()
        : String(r.created_at),
  };
}

/**
 * Gera automaticamente os recebíveis de cartão (1 ou N parcelas) no ato da venda.
 */
export async function createCardReceivablesForSale(
  c: PoolClient,
  saleId: string,
  saleDate: string,
  payments: Payment[],
) {
  for (let idx = 0; idx < payments.length; idx++) {
    const p = payments[idx];
    if (p.method !== "cartao" || p.amountCents <= 0) continue;

    const installments = Math.max(1, p.installments ?? 1);
    const firstDate =
      p.settlementDate ??
      addDaysIsoDate(saleDate, p.paymentType === "debito" ? 1 : 30);
    const feeCents = p.feeCents ?? 0;
    const feeBps = p.feeBps ?? 0;
    const parts = buildCardReceivableInstallments({
      grossCents: p.amountCents,
      feeCents,
      installments,
      firstSettlementDate: firstDate,
    });

    for (const part of parts) {
      await c.query(
        `INSERT INTO card_receivables (
           id, sale_id, payment_index, payment_method_id, payment_method_name,
           destination_account_id, acquirer, brand,
           installment_number, installment_total, sale_date, expected_settlement_date,
           gross_cents, fee_bps, fee_cents, net_cents, nsu_reference
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
          randomUUID(),
          saleId,
          idx,
          p.paymentMethodId ?? null,
          p.paymentMethodName ?? "Cartão",
          p.destinationAccountId ?? null,
          p.acquirer ?? "",
          p.brand ?? "",
          part.installmentNumber,
          part.installmentTotal,
          saleDate,
          part.expectedSettlementDate,
          part.grossCents,
          feeBps,
          part.feeCents,
          part.netCents,
          p.reference ?? "",
        ],
      );
    }
  }
}

/**
 * Marca recebíveis pendentes como estornados quando a venda é cancelada/estornada.
 */
export async function reverseCardReceivablesForSale(
  c: PoolClient,
  saleId: string,
) {
  await c.query(
    `UPDATE card_receivables
        SET status='estornado', version=version+1
      WHERE sale_id=$1 AND status='pendente'`,
    [saleId],
  );
}

export async function handleCardReceivables(
  repo: OperationRepository,
  actor: Actor,
  command: CardReceivableCommand,
) {
  const c = repo.client;
  const uniqueIds = [...new Set(command.receivableIds)];
  const { rows } = await c.query(
    `SELECT * FROM card_receivables
      WHERE id = ANY($1::uuid[])
      ORDER BY id
      FOR UPDATE`,
    [uniqueIds],
  );
  ensure(
    rows.length === uniqueIds.length,
    "Um ou mais recebíveis selecionados não foram encontrados.",
    404,
  );
  for (const r of rows) {
    ensure(
      r.status === "pendente",
      `Recebível ${r.nsu_reference || r.id} não está pendente para liquidação.`,
      409,
    );
  }

  const totalNetCents = rows.reduce((s, r) => s + Number(r.net_cents), 0);
  const anticipationFeeCents = command.anticipationFeeCents ?? 0;
  ensure(
    anticipationFeeCents < totalNetCents,
    "A taxa de antecipação deve ser menor que o valor líquido do lote.",
  );
  const creditedCents = totalNetCents - anticipationFeeCents;
  const isAnticipated = anticipationFeeCents > 0;
  const newStatus: ReceivableStatus = isAnticipated ? "antecipado" : "liquidado";

  const desc =
    command.notes?.trim() ||
    `${isAnticipated ? "Antecipação" : "Liquidação"} de ${rows.length} recebível(is) de cartão`;

  const bankRes = await recordBankTransaction(c, {
    accountId: command.accountId,
    transactionDate: command.settledDate,
    amountCents: creditedCents,
    kind: "liquidacao_cartao",
    description: desc,
    reference: command.reference ?? "",
    actorId: actor.id,
  });

  // Distribui eventual taxa de antecipação proporcionalmente (resto no 1º item)
  let remainingAnticipation = anticipationFeeCents;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const net = Number(r.net_cents);
    const itemAnt =
      i === rows.length - 1
        ? remainingAnticipation
        : Math.min(
            remainingAnticipation,
            Math.round((net * anticipationFeeCents) / totalNetCents),
          );
    remainingAnticipation -= itemAnt;
    const itemSettled = Math.max(0, net - itemAnt);

    await c.query(
      `UPDATE card_receivables
          SET status=$2, settled_at=now(), settled_date=$3,
              settled_amount_cents=$4, anticipation_fee_cents=$5,
              bank_transaction_id=$6, settled_by=$7, version=version+1
        WHERE id=$1`,
      [
        r.id,
        newStatus,
        command.settledDate,
        itemSettled,
        itemAnt,
        bankRes.transactionId,
        actor.id,
      ],
    );
  }

  return {
    id: bankRes.transactionId,
    settledCount: rows.length,
    creditedCents,
    anticipationFeeCents,
    status: newStatus,
  };
}

export async function listCardReceivables(
  pool: Pool,
  filters: {
    status?: string;
    from?: string;
    to?: string;
    accountId?: string;
    q?: string;
  },
): Promise<{
  receivables: CardReceivableRow[];
  summary: CardReceivablesSummary;
}> {
  const today = businessDate(new Date());
  const next7 = addDaysIsoDate(today, 7);

  const conds: string[] = [];
  const params: unknown[] = [];
  if (filters.status && filters.status !== "all") {
    params.push(filters.status);
    conds.push(`cr.status = $${params.length}`);
  }
  if (filters.from) {
    params.push(filters.from);
    conds.push(`cr.expected_settlement_date >= $${params.length}::date`);
  }
  if (filters.to) {
    params.push(filters.to);
    conds.push(`cr.expected_settlement_date <= $${params.length}::date`);
  }
  if (filters.accountId) {
    params.push(filters.accountId);
    conds.push(`cr.destination_account_id = $${params.length}`);
  }
  if (filters.q?.trim()) {
    params.push(`%${filters.q.trim().toLowerCase()}%`);
    conds.push(
      `(lower(cr.payment_method_name) LIKE $${params.length} OR lower(cr.acquirer) LIKE $${params.length} OR lower(cr.brand) LIKE $${params.length} OR lower(cr.nsu_reference) LIKE $${params.length})`,
    );
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";

  const [listRes, kpiRes] = await Promise.all([
    pool.query(
      `SELECT cr.*, fa.name AS destination_account_name
         FROM card_receivables cr
         LEFT JOIN financial_accounts fa ON fa.id = cr.destination_account_id
        ${where}
        ORDER BY
          CASE WHEN cr.status = 'pendente' THEN 0 ELSE 1 END,
          cr.expected_settlement_date ASC,
          cr.created_at DESC
        LIMIT 250`,
      params,
    ),
    pool.query(
      `SELECT
         COALESCE(SUM(net_cents) FILTER (WHERE status='pendente' AND expected_settlement_date <= $1::date), 0)::bigint AS due_today_cents,
         COUNT(*) FILTER (WHERE status='pendente' AND expected_settlement_date <= $1::date)::int AS due_today_count,
         COALESCE(SUM(net_cents) FILTER (WHERE status='pendente' AND expected_settlement_date > $1::date AND expected_settlement_date <= $2::date), 0)::bigint AS next7_cents,
         COUNT(*) FILTER (WHERE status='pendente' AND expected_settlement_date > $1::date AND expected_settlement_date <= $2::date)::int AS next7_count,
         COALESCE(SUM(net_cents) FILTER (WHERE status='pendente'), 0)::bigint AS total_pending_net,
         COALESCE(SUM(gross_cents) FILTER (WHERE status='pendente'), 0)::bigint AS total_pending_gross,
         COUNT(*) FILTER (WHERE status='pendente')::int AS total_pending_count,
         COALESCE(SUM(fee_cents + anticipation_fee_cents) FILTER (WHERE status <> 'estornado'), 0)::bigint AS total_fees,
         COALESCE(SUM(settled_amount_cents) FILTER (WHERE status IN ('liquidado','antecipado')), 0)::bigint AS total_settled
         FROM card_receivables`,
      [today, next7],
    ),
  ]);

  const k = kpiRes.rows[0] ?? {};
  return {
    receivables: listRes.rows.map((r) =>
      mapRow(r as Record<string, unknown>),
    ),
    summary: {
      dueTodayCents: Number(k.due_today_cents ?? 0),
      dueTodayCount: Number(k.due_today_count ?? 0),
      next7DaysCents: Number(k.next7_cents ?? 0),
      next7DaysCount: Number(k.next7_count ?? 0),
      totalPendingNetCents: Number(k.total_pending_net ?? 0),
      totalPendingGrossCents: Number(k.total_pending_gross ?? 0),
      totalPendingCount: Number(k.total_pending_count ?? 0),
      periodFeesCents: Number(k.total_fees ?? 0),
      periodSettledCents: Number(k.total_settled ?? 0),
    },
  };
}
