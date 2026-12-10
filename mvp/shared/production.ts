export interface ProductionConsumptionRow {
  id: string;
  production_order_id: string;
  component_id: string;
  component_name: string;
  component_unit: "UN" | "KG" | "L";
  component_ncm: string;
  planned_quantity_milli: number;
  actual_quantity_milli: number;
  unit_cost_cents: number;
  total_cost_cents: number;
  stock_movement_id: string;
  reversal_stock_movement_id: string | null;
}

export interface ProductionOrderRow {
  id: string;
  order_number: number;
  product_id: string;
  product_name: string;
  product_unit: "UN" | "KG" | "L";
  product_ncm: string;
  production_date: string;
  planned_quantity_milli: number;
  quantity_milli: number;
  loss_quantity_milli: number;
  yield_pct: number;
  batch_code: string;
  expires_at: string | null;
  total_cost_cents: number;
  good_cost_cents: number;
  loss_cost_cents: number;
  unit_cost_cents: number;
  loss_reason: string;
  notes: string;
  stock_movement_id: string;
  actor_id: string;
  actor_name: string;
  created_at: string;
  reversed_at: string | null;
  reversal_reason: string | null;
  reversed_by: string | null;
  reversed_by_name: string | null;
  consumptions_count?: number;
}

export interface ProductionOrderDetailResponse {
  order: ProductionOrderRow;
  consumptions: ProductionConsumptionRow[];
  accounting: {
    debitAccount: string;
    goodAmountCents: number;
    lossDebitAccount: string;
    lossAmountCents: number;
    creditAccount: string;
    amountCents: number;
    description: string;
  };
}

export interface ProductionSummary {
  ordersCount: number;
  activeOrdersCount: number;
  reversedOrdersCount: number;
  totalPlannedUnitsMilli: number;
  totalProducedUnitsMilli: number;
  totalLossUnitsMilli: number;
  totalProductionCostCents: number;
  totalGoodCostCents: number;
  totalLossCostCents: number;
}

export interface ProductionListResponse {
  from: string;
  to: string;
  summary: ProductionSummary;
  rows: ProductionOrderRow[];
}

export function formatOpNumber(orderNumber: number): string {
  return `OP #${String(orderNumber).padStart(4, "0")}`;
}

export function calcPlannedMilli(
  recipeComponentQtyMilli: number,
  produceQtyMilli: number,
): number {
  return Number(
    (BigInt(recipeComponentQtyMilli) * BigInt(produceQtyMilli) + 500n) / 1000n,
  );
}
