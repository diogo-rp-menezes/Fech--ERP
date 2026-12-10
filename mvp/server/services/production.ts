import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import {
  businessDate,
  ensure,
  lineTotal,
  safeInt,
  type Actor,
} from "../../shared/domain.js";
import type { Command } from "../../shared/commands.js";
import {
  calcPlannedMilli,
  formatOpNumber,
  type ProductionConsumptionRow,
  type ProductionListResponse,
  type ProductionOrderDetailResponse,
  type ProductionOrderRow,
} from "../../shared/production.js";
import type { OperationRepository } from "../repositories/OperationRepository.js";

type ProductionCommand = Extract<
  Command,
  { type: "production.create" | "production.reverse" }
>;

function toIsoDate(value: unknown): string {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const s = String(value);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

async function latestNcm(c: PoolClient, productId: string): Promise<string> {
  const row = (
    await c.query<{ ncm: string | null }>(
      `SELECT data->>'ncm' AS ncm
         FROM fiscal_product_profiles
        WHERE product_id=$1 AND status='approved'
        ORDER BY effective_from DESC, revision DESC
        LIMIT 1`,
      [productId],
    )
  ).rows[0];
  return row?.ncm ?? "";
}

export async function handleProduction(
  repo: OperationRepository,
  actor: Actor,
  command: ProductionCommand,
): Promise<{ id: string; [key: string]: unknown }> {
  const c = repo.client;

  if (command.type === "production.create") {
    const product = await repo.one("products", command.productId);
    ensure(product.active, "Produto inativo não pode ser produzido.");
    ensure(
      product.kind === "preparado" && product.stock_control,
      "Somente produtos do tipo Preparado com controle de estoque próprio podem gerar Ordem de Produção.",
    );
    const lossQuantityMilli = command.lossQuantityMilli ?? 0;
    const lossReason = (command.lossReason ?? "").trim();
    ensure(
      product.unit !== "UN" || command.quantityMilli % 1000 === 0,
      "Produto em UN exige quantidade inteira na produção.",
    );
    ensure(
      product.unit !== "UN" || lossQuantityMilli % 1000 === 0,
      "Produto em UN exige quantidade inteira de perda.",
    );
    if (lossQuantityMilli > 0) {
      ensure(
        lossReason.length >= 5,
        "Informe o motivo da perda na produção (mínimo 5 caracteres).",
      );
    }
    const plannedQuantityMilli = safeInt(
      command.quantityMilli + lossQuantityMilli,
    );

    const parts = (
      await c.query<{ component_id: string; quantity: string }>(
        "SELECT component_id, quantity FROM recipe_components WHERE product_id=$1 ORDER BY component_id",
        [product.id],
      )
    ).rows;
    ensure(
      parts.length > 0,
      "Configure a ficha técnica deste produto antes de lançar uma ordem de produção.",
    );

    const overrides = new Map<string, number>();
    for (const ov of command.consumptions ?? []) {
      ensure(!overrides.has(ov.componentId), "Insumo duplicado na lista de consumo.");
      overrides.set(ov.componentId, ov.actualQuantityMilli);
    }

    const opId = randomUUID();
    const batchCode =
      command.batchCode?.trim() ||
      `LOTE-${command.productionDate.replaceAll("-", "")}`;
    const productNcm = await latestNcm(c, product.id);

    const consumedItems: Array<{
      id: string;
      componentId: string;
      componentName: string;
      componentUnit: "UN" | "KG" | "L";
      componentNcm: string;
      plannedMilli: number;
      actualMilli: number;
      unitCostCents: number;
      totalCostCents: number;
      stockMovementId: string;
    }> = [];

    let totalCostCents = 0;

    for (const part of parts) {
      const component = await repo.one("products", part.component_id);
      ensure(
        component.active && component.stock_control,
        `Insumo inválido ou sem controle de estoque: ${component.name}`,
      );
      const recipeMilli = Math.round(Number(part.quantity) * 1000);
      const plannedMilli = calcPlannedMilli(recipeMilli, plannedQuantityMilli);
      ensure(plannedMilli > 0, `Quantidade prevista inválida para ${component.name}.`);
      const actualMilli = overrides.get(component.id) ?? plannedMilli;
      ensure(actualMilli > 0, `Quantidade consumida inválida para ${component.name}.`);
      ensure(
        component.unit !== "UN" || actualMilli % 1000 === 0,
        `Insumo em UN exige quantidade inteira: ${component.name}`,
      );

      const compUnitCost = safeInt(Number(component.cost_cents));
      const compTotalCost = lineTotal(compUnitCost, actualMilli);
      totalCostCents = safeInt(totalCostCents + compTotalCost);

      const compNcm = await latestNcm(c, component.id);
      const consumeReason =
        `Consumo OP (${batchCode}): ${product.name}`.slice(0, 240);
      const stockMovementId = await repo.stock(
        component.id,
        -actualMilli,
        "producao_consumo",
        consumeReason,
      );

      consumedItems.push({
        id: randomUUID(),
        componentId: component.id,
        componentName: component.name,
        componentUnit: component.unit,
        componentNcm: compNcm,
        plannedMilli,
        actualMilli,
        unitCostCents: compUnitCost,
        totalCostCents: compTotalCost,
        stockMovementId,
      });
    }

    // Rateio exato de custo (CPC 16): perdas/refugos vão para 3.2.02 sem inflar o custo do estoque bom
    const goodCostCents =
      lossQuantityMilli === 0
        ? totalCostCents
        : safeInt(
            Number(
              (BigInt(totalCostCents) * BigInt(command.quantityMilli) +
                BigInt(Math.floor(plannedQuantityMilli / 2))) /
                BigInt(plannedQuantityMilli),
            ),
          );
    const lossCostCents = safeInt(totalCostCents - goodCostCents);

    // Custo unitário das unidades boas produzidas
    const unitCostCents = safeInt(
      Number(
        (BigInt(goodCostCents) * 1000n +
          BigInt(Math.floor(command.quantityMilli / 2))) /
          BigInt(command.quantityMilli),
      ),
    );

    // Recalcula custo médio ponderado do produto acabado antes de registrar a entrada
    const currentMilli = Math.round(Number(product.quantity) * 1000);
    const prevCostCents = safeInt(Number(product.cost_cents));
    const weightedCostCents = safeInt(
      Number(
        (BigInt(currentMilli) * BigInt(prevCostCents) +
          BigInt(command.quantityMilli) * BigInt(unitCostCents) +
          BigInt(Math.floor((currentMilli + command.quantityMilli) / 2))) /
          BigInt(currentMilli + command.quantityMilli),
      ),
    );
    await c.query("UPDATE products SET cost_cents=$2 WHERE id=$1", [
      product.id,
      weightedCostCents,
    ]);

    const entryReason = `Entrada OP (${batchCode}): ${product.name}`.slice(0, 240);
    const entryMovementId = await repo.stock(
      product.id,
      command.quantityMilli,
      "producao_entrada",
      entryReason,
    );

    const inserted = (
      await c.query<{ order_number: string }>(
        `INSERT INTO production_orders(
           id, product_id, product_name, product_unit, product_ncm,
           production_date, planned_quantity_milli, quantity_milli, loss_quantity_milli,
           batch_code, expires_at,
           total_cost_cents, good_cost_cents, loss_cost_cents, unit_cost_cents,
           loss_reason, notes,
           stock_movement_id, actor_id, command_id
         ) VALUES(
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,
           NULLIF(current_setting('fecho.command_id',true),'')::uuid
         )
         RETURNING order_number`,
        [
          opId,
          product.id,
          product.name,
          product.unit,
          productNcm,
          command.productionDate,
          plannedQuantityMilli,
          command.quantityMilli,
          lossQuantityMilli,
          batchCode,
          command.expiresAt ?? null,
          totalCostCents,
          goodCostCents,
          lossCostCents,
          unitCostCents,
          lossReason,
          command.notes ?? "",
          entryMovementId,
          actor.id,
        ],
      )
    ).rows[0];

    for (const item of consumedItems) {
      await c.query(
        `INSERT INTO production_consumptions(
           id, production_order_id, component_id, component_name, component_unit,
           component_ncm, planned_quantity_milli, actual_quantity_milli,
           unit_cost_cents, total_cost_cents, stock_movement_id
         ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          item.id,
          opId,
          item.componentId,
          item.componentName,
          item.componentUnit,
          item.componentNcm,
          item.plannedMilli,
          item.actualMilli,
          item.unitCostCents,
          item.totalCostCents,
          item.stockMovementId,
        ],
      );
    }

    return {
      id: opId,
      orderNumber: Number(inserted.order_number),
      batchCode,
      plannedQuantityMilli,
      quantityMilli: command.quantityMilli,
      lossQuantityMilli,
      totalCostCents,
      goodCostCents,
      lossCostCents,
      unitCostCents,
      weightedCostCents,
    };
  }

  // production.reverse
  const op = (
    await c.query<{
      id: string;
      order_number: string;
      product_id: string;
      product_name: string;
      quantity_milli: string;
      batch_code: string;
      reversed_at: string | null;
    }>(
      "SELECT id, order_number, product_id, product_name, quantity_milli, batch_code, reversed_at FROM production_orders WHERE id=$1 FOR UPDATE",
      [command.productionOrderId],
    )
  ).rows[0];
  ensure(op, "Ordem de produção não encontrada.", 404);
  ensure(!op.reversed_at, "Esta ordem de produção já foi estornada.", 409);

  const opLabel = formatOpNumber(Number(op.order_number));
  const revFinishedReason =
    `Estorno ${opLabel} (${op.batch_code}): ${command.reason}`.slice(0, 240);
  // Retira do estoque de produto acabado (bloqueia se já foi vendido!)
  const revFinishedMovId = await repo.stock(
    op.product_id,
    -Number(op.quantity_milli),
    "estorno_producao_entrada",
    revFinishedReason,
  );

  const consumptions = (
    await c.query<{
      id: string;
      component_id: string;
      actual_quantity_milli: string;
    }>(
      "SELECT id, component_id, actual_quantity_milli FROM production_consumptions WHERE production_order_id=$1 FOR UPDATE",
      [op.id],
    )
  ).rows;

  for (const comp of consumptions) {
    const revCompMovId = await repo.stock(
      comp.component_id,
      Number(comp.actual_quantity_milli),
      "estorno_producao_consumo",
      revFinishedReason,
    );
    await c.query(
      "UPDATE production_consumptions SET reversal_stock_movement_id=$2 WHERE id=$1",
      [comp.id, revCompMovId],
    );
  }

  await c.query(
    `UPDATE production_orders
        SET reversed_at=now(), reversal_reason=$2, reversed_by=$3, reversal_stock_movement_id=$4
      WHERE id=$1`,
    [op.id, command.reason, actor.id, revFinishedMovId],
  );

  return {
    id: op.id,
    orderNumber: Number(op.order_number),
  };
}

export async function listProductionOrders(
  pool: Pool,
  filters: { from?: string; to?: string; productId?: string; status?: string },
): Promise<ProductionListResponse> {
  const today = businessDate(new Date());
  const from = filters.from ?? `${today.slice(0, 7)}-01`;
  const to = filters.to ?? today;

  const conditions: string[] = ["po.production_date BETWEEN $1 AND $2"];
  const params: unknown[] = [from, to];
  const addParam = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  if (filters.productId) {
    conditions.push(`po.product_id = ${addParam(filters.productId)}`);
  }
  if (filters.status === "ativas") {
    conditions.push("po.reversed_at IS NULL");
  } else if (filters.status === "estornadas") {
    conditions.push("po.reversed_at IS NOT NULL");
  }

  const { rows } = await pool.query(
    `SELECT po.*,
            u.name AS actor_name,
            ru.name AS reversed_by_name,
            (SELECT count(*)::int FROM production_consumptions pc WHERE pc.production_order_id = po.id) AS consumptions_count
       FROM production_orders po
       JOIN users u ON u.id = po.actor_id
       LEFT JOIN users ru ON ru.id = po.reversed_by
      WHERE ${conditions.join(" AND ")}
      ORDER BY po.production_date DESC, po.order_number DESC
      LIMIT 300`,
    params,
  );

  const mapped: ProductionOrderRow[] = rows.map((r) => {
    const planned = Number(r.planned_quantity_milli ?? r.quantity_milli);
    const qty = Number(r.quantity_milli);
    const loss = Number(r.loss_quantity_milli ?? 0);
    const yieldPct =
      planned > 0 ? Math.round((qty / planned) * 10000) / 100 : 100;
    return {
      id: String(r.id),
      order_number: Number(r.order_number),
      product_id: String(r.product_id),
      product_name: String(r.product_name),
      product_unit: String(r.product_unit) as "UN" | "KG" | "L",
      product_ncm: String(r.product_ncm ?? ""),
      production_date: toIsoDate(r.production_date),
      planned_quantity_milli: planned,
      quantity_milli: qty,
      loss_quantity_milli: loss,
      yield_pct: yieldPct,
      batch_code: String(r.batch_code ?? ""),
      expires_at: r.expires_at ? toIsoDate(r.expires_at) : null,
      total_cost_cents: Number(r.total_cost_cents),
      good_cost_cents: Number(r.good_cost_cents ?? r.total_cost_cents),
      loss_cost_cents: Number(r.loss_cost_cents ?? 0),
      unit_cost_cents: Number(r.unit_cost_cents),
      loss_reason: String(r.loss_reason ?? ""),
      notes: String(r.notes ?? ""),
      stock_movement_id: String(r.stock_movement_id),
      actor_id: String(r.actor_id),
      actor_name: String(r.actor_name),
      created_at: new Date(String(r.created_at)).toISOString(),
      reversed_at: r.reversed_at
        ? new Date(String(r.reversed_at)).toISOString()
        : null,
      reversal_reason: r.reversal_reason ? String(r.reversal_reason) : null,
      reversed_by: r.reversed_by ? String(r.reversed_by) : null,
      reversed_by_name: r.reversed_by_name ? String(r.reversed_by_name) : null,
      consumptions_count: Number(r.consumptions_count ?? 0),
    };
  });

  const active = mapped.filter((r) => !r.reversed_at);
  return {
    from,
    to,
    summary: {
      ordersCount: mapped.length,
      activeOrdersCount: active.length,
      reversedOrdersCount: mapped.length - active.length,
      totalPlannedUnitsMilli: active.reduce(
        (s, r) => s + r.planned_quantity_milli,
        0,
      ),
      totalProducedUnitsMilli: active.reduce((s, r) => s + r.quantity_milli, 0),
      totalLossUnitsMilli: active.reduce(
        (s, r) => s + r.loss_quantity_milli,
        0,
      ),
      totalProductionCostCents: active.reduce(
        (s, r) => s + r.total_cost_cents,
        0,
      ),
      totalGoodCostCents: active.reduce((s, r) => s + r.good_cost_cents, 0),
      totalLossCostCents: active.reduce((s, r) => s + r.loss_cost_cents, 0),
    },
    rows: mapped,
  };
}

export async function getProductionOrderDetail(
  pool: Pool,
  id: string,
): Promise<ProductionOrderDetailResponse> {
  const row = (
    await pool.query(
      `SELECT po.*, u.name AS actor_name, ru.name AS reversed_by_name
         FROM production_orders po
         JOIN users u ON u.id = po.actor_id
         LEFT JOIN users ru ON ru.id = po.reversed_by
        WHERE po.id=$1`,
      [id],
    )
  ).rows[0];
  ensure(row, "Ordem de produção não encontrada.", 404);

  const consumptions = (
    await pool.query(
      `SELECT * FROM production_consumptions
        WHERE production_order_id=$1
        ORDER BY component_name ASC`,
      [id],
    )
  ).rows.map(
    (c): ProductionConsumptionRow => ({
      id: String(c.id),
      production_order_id: String(c.production_order_id),
      component_id: String(c.component_id),
      component_name: String(c.component_name),
      component_unit: String(c.component_unit) as "UN" | "KG" | "L",
      component_ncm: String(c.component_ncm ?? ""),
      planned_quantity_milli: Number(c.planned_quantity_milli),
      actual_quantity_milli: Number(c.actual_quantity_milli),
      unit_cost_cents: Number(c.unit_cost_cents),
      total_cost_cents: Number(c.total_cost_cents),
      stock_movement_id: String(c.stock_movement_id),
      reversal_stock_movement_id: c.reversal_stock_movement_id
        ? String(c.reversal_stock_movement_id)
        : null,
    }),
  );

  const planned = Number(row.planned_quantity_milli ?? row.quantity_milli);
  const qty = Number(row.quantity_milli);
  const loss = Number(row.loss_quantity_milli ?? 0);
  const order: ProductionOrderRow = {
    id: String(row.id),
    order_number: Number(row.order_number),
    product_id: String(row.product_id),
    product_name: String(row.product_name),
    product_unit: String(row.product_unit) as "UN" | "KG" | "L",
    product_ncm: String(row.product_ncm ?? ""),
    production_date: toIsoDate(row.production_date),
    planned_quantity_milli: planned,
    quantity_milli: qty,
    loss_quantity_milli: loss,
    yield_pct: planned > 0 ? Math.round((qty / planned) * 10000) / 100 : 100,
    batch_code: String(row.batch_code ?? ""),
    expires_at: row.expires_at ? toIsoDate(row.expires_at) : null,
    total_cost_cents: Number(row.total_cost_cents),
    good_cost_cents: Number(row.good_cost_cents ?? row.total_cost_cents),
    loss_cost_cents: Number(row.loss_cost_cents ?? 0),
    unit_cost_cents: Number(row.unit_cost_cents),
    loss_reason: String(row.loss_reason ?? ""),
    notes: String(row.notes ?? ""),
    stock_movement_id: String(row.stock_movement_id),
    actor_id: String(row.actor_id),
    actor_name: String(row.actor_name),
    created_at: new Date(String(row.created_at)).toISOString(),
    reversed_at: row.reversed_at
      ? new Date(String(row.reversed_at)).toISOString()
      : null,
    reversal_reason: row.reversal_reason ? String(row.reversal_reason) : null,
    reversed_by: row.reversed_by ? String(row.reversed_by) : null,
    reversed_by_name: row.reversed_by_name
      ? String(row.reversed_by_name)
      : null,
    consumptions_count: consumptions.length,
  };

  return {
    order,
    consumptions,
    accounting: {
      debitAccount: "1.1.04.03 · Estoque de Produtos Acabados",
      goodAmountCents: order.good_cost_cents,
      lossDebitAccount: "3.2.02 · Perdas na Produção",
      lossAmountCents: order.loss_cost_cents,
      creditAccount: "1.1.04.02 · Estoque de Insumos / Matéria-Prima",
      amountCents: order.total_cost_cents,
      description: `${formatOpNumber(order.order_number)} · Produção de ${(order.quantity_milli / 1000).toLocaleString("pt-BR")} ${order.product_unit} boas${order.loss_quantity_milli > 0 ? ` + ${(order.loss_quantity_milli / 1000).toLocaleString("pt-BR")} ${order.product_unit} perda` : ""} de ${order.product_name} (${order.batch_code})`,
    },
  };
}
