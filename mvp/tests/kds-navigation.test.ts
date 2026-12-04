import { test } from "node:test";
import assert from "node:assert/strict";
import { canAdvanceTicket, navigateTickets } from "../shared/kds-navigation.js";
import type { Ticket } from "../shared/views.js";
const ticket = (id: string, status: Ticket["status"]): Ticket => ({
  id,
  status,
  order_id: id,
  order_number: 1,
  station: "cozinha",
  table_number: 1,
  items: [],
  version: 1,
  created_at: "2026-10-30T10:00:00Z",
});
const tickets = [
  ticket("a", "fila"),
  ticket("b", "fila"),
  ticket("c", "preparo"),
  ticket("d", "pronto"),
];
test("setas/Home/End navegam sem modificar etapas e respeitam limites", () => {
  assert.deepEqual(
    navigateTickets(tickets, { stage: "fila", id: null }, "ArrowDown"),
    { stage: "fila", id: "a" },
  );
  assert.deepEqual(
    navigateTickets(tickets, { stage: "fila", id: "a" }, "ArrowUp"),
    { stage: "fila", id: "a" },
  );
  assert.deepEqual(
    navigateTickets(tickets, { stage: "fila", id: "a" }, "End"),
    { stage: "fila", id: "b" },
  );
  assert.deepEqual(
    navigateTickets(tickets, { stage: "fila", id: "b" }, "Home"),
    { stage: "fila", id: "a" },
  );
  assert.deepEqual(
    navigateTickets(tickets, { stage: "fila", id: "b" }, "ArrowRight"),
    { stage: "preparo", id: "c" },
  );
  assert.deepEqual(
    navigateTickets(tickets, { stage: "pronto", id: "d" }, "ArrowRight"),
    { stage: "pronto", id: "d" },
  );
  assert.deepEqual(
    tickets.map((t) => t.status),
    ["fila", "fila", "preparo", "pronto"],
  );
});
test("coluna vazia é navegável; atualização preserva identidade e usa etapa atual", () => {
  assert.deepEqual(
    navigateTickets([], { stage: "fila", id: null }, "ArrowRight"),
    { stage: "preparo", id: null },
  );
  assert.deepEqual(navigateTickets([], { stage: "preparo", id: null }, "End"), {
    stage: "preparo",
    id: null,
  });
  assert.deepEqual(
    navigateTickets(
      [ticket("a", "pronto"), ticket("b", "pronto")],
      { stage: "fila", id: "a" },
      "ArrowDown",
    ),
    { stage: "pronto", id: "b" },
  );
  assert.deepEqual(
    navigateTickets(tickets, { stage: "fila", id: "removed" }, "ArrowDown"),
    { stage: "fila", id: "a" },
  );
});
test("atalhos preservam permissões de preparo e entrega", () => {
  for (const stage of ["fila", "preparo", "pronto"] as const)
    assert.equal(canAdvanceTicket("Gerente", stage), true);
  assert.equal(canAdvanceTicket("Cozinha", "fila"), true);
  assert.equal(canAdvanceTicket("Cozinha", "pronto"), false);
  assert.equal(canAdvanceTicket("Garçom", "fila"), false);
  assert.equal(canAdvanceTicket("Garçom", "pronto"), true);
  assert.equal(canAdvanceTicket("Caixa", "preparo"), false);
  assert.equal(canAdvanceTicket("Contador", "pronto"), false);
});
