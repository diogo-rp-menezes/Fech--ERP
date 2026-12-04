import type { PoolClient } from "pg";
import type { Command } from "../../shared/commands.js";
import { ensure, type Actor } from "../../shared/domain.js";
import { OperationRepository } from "../repositories/OperationRepository.js";
import type { InventoryCount } from "../../shared/inventory.js";

type CountRow = Pick<
  InventoryCount,
  | "id"
  | "product_id"
  | "baseline_milli"
  | "baseline_ledger"
  | "quantity_milli"
  | "delta_milli"
  | "balance_after_milli"
  | "status"
> & { started_at: Date | string; counted_at: Date | string | null };

export async function inventoryPreview(c: PoolClient, row: CountRow) {
  if (row.status === "applied")
    return {
      theoreticalMilli: row.quantity_milli! - row.delta_milli!,
      proposedDeltaMilli: row.delta_milli,
      resultingMilli: row.balance_after_milli,
      windowMovements: 0,
    };
  const movements = (
    await c.query(
      `SELECT quantity,kind,recorded_at FROM stock_movements
      WHERE product_id=$1 AND ledger_number>$2 ORDER BY ledger_number`,
      [row.product_id, row.baseline_ledger],
    )
  ).rows;
  const ended = row.counted_at
    ? new Date(row.counted_at).getTime()
    : Date.now();
  const start = new Date(row.started_at).getTime();
  const windowMovements = movements.filter(
    (m) =>
      new Date(m.recorded_at).getTime() >= start - 5000 &&
      new Date(m.recorded_at).getTime() <= ended + 5000,
  ).length;
  const beforeEnd = movements.filter(
    (m) => new Date(m.recorded_at).getTime() <= ended,
  );
  const theoreticalMilli =
    row.baseline_milli +
    beforeEnd.reduce(
      (sum, m) => sum + Math.round(Number(m.quantity) * 1000),
      0,
    );
  const proposedDeltaMilli =
    row.quantity_milli === null ? null : row.quantity_milli - theoreticalMilli;
  const current = (
    await c.query("SELECT quantity FROM products WHERE id=$1", [row.product_id])
  ).rows[0];
  return {
    windowMovements,
    theoreticalMilli,
    proposedDeltaMilli,
    resultingMilli:
      proposedDeltaMilli === null
        ? null
        : Math.round(Number(current.quantity) * 1000) + proposedDeltaMilli,
  };
}

export async function handleInventory(
  repo: OperationRepository,
  actor: Actor,
  command: Extract<
    Command,
    {
      type:
        | "inventory.start"
        | "inventory.record"
        | "inventory.apply"
        | "inventory.cancel";
    }
  >,
): Promise<{ id: string; [key: string]: unknown }> {
  const c = repo.client;
  if (command.type === "inventory.start") {
    const p = await repo.one("products", command.productId);
    repo.version(p, command.expectedVersion);
    ensure(
      p.active && p.stock_control,
      "Produto deve estar ativo e controlar estoque.",
    );
    ensure(
      !(
        await c.query(
          "SELECT 1 FROM inventory_counts WHERE product_id=$1 AND status IN ('counting','recorded')",
          [p.id],
        )
      ).rowCount,
      "Existe contagem em andamento para este produto.",
      409,
    );
    ensure(
      !(
        await c.query("SELECT 1 FROM inventory_counts WHERE id=$1", [
          command.countId,
        ])
      ).rowCount,
      "Identidade de contagem já utilizada.",
      409,
    );
    await c.query(
      `INSERT INTO inventory_counts(id,product_id,actor_id,unit,baseline_milli,baseline_ledger)
      SELECT $1,$2,$3,$4,$5,COALESCE(MAX(ledger_number),0) FROM stock_movements WHERE product_id=$2`,
      [
        command.countId,
        p.id,
        actor.id,
        p.unit,
        Math.round(Number(p.quantity) * 1000),
      ],
    );
    return { id: command.countId };
  }
  const count = (
    await c.query("SELECT * FROM inventory_counts WHERE id=$1 FOR UPDATE", [
      command.countId,
    ])
  ).rows[0];
  ensure(count, "Contagem não encontrada.", 404);
  repo.version(count, command.expectedVersion);
  ensure(
    ["counting", "recorded"].includes(count.status),
    "Contagem já aplicada ou cancelada.",
    409,
  );
  if (command.type === "inventory.cancel") {
    await c.query(
      "UPDATE inventory_counts SET status='cancelled',reason=$2,version=version+1 WHERE id=$1",
      [count.id, command.reason],
    );
    return { id: count.id };
  }
  const p = await repo.one("products", count.product_id);
  ensure(
    p.unit === count.unit && p.stock_control && p.active,
    "Unidade ou situação do produto mudou. Cancele e faça nova contagem.",
    409,
  );
  if (command.type === "inventory.record") {
    ensure(count.status === "counting", "Contagem já recebida.", 409);
    const now = Date.now(),
      end = Date.parse(command.countedAt),
      start = new Date(count.started_at).getTime();
    ensure(
      end >= start - 1000 &&
        end <= now &&
        end - start <= 86400000 &&
        now - start <= 86400000,
      "Horário da contagem inválido ou referência com mais de 24 horas. Reconte.",
    );
    ensure(
      p.unit !== "UN" || command.quantityMilli % 1000 === 0,
      "Produto UN exige quantidade inteira.",
    );
    await c.query(
      "UPDATE inventory_counts SET counted_at=$2,received_at=clock_timestamp(),quantity_milli=$3,status='recorded',version=version+1 WHERE id=$1",
      [count.id, command.countedAt, command.quantityMilli],
    );
    return { id: count.id };
  }
  ensure(
    count.status === "recorded",
    "Sincronize a contagem antes de aplicar.",
  );
  ensure(
    Date.now() - new Date(count.started_at).getTime() <= 86400000,
    "Referência com mais de 24 horas. Reconte.",
  );
  const preview = await inventoryPreview(c, count);
  ensure(
    preview.windowMovements === 0,
    "Houve movimento durante a janela da contagem. Cancele e faça recontagem.",
    409,
  );
  const subsequentCount = (
    await c.query(
      "SELECT 1 FROM stock_movements WHERE product_id=$1 AND ledger_number>$2 AND kind IN ('contagem','inventario')",
      [p.id, count.baseline_ledger],
    )
  ).rowCount;
  ensure(
    !subsequentCount,
    "Outra contagem alterou o saldo. Faça recontagem.",
    409,
  );
  ensure(
    preview.resultingMilli! >= 0,
    "O ajuste deixaria saldo negativo. Confira os movimentos e reconte.",
    409,
  );
  await repo.stock(
    p.id,
    preview.proposedDeltaMilli!,
    "inventario",
    command.reason,
  );
  const movement = (
    await c.query(
      "SELECT id FROM stock_movements WHERE product_id=$1 ORDER BY ledger_number DESC LIMIT 1",
      [p.id],
    )
  ).rows[0];
  await c.query(
    "UPDATE inventory_counts SET status='applied',delta_milli=$2,applied_at=clock_timestamp(),reason=$3,movement_id=$4,balance_after_milli=$5,version=version+1 WHERE id=$1",
    [
      count.id,
      preview.proposedDeltaMilli,
      command.reason,
      movement.id,
      preview.resultingMilli,
    ],
  );
  return {
    id: count.id,
    deltaMilli: preview.proposedDeltaMilli,
    balanceMilli: preview.resultingMilli,
  };
}
