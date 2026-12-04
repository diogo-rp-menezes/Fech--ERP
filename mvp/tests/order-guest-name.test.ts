import { before, after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture, reviewTestCommand } from "./helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { QueryService } from "../server/services/queryService.js";
import { commandSchema, type Command } from "../shared/commands.js";
import type { Role } from "../shared/domain.js";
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
const run = async (
  command: Command,
  role: Role = "Gerente",
  commandId = randomUUID(),
) =>
  new OperationService(f.db).execute(f.actors[role], {
    commandId,
    command: await reviewTestCommand(
      f.db,
      commandSchema.parse(command),
      commandId,
    ),
  });
test("nome opcional valida limite/controle e preserva envelope antigo sem campo novo", () => {
  assert.deepEqual(
    commandSchema.parse({ type: "order.open", tableNumber: 1 }),
    { type: "order.open", tableNumber: 1 },
  );
  assert.equal(
    commandSchema.parse({
      type: "order.open",
      tableNumber: 1,
      guestName: "  João do balcão  ",
    }).type,
    "order.open",
  );
  assert.equal(
    commandSchema.safeParse({
      type: "order.open",
      tableNumber: 1,
      guestName: "x".repeat(121),
    }).success,
    false,
  );
  assert.equal(
    commandSchema.safeParse({
      type: "order.open",
      tableNumber: 1,
      guestName: "João\u0000",
    }).success,
    false,
  );
});
test("garçom abre e renomeia comanda sem criar cliente; replay não duplica nome, versão ou auditoria", async () => {
  const identity = randomUUID(),
    command = {
      type: "order.open" as const,
      tableNumber: 7,
      guestName: "  João do balcão  ",
    };
  const order = await run(command, "Garçom", identity);
  await run(command, "Garçom", identity);
  const nameIdentity = randomUUID(),
    rename = {
      type: "order.name" as const,
      orderId: order.id,
      expectedVersion: 1,
      guestName: "João e família",
    };
  await run(rename, "Garçom", nameIdentity);
  await run(rename, "Garçom", nameIdentity);
  const state = await new QueryService(f.db).state(f.actors.Garçom);
  assert.equal(state.orders.length, 1);
  assert.equal(state.orders[0].guest_name, "João e família");
  assert.equal(state.orders[0].customer_id, null);
  assert.equal(state.orders[0].customer_name, null);
  assert.equal(state.orders[0].version, 2);
  assert.equal(
    (await f.db.pool.query("SELECT count(*)::int AS n FROM customers")).rows[0]
      .n,
    0,
  );
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT count(*)::int AS n FROM audit WHERE action='order.name'",
      )
    ).rows[0].n,
    1,
  );
});
test("nome usa versão/permissões e nunca troca vínculo cadastrado; limpar preserva cadastro", async () => {
  const customer = await run({
    type: "customer.create",
    name: "Maria cadastrada",
    creditLimitCents: 10000,
  });
  const order = await run({ type: "order.open", tableNumber: 1 });
  await run({
    type: "order.customer",
    orderId: order.id,
    expectedVersion: 1,
    customerId: customer.id,
  });
  const command = {
    type: "order.name" as const,
    orderId: order.id,
    expectedVersion: 2,
    guestName: "João",
  };
  const results = await Promise.allSettled([
    run(command, "Garçom"),
    run({ ...command, guestName: "Balcão" }, "Caixa"),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  for (const role of ["Cozinha", "Contador"] as const)
    await assert.rejects(
      run({ ...command, expectedVersion: 3 }, role),
      /permissão/,
    );
  await assert.rejects(
    run({ ...command, expectedVersion: 2 }),
    /mudaram|versão|atualiz/i,
  );
  await run({ ...command, expectedVersion: 3, guestName: "" }, "Garçom");
  const state = await new QueryService(f.db).state(f.actors.Garçom);
  assert.equal(state.orders[0].guest_name, "");
  assert.equal(state.orders[0].customer_id, customer.id);
  assert.equal(state.orders[0].customer_name, "Maria cadastrada");
  await run({
    type: "order.cancel",
    orderId: order.id,
    expectedVersion: 4,
    reason: "Encerramento de ensaio",
    returnStock: false,
  });
  await assert.rejects(run({ ...command, expectedVersion: 5 }), /encerrada/);
});
test("nome livre não habilita fiado e fica no snapshot da venda sem criar cliente", async () => {
  const product = await run({
    type: "product.create",
    name: "Água",
    priceCents: 600,
    costCents: 100,
    unit: "UN",
    stockControl: false,
  });
  const order = await run({
    type: "order.open",
    tableNumber: 1,
    guestName: "João do balcão",
  });
  await run({
    type: "order.send",
    orderId: order.id,
    expectedVersion: 1,
    items: [{ productId: product.id, quantityMilli: 1000, note: "" }],
  });
  await run({ type: "shift.open", openingCents: 0 });
  const pay = {
    type: "sale.pay" as const,
    orderId: order.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [{ method: "fiado" as const, amountCents: 600, reference: "" }],
  };
  await assert.rejects(run(pay), /Identifique o cliente/);
  assert.equal(
    (await f.db.pool.query("SELECT count(*)::int AS n FROM sales")).rows[0].n,
    0,
  );
  const sale = await run({
    ...pay,
    payments: [{ method: "dinheiro", amountCents: 600, reference: "" }],
  });
  const row = (
    await f.db.pool.query(
      "SELECT snapshot,customer_id FROM sales WHERE id=$1",
      [sale.id],
    )
  ).rows[0];
  assert.equal(row.snapshot.guestName, "João do balcão");
  assert.equal(row.customer_id, null);
  assert.equal(
    (await f.db.pool.query("SELECT count(*)::int AS n FROM customers")).rows[0]
      .n,
    0,
  );
});
