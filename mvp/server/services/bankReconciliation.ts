import { createHash, randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { Command } from "../../shared/commands.js";
import { ensure, safeInt, type Actor } from "../../shared/domain.js";
import { parseBankStatementFile } from "../../shared/ofxParser.js";
import type {
  BankStatementLineRow,
  BankStatementSummary,
  MatchSuggestion,
  StatementLineStatus,
} from "../../shared/bankReconciliation.js";
import type { PayableStatus } from "../../shared/payables.js";
import type { OperationRepository } from "../repositories/OperationRepository.js";
import { recordBankTransaction } from "./banking.js";
import { handleCardReceivables } from "./cardReceivables.js";

export type BankReconciliationCommand = Extract<
  Command,
  {
    type:
      | "reconciliation.matchTransaction"
      | "reconciliation.createTransaction"
      | "reconciliation.settlePayable"
      | "reconciliation.settleReceivables"
      | "reconciliation.ignoreLine";
  }
>;

function isoDate(val: unknown): string {
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val ?? "").slice(0, 10);
}

function diffDaysAbs(a: string, b: string): number {
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, db] = b.split("-").map(Number);
  const ta = Date.UTC(ya, ma - 1, da);
  const tb = Date.UTC(yb, mb - 1, db);
  return Math.abs(Math.round((ta - tb) / 86_400_000));
}

