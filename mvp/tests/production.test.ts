import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { businessDate } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import { OperationService } from "../server/services/operationService.js";
import {
  getProductionOrderDetail,
  listProductionOrders,
} from "../server/services/production.js";
import { ReportPhase2Service } from "../server/services/reportPhase2Service.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const ops = new OperationService(f.db);
const run = (actor: (typeof f.actors)["Gerente"], command: Command) =>
  ops.execute(actor, { commandId: randomUUID(), command });

test("ciclo em 2 etapas (em_producao -> concluida/cancelada/estornada), perdas 3.2.02 e relatório Bloco K/Contábil", async () => {
  const today = businessDate(new Date());

  // 1. Insumos com estoque inicial
  const batata = await run(f.actors.Gerente, {
    type: "product.create",
    name: "Batata Congelada",
    priceCents: 0,
    costCents: 1950, // R$ 19,50/KG
    unit: "KG",
    stockControl: true,
    kind: "insumo",
    route: "nenhum",
  });
  await run(f.actors.Gerente, {
    type: "stock.adjust",
    productId: batata.id,
    expectedVersion: 1,
    quantityMilli: 5000, // 5,000 KG
    kind: "entrada",
    reason: "Carga inicial batata",
  });

  const oleo = await run(f.actors.Gerente, {
    type: "product.create",
    name: "Óleo de Fritura",
    priceCents: 0,
    costCents: 800, // R$ 8,00/L
    unit: "L",
    stockControl: true,
    kind: "insumo",
    route: "nenhum",
  });
  await run(f.actors.Gerente, {
    type: "stock.adjust",
    productId: oleo.id,
    expectedVersion: 1,
    quantityMilli: 2000, // 2,000 L
    kind: "entrada",
    reason: "Carga inicial óleo",
  });

  // 2. Produto acabado estocável (Preparado + stockControl: true + ficha técnica)
  const porcao = await run(f.actors.Gerente, {
    type: "product.create",
    name: "Porção de Batata 400g",
    priceCents: 2800,
    costCents: 0,
    unit: "UN",
    stockControl: true,
    kind: "preparado",
    route: "cozinha",
  });
  await run(f.actors.Gerente, {
    type: "recipe.set",
    productId: porcao.id,
    expectedVersion: 1,
    components: [
      { productId: batata.id, quantityMilli: 400 }, // 0,400 KG por porção
      { productId: oleo.id, quantityMilli: 50 }, // 0,050 L por porção
    ],
  });

  const getProduct = async (id: string) =>
    (
      await f.db.pool.query(
        "SELECT quantity, cost_cents FROM products WHERE id=$1",
        [id],
      )
    ).rows[0];

  // 3. Abertura de OP0 (para testar cancelamento antes de finalizar — não mexe em estoque)
  const opCancel = await run(f.actors.Cozinha, {
    type: "production.create",
    productId: porcao.id,
    productionDate: today,
    plannedQuantityMilli: 10000,
    batchCode: "LOTE-CANCEL",
  });
  assert.equal(opCancel.status, "em_producao");
  assert.equal(Number((await getProduct(batata.id)).quantity), 5);
  assert.equal(Number((await getProduct(porcao.id)).quantity), 0);

  await run(f.actors.Cozinha, {
    type: "production.cancel",
    productionOrderId: opCancel.id,
    reason: "Ordem aberta por engano antes do turno",
  });

  // 4. Abertura e finalização da OP1 (10 previstas -> 10 entregues boas)
  const op1Open = await run(f.actors.Cozinha, {
    type: "production.create",
    productId: porcao.id,
    productionDate: today,
    plannedQuantityMilli: 10000,
    batchCode: "LOTE-BAT-01",
    expiresAt: "2026-12-20",
    notes: "Produção da manhã",
  });
  assert.equal(op1Open.status, "em_producao");

  const op1 = await run(f.actors.Cozinha, {
    type: "production.complete",
    productionOrderId: op1Open.id,
    deliveredQuantityMilli: 10000,
  });
  assert.equal(op1.status, "concluida");
  assert.equal(op1.totalCostCents, 8200);
  assert.equal(op1.unitCostCents, 820);

  assert.equal(Number((await getProduct(batata.id)).quantity), 1);
  assert.equal(Number((await getProduct(oleo.id)).quantity), 1.5);
  assert.equal(Number((await getProduct(porcao.id)).quantity), 10);
  assert.equal(Number((await getProduct(porcao.id)).cost_cents), 820);

  // 5. Venda de 2 UN na comanda: baixa APENAS produto acabado (zero baixa dupla!)
  const order = await run(f.actors.Caixa, {
    type: "order.open",
    tableNumber: 5,
  });
  await run(f.actors.Caixa, {
    type: "order.send",
    orderId: order.id,
    expectedVersion: 1,
    items: [{ productId: porcao.id, quantityMilli: 2000, note: "" }],
  });
  assert.equal(Number((await getProduct(porcao.id)).quantity), 8);
  assert.equal(Number((await getProduct(batata.id)).quantity), 1);

  // Estorno bloqueado enquanto 2 UN estiverem na comanda
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "production.reverse",
        productionOrderId: op1.id,
        reason: "Tentativa com saldo vendido",
      }),
    /Estoque insuficiente/,
  );

  // Cancela comanda e estorna OP1
  await run(f.actors.Gerente, {
    type: "order.cancel",
    orderId: order.id,
    expectedVersion: 2,
    returnStock: true,
    reason: "Cancelamento para estorno de OP",
  });
  await run(f.actors.Gerente, {
    type: "production.reverse",
    productionOrderId: op1.id,
    reason: "Estorno de lote lançado em duplicidade",
  });
  assert.equal(Number((await getProduct(porcao.id)).quantity), 0);
  assert.equal(Number((await getProduct(batata.id)).quantity), 5);
  assert.equal(Number((await getProduct(oleo.id)).quantity), 2);

  // 6. OP2: abre para 10 previstas -> finaliza entregando 9 boas (1 perdida = 10%)
  const op2Open = await run(f.actors.Gerente, {
    type: "production.create",
    productId: porcao.id,
    productionDate: today,
    plannedQuantityMilli: 10000,
    batchCode: "LOTE-BAT-02",
  });

  // Sem motivo da perda -> bloqueia
  await assert.rejects(
    () =>
      run(f.actors.Cozinha, {
        type: "production.complete",
        productionOrderId: op2Open.id,
        deliveredQuantityMilli: 9000,
        lossReason: "abc",
      }),
    /motivo da perda/,
  );

  const op2 = await run(f.actors.Cozinha, {
    type: "production.complete",
    productionOrderId: op2Open.id,
    deliveredQuantityMilli: 9000,
    lossReason: "1 unidade queimou na fritadeira",
  });
  assert.equal(op2.plannedQuantityMilli, 10000);
  assert.equal(op2.quantityMilli, 9000);
  assert.equal(op2.lossQuantityMilli, 1000);
  assert.equal(op2.totalCostCents, 8200);
  assert.equal(op2.goodCostCents, 7380);
  assert.equal(op2.lossCostCents, 820);
  assert.equal(op2.unitCostCents, 820);

  assert.equal(Number((await getProduct(porcao.id)).quantity), 9);
  assert.equal(Number((await getProduct(batata.id)).quantity), 1);
  assert.equal(Number((await getProduct(oleo.id)).quantity), 1.5);

  const list = await listProductionOrders(f.db.pool, {
    from: today,
    to: today,
    status: "all",
  });
  assert.equal(list.summary.activeOrdersCount, 1);
  assert.equal(list.summary.cancelledOrdersCount, 1);
  assert.equal(list.summary.reversedOrdersCount, 1);
  assert.equal(list.summary.totalGoodCostCents, 7380);
  assert.equal(list.summary.totalLossCostCents, 820);

  const detail = await getProductionOrderDetail(f.db.pool, op2.id);
  assert.equal(detail.consumptions.length, 2);
  assert.equal(detail.accounting.goodAmountCents, 7380);
  assert.equal(detail.accounting.lossAmountCents, 820);

  // Relatório Bloco K / Contábil ignora cancelada e reporta concluida + estornada
  const reportService = new ReportPhase2Service(f.db);
  const report = await reportService.productionOrdersReport(
    f.actors.Contador,
    today,
    today,
  );
  assert.equal(report.summary.activeOrdersCount, 1);
  assert.equal(report.orders.length, 2);
  assert.equal(report.accounting.length, 2);
  assert.equal(report.accounting[0].amountCents, 7380);
  assert.equal(report.accounting[1].amountCents, 820);
  assert.match(report.accounting[1].debitAccount, /3\.2\.02/);

  // Imutabilidade no banco (DELETE bloqueado)
  await assert.rejects(
    () => f.db.pool.query("DELETE FROM production_orders WHERE id=$1", [op2.id]),
    /Histórico imutável/,
  );
});
