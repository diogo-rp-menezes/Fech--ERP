import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Command } from "../shared/commands.js";
import { OperationService } from "../server/services/operationService.js";
import { listPaymentMethods } from "../server/services/paymentMethods.js";
import { listCardReceivables } from "../server/services/cardReceivables.js";
import { listFinancialAccounts } from "../server/services/banking.js";
import { ReportService } from "../server/services/reportService.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const ops = new OperationService(f.db);
const reports = new ReportService(f.db);
const run = (actor: (typeof f.actors)["Gerente"], command: Command) =>
  ops.execute(actor, { commandId: randomUUID(), command });

test("Fase 3: geração de parcelas de cartão, liquidação em conta bancária, reflexo de MDR no DRE e estorno automático", async () => {
  const c6 = await run(f.actors.Gerente, {
    type: "account.create",
    name: "C6 Bank PJ",
    typeAccount: "conta_corrente",
    bankCode: "336",
    openingBalanceCents: 0,
    openingBalanceDate: "2026-12-01",
    isDefault: true,
  });

  const methods = await listPaymentMethods(f.db.pool);
  const creditPm = methods.find((m) => m.payment_type === "credito")!;
  await run(f.actors.Gerente, {
    type: "paymentMethod.update",
    paymentMethodId: creditPm.id,
    expectedVersion: creditPm.version,
    name: "Cartão de Crédito",
    paymentType: "credito",
    sefazTpag: "03",
    acquirer: "C6 Pay",
    destinationAccountId: c6.id,
    integrationMode: "pos",
    requiresReference: true,
    allowsInstallments: true,
    maxInstallments: 6,
    defaultFeeBps: 300, // 3,00% exatos
    defaultFixedFeeCents: 0,
    defaultSettlementDays: 30,
    sortOrder: 40,
    active: true,
  });

  const shift = await run(f.actors.Gerente, {
    type: "shift.open",
    openingCents: 10_000,
  });
  const prod = await run(f.actors.Gerente, {
    type: "product.create",
    name: "GARRAFA WHISKY",
    priceCents: 20_000, // R$ 200,00
    costCents: 10_000, // R$ 100,00
    unit: "UN",
    stockControl: false,
    kind: "revenda",
    route: "balcao",
  });

  // 1. Venda #1 em 2x no Crédito (R$ 200,00 -> MDR 3% = R$ 6,00 -> 2 parcelas de R$ 97,00 líquidas)
  const o1 = await run(f.actors.Gerente, {
    type: "order.open",
    tableNumber: 1,
    guestName: "Mesa 1",
  });
  await run(f.actors.Gerente, {
    type: "order.send",
    orderId: o1.id,
    expectedVersion: 1,
    items: [{ productId: prod.id, quantityMilli: 1000, note: "" }],
  });
  const s1 = await run(f.actors.Gerente, {
    type: "sale.pay",
    shiftId: shift.id,
    expectedShiftVersion: 1,
    orderId: o1.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [
      {
        method: "cartao",
        amountCents: 20_000,
        reference: "NSU-1001",
        paymentMethodId: creditPm.id,
        brand: "visa",
        installments: 2,
      },
    ],
  });

  let recList = await listCardReceivables(f.db.pool, { status: "pendente" });
  const s1Recs = recList.receivables.filter((r) => r.sale_id === s1.id);
  assert.equal(s1Recs.length, 2);
  assert.equal(s1Recs[0].gross_cents, 10_000);
  assert.equal(s1Recs[0].fee_cents, 300);
  assert.equal(s1Recs[0].net_cents, 9_700);
  assert.equal(s1Recs[1].net_cents, 9_700);

  // 2. Liquida parcela 1 na conta C6 Bank PJ -> credita R$ 97,00
  await run(f.actors.Gerente, {
    type: "receivable.settleBatch",
    receivableIds: [s1Recs[0].id],
    accountId: c6.id,
    settledDate: s1Recs[0].expected_settlement_date,
    reference: "LOTE-C6-01",
  });

  const accounts = await listFinancialAccounts(f.db.pool);
  const c6Acc = accounts.find((a) => a.id === c6.id)!;
  assert.equal(c6Acc.current_balance_cents, 9_700);

  // 3. DRE mostra Taxas de Cartão (R$ 6,00) e Resultado após Taxas (R$ 94,00)
  const dre = await reports.dreReport(
    f.actors.Gerente,
    "2020-01-01",
    "2030-12-31",
  );
  assert.equal(dre.summary.cardFeesCents, 600);
  assert.equal(dre.summary.grossProfitCents, 10_000);
  assert.equal(dre.summary.resultAfterCardFeesCents, 9_400);

  // 4. Venda #2 em Crédito seguida de estorno -> recebível fica 'estornado'
  const o2 = await run(f.actors.Gerente, {
    type: "order.open",
    tableNumber: 2,
    guestName: "Mesa 2",
  });
  await run(f.actors.Gerente, {
    type: "order.send",
    orderId: o2.id,
    expectedVersion: 1,
    items: [{ productId: prod.id, quantityMilli: 1000, note: "" }],
  });
  const s2 = await run(f.actors.Gerente, {
    type: "sale.pay",
    shiftId: shift.id,
    expectedShiftVersion: 2,
    orderId: o2.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [
      {
        method: "cartao",
        amountCents: 20_000,
        reference: "NSU-2002",
        paymentMethodId: creditPm.id,
      },
    ],
  });
  await run(f.actors.Gerente, {
    type: "sale.reverse",
    shiftId: shift.id,
    expectedShiftVersion: 3,
    saleId: s2.id,
    reason: "Estorno de teste da maquininha",
    returnStock: false,
    externalRefundReference: "EST-NSU-2002",
  });

  const estornados = await listCardReceivables(f.db.pool, {
    status: "estornado",
  });
  assert.ok(estornados.receivables.some((r) => r.sale_id === s2.id));
});
