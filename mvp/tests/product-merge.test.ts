import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Command } from "../shared/commands.js";
import { OperationService } from "../server/services/operationService.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const ops = new OperationService(f.db);
const run = (actor: (typeof f.actors)["Gerente"], command: Command) =>
  ops.execute(actor, { commandId: randomUUID(), command });

test("product.merge transfere saldo, recalcula custo médio, migra fichas técnicas e inativa duplicado com histórico preservado", async () => {
  // 1. Produto principal (22 UN a R$ 1,85)
  const main = await run(f.actors.Gerente, {
    type: "product.create",
    name: "AGUA MINERAL SEM GAS 500ML",
    priceCents: 370,
    costCents: 185,
    unit: "UN",
    stockControl: true,
    kind: "revenda",
    route: "balcao",
  });
  await run(f.actors.Gerente, {
    type: "stock.adjust",
    productId: main.id,
    expectedVersion: 1,
    kind: "entrada",
    quantityMilli: 22000,
    unitCostCents: 185,
    reason: "Saldo inicial principal",
  });

  // 2. Produto duplicado (24 UN a R$ 2,05)
  const dup = await run(f.actors.Gerente, {
    type: "product.create",
    name: "AGUA MINERAL SEM GAS 500ML",
    priceCents: 370,
    costCents: 205,
    unit: "UN",
    stockControl: true,
    kind: "revenda",
    route: "balcao",
  });
  await run(f.actors.Gerente, {
    type: "stock.adjust",
    productId: dup.id,
    expectedVersion: 1,
    kind: "entrada",
    quantityMilli: 24000,
    unitCostCents: 205,
    reason: "Saldo inicial duplicado",
  });

  // 3. Produto em KG para testar bloqueio de unidade incompatível
  const kgItem = await run(f.actors.Gerente, {
    type: "product.create",
    name: "Insumo KG",
    priceCents: 0,
    costCents: 1000,
    unit: "KG",
    stockControl: true,
    kind: "insumo",
    route: "nenhum",
  });
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "product.merge",
        sourceProductId: dup.id,
        sourceExpectedVersion: 2,
        targetProductId: kgItem.id,
        targetExpectedVersion: 1,
        reason: "Teste unidade incompatível",
      }),
    /Unidades incompatíveis/,
  );

  // 4. Combo preparado usando o produto duplicado como ingrediente
  const combo = await run(f.actors.Gerente, {
    type: "product.create",
    name: "Combo Água",
    priceCents: 1000,
    costCents: 0,
    unit: "UN",
    stockControl: false,
    kind: "preparado",
    route: "balcao",
  });
  await run(f.actors.Gerente, {
    type: "recipe.set",
    productId: combo.id,
    expectedVersion: 1,
    components: [{ productId: dup.id, quantityMilli: 1000 }],
  });

  // 5. Comanda aberta contendo o produto duplicado bloqueia a unificação
  const order = await run(f.actors.Caixa, {
    type: "order.open",
    tableNumber: 3,
  });
  await run(f.actors.Caixa, {
    type: "order.send",
    orderId: order.id,
    expectedVersion: 1,
    items: [{ productId: dup.id, quantityMilli: 1000, note: "" }],
  });
  // Versão do dup agora é 3 (1 -> 2 entrada -> 3 venda)
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "product.merge",
        sourceProductId: dup.id,
        sourceExpectedVersion: 3,
        targetProductId: main.id,
        targetExpectedVersion: 2,
        reason: "Tentativa com comanda aberta",
      }),
    /comanda aberta/,
  );

  // Cancela comanda (devolve 1 UN -> dup volta a 24 UN, versão 4)
  await run(f.actors.Gerente, {
    type: "order.cancel",
    orderId: order.id,
    expectedVersion: 2,
    returnStock: true,
    reason: "Cancelamento antes da unificação",
  });

  // 6. Executa a unificação (24 UN do dup -> main que tinha 22 UN => 46 UN)
  const merged = await run(f.actors.Gerente, {
    type: "product.merge",
    sourceProductId: dup.id,
    sourceExpectedVersion: 4,
    targetProductId: main.id,
    targetExpectedVersion: 2,
    reason: "Cadastro duplicado de água mineral",
  });
  assert.equal(merged.transferredMilli, 24000);
  assert.equal(merged.newTargetQuantityMilli, 46000);
  assert.equal(merged.migratedRecipesCount, 1);
  // Custo médio ponderado: (22*185 + 24*205) / 46 = (4070 + 4920) / 46 = 8990 / 46 = 195.43 -> 195
  assert.equal(merged.weightedCostCents, 195);

  const dupRow = (
    await f.db.pool.query(
      "SELECT active, quantity FROM products WHERE id=$1",
      [dup.id],
    )
  ).rows[0];
  assert.equal(dupRow.active, false);
  assert.equal(Number(dupRow.quantity), 0);

  const mainRow = (
    await f.db.pool.query(
      "SELECT active, quantity, cost_cents FROM products WHERE id=$1",
      [main.id],
    )
  ).rows[0];
  assert.equal(mainRow.active, true);
  assert.equal(Number(mainRow.quantity), 46);
  assert.equal(Number(mainRow.cost_cents), 195);

  // Ficha técnica do combo agora aponta para o produto principal
  const recRow = (
    await f.db.pool.query(
      "SELECT component_id, quantity FROM recipe_components WHERE product_id=$1",
      [combo.id],
    )
  ).rows[0];
  assert.equal(recRow.component_id, main.id);
  assert.equal(Number(recRow.quantity), 1);

  // Movimentos de estoque imutáveis registrados
  const movs = (
    await f.db.pool.query(
      "SELECT kind, quantity FROM stock_movements WHERE kind IN ('unificacao_saida','unificacao_entrada') ORDER BY kind",
    )
  ).rows;
  assert.equal(movs.length, 2);
});
