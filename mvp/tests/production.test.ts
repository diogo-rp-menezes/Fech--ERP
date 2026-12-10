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

test("ciclo completo de produção em lote: baixa insumos, entra acabado, calcula custo médio, venda sem baixa dupla, estorno e relatório Bloco K/Contábil", async () => {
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

  // 3. Cozinha lança Ordem de Produção de 10 UN
  // Consumo: 4,000 KG batata (R$ 78,00) + 0,500 L óleo (R$ 4,00) = R$ 82,00 total -> R$ 8,20/UN
  const op1 = await run(f.actors.Cozinha, {
    type: "production.create",
    productId: porcao.id,
    productionDate: today,
    quantityMilli: 10000,
    batchCode: "LOTE-BAT-01",
    expiresAt: "2026-12-20",
    notes: "Produção da manhã",
  });
  assert.equal(op1.totalCostCents, 8200);
  assert.equal(op1.unitCostCents, 820);

  const getProduct = async (id: string) =>
    (
      await f.db.pool.query(
        "SELECT quantity, cost_cents FROM products WHERE id=$1",
        [id],
      )
    ).rows[0];

  assert.equal(Number((await getProduct(batata.id)).quantity), 1); // 5 - 4 = 1 KG
  assert.equal(Number((await getProduct(oleo.id)).quantity), 1.5); // 2 - 0.5 = 1.5 L
  const porcaoAfterOp = await getProduct(porcao.id);
  assert.equal(Number(porcaoAfterOp.quantity), 10);
  assert.equal(Number(porcaoAfterOp.cost_cents), 820);

  // 4. Venda de 2 UN na comanda: baixa APENAS produto acabado, sem baixar insumos novamente!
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
  assert.equal(Number((await getProduct(batata.id)).quantity), 1); // intocado!
  assert.equal(Number((await getProduct(oleo.id)).quantity), 1.5); // intocado!

  // 5. Tentar estornar OP1 com 2 UN já consumidas na comanda deve bloquear
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "production.reverse",
        productionOrderId: op1.id,
        reason: "Tentativa de estorno com saldo já vendido",
      }),
    /Estoque insuficiente/,
  );

  // 6. Cancela comanda (devolve 2 UN -> 10 UN) e estorna OP1
  await run(f.actors.Gerente, {
    type: "order.cancel",
    orderId: order.id,
    expectedVersion: 2,
    returnStock: true,
    reason: "Cancelamento para teste de estorno de OP",
  });
  assert.equal(Number((await getProduct(porcao.id)).quantity), 10);

  // Cozinha não tem permissão para estornar OP
  await assert.rejects(
    () =>
      run(f.actors.Cozinha, {
        type: "production.reverse",
        productionOrderId: op1.id,
        reason: "Sem permissão",
      }),
    /Perfil sem permissão/,
  );

  await run(f.actors.Gerente, {
    type: "production.reverse",
    productionOrderId: op1.id,
    reason: "Estorno de lote lançado em duplicidade",
  });

  assert.equal(Number((await getProduct(porcao.id)).quantity), 0);
  assert.equal(Number((await getProduct(batata.id)).quantity), 5);
  assert.equal(Number((await getProduct(oleo.id)).quantity), 2);

  // 7. Lança nova OP com perda: planejado 10, entregue 9 boas, 1 perdida (rendimento 90%)
  // Insumos para 10 UN = R$ 82,00 -> Acabado (9 UN) = R$ 73,80 (R$ 8,20/UN) · Perda (1 UN) = R$ 8,20
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "production.create",
        productId: porcao.id,
        productionDate: today,
        quantityMilli: 9000,
        lossQuantityMilli: 1000,
        lossReason: "abc", // muito curto
      }),
    /motivo da perda/,
  );

  const op2 = await run(f.actors.Gerente, {
    type: "production.create",
    productId: porcao.id,
    productionDate: today,
    quantityMilli: 9000,
    lossQuantityMilli: 1000,
    lossReason: "1 unidade queimou na fritadeira",
    batchCode: "LOTE-BAT-02",
  });
  assert.equal(op2.plannedQuantityMilli, 10000);
  assert.equal(op2.quantityMilli, 9000);
  assert.equal(op2.lossQuantityMilli, 1000);
  assert.equal(op2.totalCostCents, 8200);
  assert.equal(op2.goodCostCents, 7380);
  assert.equal(op2.lossCostCents, 820);
  assert.equal(op2.unitCostCents, 820); // não distorceu o custo unitário!

  // Entrou apenas 9 UN boas no estoque, mas baixou insumo de 10 UN (4 KG batata, 0,5 L óleo)
  assert.equal(Number((await getProduct(porcao.id)).quantity), 9);
  assert.equal(Number((await getProduct(batata.id)).quantity), 1);
  assert.equal(Number((await getProduct(oleo.id)).quantity), 1.5);

  const list = await listProductionOrders(f.db.pool, {
    from: today,
    to: today,
    status: "all",
  });
  assert.equal(list.summary.activeOrdersCount, 1);
  assert.equal(list.summary.reversedOrdersCount, 1);
  assert.equal(list.summary.totalProductionCostCents, 8200);
  assert.equal(list.summary.totalGoodCostCents, 7380);
  assert.equal(list.summary.totalLossCostCents, 820);

  const detail = await getProductionOrderDetail(f.db.pool, op2.id);
  assert.equal(detail.consumptions.length, 2);
  assert.equal(detail.accounting.goodAmountCents, 7380);
  assert.equal(detail.accounting.lossAmountCents, 820);
  assert.equal(detail.accounting.amountCents, 8200);

  const reportService = new ReportPhase2Service(f.db);
  const report = await reportService.productionOrdersReport(
    f.actors.Contador,
    today,
    today,
  );
  assert.equal(report.summary.activeOrdersCount, 1);
  assert.equal(report.summary.totalGoodCostCents, 7380);
  assert.equal(report.summary.totalLossCostCents, 820);
  assert.equal(report.orders.length, 2); // 1 estornada + 1 confirmada
  assert.equal(report.consumptions.length, 2); // só da OP confirmada
  assert.equal(report.accounting.length, 2); // D Acabados (7380) + D Perdas 3.2.02 (820)
  assert.equal(report.accounting[0].amountCents, 7380);
  assert.equal(report.accounting[1].amountCents, 820);
  assert.match(report.accounting[1].debitAccount, /3\.2\.02/);

  const spec = reportService.productionOrdersToSpec(report);
  assert.equal(spec.sheets.length, 3); // K230, K235, Partidas Contábeis

  // Imutabilidade no banco (DELETE bloqueado por trigger)
  await assert.rejects(
    () => f.db.pool.query("DELETE FROM production_orders WHERE id=$1", [op2.id]),
    /Histórico imutável/,
  );
});
