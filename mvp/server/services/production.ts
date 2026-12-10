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
  type ProductionStatus,
} from "../../shared/production.js";
import type { OperationRepository } from "../repositories/OperationRepository.js";

type ProductionCommand = Extract<
  Command,
  {
    type:
      | "production.create"
      | "production.complete"
      | "production.cancel"
      | "production.reverse";
  }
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

function hydrateOrder(r: Record<string, unknown>): ProductionOrderRow {
  const status = String(r.status ?? "concluida") as ProductionStatus;
  const planned = Number(r.planned_quantity_milli ?? r.quantity_milli ?? 0);
  const qty = Number(r.quantity_milli ?? 0);
  const loss = Number(r.loss_quantity_milli ?? 0);
  const yieldPct =
    status === "concluida" || status === "estornada"
      ? planned > 0
        ? Math.round((qty / planned) * 10000) / 100
        : 100
      : 0;
  return {
    id: String(r.id),
    order_number: Number(r.order_number),
    status,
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
    total_cost_cents: Number(r.total_cost_cents ?? 0),
    good_cost_cents: Number(r.good_cost_cents ?? 0),
    loss_cost_cents: Number(r.loss_cost_cents ?? 0),
    unit_cost_cents: Number(r.unit_cost_cents ?? 0),
    loss_reason: String(r.loss_reason ?? ""),
    notes: String(r.notes ?? ""),
    stock_movement_id: r.stock_movement_id ? String(r.stock_movement_id) : null,
    actor_id: String(r.actor_id),
    actor_name: String(r.actor_name),
    created_at: new Date(String(r.created_at)).toISOString(),
    completed_at: r.completed_at
      ? new Date(String(r.completed_at)).toISOString()
      : null,
    completed_by: r.completed_by ? String(r.completed_by) : null,
    completed_by_name: r.completed_by_name ? String(r.completed_by_name) : null,
    cancelled_at: r.cancelled_at
      ? new Date(String(r.cancelled_at)).toISOString()
      : null,
    cancel_reason: String(r.cancel_reason ?? ""),
    cancelled_by: r.cancelled_by ? String(r.cancelled_by) : null,
    cancelled_by_name: r.cancelled_by_name ? String(r.cancelled_by_name) : null,
    reversed_at: r.reversed_at
      ? new Date(String(r.reversed_at)).toISOString()
      : null,
    reversal_reason: r.reversal_reason ? String(r.reversal_reason) : null,
    reversed_by: r.reversed_by ? String(r.reversed_by) : null,
    reversed_by_name: r.reversed_by_name ? String(r.reversed_by_name) : null,
    consumptions_count: Number(r.consumptions_count ?? 0),
  };
}

