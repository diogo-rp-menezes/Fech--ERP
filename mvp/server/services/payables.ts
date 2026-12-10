import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { XMLParser } from "fast-xml-parser";
import { businessDate, ensure, safeInt, type Actor } from "../../shared/domain.js";
import type { Command } from "../../shared/commands.js";
import { validCnpj } from "../../shared/fiscalIdentity.js";
import { recordBankTransaction } from "./banking.js";
import {
  addDaysIso,
  buildInstallments,
  diffDaysIso,
  type PayableCategory,
  type PayableDetailResponse,
  type PayableMethod,
  type PayablePaymentRow,
  type PayableRow,
  type PayablesListResponse,
  type PayablesSummary,
  type PayableStatus,
  type PurchaseInstallmentPreview,
  type PurchasePayableCandidate,
  type SupplierRow,
} from "../../shared/payables.js";
import type { OperationRepository } from "../repositories/OperationRepository.js";

type PayableCommand = Extract<
  Command,
  {
    type:
      | "supplier.create"
      | "supplier.update"
      | "payable.create"
      | "payable.update"
      | "payable.pay"
      | "payable.reversePayment"
      | "payable.cancel"
      | "payable.importFromPurchase";
  }
>;

function toIsoDate(value: unknown): string {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const s = String(value);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function parseXmlCents(raw: unknown): number | null {
  const s = String(raw ?? "").trim();
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  return Number(BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0")));
}

export function extractPurchaseInstallmentsFromXml(
  xml: string,
  issuedDate: string,
  defaultTermDays = 30,
): {
  documentNumber: string;
  totalCents: number;
  installments: PurchaseInstallmentPreview[];
} {
  try {
    const root = new XMLParser({
      ignoreAttributes: false,
      removeNSPrefix: true,
      parseTagValue: false,
      trimValues: true,
      processEntities: false,
      maxNestedTags: 64,
    }).parse(xml);
    const info = root?.nfeProc?.NFe?.infNFe ?? root?.NFe?.infNFe;
    const nNF = String(info?.ide?.nNF ?? "").trim();
    const serie = String(info?.ide?.serie ?? "").trim();
    const documentNumber = nNF
      ? serie
        ? `NF ${nNF}/${serie}`
        : `NF ${nNF}`
      : "";
    const totalCents = parseXmlCents(info?.total?.ICMSTot?.vNF) ?? 0;

    const rawDups = info?.cobr?.dup;
    const dups = Array.isArray(rawDups) ? rawDups : rawDups ? [rawDups] : [];
    const parsed: PurchaseInstallmentPreview[] = [];
    for (let i = 0; i < dups.length; i++) {
      const dup = dups[i];
      const vDup = parseXmlCents(dup?.vDup);
      const dVenc = String(dup?.dVenc ?? "").slice(0, 10);
      if (vDup && vDup > 0 && /^\d{4}-\d{2}-\d{2}$/.test(dVenc)) {
        const nDup = String(dup?.nDup ?? "").trim();
        parsed.push({
          number: i + 1,
          dueDate: dVenc,
          amountCents: vDup,
          documentNumber: nDup
            ? documentNumber
              ? `${documentNumber} · Dup ${nDup}`
              : `Dup ${nDup}`
            : documentNumber,
        });
      }
    }
    if (parsed.length > 0) {
      const dupTotal = parsed.reduce((s, d) => s + d.amountCents, 0);
      return {
        documentNumber,
        totalCents: totalCents || dupTotal,
        installments: parsed,
      };
    }
    const fallbackDue = addDaysIso(issuedDate, defaultTermDays);
    return {
      documentNumber,
      totalCents,
      installments:
        totalCents > 0
          ? [
              {
                number: 1,
                dueDate: fallbackDue,
                amountCents: totalCents,
                documentNumber,
              },
            ]
          : [],
    };
  } catch {
    return { documentNumber: "", totalCents: 0, installments: [] };
  }
}

function hydratePayableRow(
  raw: Record<string, unknown>,
  refDate: string,
): PayableRow {
  const amount = safeInt(Number(raw.amount_cents));
  const paid = safeInt(Number(raw.paid_cents));
  const remaining = Math.max(0, amount - paid);
  const status = String(raw.status) as PayableStatus;
  const dueDate = toIsoDate(raw.due_date);
  const issueDate = toIsoDate(raw.issue_date);
  const daysUntilDue = diffDaysIso(refDate, dueDate);
  const isOpen = status === "aberto" || status === "parcial";
  return {
    id: String(raw.id),
    supplier_id: raw.supplier_id ? String(raw.supplier_id) : null,
    supplier_name: String(raw.supplier_name),
    supplier_cnpj: raw.supplier_cnpj ? String(raw.supplier_cnpj) : null,
    purchase_id: raw.purchase_id ? String(raw.purchase_id) : null,
    document_number: String(raw.document_number ?? ""),
    description: String(raw.description),
    category: String(raw.category) as PayableCategory,
    installment_number: Number(raw.installment_number),
    installment_total: Number(raw.installment_total),
    issue_date: issueDate,
    due_date: dueDate,
    amount_cents: amount,
    paid_cents: paid,
    remaining_cents: remaining,
    status,
    notes: String(raw.notes ?? ""),
    cancelled_at: raw.cancelled_at ? new Date(String(raw.cancelled_at)).toISOString() : null,
    cancel_reason: raw.cancel_reason ? String(raw.cancel_reason) : null,
    actor_id: String(raw.actor_id),
    actor_name: raw.actor_name ? String(raw.actor_name) : undefined,
    version: Number(raw.version),
    created_at: new Date(String(raw.created_at)).toISOString(),
    is_overdue: isOpen && daysUntilDue < 0,
    is_due_today: isOpen && daysUntilDue === 0,
    is_due_soon: isOpen && daysUntilDue >= 0 && daysUntilDue <= 7,
    days_until_due: daysUntilDue,
  };
}

export async function handlePayables(
  repo: OperationRepository,
  actor: Actor,
  command: PayableCommand,
): Promise<{ id: string; [key: string]: unknown }> {
  const c = repo.client;

  switch (command.type) {
    case "supplier.create": {
      const cnpj = command.cnpj?.trim() || null;
      if (cnpj) {
        ensure(validCnpj(cnpj), "CNPJ inválido. Confira os dígitos informados.");
        const dup = await c.query("SELECT id FROM suppliers WHERE cnpj=$1", [
          cnpj,
        ]);
        ensure(
          !dup.rowCount,
          "Já existe um fornecedor cadastrado com este CNPJ.",
          409,
        );
      }
      const id = randomUUID();
      await c.query(
        `INSERT INTO suppliers(id, name, trade_name, cnpj, phone, email, default_term_days, notes)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          id,
          command.name,
          command.tradeName ?? "",
          cnpj,
          command.phone ?? "",
          command.email ?? "",
          command.defaultTermDays ?? 30,
          command.notes ?? "",
        ],
      );
      return { id };
    }

    case "supplier.update": {
      const row = (
        await c.query("SELECT * FROM suppliers WHERE id=$1 FOR UPDATE", [
          command.supplierId,
        ])
      ).rows[0];
      ensure(row, "Fornecedor não encontrado.", 404);
      repo.version(row, command.expectedVersion);
      const cnpj = command.cnpj?.trim() || null;
      if (cnpj) {
        ensure(validCnpj(cnpj), "CNPJ inválido. Confira os dígitos informados.");
        const dup = await c.query(
          "SELECT id FROM suppliers WHERE cnpj=$1 AND id<>$2",
          [cnpj, command.supplierId],
        );
        ensure(
          !dup.rowCount,
          "Já existe outro fornecedor cadastrado com este CNPJ.",
          409,
        );
      }
      await c.query(
        `UPDATE suppliers
            SET name=$2, trade_name=$3, cnpj=$4, phone=$5, email=$6,
                default_term_days=$7, notes=$8, active=$9, version=version+1
          WHERE id=$1`,
        [
          command.supplierId,
          command.name,
          command.tradeName ?? "",
          cnpj,
          command.phone ?? "",
          command.email ?? "",
          command.defaultTermDays ?? 30,
          command.notes ?? "",
          command.active,
        ],
      );
      return { id: command.supplierId };
    }

    case "payable.create": {
      let supplierId: string | null = command.supplierId ?? null;
      let supplierName = command.supplierName;
      let supplierCnpj: string | null = command.supplierCnpj?.trim() || null;
      if (supplierId) {
        const sup = (
          await c.query("SELECT id, name, cnpj, active FROM suppliers WHERE id=$1", [
            supplierId,
          ])
        ).rows[0];
        ensure(sup, "Fornecedor não encontrado.", 404);
        ensure(sup.active, "Fornecedor inativo. Reative antes de lançar novos títulos.");
        supplierName = command.supplierName || sup.name;
        supplierCnpj = supplierCnpj ?? sup.cnpj ?? null;
      }
      if (supplierCnpj) {
        ensure(
          validCnpj(supplierCnpj),
          "CNPJ do fornecedor inválido. Confira os dígitos.",
        );
      }
      const count = command.installments ?? 1;
      const interval = command.intervalDays ?? 30;
      const plan = buildInstallments(
        command.amountCents,
        count,
        command.dueDate,
        interval,
      );
      const ids: string[] = [];
      for (const part of plan) {
        const id = randomUUID();
        ids.push(id);
        const docNum = command.documentNumber
          ? count > 1
            ? `${command.documentNumber} (${part.installmentNumber}/${part.installmentTotal})`
            : command.documentNumber
          : "";
        await c.query(
          `INSERT INTO payables(
             id, supplier_id, supplier_name, supplier_cnpj, document_number,
             description, category, installment_number, installment_total,
             issue_date, due_date, amount_cents, notes, actor_id
           ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [
            id,
            supplierId,
            supplierName,
            supplierCnpj,
            docNum,
            command.description,
            command.category,
            part.installmentNumber,
            part.installmentTotal,
            command.issueDate,
            part.dueDate,
            part.amountCents,
            command.notes ?? "",
            actor.id,
          ],
        );
      }
      return { id: ids[0], ids, count: ids.length };
    }

    case "payable.update": {
      const row = (
        await c.query("SELECT * FROM payables WHERE id=$1 FOR UPDATE", [
          command.payableId,
        ])
      ).rows[0];
      ensure(row, "Conta a pagar não encontrada.", 404);
      repo.version(row, command.expectedVersion);
      ensure(
        row.status === "aberto" && Number(row.paid_cents) === 0,
        "Somente títulos em aberto sem pagamentos registrados podem ser editados.",
      );
      let supplierId: string | null = command.supplierId ?? null;
      let supplierCnpj: string | null = command.supplierCnpj?.trim() || null;
      if (supplierId) {
        const sup = (
          await c.query("SELECT id, cnpj FROM suppliers WHERE id=$1", [
            supplierId,
          ])
        ).rows[0];
        ensure(sup, "Fornecedor não encontrado.", 404);
        supplierCnpj = supplierCnpj ?? sup.cnpj ?? null;
      }
      if (supplierCnpj) {
        ensure(
          validCnpj(supplierCnpj),
          "CNPJ do fornecedor inválido. Confira os dígitos.",
        );
      }
      await c.query(
        `UPDATE payables
            SET supplier_id=$2, supplier_name=$3, supplier_cnpj=$4,
                document_number=$5, description=$6, category=$7,
                issue_date=$8, due_date=$9, amount_cents=$10,
                notes=$11, version=version+1
          WHERE id=$1`,
        [
          command.payableId,
          supplierId,
          command.supplierName,
          supplierCnpj,
          command.documentNumber ?? "",
          command.description,
          command.category,
          command.issueDate,
          command.dueDate,
          command.amountCents,
          command.notes ?? "",
        ],
      );
      return { id: command.payableId };
    }

    case "payable.pay": {
      const row = (
        await c.query("SELECT * FROM payables WHERE id=$1 FOR UPDATE", [
          command.payableId,
        ])
      ).rows[0];
      ensure(row, "Conta a pagar não encontrada.", 404);
      repo.version(row, command.expectedVersion);
      ensure(
        row.status === "aberto" || row.status === "parcial",
        "Este título não aceita novos pagamentos.",
      );
      const amountCents = safeInt(Number(row.amount_cents));
      const paidCents = safeInt(Number(row.paid_cents));
      const remaining = amountCents - paidCents;
      ensure(
        command.amountCents <= remaining,
        "O valor informado excede o saldo em aberto do título.",
      );

      ensure(
        !(command.fromCashDrawer && command.financialAccountId),
        "Escolha apenas uma origem do pagamento: gaveta do caixa ou conta bancária.",
      );

      let shiftId: string | null = null;
      let cashMovementId: string | null = null;
      let financialAccountId: string | null = null;
      let bankTransactionId: string | null = null;
      if (command.fromCashDrawer) {
        ensure(
          command.method === "dinheiro",
          "Somente pagamentos em dinheiro podem sair da gaveta do caixa.",
        );
        const shift = await repo.shift(command);
        const drawerBalance = await repo.expectedCash(shift.id);
        ensure(
          drawerBalance - command.amountCents >= 0,
          "Gaveta insuficiente para pagar este título em dinheiro.",
        );
        shiftId = shift.id;
        const cashReason =
          `Pagamento conta a pagar: ${row.supplier_name} — ${row.description}`.slice(
            0,
            240,
          );
        cashMovementId = await repo.cash(
          shift.id,
          -command.amountCents,
          "pagamento_fornecedor",
          cashReason,
        );
        await repo.touchShift(shift.id);
      } else if (command.financialAccountId) {
        financialAccountId = command.financialAccountId;
        const bankDesc =
          `Pagamento ${row.supplier_name} — ${row.description}`.slice(0, 240);
        const bankRes = await recordBankTransaction(c, {
          accountId: command.financialAccountId,
          transactionDate: command.paidDate,
          amountCents: -command.amountCents,
          kind: "pagamento_fornecedor",
          description: bankDesc,
          reference: command.reference ?? "",
          actorId: actor.id,
        });
        bankTransactionId = bankRes.transactionId;
      }

      const paymentId = randomUUID();
      await c.query(
        `INSERT INTO payable_payments(
           id, payable_id, amount_cents, method, paid_date, reference, notes,
           shift_id, cash_movement_id, financial_account_id, bank_transaction_id,
           actor_id, command_id
         ) VALUES(
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,
           NULLIF(current_setting('fecho.command_id',true),'')::uuid
         )`,
        [
          paymentId,
          command.payableId,
          command.amountCents,
          command.method,
          command.paidDate,
          command.reference ?? "",
          command.notes ?? "",
          shiftId,
          cashMovementId,
          financialAccountId,
          bankTransactionId,
          actor.id,
        ],
      );

      const newPaid = paidCents + command.amountCents;
      const newStatus: PayableStatus =
        newPaid === amountCents ? "pago" : "parcial";
      await c.query(
        "UPDATE payables SET paid_cents=$2, status=$3, version=version+1 WHERE id=$1",
        [command.payableId, newPaid, newStatus],
      );

      return {
        id: command.payableId,
        paymentId,
        status: newStatus,
        paidCents: newPaid,
        remainingCents: amountCents - newPaid,
        cashMovementId,
      };
    }

    case "payable.reversePayment": {
      const row = (
        await c.query("SELECT * FROM payables WHERE id=$1 FOR UPDATE", [
          command.payableId,
        ])
      ).rows[0];
      ensure(row, "Conta a pagar não encontrada.", 404);
      repo.version(row, command.expectedVersion);

      const payment = (
        await c.query(
          "SELECT * FROM payable_payments WHERE id=$1 AND payable_id=$2 FOR UPDATE",
          [command.paymentId, command.payableId],
        )
      ).rows[0];
      ensure(payment, "Pagamento não encontrado para este título.", 404);
      ensure(!payment.reversed_at, "Este pagamento já foi estornado.", 409);

      const payAmount = safeInt(Number(payment.amount_cents));
      let reversalShiftId: string | null = null;
      let reversalCashMovementId: string | null = null;
      if (command.returnToCashDrawer) {
        ensure(
          payment.method === "dinheiro",
          "Somente estornos de pagamentos em dinheiro podem retornar à gaveta.",
        );
        const shift = await repo.shift(command);
        reversalShiftId = shift.id;
        const cashReason =
          `Estorno conta a pagar: ${row.supplier_name} — ${command.reason}`.slice(
            0,
            240,
          );
        reversalCashMovementId = await repo.cash(
          shift.id,
          payAmount,
          "estorno_pagamento_fornecedor",
          cashReason,
        );
        await repo.touchShift(shift.id);
      } else if (payment.financial_account_id) {
        const revDesc =
          `Estorno pagamento ${row.supplier_name} — ${command.reason}`.slice(
            0,
            240,
          );
        await recordBankTransaction(c, {
          accountId: String(payment.financial_account_id),
          transactionDate: businessDate(new Date()),
          amountCents: payAmount,
          kind: "estorno_pagamento",
          description: revDesc,
          reference: String(payment.reference ?? ""),
          actorId: actor.id,
          allowInactive: true,
        });
      }

      await c.query(
        `UPDATE payable_payments
            SET reversed_at=now(), reversal_reason=$2, reversed_by=$3,
                reversal_shift_id=$4, reversal_cash_movement_id=$5
          WHERE id=$1`,
        [
          payment.id,
          command.reason,
          actor.id,
          reversalShiftId,
          reversalCashMovementId,
        ],
      );

      const newPaid = safeInt(Number(row.paid_cents) - payAmount);
      const newStatus: PayableStatus = newPaid === 0 ? "aberto" : "parcial";
      await c.query(
        "UPDATE payables SET paid_cents=$2, status=$3, version=version+1 WHERE id=$1",
        [command.payableId, newPaid, newStatus],
      );

      return {
        id: command.payableId,
        paymentId: payment.id,
        status: newStatus,
        paidCents: newPaid,
        reversalCashMovementId,
      };
    }

    case "payable.cancel": {
      const row = (
        await c.query("SELECT * FROM payables WHERE id=$1 FOR UPDATE", [
          command.payableId,
        ])
      ).rows[0];
      ensure(row, "Conta a pagar não encontrada.", 404);
      repo.version(row, command.expectedVersion);
      ensure(
        row.status === "aberto" && Number(row.paid_cents) === 0,
        "Não é possível cancelar um título que já possui pagamentos. Estorne os pagamentos primeiro.",
      );
      await c.query(
        `UPDATE payables
            SET status='cancelado', cancelled_at=now(), cancel_reason=$2, version=version+1
          WHERE id=$1`,
        [command.payableId, command.reason],
      );
      return { id: command.payableId };
    }

    case "payable.importFromPurchase": {
      const purchase = (
        await c.query(
          `SELECT id, access_key, issuer_cnpj, supplier_name, issued_date, xml
             FROM fiscal_purchases
            WHERE id=$1 AND cancelled_at IS NULL FOR UPDATE`,
          [command.purchaseId],
        )
      ).rows[0];
      ensure(purchase, "Nota de compra não encontrada.", 404);

      const existing = await c.query(
        "SELECT 1 FROM payables WHERE purchase_id=$1 AND status<>'cancelado' LIMIT 1",
        [command.purchaseId],
      );
      ensure(
        !existing.rowCount,
        "Esta NF-e já possui contas a pagar geradas.",
        409,
      );

      let supplierId: string | null = null;
      const existingSup = (
        await c.query("SELECT id FROM suppliers WHERE cnpj=$1", [
          purchase.issuer_cnpj,
        ])
      ).rows[0];
      if (existingSup) {
        supplierId = existingSup.id;
      } else {
        supplierId = randomUUID();
        await c.query(
          `INSERT INTO suppliers(id, name, trade_name, cnpj, default_term_days, notes)
           VALUES($1,$2,'',$3,30,'Cadastrado automaticamente via NF-e de entrada')`,
          [supplierId, purchase.supplier_name, purchase.issuer_cnpj],
        );
      }

      const issuedDate = toIsoDate(purchase.issued_date);
      const parsedXml = extractPurchaseInstallmentsFromXml(
        String(purchase.xml),
        issuedDate,
      );
      const totalInstallments = command.installments.length;
      const ids: string[] = [];
      for (let i = 0; i < totalInstallments; i++) {
        const inst = command.installments[i];
        const id = randomUUID();
        ids.push(id);
        const docNumber =
          inst.documentNumber?.trim() ||
          (parsedXml.documentNumber
            ? totalInstallments > 1
              ? `${parsedXml.documentNumber} (${i + 1}/${totalInstallments})`
              : parsedXml.documentNumber
            : "");
        const description = parsedXml.documentNumber
          ? `Compra ${parsedXml.documentNumber} — ${purchase.supplier_name}`.slice(
              0,
              200,
            )
          : `Compra NF-e — ${purchase.supplier_name}`.slice(0, 200);
        await c.query(
          `INSERT INTO payables(
             id, supplier_id, supplier_name, supplier_cnpj, purchase_id,
             document_number, description, category,
             installment_number, installment_total,
             issue_date, due_date, amount_cents, notes, actor_id
           ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [
            id,
            supplierId,
            purchase.supplier_name,
            purchase.issuer_cnpj,
            purchase.id,
            docNumber,
            description,
            command.category,
            i + 1,
            totalInstallments,
            issuedDate,
            inst.dueDate,
            inst.amountCents,
            command.notes ?? "",
            actor.id,
          ],
        );
      }
      return {
        id: ids[0],
        ids,
        count: ids.length,
        supplierId,
      };
    }
  }
}

export async function listPayables(
  pool: Pool,
  filters: {
    status?: string;
    category?: string;
    supplierId?: string;
    from?: string;
    to?: string;
    q?: string;
    referenceDate?: string;
  },
): Promise<PayablesListResponse> {
  const refDate = filters.referenceDate ?? businessDate(new Date());
  const monthStart = `${refDate.slice(0, 7)}-01`;
  const monthEnd = addDaysIso(
    new Date(
      Date.UTC(Number(refDate.slice(0, 4)), Number(refDate.slice(5, 7)), 0),
    )
      .toISOString()
      .slice(0, 10),
    0,
  );

  // KPI Summary (sempre sobre toda a carteira ativa para manter alertas confiáveis)
  const summaryRows = (
    await pool.query(
      `SELECT status, due_date, amount_cents, paid_cents
         FROM payables
        WHERE status <> 'cancelado'`,
    )
  ).rows;

  const paidMonthRow = (
    await pool.query(
      `SELECT count(*)::int AS cnt, COALESCE(SUM(amount_cents), 0)::bigint AS total
         FROM payable_payments
        WHERE reversed_at IS NULL AND paid_date BETWEEN $1 AND $2`,
      [monthStart, monthEnd],
    )
  ).rows[0];

  const summary: PayablesSummary = {
    referenceDate: refDate,
    openCount: 0,
    openTotalCents: 0,
    overdueCount: 0,
    overdueTotalCents: 0,
    dueTodayCount: 0,
    dueTodayTotalCents: 0,
    dueNext7DaysCount: 0,
    dueNext7DaysTotalCents: 0,
    paidThisMonthCount: Number(paidMonthRow?.cnt ?? 0),
    paidThisMonthCents: Number(paidMonthRow?.total ?? 0),
  };

  for (const r of summaryRows) {
    if (r.status !== "aberto" && r.status !== "parcial") continue;
    const remaining = Number(r.amount_cents) - Number(r.paid_cents);
    const days = diffDaysIso(refDate, toIsoDate(r.due_date));
    summary.openCount += 1;
    summary.openTotalCents += remaining;
    if (days < 0) {
      summary.overdueCount += 1;
      summary.overdueTotalCents += remaining;
    } else if (days === 0) {
      summary.dueTodayCount += 1;
      summary.dueTodayTotalCents += remaining;
      summary.dueNext7DaysCount += 1;
      summary.dueNext7DaysTotalCents += remaining;
    } else if (days <= 7) {
      summary.dueNext7DaysCount += 1;
      summary.dueNext7DaysTotalCents += remaining;
    }
  }

  const conditions: string[] = [];
  const params: unknown[] = [];
  const addParam = (val: unknown) => {
    params.push(val);
    return `$${params.length}`;
  };

  const statusFilter = filters.status ?? "em_aberto";
  if (statusFilter === "em_aberto") {
    conditions.push("p.status IN ('aberto','parcial')");
  } else if (statusFilter === "vencidas") {
    conditions.push(
      `p.status IN ('aberto','parcial') AND p.due_date < ${addParam(refDate)}`,
    );
  } else if (statusFilter === "vence_7d") {
    conditions.push(
      `p.status IN ('aberto','parcial') AND p.due_date BETWEEN ${addParam(refDate)} AND ${addParam(addDaysIso(refDate, 7))}`,
    );
  } else if (
    statusFilter === "aberto" ||
    statusFilter === "parcial" ||
    statusFilter === "pago" ||
    statusFilter === "cancelado"
  ) {
    conditions.push(`p.status = ${addParam(statusFilter)}`);
  }

  if (filters.category && filters.category !== "all") {
    conditions.push(`p.category = ${addParam(filters.category)}`);
  }
  if (filters.supplierId) {
    conditions.push(`p.supplier_id = ${addParam(filters.supplierId)}`);
  }
  if (filters.from) {
    conditions.push(`p.due_date >= ${addParam(filters.from)}`);
  }
  if (filters.to) {
    conditions.push(`p.due_date <= ${addParam(filters.to)}`);
  }
  if (filters.q?.trim()) {
    const qParam = addParam(`%${filters.q.trim().toLowerCase()}%`);
    conditions.push(
      `(lower(p.supplier_name) LIKE ${qParam} OR lower(p.description) LIKE ${qParam} OR lower(p.document_number) LIKE ${qParam} OR COALESCE(p.supplier_cnpj,'') LIKE ${qParam})`,
    );
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const { rows } = await pool.query(
    `SELECT p.*, u.name AS actor_name
       FROM payables p
       LEFT JOIN users u ON u.id = p.actor_id
       ${whereClause}
      ORDER BY
        CASE
          WHEN p.status IN ('aberto','parcial') THEN 0
          WHEN p.status = 'pago' THEN 1
          ELSE 2
        END ASC,
        p.due_date ASC,
        p.created_at DESC
      LIMIT 500`,
    params,
  );

  return {
    referenceDate: refDate,
    summary,
    rows: rows.map((r) => hydratePayableRow(r, refDate)),
  };
}

export async function getPayableDetail(
  pool: Pool,
  id: string,
  referenceDate?: string,
): Promise<PayableDetailResponse> {
  const refDate = referenceDate ?? businessDate(new Date());
  const row = (
    await pool.query(
      `SELECT p.*, u.name AS actor_name
         FROM payables p
         LEFT JOIN users u ON u.id = p.actor_id
        WHERE p.id=$1`,
      [id],
    )
  ).rows[0];
  ensure(row, "Conta a pagar não encontrada.", 404);

  const payments = (
    await pool.query(
      `SELECT pp.*, u.name AS actor_name, ru.name AS reversed_by_name,
              fa.name AS financial_account_name
         FROM payable_payments pp
         JOIN users u ON u.id = pp.actor_id
         LEFT JOIN users ru ON ru.id = pp.reversed_by
         LEFT JOIN financial_accounts fa ON fa.id = pp.financial_account_id
        WHERE pp.payable_id=$1
        ORDER BY pp.created_at DESC`,
      [id],
    )
  ).rows.map(
    (p): PayablePaymentRow => ({
      id: String(p.id),
      payable_id: String(p.payable_id),
      amount_cents: safeInt(Number(p.amount_cents)),
      method: String(p.method) as PayableMethod,
      paid_date: toIsoDate(p.paid_date),
      reference: String(p.reference ?? ""),
      notes: String(p.notes ?? ""),
      shift_id: p.shift_id ? String(p.shift_id) : null,
      cash_movement_id: p.cash_movement_id ? String(p.cash_movement_id) : null,
      financial_account_id: p.financial_account_id
        ? String(p.financial_account_id)
        : null,
      financial_account_name: p.financial_account_name
        ? String(p.financial_account_name)
        : null,
      bank_transaction_id: p.bank_transaction_id
        ? String(p.bank_transaction_id)
        : null,
      actor_id: String(p.actor_id),
      actor_name: String(p.actor_name),
      created_at: new Date(String(p.created_at)).toISOString(),
      reversed_at: p.reversed_at
        ? new Date(String(p.reversed_at)).toISOString()
        : null,
      reversal_reason: p.reversal_reason ? String(p.reversal_reason) : null,
      reversed_by: p.reversed_by ? String(p.reversed_by) : null,
      reversed_by_name: p.reversed_by_name ? String(p.reversed_by_name) : null,
      reversal_shift_id: p.reversal_shift_id
        ? String(p.reversal_shift_id)
        : null,
      reversal_cash_movement_id: p.reversal_cash_movement_id
        ? String(p.reversal_cash_movement_id)
        : null,
    }),
  );

  return {
    payable: hydratePayableRow(row, refDate),
    payments,
  };
}

export async function listSuppliers(
  pool: Pool,
  filters: { q?: string; activeOnly?: boolean },
): Promise<SupplierRow[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (filters.activeOnly) {
    conditions.push("s.active = true");
  }
  if (filters.q?.trim()) {
    params.push(`%${filters.q.trim().toLowerCase()}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(lower(s.name) LIKE ${p} OR lower(s.trade_name) LIKE ${p} OR COALESCE(s.cnpj,'') LIKE ${p})`,
    );
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { rows } = await pool.query(
    `SELECT s.*,
            COUNT(p.id) FILTER (WHERE p.status IN ('aberto','parcial'))::int AS open_payables_count,
            COALESCE(SUM(p.amount_cents - p.paid_cents) FILTER (WHERE p.status IN ('aberto','parcial')), 0)::bigint AS open_balance_cents
       FROM suppliers s
       LEFT JOIN payables p ON p.supplier_id = s.id
       ${where}
      GROUP BY s.id
      ORDER BY s.active DESC, lower(s.name) ASC`,
    params,
  );
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    trade_name: String(r.trade_name ?? ""),
    cnpj: r.cnpj ? String(r.cnpj) : null,
    phone: String(r.phone ?? ""),
    email: String(r.email ?? ""),
    default_term_days: Number(r.default_term_days),
    notes: String(r.notes ?? ""),
    active: Boolean(r.active),
    version: Number(r.version),
    created_at: new Date(String(r.created_at)).toISOString(),
    open_payables_count: Number(r.open_payables_count ?? 0),
    open_balance_cents: Number(r.open_balance_cents ?? 0),
  }));
}

export async function listPurchaseCandidates(
  pool: Pool,
): Promise<PurchasePayableCandidate[]> {
  const { rows } = await pool.query(
    `SELECT fp.id, fp.access_key, fp.supplier_name, fp.issuer_cnpj, fp.issued_date, fp.xml,
            EXISTS(
              SELECT 1 FROM payables p
               WHERE p.purchase_id = fp.id AND p.status <> 'cancelado'
            ) AS already_linked,
            COALESCE(s.default_term_days, 30) AS default_term_days
       FROM fiscal_purchases fp
       LEFT JOIN suppliers s ON s.cnpj = fp.issuer_cnpj
      WHERE fp.cancelled_at IS NULL
      ORDER BY fp.issued_date DESC, fp.imported_at DESC
      LIMIT 100`,
  );
  return rows.map((r) => {
    const issuedDate = toIsoDate(r.issued_date);
    const parsed = extractPurchaseInstallmentsFromXml(
      String(r.xml),
      issuedDate,
      Number(r.default_term_days ?? 30),
    );
    return {
      purchaseId: String(r.id),
      accessKey: String(r.access_key),
      supplierName: String(r.supplier_name),
      issuerCnpj: String(r.issuer_cnpj),
      issuedDate,
      totalCents: parsed.totalCents,
      documentNumber: parsed.documentNumber,
      alreadyLinked: Boolean(r.already_linked),
      installments: parsed.installments,
    };
  });
}
