import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Command } from "../shared/commands.js";
import { OperationService } from "../server/services/operationService.js";
import {
  listBankTransactions,
  listFinancialAccounts,
} from "../server/services/banking.js";
import { getPayableDetail } from "../server/services/payables.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const ops = new OperationService(f.db);
const run = (actor: (typeof f.actors)["Gerente"], command: Command) =>
  ops.execute(actor, { commandId: randomUUID(), command });

test("Fase 1: contas bancárias, transferência, baixa e estorno de Contas a Pagar via banco e imutabilidade do razão", async () => {
  // 1. Conta padrão Cofre da Loja já existe
  const initialAccounts = await listFinancialAccounts(f.db.pool);
  const cofre = initialAccounts.find((a) => a.type === "cofre");
  assert.ok(cofre, "Conta padrão Cofre da Loja deve existir");

  // 2. Cadastra C6 Bank PJ com saldo inicial de R$ 10.000,00
  const c6 = await run(f.actors.Gerente, {
    type: "account.create",
    name: "C6 Bank PJ",
    typeAccount: "conta_corrente",
    bankCode: "336",
    agency: "0001",
    accountNumber: "987654-3",
    pixKey: "06290773000136",
    openingBalanceCents: 1_000_000,
    openingBalanceDate: "2026-12-01",
    isDefault: true,
  });

  let accounts = await listFinancialAccounts(f.db.pool);
  let c6Acc = accounts.find((a) => a.id === c6.id)!;
  assert.equal(c6Acc.current_balance_cents, 1_000_000);
  assert.equal(c6Acc.is_default, true);

  // 3. Transferência de R$ 500,00 do C6 Bank PJ para o Cofre da Loja
  await run(f.actors.Gerente, {
    type: "account.transfer",
    fromAccountId: c6.id,
    toAccountId: cofre.id,
    transactionDate: "2026-12-05",
    amountCents: 50_000,
    description: "Reforço de troco no cofre",
  });

  accounts = await listFinancialAccounts(f.db.pool);
  c6Acc = accounts.find((a) => a.id === c6.id)!;
  const cofreAcc = accounts.find((a) => a.id === cofre.id)!;
  assert.equal(c6Acc.current_balance_cents, 950_000);
  assert.equal(cofreAcc.current_balance_cents, 50_000);

  // 4. Lança Conta a Pagar de R$ 250,00 e baixa via PIX saindo do C6 Bank PJ
  const created = await run(f.actors.Gerente, {
    type: "payable.create",
    supplierName: "DISTRIBUIDORA PLANALTO",
    description: "Reposição bebidas",
    category: "fornecedores",
    issueDate: "2026-12-05",
    dueDate: "2026-12-10",
    amountCents: 25_000,
  });
  const payableId = created.ids[0];

  const paid = await run(f.actors.Gerente, {
    type: "payable.pay",
    payableId,
    expectedVersion: 1,
    amountCents: 25_000,
    method: "pix",
    paidDate: "2026-12-10",
    reference: "E336202612101234",
    financialAccountId: c6.id,
  });

  accounts = await listFinancialAccounts(f.db.pool);
  c6Acc = accounts.find((a) => a.id === c6.id)!;
  assert.equal(c6Acc.current_balance_cents, 925_000);

  const detail = await getPayableDetail(f.db.pool, payableId);
  assert.equal(detail.payments.length, 1);
  assert.equal(detail.payments[0].financial_account_name, "C6 Bank PJ");
  assert.ok(detail.payments[0].bank_transaction_id);

  // 5. Estorna o pagamento -> valor retorna automaticamente ao C6 Bank PJ
  await run(f.actors.Gerente, {
    type: "payable.reversePayment",
    payableId,
    paymentId: paid.paymentId,
    expectedVersion: 2,
    reason: "PIX duplicado por engano",
  });

  accounts = await listFinancialAccounts(f.db.pool);
  c6Acc = accounts.find((a) => a.id === c6.id)!;
  assert.equal(c6Acc.current_balance_cents, 950_000);

  // 6. Razão bancário é imutável (bloqueia DELETE e alteração de valor)
  const txList = await listBankTransactions(f.db.pool, { accountId: c6.id });
  assert.equal(txList.transactions.length, 4); // saldo_inicial, transferencia_saida, pagamento, estorno
  const txId = txList.transactions[0].id;
  await assert.rejects(
    () => f.db.pool.query("DELETE FROM bank_transactions WHERE id=$1", [txId]),
    /Histórico bancário imutável/,
  );
  await assert.rejects(
    () =>
      f.db.pool.query(
        "UPDATE bank_transactions SET amount_cents=1 WHERE id=$1",
        [txId],
      ),
    /Histórico bancário imutável/,
  );
});
