import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { businessDate } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import { OperationService } from "../server/services/operationService.js";
import { QueryService } from "../server/services/queryService.js";
import { fixture, reviewTestCommand } from "./helpers.js";

const f = await fixture();
after(() => f.close());

test("conferência de caixa fechado preserva fechamento original imutável e mantém trilha completa de revisões", async () => {
  const ops = new OperationService(f.db);
  const queries = new QueryService(f.db);
  const run = async (actor: (typeof f.actors)["Gerente"], command: Command) => {
    const commandId = randomUUID();
    return ops.execute(actor, {
      commandId,
      command: await reviewTestCommand(f.db, command, commandId),
    });
  };

  const prod = await run(f.actors.Gerente, {
    type: "product.create",
    name: "Combo Conferência",
    priceCents: 10000,
    costCents: 3000,
    unit: "UN",
    stockControl: false,
  });

  const shift = await run(f.actors.Caixa, {
    type: "shift.open",
    openingCents: 50000,
  });
  const order = await run(f.actors.Caixa, {
    type: "order.open",
    tableNumber: 2,
  });
  await run(f.actors.Caixa, {
    type: "order.send",
    orderId: order.id,
    expectedVersion: 1,
    items: [{ productId: prod.id, quantityMilli: 2000, note: "" }],
  });
  await run(f.actors.Caixa, {
    type: "sale.pay",
    orderId: order.id,
    expectedVersion: 2,
    shiftId: shift.id,
    expectedShiftVersion: 1,
    discountCents: 0,
    service: false,
    payments: [
      { method: "dinheiro", amountCents: 5000, reference: "" },
      { method: "cartao", amountCents: 10000, reference: "NSU-CONF-1" },
      { method: "pix", amountCents: 5000, reference: "PIX-CONF-1" },
    ],
  });

  // Operador informa R$ 500,00 contados (R$ 50 retido, R$ 450 recolhido) — esperado seria R$ 550,00
  const openRow = (
    await f.db.pool.query("SELECT version FROM shifts WHERE id=$1", [shift.id])
  ).rows[0];
  await run(f.actors.Caixa, {
    type: "shift.close",
    shiftId: shift.id,
    expectedVersion: openRow.version,
    countedCents: 50000,
    retainedCents: 5000,
    reason: "Faltou R$ 50 na contagem inicial",
    handover: "Envelope no cofre",
  });

  // Caixa não pode registrar conferência
  await assert.rejects(
    () =>
      queries.recordShiftConference(f.actors.Caixa, shift.id, {
        status: "conferido_com_ajuste",
        cashCountedCents: 55000,
        retainedCents: 5000,
        remittedCents: 50000,
        cardCents: 10000,
        pixCents: 5000,
        creditCents: 0,
        notes: "Tentativa sem permissão",
      }),
    /Somente Gerente ou Contador/,
  );

  // Conferente (Gerente) apura R$ 550,00 em dinheiro (rev 1)
  const rev1 = await queries.recordShiftConference(f.actors.Gerente, shift.id, {
    status: "conferido_com_ajuste",
    cashCountedCents: 55000,
    retainedCents: 5000,
    remittedCents: 50000,
    cardCents: 10000,
    pixCents: 5000,
    creditCents: 0,
    notes: "Nota de R$ 50 encontrada sob a bandeja da gaveta",
  });
  assert.equal(rev1.revision, 1);
  assert.equal(rev1.cash_counted_cents, 55000);

  // Contador revisa e ajusta cartão para R$ 105,00 (rev 2)
  const rev2 = await queries.recordShiftConference(
    f.actors.Contador,
    shift.id,
    {
      status: "conferido_com_ajuste",
      cashCountedCents: 55000,
      retainedCents: 5000,
      remittedCents: 50000,
      cardCents: 10500,
      pixCents: 5000,
      creditCents: 0,
      notes: "Extrato da maquininha acusou R$ 105,00",
    },
  );
  assert.equal(rev2.revision, 2);

  // Fechamento original em `shifts` permanece 100% imutável!
  const original = (
    await f.db.pool.query(
      "SELECT counted_cents, retained_cents, remitted_cents FROM shifts WHERE id=$1",
      [shift.id],
    )
  ).rows[0];
  assert.equal(Number(original.counted_cents), 50000);
  assert.equal(Number(original.retained_cents), 5000);
  assert.equal(Number(original.remitted_cents), 45000);

  // Consulta por período retorna esperados por forma + histórico completo [rev2, rev1]
  const today = businessDate(new Date());
  const list = await queries.closedShiftsRange(f.actors.Gerente, today, today);
  const found = list.shifts.find((s) => s.id === shift.id);
  assert.ok(found);
  assert.equal(found.computed_expected_cents, 55000);
  assert.equal(found.expected_card_cents, 10000);
  assert.equal(found.expected_pix_cents, 5000);
  assert.equal(found.conferences.length, 2);
  assert.equal(found.conferences[0].revision, 2);
  assert.equal(found.conferences[0].card_cents, 10500);
  assert.equal(found.conferences[1].revision, 1);
  assert.equal(found.conferences[1].cash_counted_cents, 55000);
});
