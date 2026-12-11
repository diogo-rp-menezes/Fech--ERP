import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { Command } from "../../shared/commands.js";
import { ensure, type Actor } from "../../shared/domain.js";
import type {
  BankTransactionKind,
  BankTransactionRow,
  FinancialAccountRow,
  FinancialAccountType,
} from "../../shared/banking.js";
import type { OperationRepository } from "../repositories/OperationRepository.js";

export type BankingCommand = Extract<
  Command,
  {
    type:
      | "account.create"
      | "account.update"
      | "account.transaction"
      | "account.transfer";
  }
>;

function mapAccount(r: Record<string, unknown>): FinancialAccountRow {
  return {
    id: String(r.id),
    name: String(r.name),
    type: String(r.type) as FinancialAccountType,
    bank_code: String(r.bank_code ?? ""),
    agency: String(r.agency ?? ""),
    account_number: String(r.account_number ?? ""),
    pix_key: String(r.pix_key ?? ""),
    opening_balance_cents: Number(r.opening_balance_cents ?? 0),
    opening_balance_date:
      r.opening_balance_date instanceof Date
        ? r.opening_balance_date.toISOString().slice(0, 10)
        : String(r.opening_balance_date).slice(0, 10),
    current_balance_cents: Number(r.current_balance_cents ?? 0),
    is_default: Boolean(r.is_default),
    active: Boolean(r.active),
    notes: String(r.notes ?? ""),
    version: Number(r.version ?? 1),
    created_at:
      r.created_at instanceof Date
        ? r.created_at.toISOString()
        : String(r.created_at),
  };
}

function mapTransaction(r: Record<string, unknown>): BankTransactionRow {
  return {
    id: String(r.id),
    account_id: String(r.account_id),
    account_name: r.account_name ? String(r.account_name) : undefined,
    ledger_number: Number(r.ledger_number),
    transaction_date:
      r.transaction_date instanceof Date
        ? r.transaction_date.toISOString().slice(0, 10)
        : String(r.transaction_date).slice(0, 10),
    amount_cents: Number(r.amount_cents),
    balance_after_cents: Number(r.balance_after_cents),
    kind: String(r.kind) as BankTransactionKind,
    description: String(r.description),
    reference: String(r.reference ?? ""),
    payable_payment_id: r.payable_payment_id
      ? String(r.payable_payment_id)
      : null,
    shift_id: r.shift_id ? String(r.shift_id) : null,
    transfer_pair_id: r.transfer_pair_id ? String(r.transfer_pair_id) : null,
    reconciled_at: r.reconciled_at
      ? r.reconciled_at instanceof Date
        ? r.reconciled_at.toISOString()
        : String(r.reconciled_at)
      : null,
    actor_id: r.actor_id ? String(r.actor_id) : null,
    actor_name: r.actor_name ? String(r.actor_name) : null,
    created_at:
      r.created_at instanceof Date
        ? r.created_at.toISOString()
        : String(r.created_at),
  };
}

export async function findActiveVaultAccountId(
  c: PoolClient,
): Promise<string | null> {
  const row = (
    await c.query(
      `SELECT id FROM financial_accounts
        WHERE type = 'cofre' AND active = true
        ORDER BY is_default DESC, created_at ASC
        LIMIT 1`,
    )
  ).rows[0];
  return row ? String(row.id) : null;
}

/**
 * Helper transacional reutilizável para registrar qualquer movimentação bancária
 * atualizando o saldo da conta com lock FOR UPDATE e mantendo o razão imutável.
 */
export async function recordBankTransaction(
  c: PoolClient,
  params: {
    accountId: string;
    transactionDate: string;
    amountCents: number;
    kind: BankTransactionKind;
    description: string;
    reference?: string;
    payablePaymentId?: string | null;
    shiftId?: string | null;
    transferPairId?: string | null;
    actorId: string;
    allowInactive?: boolean;
  },
): Promise<{ transactionId: string; balanceAfterCents: number; accountName: string }> {
  ensure(
    Number.isSafeInteger(params.amountCents) && params.amountCents !== 0,
    "O valor da movimentação bancária deve ser diferente de zero.",
  );
  const acc = (
    await c.query("SELECT * FROM financial_accounts WHERE id=$1 FOR UPDATE", [
      params.accountId,
    ])
  ).rows[0];
  ensure(acc, "Conta financeira não encontrada.", 404);
  if (!params.allowInactive) {
    ensure(
      acc.active,
      `A conta "${acc.name}" está inativa e não aceita novos lançamentos.`,
    );
  }
  const currentBalance = Number(acc.current_balance_cents);
  const balanceAfterCents = currentBalance + params.amountCents;
  ensure(
    Number.isSafeInteger(balanceAfterCents),
    "Saldo resultante fora do limite seguro.",
  );

  await c.query(
    "UPDATE financial_accounts SET current_balance_cents=$2, version=version+1 WHERE id=$1",
    [acc.id, balanceAfterCents],
  );

  const transactionId = randomUUID();
  await c.query(
    `INSERT INTO bank_transactions (
       id, account_id, transaction_date, amount_cents, balance_after_cents,
       kind, description, reference, payable_payment_id, shift_id,
       transfer_pair_id, actor_id, command_id
     ) VALUES (
       $1, $2, $3, $4, $5,
       $6, $7, $8, $9, $10,
       $11, $12, NULLIF(current_setting('fecho.command_id', true), '')::uuid
     )`,
    [
      transactionId,
      acc.id,
      params.transactionDate,
      params.amountCents,
      balanceAfterCents,
      params.kind,
      params.description.trim().slice(0, 240),
      (params.reference ?? "").trim().slice(0, 120),
      params.payablePaymentId ?? null,
      params.shiftId ?? null,
      params.transferPairId ?? null,
      params.actorId,
    ],
  );

  return {
    transactionId,
    balanceAfterCents,
    accountName: String(acc.name),
  };
}

