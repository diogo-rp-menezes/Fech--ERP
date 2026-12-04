import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { businessDate } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const headers = { "x-fecho-request": "1" };

async function login(username: string) {
  const res = await f.app.inject({
    method: "POST",
    url: "/v1/auth/login",
    headers,
    payload: { username, credential: "test-password-123" },
  });
  assert.equal(res.statusCode, 200, res.body);
  return "fecho=" + res.cookies[0].value;
}

const [manager, cashier] = await Promise.all([login("user0"), login("user1")]);
const exec = (command: Command, cookie = manager) =>
  f.app.inject({
    method: "POST",
    url: "/v1/commands",
    headers: { ...headers, cookie },
    payload: { commandId: randomUUID(), command },
  });

test("estorno pós-fechamento preserva turno 1 fechado, compensa gaveta no turno 2 e exige gerente", async () => {
  const prod = await exec({
    type: "product.create",
    name: "Cerveja Compensação",
    kind: "revenda",
    unit: "UN",
    priceCents: 1500,
    costCents: 600,
    stockControl: true,
  });
  assert.equal(prod.statusCode, 200, prod.body);
  const productId = prod.json().id;

  await exec({
    type: "stock.adjust",
    productId,
    expectedVersion: 1,
    kind: "entrada",
    quantityMilli: 10000,
    reason: "Estoque inicial para ensaio",
  });

  // Turno 1: abre com R$ 50,00, vende R$ 15,00 em dinheiro e fecha com R$ 65,00
  const s1 = await exec({
    type: "shift.open",
    openingCents: 5000,
    openingReason: "Turno 1",
  });
  const shift1Id = s1.json().id;
  const order1 = (await exec({ type: "order.open", tableNumber: 1 })).json().id;
  await exec({
    type: "order.send",
    orderId: order1,
    expectedVersion: 1,
    items: [{ productId, quantityMilli: 1000, note: "" }],
  });
  const pay1 = await exec({
    type: "sale.pay",
    orderId: order1,
    expectedVersion: 2,
    shiftId: shift1Id,
    expectedShiftVersion: 1,
    discountCents: 0,
    service: false,
    payments: [{ method: "dinheiro", amountCents: 1500, reference: "" }],
  });
  const sale1Id = pay1.json().id;
  await exec({
    type: "shift.close",
    shiftId: shift1Id,
    expectedVersion: 2,
    countedCents: 6500,
    retainedCents: 6500,
    handover: "Gerente",
    reason: "Fechamento turno 1",
  });

  // Turno 2: abre com R$ 65,00 herdados
  const s2 = await exec({
    type: "shift.open",
    openingCents: 6500,
    previousShiftId: shift1Id,
    openingReason: "Turno 2",
  });
  const shift2Id = s2.json().id;

  // Caixa não pode executar sale.compensate (403)
  assert.equal(
    (
      await exec(
        {
          type: "sale.compensate",
          shiftId: shift2Id,
          expectedShiftVersion: 1,
          saleId: sale1Id,
          reason: "Caixa tentando compensar",
          returnStock: true,
        },
        cashier,
      )
    ).statusCode,
    403,
  );

  // Gerente compensa no turno 2 com retorno ao estoque
  const comp = await exec({
    type: "sale.compensate",
    shiftId: shift2Id,
    expectedShiftVersion: 1,
    saleId: sale1Id,
    reason: "Devolução pós-fechamento autorizada",
    returnStock: true,
  });
  assert.equal(comp.statusCode, 200, comp.body);
  assert.equal(comp.json().totalCashOutCents, 1500);

  // Turno 1 fechado permanece intocado
  const shift1Row = (
    await f.db.pool.query(
      "SELECT expected_cents, counted_cents, difference_cents FROM shifts WHERE id=$1",
      [shift1Id],
    )
  ).rows[0];
  assert.equal(shift1Row.expected_cents, 6500);
  assert.equal(shift1Row.counted_cents, 6500);
  assert.equal(shift1Row.difference_cents, 0);

  // Estoque retornou para 10 UN
  const prodRow = (
    await f.db.pool.query("SELECT quantity::text AS q FROM products WHERE id=$1", [
      productId,
    ])
  ).rows[0];
  assert.equal(Number(prodRow.q), 10);

  // Dupla compensação bloqueada com 409
  assert.equal(
    (
      await exec({
        type: "sale.compensate",
        shiftId: shift2Id,
        expectedShiftVersion: 2,
        saleId: sale1Id,
        reason: "Tentativa duplicada",
        returnStock: false,
      })
    ).statusCode,
    409,
  );

  // Imutabilidade de sale_adjustments
  await assert.rejects(() =>
    f.db.pool.query("DELETE FROM sale_adjustments WHERE sale_id=$1", [sale1Id]),
  );
  await assert.rejects(() =>
    f.db.pool.query("UPDATE sale_adjustments SET reason='x' WHERE sale_id=$1", [
      sale1Id,
    ]),
  );

  // Fecha turno 2 com R$ 50,00 (65 - 15) sem divergência
  const close2 = await exec({
    type: "shift.close",
    shiftId: shift2Id,
    expectedVersion: 2,
    countedCents: 5000,
    retainedCents: 5000,
    handover: "Gerente",
    reason: "Fechamento turno 2",
  });
  assert.equal(close2.statusCode, 200, close2.body);
  assert.equal(close2.json().differenceCents, 0);
});

