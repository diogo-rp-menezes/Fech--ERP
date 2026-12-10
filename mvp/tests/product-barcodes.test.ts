import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Command } from "../shared/commands.js";
import { parseQuickEntry } from "../shared/order-entry.js";
import { OperationService } from "../server/services/operationService.js";
import { QueryService } from "../server/services/queryService.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const ops = new OperationService(f.db);
const query = new QueryService(f.db);
const run = (actor: (typeof f.actors)["Gerente"], command: Command) =>
  ops.execute(actor, { commandId: randomUUID(), command });

test("produto aceita múltiplos códigos de barras, bloqueia duplicidade global e funciona no PDV", async () => {
  // 1. Cria produto HALLS com 2 códigos de barras (sabores diferentes)
  const halls = await run(f.actors.Gerente, {
    type: "product.create",
    name: "HALLS BALA SORTIDA",
    priceCents: 300,
    costCents: 150,
    unit: "UN",
    stockControl: true,
    kind: "revenda",
    route: "balcao",
    barcodes: [
      { barcode: "78938858", label: "Cereja" },
      { barcode: "78938865", label: "Extra Forte" },
    ],
  });

  let state = await query.state(f.actors.Gerente);
  const loadedHalls = state.products.find((p) => p.id === halls.id)!;
  assert.equal(loadedHalls.barcodes?.length, 2);
  assert.deepEqual(
    loadedHalls.barcodes?.map((b: { barcode: string }) => b.barcode),
    ["78938858", "78938865"],
  );

  // 2. Leitura no PDV (Lançamento rápido F3) por qualquer um dos EANs + multiplicador
  const scan1 = parseQuickEntry("78938858", state.products);
  assert.equal(scan1.product.id, halls.id);
  assert.equal(scan1.item.quantityMilli, 1000);

  const scan2 = parseQuickEntry("3 * 78938865", state.products);
  assert.equal(scan2.product.id, halls.id);
  assert.equal(scan2.item.quantityMilli, 3000);

  // 3. Outro produto não pode usar o mesmo código de barras
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "product.create",
        name: "OUTRA BALA",
        priceCents: 300,
        costCents: 150,
        unit: "UN",
        stockControl: true,
        kind: "revenda",
        route: "balcao",
        barcodes: [{ barcode: "78938858", label: "Conflito" }],
      }),
    /já está vinculado ao produto HALLS BALA SORTIDA/,
  );

  // 4. Atualização pode adicionar 3º sabor e remover 1º
  await run(f.actors.Gerente, {
    type: "product.update",
    productId: halls.id,
    expectedVersion: loadedHalls.version,
    name: "HALLS BALA SORTIDA",
    priceCents: 300,
    costCents: 150,
    unit: "UN",
    stockControl: true,
    kind: "revenda",
    route: "balcao",
    active: true,
    barcodes: [
      { barcode: "78938865", label: "Extra Forte" },
      { barcode: "78938872", label: "Menta" },
    ],
  });

  state = await query.state(f.actors.Gerente);
  const updatedHalls = state.products.find((p) => p.id === halls.id)!;
  assert.deepEqual(
    updatedHalls.barcodes?.map((b: { barcode: string }) => b.barcode),
    ["78938865", "78938872"],
  );

  // 5. Unificação transfere códigos de barras do duplicado para o produto destino
  const dup = await run(f.actors.Gerente, {
    type: "product.create",
    name: "HALLS DUPLICADO",
    priceCents: 300,
    costCents: 150,
    unit: "UN",
    stockControl: true,
    kind: "revenda",
    route: "balcao",
    barcodes: [{ barcode: "78938899", label: "Melancia" }],
  });

  await run(f.actors.Gerente, {
    type: "product.merge",
    sourceProductId: dup.id,
    sourceExpectedVersion: 1,
    targetProductId: halls.id,
    targetExpectedVersion: updatedHalls.version,
    reason: "Unificar sabores em um só cadastro",
  });

  state = await query.state(f.actors.Gerente);
  const mergedHalls = state.products.find((p) => p.id === halls.id)!;
  const mergedDup = state.products.find((p) => p.id === dup.id)!;
  assert.equal(mergedDup.active, false);
  assert.equal(mergedDup.barcodes?.length, 0);
  assert.deepEqual(
    mergedHalls.barcodes?.map((b: { barcode: string }) => b.barcode),
    ["78938865", "78938872", "78938899"],
  );
});
