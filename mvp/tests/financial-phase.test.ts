import { before, after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture } from "./helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { commandSchema } from "../shared/commands.js";
import { digest } from "../server/services/authService.js";
import { QueryService, receiptsCSV } from "../server/services/queryService.js";
import { businessDate } from "../shared/domain.js";
let f: Awaited<ReturnType<typeof fixture>>;
before(async () => {
  f = await fixture();
});
after(async () => {
  await f?.close();
});
beforeEach(async () => {
  await f.reset();
});
const exec = (command: unknown, id = randomUUID()) =>
  new OperationService(f.db).execute(f.actors.Gerente, {
    commandId: id,
    command: commandSchema.parse(command),
  });
async function context() {
  const row = (
    await f.db.pool.query(
      "SELECT id,version FROM shifts WHERE closed_at IS NULL",
    )
  ).rows[0];
  return { shiftId: row.id, expectedShiftVersion: row.version };
}
async function order() {
  const p = await exec({
    type: "product.create",
    name: "Produto financeiro",
    unit: "UN",
    priceCents: 1000,
    costCents: 200,
    stockControl: false,
  });
  const o = await exec({ type: "order.open", tableNumber: 1 });
  await exec({
    type: "order.send",
    orderId: o.id,
    expectedVersion: 1,
    items: [{ productId: p.id, quantityMilli: 1000, note: "" }],
  });
  return o;
}
test("mutações monetárias sem turno conferido não gravam nada", async () => {
  await exec({ type: "shift.open", openingCents: 10000 });
  const o = await order();
  await assert.rejects(
    exec({
      type: "cash.move",
      kind: "sangria",
      amountCents: 100,
      reason: "Movimento de teste",
    }),
    /turno.*conferido/i,
  );
  await assert.rejects(
    exec({
      type: "sale.pay",
      orderId: o.id,
      expectedVersion: 2,
      discountCents: 0,
      service: false,
      payments: [{ method: "dinheiro", amountCents: 1000, reference: "" }],
    }),
    /turno.*conferido/i,
  );
  assert.equal(
    (await f.db.pool.query("SELECT count(*)::int n FROM sales")).rows[0].n,
    0,
  );
  assert.equal(
    (await f.db.pool.query("SELECT count(*)::int n FROM cash_movements"))
      .rows[0].n,
    0,
  );
  const customer = await exec({
    type: "customer.create",
    name: "Cliente financeiro",
    creditLimitCents: 10000,
  });
  const sale = await exec({
    type: "sale.pay",
    ...(await context()),
    orderId: o.id,
    expectedVersion: 2,
    customerId: customer.id,
    discountCents: 0,
    service: false,
    payments: [{ method: "fiado", amountCents: 1000, reference: "" }],
  });
  await assert.rejects(
    exec({
      type: "credit.receive",
      customerId: customer.id,
      expectedVersion: 2,
      amountCents: 100,
      method: "dinheiro",
      reference: "",
    }),
    /turno.*conferido/i,
  );
  await assert.rejects(
    exec({
      type: "sale.reverse",
      saleId: sale.id,
      reason: "Revisão de ensaio",
      returnStock: false,
    }),
    /turno.*conferido/i,
  );
  assert.equal(
    (await f.db.pool.query("SELECT count(*)::int n FROM credit_receipts"))
      .rows[0].n,
    0,
  );
  assert.equal(
    (await f.db.pool.query("SELECT reversed_at FROM sales")).rows[0]
      .reversed_at,
    null,
  );
});
test("concorrência monetária consome uma única versão; recebimento e estorno recusam contexto antigo", async () => {
  await exec({ type: "shift.open", openingCents: 10000 });
  const reviewed = await context();
  const results = await Promise.allSettled([
    exec({
      type: "cash.move",
      ...reviewed,
      kind: "sangria",
      amountCents: 100,
      reason: "Primeiro terminal",
    }),
    exec({
      type: "cash.move",
      ...reviewed,
      kind: "sangria",
      amountCents: 100,
      reason: "Segundo terminal",
    }),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    (await f.db.pool.query("SELECT count(*)::int n FROM cash_movements"))
      .rows[0].n,
    1,
  );
  const customer = await exec({
      type: "customer.create",
      name: "Cliente teste",
      creditLimitCents: 10000,
    }),
    o = await order();
  const sale = await exec({
    type: "sale.pay",
    ...(await context()),
    orderId: o.id,
    expectedVersion: 2,
    customerId: customer.id,
    discountCents: 0,
    service: false,
    payments: [{ method: "fiado", amountCents: 1000, reference: "" }],
  });
  const stale = await context();
  await exec({
    type: "cash.move",
    ...stale,
    kind: "suprimento",
    amountCents: 200,
    reason: "Mudança de versão",
  });
  await assert.rejects(
    exec({
      type: "credit.receive",
      ...stale,
      customerId: customer.id,
      expectedVersion: 2,
      amountCents: 100,
      method: "dinheiro",
      reference: "",
    }),
    /mudou/,
  );
  await assert.rejects(
    exec({
      type: "sale.reverse",
      ...stale,
      saleId: sale.id,
      reason: "Revisão de ensaio",
      returnStock: false,
    }),
    /mudou/,
  );
  assert.equal(
    (await f.db.pool.query("SELECT debt_cents FROM customers")).rows[0]
      .debt_cents,
    1000,
  );
  assert.equal(
    (await f.db.pool.query("SELECT reversed_at FROM sales")).rows[0]
      .reversed_at,
    null,
  );
});

test("dia separa venda mista100, fiado novo50 e recebimento15 de dívidas anteriores sem multiplicar alocações", async () => {
  const queries = new QueryService(f.db),
    customer = await exec({
      type: "customer.create",
      name: "Cliente de conferência",
      creditLimitCents: 100000,
    });
  const first = await exec({ type: "shift.open", openingCents: 0 });
  await f.db.pool.query(
    "UPDATE shifts SET business_date='2020-01-01' WHERE id=$1",
    [first.id],
  );
  for (const qty of [1000, 2000]) {
    const o = await order();
    if (qty === 2000)
      await exec({
        type: "order.send",
        orderId: o.id,
        expectedVersion: 2,
        items: [
          {
            productId: (
              await f.db.pool.query("SELECT id FROM products LIMIT 1")
            ).rows[0].id,
            quantityMilli: 1000,
            note: "",
          },
        ],
      });
    await exec({
      type: "sale.pay",
      ...(await context()),
      orderId: o.id,
      expectedVersion: qty === 2000 ? 3 : 2,
      customerId: customer.id,
      discountCents: 0,
      service: false,
      payments: [{ method: "fiado", amountCents: qty, reference: "" }],
    });
  }
  await exec({
    type: "shift.close",
    shiftId: first.id,
    expectedVersion: (await context()).expectedShiftVersion,
    countedCents: 0,
    retainedCents: 0,
    reason: "",
    handover: "",
  });
  await exec({
    type: "shift.open",
    openingCents: 0,
    previousShiftId: first.id,
  });
  const o = await order();
  const product = (await f.db.pool.query("SELECT id FROM products LIMIT 1"))
    .rows[0];
  await exec({
    type: "order.send",
    orderId: o.id,
    expectedVersion: 2,
    items: [{ productId: product.id, quantityMilli: 9000, note: "" }],
  });
  await exec({
    type: "sale.pay",
    ...(await context()),
    orderId: o.id,
    expectedVersion: 3,
    customerId: customer.id,
    discountCents: 0,
    service: false,
    payments: [
      { method: "dinheiro", amountCents: 3000, reference: "" },
      { method: "cartao", amountCents: 2000, reference: "NSU-CARD" },
      { method: "pix", amountCents: 1000, reference: "E2E-PIX" },
      { method: "fiado", amountCents: 5000, reference: "" },
    ],
  });
  const version = (
    await f.db.pool.query("SELECT version FROM customers WHERE id=$1", [
      customer.id,
    ])
  ).rows[0].version;
  await exec({
    type: "credit.receive",
    ...(await context()),
    customerId: customer.id,
    expectedVersion: version,
    amountCents: 1500,
    method: "dinheiro",
    reference: "",
  });
  const report = await queries.report(
    f.actors.Gerente,
    businessDate(new Date()),
  );
  assert.equal(report.summary.salesCount, 1);
  assert.equal(report.summary.totalCents, 10000);
  assert.equal(report.summary.newCreditCents, 5000);
  assert.equal(report.summary.receivedCents, 6500);
  assert.equal(report.summary.receivedByMethod.dinheiro, 3500);
  assert.equal(report.receipts.length, 1);
  assert.equal(report.receipts[0].allocations.length, 2);
  assert.equal(report.receipts[0].customer_name, "Cliente de conferência");
  assert.equal(receiptsCSV(report).split("\r\n").length, 2);
  assert.equal(
    (await f.db.pool.query("SELECT debt_cents FROM customers")).rows[0]
      .debt_cents,
    6500,
  );
  for (const role of ["Garçom", "Cozinha"] as const) {
    await assert.rejects(
      queries.report(f.actors[role], report.date),
      /Sem acesso/,
    );
    const login = await f.app.inject({
      method: "POST",
      url: "/v1/auth/login",
      headers: { "x-fecho-request": "1" },
      payload: {
        username: role === "Garçom" ? "user2" : "user3",
        credential: "test-password-123",
      },
    });
    const cookie = login.cookies[0].name + "=" + login.cookies[0].value;
    const res = await f.app.inject({
      method: "GET",
      url: `/v1/reports/daily?date=${report.date}&format=receipts-csv`,
      headers: { cookie },
    });
    assert.equal(res.statusCode, 403);
  }
  const reversed = await order();
  const r = await exec({
    type: "sale.pay",
    ...(await context()),
    orderId: reversed.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [{ method: "dinheiro", amountCents: 1000, reference: "" }],
  });
  await exec({
    type: "sale.reverse",
    ...(await context()),
    saleId: r.id,
    reason: "Venda duplicada no ensaio",
    returnStock: false,
  });
  const after = await queries.report(f.actors.Gerente, report.date);
  assert.equal(after.sales.length, 2);
  assert.equal(after.summary.totalCents, 10000);
  assert.equal(after.summary.receivedCents, 6500);
});
test("conferência histórica separa turnos e reconstrói a gaveta a partir dos movimentos", async () => {
  const queries = new QueryService(f.db);
  const date = "2026-10-30";
  const report = () => queries.report(f.actors.Contador, date);
  const first = await exec({ type: "shift.open", openingCents: 10000 });
  await f.db.pool.query("UPDATE shifts SET business_date=$2 WHERE id=$1", [
    first.id,
    date,
  ]);
  await exec({
    type: "cash.move",
    ...(await context()),
    kind: "suprimento",
    amountCents: 1500,
    reason: "Reforço do fundo",
  });
  await exec({
    type: "cash.move",
    ...(await context()),
    kind: "sangria",
    amountCents: 200,
    reason: "Retirada conferida",
  });
  const original = await order();
  const reversed = await exec({
    type: "sale.pay",
    ...(await context()),
    orderId: original.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [{ method: "dinheiro", amountCents: 2000, reference: "" }],
  });
  await exec({
    type: "sale.reverse",
    ...(await context()),
    saleId: reversed.id,
    reason: "Restituição em dinheiro",
    returnStock: false,
  });
  const customer = await exec({
    type: "customer.create",
    name: "Cliente com pagamento misto",
    creditLimitCents: 5000,
  });
  const mixed = await order();
  await exec({
    type: "sale.pay",
    ...(await context()),
    orderId: mixed.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    customerId: customer.id,
    payments: [
      { method: "dinheiro", amountCents: 700, reference: "" },
      { method: "fiado", amountCents: 300, reference: "" },
    ],
  });
  await exec({
    type: "credit.receive",
    ...(await context()),
    customerId: customer.id,
    expectedVersion: 2,
    amountCents: 200,
    method: "dinheiro",
    reference: "",
  });
  assert.deepEqual((await report()).closedShifts, []);
  await exec({
    type: "shift.close",
    shiftId: first.id,
    expectedVersion: (await context()).expectedShiftVersion,
    countedCents: 12100,
    retainedCents: 10000,
    reason: "Diferença registrada pelo operador",
    handover: "Fundo para o próximo turno",
  });
  const second = await exec({
    type: "shift.open",
    openingCents: 10000,
    previousShiftId: first.id,
  });
  await f.db.pool.query("UPDATE shifts SET business_date=$2 WHERE id=$1", [
    second.id,
    date,
  ]);
  assert.deepEqual(
    (await report()).closedShifts.map((shift) => shift.id),
    [first.id],
  );
  await exec({
    type: "cash.move",
    ...(await context()),
    kind: "suprimento",
    amountCents: 120,
    reason: "Suprimento do segundo turno",
  });
  await exec({
    type: "shift.close",
    shiftId: second.id,
    expectedVersion: (await context()).expectedShiftVersion,
    countedCents: 10120,
    retainedCents: 10000,
    reason: "",
    handover: "",
  });
  const { closedShifts } = await report();
  assert.deepEqual(
    closedShifts.map((shift) => shift.id),
    [first.id, second.id],
  );
  assert.deepEqual(
    closedShifts.map((shift) => ({
      opening: shift.opening_cents,
      sales: shift.sales_cash_cents,
      refunds: shift.reversal_cash_cents,
      debts: shift.credit_receipts_cash_cents,
      supply: shift.supply_cents,
      withdrawal: shift.withdrawal_cents,
      computed: shift.computed_expected_cents,
      expected: shift.expected_cents,
      counted: shift.counted_cents,
      difference: shift.difference_cents,
      retained: shift.retained_cents,
      remitted: shift.remitted_cents,
    })),
    [
      {
        opening: 10000,
        sales: 1700,
        refunds: -1000,
        debts: 200,
        supply: 1500,
        withdrawal: -200,
        computed: 12200,
        expected: 12200,
        counted: 12100,
        difference: -100,
        retained: 10000,
        remitted: 2100,
      },
      {
        opening: 10000,
        sales: 0,
        refunds: 0,
        debts: 0,
        supply: 120,
        withdrawal: 0,
        computed: 10120,
        expected: 10120,
        counted: 10120,
        difference: 0,
        retained: 10000,
        remitted: 120,
      },
    ],
  );
  assert.equal(closedShifts[0].reason, "Diferença registrada pelo operador");
  assert.deepEqual((await report()).closedShifts, closedShifts);
  assert.deepEqual(
    (await queries.report(f.actors.Caixa, "2026-10-31")).closedShifts,
    [],
  );
  await assert.rejects(queries.report(f.actors.Garçom, date), /Sem acesso/);
});

test("turno substituído e versão movimentada recusam confirmação antiga; repetição confirmada sobrevive ao fechamento", async () => {
  const s = await exec({ type: "shift.open", openingCents: 10000 }),
    old = await context();
  const o = await order();
  await exec({
    type: "cash.move",
    ...old,
    kind: "suprimento",
    amountCents: 500,
    reason: "Reforço no caixa",
  });
  await assert.rejects(
    exec({
      type: "sale.pay",
      ...old,
      orderId: o.id,
      expectedVersion: 2,
      discountCents: 0,
      service: false,
      payments: [{ method: "dinheiro", amountCents: 1000, reference: "" }],
    }),
    /mudou|movimentado/i,
  );
  const pay = {
      type: "sale.pay",
      ...(await context()),
      orderId: o.id,
      expectedVersion: 2,
      discountCents: 0,
      service: false,
      payments: [{ method: "dinheiro", amountCents: 1000, reference: "" }],
    },
    id = randomUUID();
  const sale = await exec(pay, id);
  const version = (await context()).expectedShiftVersion;
  await exec({
    type: "shift.close",
    shiftId: s.id,
    expectedVersion: version,
    countedCents: 11500,
    retainedCents: 10000,
    reason: "",
    handover: "",
  });
  await exec({
    type: "shift.open",
    openingCents: 10000,
    previousShiftId: s.id,
  });
  assert.deepEqual(await exec(pay, id), sale);
  await assert.rejects(
    exec({
      type: "cash.move",
      ...old,
      kind: "sangria",
      amountCents: 100,
      reason: "Pedido do turno anterior",
    }),
    /turno.*encerrado|substituído/i,
  );
  assert.equal(
    (await f.db.pool.query("SELECT count(*)::int n FROM sales")).rows[0].n,
    1,
  );
});
test("API recusa comando novo sem contexto, mas replay legado só lê o resultado confirmado", async () => {
  const s = await exec({ type: "shift.open", openingCents: 10000 });
  const login = await f.app.inject({
    method: "POST",
    url: "/v1/auth/login",
    headers: { "x-fecho-request": "1" },
    payload: { username: "user0", credential: "test-password-123" },
  });
  assert.equal(login.statusCode, 200);
  const cookie = login.cookies[0].name + "=" + login.cookies[0].value;
  const command = commandSchema.parse({
      type: "cash.move",
      kind: "sangria",
      amountCents: 100,
      reason: "Pedido legado",
    }),
    id = randomUUID();
  const send = () =>
    f.app.inject({
      method: "POST",
      url: "/v1/commands",
      headers: { cookie, "x-fecho-request": "1" },
      payload: { commandId: id, command },
    });
  assert.equal((await send()).statusCode, 422);
  await f.db.pool.query(
    "INSERT INTO commands(id,actor_id,fingerprint,result) VALUES($1,$2,$3,$4)",
    [
      id,
      f.actors.Gerente.id,
      digest(JSON.stringify(command)),
      JSON.stringify({ id: s.id, legacy: true }),
    ],
  );
  const response = await send();
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().legacy, true);
  assert.equal(
    (await f.db.pool.query("SELECT count(*)::int n FROM cash_movements"))
      .rows[0].n,
    0,
  );
});