test("estorno de venda com fiado já baixado parcialmente cancela saldo aberto e restitui parcela paga", async () => {
  const prod = await exec({
    type: "product.create",
    name: "Combo Fiado",
    kind: "revenda",
    unit: "UN",
    priceCents: 5000,
    costCents: 2000,
    stockControl: false,
  });
  const productId = prod.json().id;

  const cust = await exec({
    type: "customer.create",
    name: "Cliente Fiado Parcial",
    creditLimitCents: 10000,
  });
  const customerId = cust.json().id;

  const prev = (
    await f.db.pool.query(
      "SELECT id FROM shifts WHERE closed_at IS NOT NULL ORDER BY closed_at DESC, id DESC LIMIT 1",
    )
  ).rows[0];
  const openShift = await exec({
    type: "shift.open",
    openingCents: 5000,
    ...(prev ? { previousShiftId: prev.id } : {}),
    openingReason: "Turno fiado",
  });
  assert.equal(openShift.statusCode, 200, openShift.body);
  const shiftId = openShift.json().id;

  // Venda de R$ 50,00: R$ 10,00 dinheiro + R$ 40,00 fiado
  const orderId = (await exec({ type: "order.open", tableNumber: 2 })).json().id;
  await exec({
    type: "order.send",
    orderId,
    expectedVersion: 1,
    items: [{ productId, quantityMilli: 1000, note: "" }],
  });
  const payRes = await exec({
    type: "sale.pay",
    orderId,
    expectedVersion: 2,
    shiftId,
    expectedShiftVersion: 1,
    discountCents: 0,
    service: false,
    customerId,
    payments: [
      { method: "dinheiro", amountCents: 1000, reference: "" },
      { method: "fiado", amountCents: 4000, reference: "" },
    ],
  });
  assert.equal(payRes.statusCode, 200, payRes.body);
  const saleId = payRes.json().id;

  // Cliente paga R$ 15,00 do fiado (restam R$ 25,00 em aberto)
  const creditRes = await exec({
    type: "credit.receive",
    shiftId,
    expectedShiftVersion: 2,
    customerId,
    expectedVersion: 2,
    amountCents: 1500,
    method: "dinheiro",
    reference: "",
  });
  assert.equal(creditRes.statusCode, 200, creditRes.body);

  // Estorno normal bloqueado porque já houve recebimento de fiado
  assert.equal(
    (
      await exec({
        type: "sale.reverse",
        shiftId,
        expectedShiftVersion: 3,
        saleId,
        reason: "Tentativa sem compensação",
        returnStock: false,
      })
    ).statusCode,
    422,
  );

  // Estorno compensatório restituindo os R$ 15,00 em dinheiro (total saída = R$ 10 + R$ 15 = R$ 25)
  const comp = await exec({
    type: "sale.compensate",
    shiftId,
    expectedShiftVersion: 3,
    saleId,
    reason: "Cancelamento com restituição do fiado recebido",
    returnStock: false,
    creditRefundMethod: "dinheiro",
  });
  assert.equal(comp.statusCode, 200, comp.body);
  assert.equal(comp.json().totalCashOutCents, 2500);
  assert.equal(comp.json().creditCancelledCents, 2500);
  assert.equal(comp.json().creditRefundedCents, 1500);

  // Dívida do cliente zerou
  const debt = (
    await f.db.pool.query("SELECT debt_cents FROM customers WHERE id=$1", [
      customerId,
    ])
  ).rows[0].debt_cents;
  assert.equal(debt, 0);

  // Relatório diário lista o ajuste
  const today = businessDate(new Date());
  const reportRes = await f.app.inject({
    url: `/v1/reports/daily?date=${today}`,
    headers: { cookie: manager },
  });
  assert.equal(reportRes.statusCode, 200);
  const adjustments = reportRes.json().adjustments;
  assert.ok(
    adjustments.some(
      (a: { sale_id: string; kind: string }) =>
        a.sale_id === saleId && a.kind === "estorno_com_fiado_recebido",
    ),
  );
});
