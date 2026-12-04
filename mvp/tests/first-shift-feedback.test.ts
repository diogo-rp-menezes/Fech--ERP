import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture, reviewTestCommand } from "./helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { commandSchema } from "../shared/commands.js";
let f: Awaited<ReturnType<typeof fixture>>;
before(async () => {
  f = await fixture(undefined, "training");
});
after(async () => {
  await f?.close();
});
beforeEach(async () => {
  await f.reset();
});
const run = async (command: unknown) => {
  const commandId = randomUUID();
  return new OperationService(f.db, "training").execute(f.actors.Gerente, {
    commandId,
    command: await reviewTestCommand(
      f.db,
      commandSchema.parse(command),
      commandId,
    ),
  });
};
test("pagar comanda A não encerra B na mesma mesa nem mistura tickets ou estoque", async () => {
  const p = await run({
    type: "product.create",
    name: "Água",
    priceCents: 1000,
    costCents: 200,
    unit: "UN",
    stockControl: true,
  });
  await run({
    type: "stock.adjust",
    productId: p.id,
    expectedVersion: 1,
    kind: "entrada",
    quantityMilli: 10000,
    reason: "Estoque de ensaio",
  });
  const a = await run({ type: "order.open", tableNumber: 1 }),
    b = await run({ type: "order.open", tableNumber: 1 });
  for (const [orderId, quantityMilli] of [
    [a.id, 1000],
    [b.id, 2000],
  ] as const)
    await run({
      type: "order.send",
      orderId,
      expectedVersion: 1,
      items: [{ productId: p.id, quantityMilli, note: "" }],
    });
  await run({ type: "shift.open", openingCents: 0 });
  await run({
    type: "sale.pay",
    orderId: a.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [{ method: "dinheiro", amountCents: 1000 }],
  });
  assert.deepEqual(
    (await f.db.pool.query("SELECT status FROM orders WHERE id=$1", [b.id]))
      .rows[0],
    { status: "aberta" },
  );
  assert.equal(
    (await f.db.pool.query("SELECT quantity FROM products")).rows[0].quantity,
    "7.000",
  );
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT count(*)::int n FROM tickets WHERE order_id=$1",
        [b.id],
      )
    ).rows[0].n,
    1,
  );
  const numbers = (
    await f.db.pool.query(
      "SELECT order_number FROM orders ORDER BY order_number",
    )
  ).rows;
  assert.equal(new Set(numbers.map((n) => n.order_number)).size, 2);
});
test("contado 500, retido 150 e recolhido 350 originam a próxima abertura sem reescrever fechamento", async () => {
  const s = await run({ type: "shift.open", openingCents: 50000 });
  await run({
    type: "shift.close",
    shiftId: s.id,
    expectedVersion: 1,
    countedCents: 50000,
    retainedCents: 15000,
    reason: "",
    handover: "Fundo para próximo turno",
  });
  const before = (
    await f.db.pool.query("SELECT * FROM shifts WHERE id=$1", [s.id])
  ).rows[0];
  assert.equal(before.retained_cents, 15000);
  assert.equal(before.remitted_cents, 35000);
  await assert.rejects(
    run({ type: "shift.open", openingCents: 15000 }),
    /passagem|anterior/i,
  );
  await assert.rejects(
    run({ type: "shift.open", openingCents: 14000, previousShiftId: s.id }),
    /justifique/i,
  );
  const next = await run({
    type: "shift.open",
    openingCents: 14000,
    previousShiftId: s.id,
    openingReason: "Contagem divergente na entrega",
  });
  const row = (
    await f.db.pool.query("SELECT * FROM shifts WHERE id=$1", [next.id])
  ).rows[0];
  assert.equal(row.expected_opening_cents, 15000);
  assert.equal(row.opening_difference_cents, -1000);
  assert.equal(row.previous_shift_id, s.id);
  assert.deepEqual(
    (await f.db.pool.query("SELECT * FROM shifts WHERE id=$1", [s.id])).rows[0],
    before,
  );
});
test("não retém mais dinheiro que o contado nem aceita passagem antiga", async () => {
  const s = await run({ type: "shift.open", openingCents: 15000 });
  await assert.rejects(
    run({
      type: "shift.close",
      shiftId: s.id,
      expectedVersion: 1,
      countedCents: 15000,
      retainedCents: 16000,
      reason: "",
      handover: "",
    }),
    /fundo|retido/i,
  );
  await run({
    type: "shift.close",
    shiftId: s.id,
    expectedVersion: 1,
    countedCents: 15000,
    retainedCents: 15000,
    reason: "",
    handover: "",
  });
  const next = await run({
    type: "shift.open",
    openingCents: 15000,
    previousShiftId: s.id,
  });
  await run({
    type: "shift.close",
    shiftId: next.id,
    expectedVersion: 1,
    countedCents: 15000,
    retainedCents: 15000,
    reason: "",
    handover: "",
  });
  await assert.rejects(
    run({ type: "shift.open", openingCents: 15000, previousShiftId: s.id }),
    /passagem|anterior/i,
  );
});
test("carga explícita de ensaio inclui ficha e não repõe estoque ao repetir com outra confirmação", async () => {
  const existing = await run({
    type: "product.create",
    name: "Produto já cadastrado",
    priceCents: 500,
    costCents: 100,
    unit: "UN",
    stockControl: false,
  });
  await run({ type: "catalog.seedDemo", confirm: true });
  const water = (
    await f.db.pool.query(
      "SELECT * FROM products WHERE external_id='fecho-demo-v1:agua'",
    )
  ).rows[0];
  assert.equal(water.quantity, "24.000");
  const prepared = (
    await f.db.pool.query(
      "SELECT * FROM products WHERE external_id='fecho-demo-v1:porcao'",
    )
  ).rows[0];
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT count(*)::int n FROM recipe_components WHERE product_id=$1",
        [prepared.id],
      )
    ).rows[0].n,
    1,
  );
  const o = await run({ type: "order.open", tableNumber: 1 });
  await run({
    type: "order.send",
    orderId: o.id,
    expectedVersion: 1,
    items: [
      { productId: water.id, quantityMilli: 1000, note: "" },
      { productId: prepared.id, quantityMilli: 1000, note: "" },
    ],
  });
  await run({ type: "catalog.seedDemo", confirm: true });
  assert.equal(
    (
      await f.db.pool.query("SELECT quantity FROM products WHERE id=$1", [
        water.id,
      ])
    ).rows[0].quantity,
    "23.000",
  );
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT quantity FROM products WHERE external_id='fecho-demo-v1:ingrediente'",
      )
    ).rows[0].quantity,
    "4.750",
  );
  assert.equal(
    (
      await f.db.pool.query("SELECT name FROM products WHERE id=$1", [
        existing.id,
      ])
    ).rows[0].name,
    "Produto já cadastrado",
  );
});
test("cliente edita contato e limite com versão, inativa sem apagar histórico e não recebe fiado novo", async () => {
  const c = await run({
    type: "customer.create",
    name: "Ana",
    creditLimitCents: 10000,
    phone: "11999999999",
    email: "ana@example.com",
  });
  await run({
    type: "customer.update",
    customerId: c.id,
    expectedVersion: 1,
    name: "Ana Silva",
    creditLimitCents: 15000,
    phone: "11888888888",
    email: "ana@example.com",
    active: false,
  });
  await assert.rejects(
    run({
      type: "customer.update",
      customerId: c.id,
      expectedVersion: 1,
      name: "Valor antigo",
      creditLimitCents: 1,
      active: true,
    }),
    /mudou/i,
  );
  const row = (
    await f.db.pool.query("SELECT * FROM customers WHERE id=$1", [c.id])
  ).rows[0];
  assert.equal(row.name, "Ana Silva");
  assert.equal(row.active, false);
  assert.equal(row.phone, "11888888888");
  const p = await run({
    type: "product.create",
    name: "Água",
    priceCents: 1000,
    costCents: 200,
    unit: "UN",
    stockControl: false,
  });
  const o = await run({ type: "order.open", tableNumber: 1 });
  await run({
    type: "order.send",
    orderId: o.id,
    expectedVersion: 1,
    items: [{ productId: p.id, quantityMilli: 1000, note: "" }],
  });
  await run({ type: "shift.open", openingCents: 0 });
  await assert.rejects(
    run({
      type: "sale.pay",
      orderId: o.id,
      expectedVersion: 2,
      discountCents: 0,
      service: false,
      customerId: c.id,
      payments: [{ method: "fiado", amountCents: 1000 }],
    }),
    /inativo/i,
  );
  assert.equal(
    (await f.db.pool.query("SELECT count(*)::int n FROM customers")).rows[0].n,
    1,
  );
});
test("dívida e comanda vinculada impedem inativação; limite não cai abaixo da dívida", async () => {
  const c = await run({
    type: "customer.create",
    name: "Bruno",
    creditLimitCents: 10000,
  });
  const o = await run({ type: "order.open", tableNumber: 1 });
  await run({
    type: "order.customer",
    orderId: o.id,
    expectedVersion: 1,
    customerId: c.id,
  });
  await assert.rejects(
    run({
      type: "customer.update",
      customerId: c.id,
      expectedVersion: 1,
      name: "Bruno",
      creditLimitCents: 10000,
      active: false,
    }),
    /comanda/i,
  );
  const p = await run({
    type: "product.create",
    name: "Água",
    priceCents: 1000,
    costCents: 200,
    unit: "UN",
    stockControl: false,
  });
  await run({
    type: "order.send",
    orderId: o.id,
    expectedVersion: 2,
    items: [{ productId: p.id, quantityMilli: 1000, note: "" }],
  });
  await run({ type: "shift.open", openingCents: 0 });
  await run({
    type: "sale.pay",
    orderId: o.id,
    expectedVersion: 3,
    discountCents: 0,
    service: false,
    customerId: c.id,
    payments: [{ method: "fiado", amountCents: 1000 }],
  });
  await assert.rejects(
    run({
      type: "customer.update",
      customerId: c.id,
      expectedVersion: 2,
      name: "Bruno",
      creditLimitCents: 900,
      active: true,
    }),
    /dívida/i,
  );
  await assert.rejects(
    run({
      type: "customer.update",
      customerId: c.id,
      expectedVersion: 2,
      name: "Bruno",
      creditLimitCents: 10000,
      active: false,
    }),
    /dívida/i,
  );
  await run({
    type: "credit.receive",
    customerId: c.id,
    expectedVersion: 2,
    amountCents: 1000,
    method: "dinheiro",
    reference: "",
  });
  await run({
    type: "customer.update",
    customerId: c.id,
    expectedVersion: 3,
    name: "Bruno",
    creditLimitCents: 10000,
    active: false,
  });
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT count(*)::int n FROM sales WHERE customer_id=$1",
        [c.id],
      )
    ).rows[0].n,
    1,
  );
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT count(*)::int n FROM credit_receipts WHERE customer_id=$1",
        [c.id],
      )
    ).rows[0].n,
    1,
  );
});
test("insumo não é vendido; serviço não gera cozinha nem estoque; balcão e cozinha recebem lotes separados", async () => {
  const create = (
    name: string,
    kind: string,
    route: string,
    stockControl = false,
  ) =>
    run({
      type: "product.create",
      name,
      kind,
      route,
      stockControl,
      priceCents: 1000,
      costCents: 200,
      unit: "UN",
      minimumMilli: 2000,
    });
  const ingredient = await create("Ingrediente", "insumo", "nenhum", true),
    service = await create("Serviço", "servico", "nenhum"),
    water = await create("Bebida", "revenda", "balcao"),
    dish = await create("Prato", "preparado", "cozinha");
  await run({
    type: "stock.adjust",
    productId: ingredient.id,
    expectedVersion: 1,
    kind: "entrada",
    quantityMilli: 5000,
    reason: "Carga de teste",
  });
  await run({
    type: "recipe.set",
    productId: dish.id,
    expectedVersion: 1,
    components: [{ productId: ingredient.id, quantityMilli: 1000 }],
  });
  const o = await run({ type: "order.open", tableNumber: 1 });
  await assert.rejects(
    run({
      type: "order.send",
      orderId: o.id,
      expectedVersion: 1,
      items: [{ productId: ingredient.id, quantityMilli: 1000, note: "" }],
    }),
    /insumo/i,
  );
  await run({
    type: "order.send",
    orderId: o.id,
    expectedVersion: 1,
    items: [
      { productId: service.id, quantityMilli: 1000, note: "" },
      { productId: water.id, quantityMilli: 1000, note: "" },
      { productId: dish.id, quantityMilli: 1000, note: "" },
    ],
  });
  const tickets = (
    await f.db.pool.query("SELECT station,items FROM tickets ORDER BY station")
  ).rows;
  assert.deepEqual(
    tickets.map((t) => t.station),
    ["balcao", "cozinha"],
  );
  assert.equal(tickets[0].items.length, 1);
  assert.equal(tickets[1].items.length, 1);
  assert.equal(
    (
      await f.db.pool.query("SELECT quantity FROM products WHERE id=$1", [
        ingredient.id,
      ])
    ).rows[0].quantity,
    "4.000",
  );
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT count(*)::int n FROM stock_movements WHERE product_id=$1",
        [service.id],
      )
    ).rows[0].n,
    0,
  );
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT minimum_quantity FROM products WHERE id=$1",
        [ingredient.id],
      )
    ).rows[0].minimum_quantity,
    "2.000",
  );
});
test("produto com ficha não vira serviço mantendo consumo oculto de ingredientes", async () => {
  const ingredient = await run({
    type: "product.create",
    name: "Ingrediente",
    priceCents: 1000,
    costCents: 200,
    unit: "KG",
    stockControl: true,
    kind: "insumo",
  });
  const prepared = await run({
    type: "product.create",
    name: "Preparado",
    priceCents: 1000,
    costCents: 200,
    unit: "UN",
    stockControl: false,
    kind: "preparado",
  });
  await run({
    type: "recipe.set",
    productId: prepared.id,
    expectedVersion: 1,
    components: [{ productId: ingredient.id, quantityMilli: 1000 }],
  });
  await assert.rejects(
    run({
      type: "product.update",
      productId: prepared.id,
      expectedVersion: 2,
      name: "Serviço",
      priceCents: 1000,
      costCents: 0,
      unit: "UN",
      stockControl: false,
      kind: "servico",
      route: "nenhum",
      active: true,
    }),
    /ficha/i,
  );
  await assert.rejects(
    run({
      type: "product.update",
      productId: ingredient.id,
      expectedVersion: 1,
      name: "Serviço",
      priceCents: 1000,
      costCents: 0,
      unit: "UN",
      stockControl: false,
      kind: "servico",
      route: "nenhum",
      active: true,
    }),
    /ingrediente|ficha/i,
  );
});