export async function importBankStatement(
  pool: Pool,
  actor: Actor,
  input: { accountId: string; filename: string; raw: string },
) {
  const acc = (
    await pool.query("SELECT id, name, active FROM financial_accounts WHERE id=$1", [
      input.accountId,
    ])
  ).rows[0];
  ensure(acc, "Conta financeira não encontrada.", 404);
  ensure(acc.active, `A conta "${acc.name}" está inativa.`);

  const parsed = parseBankStatementFile(input.filename, input.raw);
  ensure(
    parsed.lines.length > 0,
    "Nenhuma movimentação válida encontrada no arquivo. Confira se é um extrato OFX ou CSV bancário.",
  );

  const sha256 = createHash("sha256").update(input.raw).digest("hex");
  const statementId = randomUUID();
  let importedLines = 0;
  let skippedDuplicates = 0;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO bank_statements (
         id, account_id, format, filename, sha256,
         period_start, period_end, bank_balance_cents,
         total_lines, imported_lines, skipped_duplicates, actor_id
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,0,0,$10)`,
      [
        statementId,
        input.accountId,
        parsed.format,
        input.filename.trim().slice(0, 200),
        sha256,
        parsed.periodStart,
        parsed.periodEnd,
        parsed.bankBalanceCents,
        parsed.lines.length,
        actor.id,
      ],
    );

    for (const line of parsed.lines) {
      const res = await client.query(
        `INSERT INTO bank_statement_lines (
           id, statement_id, account_id, fitid, posted_date,
           amount_cents, memo, trn_type
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (account_id, fitid) DO NOTHING`,
        [
          randomUUID(),
          statementId,
          input.accountId,
          line.fitid.slice(0, 128),
          line.postedDate,
          line.amountCents,
          line.memo.slice(0, 240),
          line.trnType.slice(0, 40),
        ],
      );
      if (res.rowCount && res.rowCount > 0) importedLines += 1;
      else skippedDuplicates += 1;
    }

    await client.query(
      `UPDATE bank_statements
          SET imported_lines=$2, skipped_duplicates=$3
        WHERE id=$1`,
      [statementId, importedLines, skippedDuplicates],
    );
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  return {
    statementId,
    format: parsed.format,
    totalLines: parsed.lines.length,
    importedLines,
    skippedDuplicates,
    periodStart: parsed.periodStart,
    periodEnd: parsed.periodEnd,
    bankBalanceCents: parsed.bankBalanceCents,
  };
}

export async function getReconciliationView(
  pool: Pool,
  filters: { accountId: string; status?: string },
): Promise<{
  summary: BankStatementSummary;
  lines: BankStatementLineRow[];
}> {
  const acc = (
    await pool.query("SELECT * FROM financial_accounts WHERE id=$1", [
      filters.accountId,
    ])
  ).rows[0];
  ensure(acc, "Conta financeira não encontrada.", 404);

  const [
    latestStmtRes,
    countsRes,
    linesRes,
    unreconciledTxRes,
    pendingRecsRes,
    openPayablesRes,
  ] = await Promise.all([
    pool.query(
      `SELECT bank_balance_cents, COUNT(*) OVER()::int AS stmt_count
         FROM bank_statements
        WHERE account_id=$1
        ORDER BY created_at DESC LIMIT 1`,
      [filters.accountId],
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status='pendente')::int AS pending_cnt,
         COUNT(*) FILTER (WHERE status='conciliado')::int AS reconciled_cnt,
         COUNT(*) FILTER (WHERE status='ignorado')::int AS ignored_cnt
         FROM bank_statement_lines
        WHERE account_id=$1`,
      [filters.accountId],
    ),
    pool.query(
      `SELECT l.*, bt.description AS matched_description
         FROM bank_statement_lines l
         LEFT JOIN bank_transactions bt ON bt.id = l.matched_transaction_id
        WHERE l.account_id=$1
          AND ($2::text = 'all' OR l.status = $2)
        ORDER BY
          CASE WHEN l.status = 'pendente' THEN 0 ELSE 1 END,
          l.posted_date DESC,
          l.created_at DESC
        LIMIT 200`,
      [filters.accountId, filters.status || "all"],
    ),
    pool.query(
      `SELECT id, transaction_date, amount_cents, kind, description, reference
         FROM bank_transactions
        WHERE account_id=$1 AND reconciled_at IS NULL
        ORDER BY transaction_date DESC
        LIMIT 300`,
      [filters.accountId],
    ),
    pool.query(
      `SELECT id, expected_settlement_date, net_cents, payment_method_name, acquirer, brand, nsu_reference
         FROM card_receivables
        WHERE status='pendente'
          AND (destination_account_id = $1 OR destination_account_id IS NULL)
        ORDER BY expected_settlement_date ASC
        LIMIT 300`,
      [filters.accountId],
    ),
    pool.query(
      `SELECT id, supplier_name, description, due_date, (amount_cents - paid_cents)::bigint AS remaining_cents, version
         FROM payables
        WHERE status IN ('aberto', 'parcial')
        ORDER BY due_date ASC
        LIMIT 200`,
    ),
  ]);

  const unreconciledTx = unreconciledTxRes.rows.map((t) => ({
    id: String(t.id),
    date: isoDate(t.transaction_date),
    amountCents: Number(t.amount_cents),
    description: String(t.description),
    reference: String(t.reference ?? ""),
  }));

  // Agrupa recebíveis pendentes por data prevista para sugerir liquidação de lote inteiro
  const recByDate = new Map<
    string,
    { ids: string[]; totalNetCents: number; labels: string[] }
  >();
  const pendingRecs = pendingRecsRes.rows.map((r) => {
    const rec = {
      id: String(r.id),
      expectedDate: isoDate(r.expected_settlement_date),
      netCents: Number(r.net_cents),
      label: `${r.payment_method_name}${r.brand ? ` ${r.brand}` : ""}`,
      nsu: String(r.nsu_reference ?? ""),
    };
    const bucket = recByDate.get(rec.expectedDate) ?? {
      ids: [],
      totalNetCents: 0,
      labels: [],
    };
    bucket.ids.push(rec.id);
    bucket.totalNetCents += rec.netCents;
    bucket.labels.push(rec.label);
    recByDate.set(rec.expectedDate, bucket);
    return rec;
  });

  const openPayables = openPayablesRes.rows.map((p) => ({
    id: String(p.id),
    supplier: String(p.supplier_name),
    description: String(p.description),
    dueDate: isoDate(p.due_date),
    remainingCents: Number(p.remaining_cents),
    version: Number(p.version),
  }));

  const lines: BankStatementLineRow[] = linesRes.rows.map((r) => {
    const status = String(r.status) as StatementLineStatus;
    const postedDate = isoDate(r.posted_date);
    const amountCents = Number(r.amount_cents);
    const suggestions: MatchSuggestion[] = [];

    if (status === "pendente") {
      // 1. Pareamento com lançamentos já existentes no razão bancário do ERP
      for (const tx of unreconciledTx) {
        if (tx.amountCents !== amountCents) continue;
        const d = diffDaysAbs(postedDate, tx.date);
        if (d <= 3) {
          suggestions.push({
            kind: "transaction",
            score: d === 0 ? 100 : d === 1 ? 92 : 84,
            label: "Lançamento já existe no ERP",
            detail: `${tx.description}${tx.reference ? ` · Ref. ${tx.reference}` : ""}`,
            transactionId: tx.id,
            transactionDate: tx.date,
            amountCents: tx.amountCents,
          });
        }
      }

      // 2. Para créditos (+), sugere lote ou parcela individual de Recebíveis de Cartão
      if (amountCents > 0) {
        for (const [expDate, bucket] of recByDate.entries()) {
          if (
            bucket.totalNetCents === amountCents &&
            diffDaysAbs(postedDate, expDate) <= 3
          ) {
            suggestions.push({
              kind: "receivable_batch",
              score: 94,
              label: `Lote de ${bucket.ids.length} recebível(is) de cartão`,
              detail: `Previsto para ${expDate} (${bucket.labels.slice(0, 2).join(", ")}${bucket.ids.length > 2 ? "…" : ""})`,
              receivableIds: bucket.ids,
              expectedDate: expDate,
              amountCents: bucket.totalNetCents,
            });
          }
        }
        if (!suggestions.some((s) => s.kind === "receivable_batch")) {
          for (const rec of pendingRecs) {
            if (
              rec.netCents === amountCents &&
              diffDaysAbs(postedDate, rec.expectedDate) <= 3
            ) {
              suggestions.push({
                kind: "receivable_batch",
                score: 88,
                label: `Recebível de cartão (${rec.label})`,
                detail: `NSU ${rec.nsu || "—"} · Previsto ${rec.expectedDate}`,
                receivableIds: [rec.id],
                expectedDate: rec.expectedDate,
                amountCents: rec.netCents,
              });
            }
          }
        }
      }

      // 3. Para débitos (-), sugere Contas a Pagar em aberto com mesmo valor
      if (amountCents < 0) {
        const absAmt = Math.abs(amountCents);
        for (const p of openPayables) {
          if (
            p.remainingCents === absAmt &&
            diffDaysAbs(postedDate, p.dueDate) <= 15
          ) {
            suggestions.push({
              kind: "payable",
              score: 86,
              label: `Baixar Conta a Pagar · ${p.supplier}`,
              detail: `${p.description} · Venc. ${p.dueDate}`,
              payableId: p.id,
              expectedVersion: p.version,
              dueDate: p.dueDate,
              remainingCents: p.remainingCents,
            });
          }
        }
      }

      suggestions.sort((a, b) => b.score - a.score);
    }

    return {
      id: String(r.id),
      statement_id: String(r.statement_id),
      account_id: String(r.account_id),
      fitid: String(r.fitid),
      posted_date: postedDate,
      amount_cents: amountCents,
      memo: String(r.memo),
      trn_type: String(r.trn_type ?? ""),
      status,
      matched_transaction_id: r.matched_transaction_id
        ? String(r.matched_transaction_id)
        : null,
      matched_description: r.matched_description
        ? String(r.matched_description)
        : null,
      reconciled_at: r.reconciled_at
        ? r.reconciled_at instanceof Date
          ? r.reconciled_at.toISOString()
          : String(r.reconciled_at)
        : null,
      ignore_reason: String(r.ignore_reason ?? ""),
      suggestions: suggestions.slice(0, 3),
    };
  });

  const erpBalanceCents = Number(acc.current_balance_cents);
  const lastBankBalanceCents =
    latestStmtRes.rows[0]?.bank_balance_cents != null
      ? Number(latestStmtRes.rows[0].bank_balance_cents)
      : null;

  return {
    summary: {
      accountId: String(acc.id),
      accountName: String(acc.name),
      erpBalanceCents,
      lastBankBalanceCents,
      differenceCents:
        lastBankBalanceCents != null
          ? lastBankBalanceCents - erpBalanceCents
          : null,
      pendingCount: Number(countsRes.rows[0]?.pending_cnt ?? 0),
      reconciledCount: Number(countsRes.rows[0]?.reconciled_cnt ?? 0),
      ignoredCount: Number(countsRes.rows[0]?.ignored_cnt ?? 0),
      statementsCount: Number(latestStmtRes.rows[0]?.stmt_count ?? 0),
    },
    lines,
  };
}

