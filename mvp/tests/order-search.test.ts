import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { searchOrders } from "../shared/order-search.js";
import { orderDisplayName } from "../shared/order-search.js";
import type { Order, State } from "../shared/views.js";
import type { Command } from "../shared/commands.js";
import { fixture } from "./helpers.js";
import { OperationService } from "../server/services/operationService.js";
const order = (number: number, table: number, name: string | null): Order => ({
  id: String(number),
  order_number: number,
  table_number: table,
  customer_id: name ? "customer" : null,
  customer_name: name,
  guest_name: "",
  items: [],
  version: 1,
});
const orders = [
  order(1, 7, "João Silva"),
  order(2, 7, "João Silva"),
  order(7, 2, "Diogo"),
  order(8, 3, null),
  order(9, 4, "João Silveira"),
];
test("nome livre e nome cadastrado encontram a mesma comanda sem misturar identidades", () => {
  const named = {
    ...order(1, 7, "Maria cadastrada"),
    guest_name: "João do balcão",
  };
  assert.equal(orderDisplayName(named), "João do balcão");
  assert.equal(searchOrders([named], "joao balcao")[0].id, named.id);
  assert.equal(searchOrders([named], "maria")[0].id, named.id);
  assert.equal(
    orderDisplayName({ ...named, guest_name: "" }),
    "Maria cadastrada",
  );
});
test("busca por nome ignora acentos/caixa e preserva comandas distintas do mesmo cliente", () => {
  assert.deepEqual(
    searchOrders(orders, "JOAO SILVA").map((o) => o.id),
    ["1", "2"],
  );
  assert.deepEqual(
    searchOrders(orders, "silva joao").map((o) => o.id),
    ["1", "2"],
  );
  assert.equal(searchOrders(orders, "diog")[0].id, "7");
  assert.equal(searchOrders(orders, "inexistente").length, 0);
});
test("número exato prioriza comanda; # e mesa resolvem ambiguidade sem buscar substrings", () => {
  assert.deepEqual(
    searchOrders(orders, "7").map((o) => o.id),
    ["7", "1", "2"],
  );
  assert.deepEqual(
    searchOrders(orders, "#0007").map((o) => o.id),
    ["7"],
  );
  assert.deepEqual(
    searchOrders(orders, "MESA 007").map((o) => o.id),
    ["1", "2"],
  );
  assert.deepEqual(searchOrders(orders, "99999999999999999999999999"), []);
});
test("lista vazia e consulta em branco não mutam a coleção original", () => {
  assert.deepEqual(searchOrders([], "joao"), []);
  assert.deepEqual(
    searchOrders(orders, "  ").map((o) => o.id),
    ["7", "8", "9", "1", "2"],
  );
  assert.deepEqual(
    orders.map((o) => o.id),
    ["1", "2", "7", "8", "9"],
  );
});
test("API fornece somente o nome vinculado à comanda para garçom, sem expor cadastro financeiro", async () => {
  const f = await fixture(),
    service = new OperationService(f.db);
  const run = (command: Command) =>
    service.execute(f.actors.Gerente, { commandId: randomUUID(), command });
  try {
    const customer = await run({
      type: "customer.create",
      name: "João Silva",
      phone: "11998765432",
      email: "privado@example.test",
      notes: "Anotação privada do cadastro",
      creditLimitCents: 31337,
    });
    const open = await run({ type: "order.open", tableNumber: 7 });
    await run({
      type: "order.customer",
      orderId: open.id,
      expectedVersion: 1,
      customerId: customer.id,
    });
    const login = await f.app.inject({
      method: "POST",
      url: "/v1/auth/login",
      headers: { "x-fecho-request": "1" },
      payload: { username: "user2", credential: "test-password-123" },
    });
    assert.equal(login.statusCode, 200);
    const cookie = login.cookies[0].name + "=" + login.cookies[0].value;
    const response = await f.app.inject({
      method: "GET",
      url: "/v1/state",
      headers: { cookie },
    });
    assert.equal(response.statusCode, 200);
    const state = response.json<State>();
    assert.equal(state.orders[0].customer_name, "João Silva");
    assert.deepEqual(state.customers, []);
    for (const secret of [
      "11998765432",
      "privado@example.test",
      "Anotação privada do cadastro",
      "31337",
    ])
      assert.ok(!response.body.includes(secret));
    await run({
      type: "order.cancel",
      orderId: open.id,
      expectedVersion: 2,
      reason: "Encerramento de ensaio",
      returnStock: false,
    });
    const after = await f.app.inject({
      method: "GET",
      url: "/v1/state",
      headers: { cookie },
    });
    assert.deepEqual(after.json<State>().orders, []);
  } finally {
    await f.close();
  }
});
