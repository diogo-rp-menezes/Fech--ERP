import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { businessDate } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import { OperationService } from "../server/services/operationService.js";
import { fiscalPurchaseList } from "../server/services/fiscalPurchases.js";
import { listPayables } from "../server/services/payables.js";
import { buyer, purchaseXml } from "./fiscal-operation-fixtures.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const ops = new OperationService(f.db);
const run = (actor: (typeof f.actors)["Gerente"], command: Command) =>
  ops.execute(actor, { commandId: randomUUID(), command });

test("estorno de NF-e reverte estoque, cancela contas a pagar em aberto e libera chave para reimportação", async () => {
  const today = businessDate(new Date());
  await run(f.actors.Gerente, {
    type: "site.configure",
    name: "Loja Piloto",
    issuerCnpj: buyer,
  });

  const prod = await run(f.actors.Gerente, {
    type: "product.create",
    name: "Água Mineral 500ml",
    priceCents: 500,
    costCents: 150,
    unit: "UN",
    stockControl: true,
    kind: "revenda",
    route: "balcao",
  });

  const xml = purchaseXml(today);
  const imported = await run(f.actors.Gerente, {
    type: "fiscal.purchaseImport",
    xml,
  });
  const purchaseId = imported.id;

  // Vincula item 2 (2 CX) ao produto UN e recebe 2 CX x 12 = 24 UN
  await run(f.actors.Gerente, {
    type: "fiscal.purchaseReview",
    purchaseId,
    line: 2,
    productId: prod.id,
    expectedProfileId: null,
    expectedReviewRevision: 0,
    reason: "Vínculo de teste para estorno",
  });
  await run(f.actors.Gerente, {
    type: "fiscal.purchaseReceive",
    purchaseId,
    line: 2,
    expectedReviewRevision: 1,
    expectedReceivedCommercial: "0",
    commercialQuantity: "2",
    conversionFactor: "12",
    unitCostCents: 150,
    reason: "Recebimento 2 CX",
  });

  const qtyBefore = Number(
    (await f.db.pool.query("SELECT quantity FROM products WHERE id=$1", [prod.id]))
      .rows[0].quantity,
  );
  assert.equal(qtyBefore, 24);

  // Gera conta a pagar vinculada à NF-e e faz uma baixa parcial
  const payableRes = await run(f.actors.Gerente, {
    type: "payable.importFromPurchase",
    purchaseId,
    category: "fornecedores",
    installments: [{ dueDate: today, amountCents: 2000 }],
  });
  const payRes = await run(f.actors.Gerente, {
    type: "payable.pay",
    payableId: payableRes.id,
    expectedVersion: 1,
    amountCents: 500,
    method: "pix",
    paidDate: today,
  });

  // Tentar estornar NF-e com pagamento registrado deve ser bloqueado
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "fiscal.purchaseCancel",
        purchaseId,
        reason: "Erro de conversão CX/UN",
      }),
    /pagamento registrado/,
  );

  // Estorna o pagamento primeiro
  await run(f.actors.Gerente, {
    type: "payable.reversePayment",
    payableId: payableRes.id,
    paymentId: String(payRes.paymentId),
    expectedVersion: 2,
    reason: "Estorno para cancelar NF-e",
  });

  // Contador não tem permissão para estornar NF-e
  await assert.rejects(
    () =>
      run(f.actors.Contador, {
        type: "fiscal.purchaseCancel",
        purchaseId,
        reason: "Tentativa sem permissão",
      }),
    /Perfil sem permissão/,
  );

  // Gerente estorna a NF-e com sucesso
  const cancelRes = await run(f.actors.Gerente, {
    type: "fiscal.purchaseCancel",
    purchaseId,
    reason: "Erro de fator CX/UN, relançamento",
  });
  assert.equal(cancelRes.reversedReceiptsCount, 1);
  assert.equal(cancelRes.cancelledPayablesCount, 1);

  // Estoque voltou a 0
  const qtyAfter = Number(
    (await f.db.pool.query("SELECT quantity FROM products WHERE id=$1", [prod.id]))
      .rows[0].quantity,
  );
  assert.equal(qtyAfter, 0);

  // Conta a pagar foi cancelada automaticamente
  const payablesOpen = await listPayables(f.db.pool, { status: "em_aberto" });
  assert.equal(payablesOpen.rows.length, 0);

  // Nota cancelada saiu da lista ativa
  const activeNotes = await fiscalPurchaseList(f.db.pool);
  assert.equal(activeNotes.length, 0);

  // Reimportação do MESMO XML funciona com novo ID!
  const reimported = await run(f.actors.Gerente, {
    type: "fiscal.purchaseImport",
    xml,
  });
  assert.notEqual(reimported.id, purchaseId);
  const activeAfterReimport = await fiscalPurchaseList(f.db.pool);
  assert.equal(activeAfterReimport.length, 1);

  // DELETE físico continua bloqueado por trigger
  await assert.rejects(
    () => f.db.pool.query("DELETE FROM fiscal_purchases WHERE id=$1", [purchaseId]),
    /Histórico imutável/,
  );
});
