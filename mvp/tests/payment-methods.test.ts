import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Command } from "../shared/commands.js";
import {
  calculatePaymentFee,
  resolvePaymentRate,
} from "../shared/paymentMethods.js";
import { OperationService } from "../server/services/operationService.js";
import { listPaymentMethods } from "../server/services/paymentMethods.js";
import { listFinancialAccounts } from "../server/services/banking.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const ops = new OperationService(f.db);
const run = (actor: (typeof f.actors)["Gerente"], command: Command) =>
  ops.execute(actor, { commandId: randomUUID(), command });

test("calculatePaymentFee e resolvePaymentRate aplicam taxa por bandeira/parcela com precisão exata", () => {
  const rate = resolvePaymentRate(
    {
      default_fee_bps: 299,
      default_fixed_fee_cents: 0,
      default_settlement_days: 30,
      rates: [
        {
          id: "r1",
          payment_method_id: "pm1",
          brand: "elo",
          sefaz_tband: "06",
          min_installments: 2,
          max_installments: 6,
          fee_bps: 420,
          fixed_fee_cents: 0,
          settlement_days: 30,
          active: true,
        },
      ],
    },
    "elo",
    3,
  );
  assert.equal(rate.feeBps, 420);
  const calc = calculatePaymentFee(10_000, rate.feeBps, rate.fixedFeeCents);
  assert.equal(calc.feeCents, 420);
  assert.equal(calc.netCents, 9_580);
});

test("Fase 2: taxas por bandeira, múltiplos cartões na mesma venda e crédito automático de PIX D+0 na conta bancária", async () => {
  // 1. Cria conta bancária C6 Bank PJ
  const c6 = await run(f.actors.Gerente, {
    type: "account.create",
    name: "C6 Bank PJ",
    typeAccount: "conta_corrente",
    bankCode: "336",
    openingBalanceCents: 0,
    openingBalanceDate: "2026-12-01",
    isDefault: true,
  });

  // 2. Verifica formas padrão e vincula PIX à conta C6 Bank PJ
  let methods = await listPaymentMethods(f.db.pool);
  const pixPm = methods.find((m) => m.payment_type === "pix")!;
  const debitPm = methods.find((m) => m.payment_type === "debito")!;
  const creditPm = methods.find((m) => m.payment_type === "credito")!;
  assert.ok(pixPm && debitPm && creditPm);

  await run(f.actors.Gerente, {
    type: "paymentMethod.update",
    paymentMethodId: pixPm.id,
    expectedVersion: pixPm.version,
    name: "PIX C6",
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

  // 3. Configura taxa específica Elo 2x..6x = 4,20% no Crédito
  await run(f.actors.Gerente, {
    type: "paymentMethod.setRates",
    paymentMethodId: creditPm.id,
    expectedVersion: creditPm.version,
    rates: [
      {
        brand: "elo",
        minInstallments: 2,
        maxInstallments: 6,
        feeBps: 420,
        fixedFeeCents: 0,
        settlementDays: 30,
      },
    ],
  });

  // 4. Abre caixa, cria produto, abre comanda e realiza venda dividida em 2 cartões + PIX (R$ 150,00)
  const shift = await run(f.actors.Gerente, {
    type: "shift.open",
    openingCents: 10_000,
  });
  const prod = await run(f.actors.Gerente, {
    type: "product.create",
    name: "COMBO TESTE",
    priceCents: 15_000,
    costCents: 5_000,
    unit: "UN",
    stockControl: false,
    kind: "revenda",
    route: "balcao",
  });
  const order = await run(f.actors.Gerente, {
    type: "order.open",
    tableNumber: 1,
    guestName: "Cliente",
  });
  await run(f.actors.Gerente, {
    type: "order.send",
    orderId: order.id,
    expectedVersion: 1,
    items: [{ productId: prod.id, quantityMilli: 1000, note: "" }],
  });

  const sale = await run(f.actors.Gerente, {
    type: "sale.pay",
    shiftId: shift.id,
    expectedShiftVersion: 1,
    orderId: order.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [
      {
        method: "cartao",
        amountCents: 4_000,
        reference: "NSU-DEB-1",
        paymentMethodId: debitPm.id,
        brand: "visa",
      },
      {
        method: "cartao",
        amountCents: 6_000,
        reference: "NSU-CRED-2",
        paymentMethodId: creditPm.id,
        brand: "elo",
        installments: 2,
      },
      {
        method: "pix",
        amountCents: 5_000,
        reference: "PIX-E336-999",
        paymentMethodId: pixPm.id,
      },
    ],
  });

  // 5. Verifica enriquecimento MDR + SEFAZ tPag/tBand salvo na venda
  const saleRow = (
    await f.db.pool.query("SELECT payments FROM sales WHERE id=$1", [sale.id])
  ).rows[0];
  const saved = saleRow.payments as Array<Record<string, unknown>>;
  assert.equal(saved.length, 3);
  assert.equal(saved[0].sefazTpag, "04"); // Débito
  assert.equal(saved[0].sefazTband, "01"); // Visa
  assert.equal(saved[0].feeBps, 149);
  assert.equal(saved[0].feeCents, 60); // 1,49% de R$ 40,00 = R$ 0,60
  assert.equal(saved[1].sefazTpag, "03"); // Crédito
  assert.equal(saved[1].sefazTband, "06"); // Elo
  assert.equal(saved[1].feeBps, 420); // Regra específica Elo 2x..6x
  assert.equal(saved[1].feeCents, 252); // 4,20% de R$ 60,00 = R$ 2,52
  assert.equal(saved[2].sefazTpag, "17"); // PIX Dinâmico

  // 6. Verifica crédito automático de R$ 50,00 do PIX na conta C6 Bank PJ
  const accounts = await listFinancialAccounts(f.db.pool);
  const c6Acc = accounts.find((a) => a.id === c6.id)!;
  assert.equal(c6Acc.current_balance_cents, 5_000);
});