export async function handleBankReconciliation(
  repo: OperationRepository,
  actor: Actor,
  command: BankReconciliationCommand,
) {
  const c = repo.client;
  const line = (
    await c.query(
      "SELECT * FROM bank_statement_lines WHERE id=$1 FOR UPDATE",
      [command.statementLineId],
    )
  ).rows[0];
  ensure(line, "Linha do extrato não encontrada.", 404);
  ensure(
    line.status === "pendente",
    "Esta linha do extrato já foi conciliada ou ignorada.",
    409,
  );
  const lineAmount = Number(line.amount_cents);
  const lineDate = isoDate(line.posted_date);
  const accountId = String(line.account_id);

  switch (command.type) {
    case "reconciliation.matchTransaction": {
      const tx = (
        await c.query(
          "SELECT * FROM bank_transactions WHERE id=$1 FOR UPDATE",
          [command.transactionId],
        )
      ).rows[0];
      ensure(tx, "Lançamento bancário não encontrado.", 404);
      ensure(
        String(tx.account_id) === accountId,
        "O lançamento pertence a outra conta bancária.",
      );
      ensure(
        !tx.reconciled_at,
        "Este lançamento bancário já foi conciliado anteriormente.",
        409,
      );
      ensure(
        Number(tx.amount_cents) === lineAmount,
        "O valor do lançamento no ERP precisa ser igual ao valor do extrato.",
      );

      await c.query(
        "UPDATE bank_transactions SET reconciled_at=now() WHERE id=$1",
        [tx.id],
      );
      await c.query(
        `UPDATE bank_statement_lines
            SET status='conciliado', matched_transaction_id=$2,
                reconciled_at=now(), reconciled_by=$3
          WHERE id=$1`,
        [line.id, tx.id, actor.id],
      );
      return { id: line.id, matchedTransactionId: tx.id };
    }

    case "reconciliation.createTransaction": {
      const bankRes = await recordBankTransaction(c, {
        accountId,
        transactionDate: lineDate,
        amountCents: lineAmount,
        kind: command.kind,
        description: command.description,
        reference: command.reference || String(line.fitid),
        actorId: actor.id,
      });
      await c.query(
        "UPDATE bank_transactions SET reconciled_at=now() WHERE id=$1",
        [bankRes.transactionId],
      );
      await c.query(
        `UPDATE bank_statement_lines
            SET status='conciliado', matched_transaction_id=$2,
                reconciled_at=now(), reconciled_by=$3
          WHERE id=$1`,
        [line.id, bankRes.transactionId, actor.id],
      );
      return { id: line.id, matchedTransactionId: bankRes.transactionId };
    }

    case "reconciliation.settlePayable": {
      ensure(
        lineAmount < 0,
        "Somente débitos (saídas) do extrato podem baixar Contas a Pagar.",
      );
      const payAmount = Math.abs(lineAmount);
      const row = (
        await c.query("SELECT * FROM payables WHERE id=$1 FOR UPDATE", [
          command.payableId,
        ])
      ).rows[0];
      ensure(row, "Conta a pagar não encontrada.", 404);
      repo.version(row, command.expectedVersion);
      ensure(
        row.status === "aberto" || row.status === "parcial",
        "Este título não está em aberto.",
      );
      const remaining =
        safeInt(Number(row.amount_cents)) - safeInt(Number(row.paid_cents));
      ensure(
        payAmount <= remaining,
        "O valor do débito no extrato excede o saldo em aberto do título.",
      );

      const bankRes = await recordBankTransaction(c, {
        accountId,
        transactionDate: lineDate,
        amountCents: -payAmount,
        kind: "pagamento_fornecedor",
        description: `Pagamento ${row.supplier_name} — ${row.description}`.slice(
          0,
          240,
        ),
        reference: String(line.fitid),
        actorId: actor.id,
      });

      const paymentId = randomUUID();
      await c.query(
        `INSERT INTO payable_payments (
           id, payable_id, amount_cents, method, paid_date, reference, notes,
           financial_account_id, bank_transaction_id, actor_id, command_id
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
           NULLIF(current_setting('fecho.command_id',true),'')::uuid
         )`,
        [
          paymentId,
          command.payableId,
          payAmount,
          command.method,
          lineDate,
          String(line.fitid),
          `Baixado via conciliação bancária: ${line.memo}`.slice(0, 500),
          accountId,
          bankRes.transactionId,
          actor.id,
        ],
      );

      const newPaid = safeInt(Number(row.paid_cents)) + payAmount;
      const newStatus: PayableStatus =
        newPaid === safeInt(Number(row.amount_cents)) ? "pago" : "parcial";
      await c.query(
        "UPDATE payables SET paid_cents=$2, status=$3, version=version+1 WHERE id=$1",
        [command.payableId, newPaid, newStatus],
      );
      await c.query(
        "UPDATE bank_transactions SET reconciled_at=now() WHERE id=$1",
        [bankRes.transactionId],
      );
      await c.query(
        `UPDATE bank_statement_lines
            SET status='conciliado', matched_transaction_id=$2,
                reconciled_at=now(), reconciled_by=$3
          WHERE id=$1`,
        [line.id, bankRes.transactionId, actor.id],
      );
      return {
        id: line.id,
        payableId: command.payableId,
        matchedTransactionId: bankRes.transactionId,
      };
    }

    case "reconciliation.settleReceivables": {
      ensure(
        lineAmount > 0,
        "Somente créditos (entradas) do extrato podem liquidar recebíveis de cartão.",
      );
      const res = await handleCardReceivables(repo, actor, {
        type: "receivable.settleBatch",
        receivableIds: command.receivableIds,
        accountId,
        settledDate: lineDate,
        anticipationFeeCents: command.anticipationFeeCents,
        reference: String(line.fitid),
        notes: `Conciliado via extrato: ${line.memo}`.slice(0, 240),
      });
      ensure(
        res.creditedCents === lineAmount,
        `O líquido dos recebíveis (${(res.creditedCents / 100).toFixed(2)}) difere do valor do extrato (${(lineAmount / 100).toFixed(2)}).`,
      );
      await c.query(
        "UPDATE bank_transactions SET reconciled_at=now() WHERE id=$1",
        [res.id],
      );
      await c.query(
        `UPDATE bank_statement_lines
            SET status='conciliado', matched_transaction_id=$2,
                reconciled_at=now(), reconciled_by=$3
          WHERE id=$1`,
        [line.id, res.id, actor.id],
      );
      return { id: line.id, matchedTransactionId: res.id };
    }

    case "reconciliation.ignoreLine": {
      await c.query(
        `UPDATE bank_statement_lines
            SET status='ignorado', ignore_reason=$2,
                reconciled_at=now(), reconciled_by=$3
          WHERE id=$1`,
        [line.id, command.reason, actor.id],
      );
      return { id: line.id, status: "ignorado" };
    }
  }
}