export async function handleProduction(
  repo: OperationRepository,
  actor: Actor,
  command: ProductionCommand,
): Promise<{ id: string; [key: string]: unknown }> {
  const c = repo.client;

  // 1. Abertura de OP (status = 'em_producao' — sem baixar estoque ainda)
  if (command.type === "production.create") {
    const product = await repo.one("products", command.productId);
    ensure(product.active, "Produto inativo não pode ser produzido.");
    ensure(
      product.kind === "preparado" && product.stock_control,
      "Somente produtos do tipo Preparado com controle de estoque próprio podem gerar Ordem de Produção.",
    );
    ensure(
      product.unit !== "UN" || command.plannedQuantityMilli % 1000 === 0,
      "Produto em UN exige quantidade prevista inteira.",
    );

    const parts = (
      await c.query<{ component_id: string }>(
        "SELECT component_id FROM recipe_components WHERE product_id=$1",
        [product.id],
      )
    ).rows;
    ensure(
      parts.length > 0,
      "Configure a ficha técnica deste produto antes de abrir uma ordem de produção.",
    );

    const opId = randomUUID();
    const batchCode =
      command.batchCode?.trim() ||
      `LOTE-${command.productionDate.replaceAll("-", "")}`;
    const productNcm = await latestNcm(c, product.id);

    const inserted = (
      await c.query<{ order_number: string }>(
        `INSERT INTO production_orders(
           id, status, product_id, product_name, product_unit, product_ncm,
           production_date, planned_quantity_milli, quantity_milli, loss_quantity_milli,
           batch_code, expires_at,
           total_cost_cents, good_cost_cents, loss_cost_cents, unit_cost_cents,
           loss_reason, notes,
           stock_movement_id, actor_id, command_id
         ) VALUES(
           $1,'em_producao',$2,$3,$4,$5,$6,$7,0,0,$8,$9,0,0,0,0,'',$10,NULL,$11,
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
          command.plannedQuantityMilli,
          batchCode,
          command.expiresAt ?? null,
          command.notes ?? "",
          actor.id,
        ],
      )
    ).rows[0];

    return {
      id: opId,
      orderNumber: Number(inserted.order_number),
      status: "em_producao",
      batchCode,
      plannedQuantityMilli: command.plannedQuantityMilli,
    };
  }

  // 2. Finalização / Apontamento de Entrega (baixa insumos + entra boas + registra perda 3.2.02)
  if (command.type === "production.complete") {
    const op = (
      await c.query<{
        id: string;
        order_number: string;
        status: string;
        product_id: string;
        product_name: string;
        product_unit: string;
        planned_quantity_milli: string;
        batch_code: string;
        expires_at: string | null;
        notes: string;
      }>(
        `SELECT id, order_number, status, product_id, product_name, product_unit,
                planned_quantity_milli, batch_code, expires_at, notes
           FROM production_orders
          WHERE id=$1 FOR UPDATE`,
        [command.productionOrderId],
      )
    ).rows[0];
    ensure(op, "Ordem de produção não encontrada.", 404);
    ensure(
      op.status === "em_producao",
      "Somente ordens em produção podem ser finalizadas.",
      409,
    );

    const product = await repo.one("products", op.product_id);
    ensure(product.active, "Produto inativo não pode receber produção.");

    const plannedQuantityMilli = safeInt(Number(op.planned_quantity_milli));
    const deliveredMilli = command.deliveredQuantityMilli;
    ensure(
      product.unit !== "UN" || deliveredMilli % 1000 === 0,
      "Produto em UN exige quantidade entregue inteira.",
    );
    ensure(
      deliveredMilli <= plannedQuantityMilli,
      "A quantidade entregue não pode ultrapassar a quantidade prevista da ordem.",
    );
    const lossQuantityMilli = safeInt(plannedQuantityMilli - deliveredMilli);
    const lossReason = (command.lossReason ?? "").trim();
    if (lossQuantityMilli > 0) {
      ensure(
        lossReason.length >= 5,
        "Informe o motivo da perda na produção (mínimo 5 caracteres).",
      );
    }

    const parts = (
      await c.query<{ component_id: string; quantity: string }>(
        "SELECT component_id, quantity FROM recipe_components WHERE product_id=$1 ORDER BY component_id",
        [product.id],
      )
    ).rows;
    ensure(
      parts.length > 0,
      "Ficha técnica não encontrada para este produto.",
    );

    const overrides = new Map<string, number>();
    for (const ov of command.consumptions ?? []) {
      ensure(!overrides.has(ov.componentId), "Insumo duplicado na lista de consumo.");
      overrides.set(ov.componentId, ov.actualQuantityMilli);
    }

    const opLabel = formatOpNumber(Number(op.order_number));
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
      const plannedCompMilli = calcPlannedMilli(
        recipeMilli,
        plannedQuantityMilli,
      );
      ensure(
        plannedCompMilli > 0,
        `Quantidade prevista inválida para ${component.name}.`,
      );
      const actualMilli = overrides.get(component.id) ?? plannedCompMilli;
      ensure(
        actualMilli > 0,
        `Quantidade consumida inválida para ${component.name}.`,
      );
      ensure(
        component.unit !== "UN" || actualMilli % 1000 === 0,
        `Insumo em UN exige quantidade inteira: ${component.name}`,
      );

      const compUnitCost = safeInt(Number(component.cost_cents));
      const compTotalCost = lineTotal(compUnitCost, actualMilli);
      totalCostCents = safeInt(totalCostCents + compTotalCost);

      const compNcm = await latestNcm(c, component.id);
      const consumeReason =
        `Consumo ${opLabel} (${op.batch_code}): ${product.name}`.slice(0, 240);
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
        plannedMilli: plannedCompMilli,
        actualMilli,
        unitCostCents: compUnitCost,
        totalCostCents: compTotalCost,
        stockMovementId,
      });
    }

    // Rateio exato de custo (CPC 16): perdas/refugos vão para 3.2.02 sem inflar custo do acabado
    const goodCostCents =
      lossQuantityMilli === 0
        ? totalCostCents
        : safeInt(
            Number(
              (BigInt(totalCostCents) * BigInt(deliveredMilli) +
                BigInt(Math.floor(plannedQuantityMilli / 2))) /
                BigInt(plannedQuantityMilli),
            ),
          );
    const lossCostCents = safeInt(totalCostCents - goodCostCents);
    const unitCostCents = safeInt(
      Number(
        (BigInt(goodCostCents) * 1000n +
          BigInt(Math.floor(deliveredMilli / 2))) /
          BigInt(deliveredMilli),
      ),
    );

    const currentMilli = Math.round(Number(product.quantity) * 1000);
    const prevCostCents = safeInt(Number(product.cost_cents));
    const weightedCostCents = safeInt(
      Number(
        (BigInt(currentMilli) * BigInt(prevCostCents) +
          BigInt(deliveredMilli) * BigInt(unitCostCents) +
          BigInt(Math.floor((currentMilli + deliveredMilli) / 2))) /
          BigInt(currentMilli + deliveredMilli),
      ),
    );
    await c.query("UPDATE products SET cost_cents=$2 WHERE id=$1", [
      product.id,
      weightedCostCents,
    ]);

    const entryReason =
      `Entrada ${opLabel} (${op.batch_code}): ${product.name}`.slice(0, 240);
    const entryMovementId = await repo.stock(
      product.id,
      deliveredMilli,
      "producao_entrada",
      entryReason,
    );

    await c.query(
      `UPDATE production_orders
          SET status='concluida',
              quantity_milli=$2,
              loss_quantity_milli=$3,
              total_cost_cents=$4,
              good_cost_cents=$5,
              loss_cost_cents=$6,
              unit_cost_cents=$7,
              loss_reason=$8,
              expires_at=$9,
              notes=$10,
              stock_movement_id=$11,
              completed_at=now(),
              completed_by=$12
        WHERE id=$1`,
      [
        op.id,
        deliveredMilli,
        lossQuantityMilli,
        totalCostCents,
        goodCostCents,
        lossCostCents,
        unitCostCents,
        lossReason,
        command.expiresAt !== undefined ? command.expiresAt : op.expires_at,
        command.notes !== undefined ? command.notes : op.notes,
        entryMovementId,
        actor.id,
      ],
    );

    for (const item of consumedItems) {
      await c.query(
        `INSERT INTO production_consumptions(
           id, production_order_id, component_id, component_name, component_unit,
           component_ncm, planned_quantity_milli, actual_quantity_milli,
           unit_cost_cents, total_cost_cents, stock_movement_id
         ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          item.id,
          op.id,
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
      id: op.id,
      orderNumber: Number(op.order_number),
      status: "concluida",
      plannedQuantityMilli,
      quantityMilli: deliveredMilli,
      lossQuantityMilli,
      totalCostCents,
      goodCostCents,
      lossCostCents,
      unitCostCents,
      weightedCostCents,
    };
  }

  // 3. Cancelamento de OP ainda em produção (sem movimento de estoque)
  if (command.type === "production.cancel") {
    const op = (
      await c.query<{ id: string; order_number: string; status: string }>(
        "SELECT id, order_number, status FROM production_orders WHERE id=$1 FOR UPDATE",
        [command.productionOrderId],
      )
    ).rows[0];
    ensure(op, "Ordem de produção não encontrada.", 404);
    ensure(
      op.status === "em_producao",
      "Somente ordens em produção podem ser canceladas. Para ordens concluídas, utilize Estornar.",
      409,
    );
    await c.query(
      `UPDATE production_orders
          SET status='cancelada', cancelled_at=now(), cancel_reason=$2, cancelled_by=$3
        WHERE id=$1`,
      [op.id, command.reason, actor.id],
    );
    return {
      id: op.id,
      orderNumber: Number(op.order_number),
      status: "cancelada",
    };
  }

  // 4. Estorno de OP já concluída (reverte acabado + devolve insumos)
  const op = (
    await c.query<{
      id: string;
      order_number: string;
      status: string;
      product_id: string;
      quantity_milli: string;
      batch_code: string;
    }>(
      "SELECT id, order_number, status, product_id, quantity_milli, batch_code FROM production_orders WHERE id=$1 FOR UPDATE",
      [command.productionOrderId],
    )
  ).rows[0];
  ensure(op, "Ordem de produção não encontrada.", 404);
  ensure(
    op.status === "concluida",
    "Somente ordens concluídas podem ser estornadas.",
    409,
  );

  const opLabel = formatOpNumber(Number(op.order_number));
  const revReason =
    `Estorno ${opLabel} (${op.batch_code}): ${command.reason}`.slice(0, 240);
  const revFinishedMovId = await repo.stock(
    op.product_id,
    -Number(op.quantity_milli),
    "estorno_producao_entrada",
    revReason,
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
      revReason,
    );
    await c.query(
      "UPDATE production_consumptions SET reversal_stock_movement_id=$2 WHERE id=$1",
      [comp.id, revCompMovId],
    );
  }

  await c.query(
    `UPDATE production_orders
        SET status='estornada', reversed_at=now(), reversal_reason=$2, reversed_by=$3, reversal_stock_movement_id=$4
      WHERE id=$1`,
    [op.id, command.reason, actor.id, revFinishedMovId],
  );

  return {
    id: op.id,
    orderNumber: Number(op.order_number),
    status: "estornada",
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
  if (
    filters.status === "em_producao" ||
    filters.status === "concluida" ||
    filters.status === "cancelada" ||
    filters.status === "estornada"
  ) {
    conditions.push(`po.status = ${addParam(filters.status)}`);
  }

  const { rows } = await pool.query(
    `SELECT po.*,
            u.name AS actor_name,
            cu.name AS completed_by_name,
            xu.name AS cancelled_by_name,
            ru.name AS reversed_by_name,
            (SELECT count(*)::int FROM production_consumptions pc WHERE pc.production_order_id = po.id) AS consumptions_count
       FROM production_orders po
       JOIN users u ON u.id = po.actor_id
       LEFT JOIN users cu ON cu.id = po.completed_by
       LEFT JOIN users xu ON xu.id = po.cancelled_by
       LEFT JOIN users ru ON ru.id = po.reversed_by
      WHERE ${conditions.join(" AND ")}
      ORDER BY
        CASE WHEN po.status = 'em_producao' THEN 0 ELSE 1 END ASC,
        po.production_date DESC,
        po.order_number DESC
      LIMIT 300`,
    params,
  );

  const mapped = rows.map(hydrateOrder);
  const inProgress = mapped.filter((r) => r.status === "em_producao");
  const completed = mapped.filter((r) => r.status === "concluida");
  const cancelled = mapped.filter((r) => r.status === "cancelada");
  const reversed = mapped.filter((r) => r.status === "estornada");

  return {
    from,
    to,
    summary: {
      ordersCount: mapped.length,
      inProgressOrdersCount: inProgress.length,
      activeOrdersCount: completed.length,
      cancelledOrdersCount: cancelled.length,
      reversedOrdersCount: reversed.length,
      totalPlannedUnitsMilli: completed.reduce(
        (s, r) => s + r.planned_quantity_milli,
        0,
      ),
      totalProducedUnitsMilli: completed.reduce(
        (s, r) => s + r.quantity_milli,
        0,
      ),
      totalLossUnitsMilli: completed.reduce(
        (s, r) => s + r.loss_quantity_milli,
        0,
      ),
      totalProductionCostCents: completed.reduce(
        (s, r) => s + r.total_cost_cents,
        0,
      ),
      totalGoodCostCents: completed.reduce((s, r) => s + r.good_cost_cents, 0),
      totalLossCostCents: completed.reduce((s, r) => s + r.loss_cost_cents, 0),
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
      `SELECT po.*,
              u.name AS actor_name,
              cu.name AS completed_by_name,
              xu.name AS cancelled_by_name,
              ru.name AS reversed_by_name
         FROM production_orders po
         JOIN users u ON u.id = po.actor_id
         LEFT JOIN users cu ON cu.id = po.completed_by
         LEFT JOIN users xu ON xu.id = po.cancelled_by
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

  const order = hydrateOrder({ ...row, consumptions_count: consumptions.length });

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
