import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Command } from "../shared/commands.js";
import { OperationService } from "../server/services/operationService.js";
import {
  listBankTransactions,
  listFinancialAccounts,
} from "../server/services/banking.js";
import { listPaymentMethods } from "../server/services/paymentMethods.js";
import { listCardReceivables } from "../server/services/cardReceivables.js";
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

test("Integração completa: sangria, suprimento, fechamento de caixa, recebimento de fiado (dinheiro/PIX/cartão) e estorno de venda PIX", async () => {
  const accounts0 = await listFinancialAccounts(f.db.pool);
  const cofre = accounts0.find((a) => a.type === "cofre")!;
  const c6 = accounts0.find((a) => a.name === "C6 Bank PJ")!;
  const initialCofre = cofre.current_balance_cents;
  const initialC6 = c6.current_balance_cents;

  // Vincula PIX à conta C6 Bank PJ
  const methods = await listPaymentMethods(f.db.pool);
  const pixPm = methods.find((m) => m.payment_type === "pix")!;
  await run(f.actors.Gerente, {
    type: "paymentMethod.update",
    paymentMethodId: pixPm.id,
    expectedVersion: pixPm.version,
    name: "PIX",
    paymentType: "pix",
    sefazTpag: "17",
    destinationAccountId: c6.id,
    integrationMode: "pos",
    requiresReference: true,
    allowsInstallments: false,
    maxInstallments: 1,
    defaultFeeBps: 0,
    defaultFixedFeeCents: 0,
    defaultSettlementDays: 0,
    sortOrder: 20,
    active: true,
  });

  // 1. Abre caixa com R$ 100,00
  const shift = await run(f.actors.Gerente, {
    type: "shift.open",
    openingCents: 10_000,
  });

  // 2. Sangria R$ 40,00 -> Cofre +R$ 40,00; Suprimento R$ 15,00 -> Cofre -R$ 15,00 (líquido +R$ 25,00; gaveta R$ 75,00)
  await run(f.actors.Gerente, {
    type: "cash.move",
    shiftId: shift.id,
    expectedShiftVersion: 1,
    kind: "sangria",
    amountCents: 4_000,
    reason: "Retirada de excesso para o cofre",
  });
  await run(f.actors.Gerente, {
    type: "cash.move",
    shiftId: shift.id,
    expectedShiftVersion: 2,
    kind: "suprimento",
    amountCents: 1_500,
    reason: "Troco de moedas do cofre",
  });

  let afterMoves = await listFinancialAccounts(f.db.pool);
  assert.equal(
    afterMoves.find((a) => a.id === cofre.id)!.current_balance_cents,
    initialCofre + 2_500,
  );

  // 3. Cliente + Produto + Venda no fiado (R$ 100,00)
  const customer = await run(f.actors.Gerente, {
    type: "customer.create",
    name: "Cliente Fiado Teste",
    creditLimitCents: 50_000,
  });
  const prod = await run(f.actors.Gerente, {
    type: "product.create",
    name: "PRODUTO INTEGRACAO",
    priceCents: 10_000,
    costCents: 5_000,
    unit: "UN",
    stockControl: false,
    kind: "revenda",
    route: "balcao",
  });
  const orderFiado = await run(f.actors.Gerente, {
    type: "order.open",
    tableNumber: 3,
    guestName: "Fiado",
  });
  await run(f.actors.Gerente, {
    type: "order.send",
    orderId: orderFiado.id,
    expectedVersion: 1,
    items: [{ productId: prod.id, quantityMilli: 1000, note: "" }],
  });
  await run(f.actors.Gerente, {
    type: "sale.pay",
    shiftId: shift.id,
    expectedShiftVersion: 3,
    orderId: orderFiado.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    customerId: customer.id,
    payments: [{ method: "fiado", amountCents: 10_000, reference: "" }],
  });

  // 4. Recebimento de fiado: R$ 30 dinheiro (gaveta -> 105,00), R$ 40 PIX (C6 +40,00), R$ 30 cartão (gera recebível)
  await run(f.actors.Gerente, {
    type: "credit.receive",
    shiftId: shift.id,
    expectedShiftVersion: 4,
    customerId: customer.id,
    expectedVersion: 2,
    amountCents: 3_000,
    method: "dinheiro",
    reference: "",
  });
  await run(f.actors.Gerente, {
    type: "credit.receive",
    shiftId: shift.id,
    expectedShiftVersion: 5,
    customerId: customer.id,
    expectedVersion: 3,
    amountCents: 4_000,
    method: "pix",
    reference: "PIX-FIADO-01",
  });
  await run(f.actors.Gerente, {
    type: "credit.receive",
    shiftId: shift.id,
    expectedShiftVersion: 6,
    customerId: customer.id,
    expectedVersion: 4,
    amountCents: 3_000,
    method: "cartao",
    reference: "NSU-FIADO-02",
  });

  let afterFiado = await listFinancialAccounts(f.db.pool);
  assert.equal(
    afterFiado.find((a) => a.id === c6.id)!.current_balance_cents,
    initialC6 + 4_000,
  );
  const recs = await listCardReceivables(f.db.pool, { status: "pendente" });
  assert.ok(
    recs.receivables.some((r) => r.nsu_reference === "NSU-FIADO-02" && r.gross_cents === 3_000),
  );

  // 5. Venda PIX R$ 100,00 (C6 +100) seguida de estorno (C6 -100 -> volta a initialC6 + 40)
  const orderPix = await run(f.actors.Gerente, {
    type: "order.open",
    tableNumber: 4,
    guestName: "Pix Estorno",
  });
  await run(f.actors.Gerente, {
    type: "order.send",
    orderId: orderPix.id,
    expectedVersion: 1,
    items: [{ productId: prod.id, quantityMilli: 1000, note: "" }],
  });
  const salePix = await run(f.actors.Gerente, {
    type: "sale.pay",
    shiftId: shift.id,
    expectedShiftVersion: 7,
    orderId: orderPix.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [
      {
        method: "pix",
        amountCents: 10_000,
        reference: "PIX-SALE-99",
        paymentMethodId: pixPm.id,
      },
    ],
  });
  await run(f.actors.Gerente, {
    type: "sale.reverse",
    shiftId: shift.id,
    expectedShiftVersion: 8,
    saleId: salePix.id,
    reason: "Devolução PIX ao cliente",
    returnStock: false,
    externalRefundReference: "DEV-PIX-99",
  });

  let afterPixRev = await listFinancialAccounts(f.db.pool);
  assert.equal(
    afterPixRev.find((a) => a.id === c6.id)!.current_balance_cents,
    initialC6 + 4_000,
  );

  // 6. Fechamento do caixa: gaveta tem R$ 105,00; retém R$ 50,00 -> recolhe R$ 55,00 para o Cofre da Loja
  await run(f.actors.Gerente, {
    type: "shift.close",
    shiftId: shift.id,
    expectedVersion: 9,
    countedCents: 10_500,
    retainedCents: 5_000,
    reason: "",
    handover: "Fechamento conferido",
  });

  const finalAccounts = await listFinancialAccounts(f.db.pool);
  assert.equal(
    finalAccounts.find((a) => a.id === cofre.id)!.current_balance_cents,
    initialCofre + 2_500 + 5_500, // +25 sangria/suprimento +55 recolhimento = +80,00
  );

  // 7. Recebimento de fiado pela Retaguarda COM O CAIXA FECHADO (sem turno aberto!)
  // Cria dívida em turno rápido e fecha o turno
  const shift2 = await run(f.actors.Gerente, {
    type: "shift.open",
    previousShiftId: shift.id,
    openingCents: 5_000,
  });
  const o3 = await run(f.actors.Gerente, {
    type: "order.open",
    tableNumber: 5,
    guestName: "Fiado Retaguarda",
  });
  await run(f.actors.Gerente, {
    type: "order.send",
    orderId: o3.id,
    expectedVersion: 1,
    items: [{ productId: prod.id, quantityMilli: 1000, note: "" }],
  });
  await run(f.actors.Gerente, {
    type: "sale.pay",
    shiftId: shift2.id,
    expectedShiftVersion: 1,
    orderId: o3.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    customerId: customer.id,
    payments: [{ method: "fiado", amountCents: 10_000, reference: "" }],
  });
  await run(f.actors.Gerente, {
    type: "shift.close",
    shiftId: shift2.id,
    expectedVersion: 2,
    countedCents: 5_000,
    retainedCents: 5_000,
    reason: "",
    handover: "",
  });

  // Agora o caixa está FECHADO -> recebe R$ 60,00 em dinheiro direto no Cofre e R$ 40,00 em PIX direto no C6
  const beforeBackoffice = await listFinancialAccounts(f.db.pool);
  const cofreBefore = beforeBackoffice.find((a) => a.id === cofre.id)!.current_balance_cents;
  const c6Before = beforeBackoffice.find((a) => a.id === c6.id)!.current_balance_cents;

  await run(f.actors.Gerente, {
    type: "credit.receive",
    customerId: customer.id,
    expectedVersion: 6,
    amountCents: 6_000,
    method: "dinheiro",
    reference: "",
    toCashDrawer: false,
    financialAccountId: cofre.id,
    receivedDate: "2026-12-10",
  });
  await run(f.actors.Gerente, {
    type: "credit.receive",
    customerId: customer.id,
    expectedVersion: 7,
    amountCents: 4_000,
    method: "pix",
    reference: "PIX-RETAGUARDA-77",
    toCashDrawer: false,
    financialAccountId: c6.id,
    receivedDate: "2026-12-10",
  });

  const afterBackoffice = await listFinancialAccounts(f.db.pool);
  assert.equal(
    afterBackoffice.find((a) => a.id === cofre.id)!.current_balance_cents,
    cofreBefore + 6_000,
  );
  assert.equal(
    afterBackoffice.find((a) => a.id === c6.id)!.current_balance_cents,
    c6Before + 4_000,
  );
});
