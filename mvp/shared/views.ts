import type { DayReconciliation } from "./reconciliation.js";
import type { Actor, OrderItem, Payment } from "./domain.js";
export type ProductBarcode = {
  barcode: string;
  label: string;
};
export type Product = {
  id: string;
  code: string;
  name: string;
  price_cents: number;
  cost_cents?: number;
  quantity: string;
  unit: "UN" | "KG" | "L";
  active: boolean;
  stock_control: boolean;
  version: number;
  kind: "revenda" | "preparado" | "insumo" | "servico";
  route: "cozinha" | "balcao" | "nenhum";
  minimum_quantity: string;
  barcodes?: ProductBarcode[];
};
export type Order = {
  id: string;
  order_number: number;
  customer_id: string | null;
  customer_name: string | null;
  guest_name: string;
  table_number: number;
  items: OrderItem[];
  version: number;
};
export type Ticket = {
  id: string;
  order_number: number;
  station: "cozinha" | "balcao";
  order_id: string;
  table_number: number;
  status: "fila" | "preparo" | "pronto";
  items: Pick<OrderItem, "name" | "quantityMilli" | "note">[];
  version: number;
  created_at: string;
};
export type Shift = {
  id: string;
  operator_name: string;
  business_date: string;
  opening_cents: number;
  closed_at: string | null;
  counted_cents: number | null;
  expected_cents: number | null;
  difference_cents: number | null;
  reason: string | null;
  handover: string | null;
  version: number;
  retained_cents: number | null;
  remitted_cents: number | null;
  previous_shift_id: string | null;
  expected_opening_cents: number | null;
  opening_difference_cents: number | null;
  opening_reason: string | null;
};
export type Customer = {
  id: string;
  name: string;
  credit_limit_cents: number;
  debt_cents: number;
  version: number;
  active: boolean;
  phone: string;
  email: string;
  notes: string;
};
export type State = {
  actor: Actor;
  site: { name: string; issuer_cnpj: string | null };
  products: Product[];
  orders: Order[];
  tickets: Ticket[];
  shifts: Shift[];
  customers: Customer[];
  revision: number;
  recipes: { product_id: string; component_id: string; quantity: string }[];
};
export type Sale = {
  id: string;
  order_id: string;
  shift_id: string;
  total_cents: number;
  cash_cents: number;
  change_cents: number;
  credit_cents: number;
  credit_remaining_cents: number;
  created_at: string;
  reversed_at: string | null;
  snapshot: {
    items: OrderItem[];
    grossCents: number;
    serviceCents: number;
    totalCents: number;
    discountCents: number;
    tableNumber: number;
    orderNumber?: number;
    guestName?: string;
    customerId?: string;
  };
  payments: Payment[];
  access_key: string | null;
  document_id: string | null;
  fiscal_status: string | null;
  nfce_status?: "pending" | "authorized" | "rejected" | "cancelled" | "contingency" | null;
  nfce_series?: number | null;
  nfce_number?: number | null;
  nfce_protocol?: string | null;
  nfce_access_key?: string | null;
  nfce_xmotivo?: string | null;
  nfce_environment?: "homologacao" | "producao" | null;
  nfce_tp_emis?: number | null;
  nfce_cancel_protocol?: string | null;
};
export type SaleAdjustment = {
  id: string;
  sale_id: string;
  original_shift_id: string;
  adjustment_shift_id: string;
  business_date: string;
  kind: "estorno_pos_fechamento" | "estorno_com_fiado_recebido";
  cash_refund_cents: number;
  credit_cancelled_cents: number;
  credit_refunded_cents: number;
  credit_refund_method: "dinheiro" | "externo" | null;
  external_refund_reference: string | null;
  return_stock: boolean;
  reason: string;
  actor_name: string;
  sale_total_cents: number;
  created_at: string;
};
export type Report = {
  date: string;
  sales: Sale[];
  receipts: CreditReceipt[];
  closedShifts: ClosedShiftReport[];
  adjustments: SaleAdjustment[];
  summary: DayReconciliation & {
    salesCount: number;
    totalCents: number;
    goodsNetCents: number;
    serviceCents: number;
    fiscalPending: number;
  };
};

export type ClosedShiftReport = Pick<
  Shift,
  | "id"
  | "operator_name"
  | "opening_cents"
  | "expected_cents"
  | "counted_cents"
  | "difference_cents"
  | "retained_cents"
  | "remitted_cents"
  | "reason"
  | "handover"
> & {
  opened_at: string;
  closed_at: string;
  sales_cash_cents: number;
  credit_receipts_cash_cents: number;
  reversal_cash_cents: number;
  supply_cents: number;
  withdrawal_cents: number;
  other_cash_cents: number;
  computed_expected_cents: number;
};

export type ShiftConference = {
  id: string;
  shift_id: string;
  revision: number;
  reviewer_id: string;
  reviewer_name: string;
  status: "conferido" | "conferido_com_ajuste" | "divergencia_pendente";
  cash_counted_cents: number;
  retained_cents: number;
  remitted_cents: number;
  card_cents: number;
  pix_cents: number;
  credit_cents: number;
  notes: string;
  created_at: string;
};

export type ClosedShiftDetail = ClosedShiftReport & {
  business_date: string;
  expected_card_cents: number;
  expected_pix_cents: number;
  expected_credit_cents: number;
  conferences: ShiftConference[];
};

export type CreditReceipt = {
  id: string;
  customer_id: string;
  customer_name: string;
  shift_id: string;
  created_at: string;
  amount_cents: number;
  method: "dinheiro" | "cartao" | "pix";
  reference: string;
  allocations: { saleId: string; amountCents: number }[];
};