export async function handleBanking(
  repo: OperationRepository,
  actor: Actor,
  command: BankingCommand,
) {
  const c = repo.client;
  switch (command.type) {
    case "account.create": {
      const dup = await c.query(
        "SELECT 1 FROM financial_accounts WHERE lower(trim(name)) = lower(trim($1))",
        [command.name],
      );
      ensure(
        !dup.rowCount,
        "Já existe uma conta financeira cadastrada com este nome.",
        409,
      );
      if (command.isDefault) {
        await c.query("UPDATE financial_accounts SET is_default=false WHERE is_default=true");
      }
      const id = randomUUID();
      const opening = command.openingBalanceCents;
      await c.query(
        `INSERT INTO financial_accounts (
           id, name, type, bank_code, agency, account_number, pix_key,
           opening_balance_cents, opening_balance_date, current_balance_cents,
           is_default, notes
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          id,
          command.name,
          command.typeAccount,
          command.bankCode ?? "",
          command.agency ?? "",
          command.accountNumber ?? "",
          command.pixKey ?? "",
          opening,
          command.openingBalanceDate,
          0,
          Boolean(command.isDefault),
          command.notes ?? "",
        ],
      );
      if (opening !== 0) {
        await recordBankTransaction(c, {
          accountId: id,
          transactionDate: command.openingBalanceDate,
          amountCents: opening,
          kind: "saldo_inicial",
          description: `Saldo inicial da conta ${command.name}`,
          actorId: actor.id,
        });
      }
      return { id };
    }

    case "account.update": {
      const acc = (
        await c.query(
          "SELECT * FROM financial_accounts WHERE id=$1 FOR UPDATE",
          [command.accountId],
        )
      ).rows[0];
      ensure(acc, "Conta financeira não encontrada.", 404);
      repo.version(acc, command.expectedVersion);

      const dup = await c.query(
        "SELECT 1 FROM financial_accounts WHERE lower(trim(name)) = lower(trim($1)) AND id<>$2",
        [command.name, command.accountId],
      );
      ensure(
        !dup.rowCount,
        "Já existe outra conta financeira cadastrada com este nome.",
        409,
      );
      const nextIsDefault = command.active ? Boolean(command.isDefault) : false;
      if (nextIsDefault) {
        await c.query(
          "UPDATE financial_accounts SET is_default=false WHERE is_default=true AND id<>$1",
          [command.accountId],
        );
      }
      await c.query(
        `UPDATE financial_accounts
            SET name=$2, type=$3, bank_code=$4, agency=$5, account_number=$6,
                pix_key=$7, is_default=$8, active=$9, notes=$10, version=version+1
          WHERE id=$1`,
        [
          command.accountId,
          command.name,
          command.typeAccount,
          command.bankCode ?? "",
          command.agency ?? "",
          command.accountNumber ?? "",
          command.pixKey ?? "",
          nextIsDefault,
          command.active,
          command.notes ?? "",
        ],
      );
      return { id: command.accountId };
    }

    case "account.transaction": {
      const signed =
        command.direction === "entrada"
          ? command.amountCents
          : -command.amountCents;
      const res = await recordBankTransaction(c, {
        accountId: command.accountId,
        transactionDate: command.transactionDate,
        amountCents: signed,
        kind: command.kind,
        description: command.description,
        reference: command.reference,
        actorId: actor.id,
      });
      return {
        id: res.transactionId,
        accountId: command.accountId,
        balanceAfterCents: res.balanceAfterCents,
      };
    }

    case "account.transfer": {
      ensure(
        command.fromAccountId !== command.toAccountId,
        "Selecione duas contas diferentes para a transferência.",
      );
      // Lock determinístico por UUID para evitar deadlock
      const [firstId, secondId] =
        command.fromAccountId < command.toAccountId
          ? [command.fromAccountId, command.toAccountId]
          : [command.toAccountId, command.fromAccountId];
      await c.query(
        "SELECT id FROM financial_accounts WHERE id IN ($1, $2) ORDER BY id FOR UPDATE",
        [firstId, secondId],
      );
      const fromAcc = (
        await c.query("SELECT id, name, active FROM financial_accounts WHERE id=$1", [
          command.fromAccountId,
        ])
      ).rows[0];
      const toAcc = (
        await c.query("SELECT id, name, active FROM financial_accounts WHERE id=$1", [
          command.toAccountId,
        ])
      ).rows[0];
      ensure(fromAcc, "Conta de origem não encontrada.", 404);
      ensure(toAcc, "Conta de destino não encontrada.", 404);
      ensure(fromAcc.active, `Conta de origem "${fromAcc.name}" está inativa.`);
      ensure(toAcc.active, `Conta de destino "${toAcc.name}" está inativa.`);

      const pairId = randomUUID();
      const outRes = await recordBankTransaction(c, {
        accountId: command.fromAccountId,
        transactionDate: command.transactionDate,
        amountCents: -command.amountCents,
        kind: "transferencia_saida",
        description: `Transferência para ${toAcc.name}: ${command.description}`,
        reference: command.reference,
        transferPairId: pairId,
        actorId: actor.id,
      });
      const inRes = await recordBankTransaction(c, {
        accountId: command.toAccountId,
        transactionDate: command.transactionDate,
        amountCents: command.amountCents,
        kind: "transferencia_entrada",
        description: `Transferência de ${fromAcc.name}: ${command.description}`,
        reference: command.reference,
        transferPairId: pairId,
        actorId: actor.id,
      });

      return {
        id: pairId,
        outTransactionId: outRes.transactionId,
        inTransactionId: inRes.transactionId,
        fromBalanceCents: outRes.balanceAfterCents,
        toBalanceCents: inRes.balanceAfterCents,
      };
    }
  }
}

export async function listFinancialAccounts(
  pool: Pool,
  includeInactive = false,
): Promise<FinancialAccountRow[]> {
  const { rows } = await pool.query(
    `SELECT * FROM financial_accounts
      WHERE ($1::boolean = true OR active = true)
      ORDER BY is_default DESC, active DESC, name ASC`,
    [includeInactive],
  );
  return rows.map((r) => mapAccount(r as Record<string, unknown>));
}

export async function listBankTransactions(
  pool: Pool,
  filters: {
    accountId?: string;
    from?: string;
    to?: string;
    kind?: string;
    q?: string;
    limit?: number;
    offset?: number;
  },
): Promise<{
  transactions: BankTransactionRow[];
  summary: {
    totalInCents: number;
    totalOutCents: number;
    netCents: number;
    count: number;
  };
}> {
  if (filters.from && filters.to) {
    ensure(
      filters.from <= filters.to,
      "A data inicial não pode ser posterior à data final.",
    );
  }
  const conds: string[] = [];
  const params: unknown[] = [];
  if (filters.accountId) {
    params.push(filters.accountId);
    conds.push(`bt.account_id = $${params.length}`);
  }
  if (filters.from) {
    params.push(filters.from);
    conds.push(`bt.transaction_date >= $${params.length}::date`);
  }
  if (filters.to) {
    params.push(filters.to);
    conds.push(`bt.transaction_date <= $${params.length}::date`);
  }
  if (filters.kind && filters.kind !== "all") {
    params.push(filters.kind);
    conds.push(`bt.kind = $${params.length}`);
  }
  if (filters.q?.trim()) {
    params.push(`%${filters.q.trim().toLowerCase()}%`);
    conds.push(
      `(lower(bt.description) LIKE $${params.length} OR lower(bt.reference) LIKE $${params.length} OR lower(fa.name) LIKE $${params.length})`,
    );
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const limit = Math.min(Math.max(filters.limit ?? 100, 1), 1000);
  const offset = Math.max(filters.offset ?? 0, 0);

  const [rowsRes, sumRes] = await Promise.all([
    pool.query(
      `SELECT bt.*, fa.name AS account_name, u.name AS actor_name
         FROM bank_transactions bt
         JOIN financial_accounts fa ON fa.id = bt.account_id
         LEFT JOIN users u ON u.id = bt.actor_id
        ${where}
        ORDER BY bt.transaction_date DESC, bt.ledger_number DESC
        LIMIT ${limit} OFFSET ${offset}`,
      params,
    ),
    pool.query(
      `SELECT
         COUNT(*)::int AS cnt,
         COALESCE(SUM(bt.amount_cents) FILTER (WHERE bt.amount_cents > 0), 0)::bigint AS total_in,
         COALESCE(SUM(-bt.amount_cents) FILTER (WHERE bt.amount_cents < 0), 0)::bigint AS total_out
         FROM bank_transactions bt
         JOIN financial_accounts fa ON fa.id = bt.account_id
        ${where}`,
      params,
    ),
  ]);

  const totalInCents = Number(sumRes.rows[0]?.total_in ?? 0);
  const totalOutCents = Number(sumRes.rows[0]?.total_out ?? 0);

  return {
    transactions: rowsRes.rows.map((r) =>
      mapTransaction(r as Record<string, unknown>),
    ),
    summary: {
      totalInCents,
      totalOutCents,
      netCents: totalInCents - totalOutCents,
      count: Number(sumRes.rows[0]?.cnt ?? 0),
    },
  };
}
