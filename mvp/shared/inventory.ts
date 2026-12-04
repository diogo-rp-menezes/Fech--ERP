export type InventoryCount = {
  id: string;
  product_id: string;
  actor_id: string;
  unit: "UN" | "KG" | "L";
  baseline_milli: number;
  baseline_ledger: number;
  started_at: string;
  counted_at: string | null;
  received_at: string | null;
  quantity_milli: number | null;
  delta_milli: number | null;
  balance_after_milli: number | null;
  status: "counting" | "recorded" | "applied" | "cancelled";
  version: number;
  applied_at: string | null;
  reason: string | null;
  windowMovements: number;
  theoreticalMilli: number;
  proposedDeltaMilli: number | null;
  resultingMilli: number | null;
};
export type StockMovement = {
  id: string;
  ledger_number: number;
  recorded_at: string;
  quantity_milli: number;
  balance_milli: number;
  unit: string;
  kind: string;
  reason: string;
  order_id: string | null;
  actor_name: string | null;
};
export type InventoryView = {
  serverTime: string;
  counts: InventoryCount[];
};
