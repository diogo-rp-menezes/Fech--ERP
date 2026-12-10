import { z } from "zod";

export const PAYABLE_CATEGORIES = [
  "fornecedores",
  "insumos",
  "aluguel",
  "energia_agua",
  "folha_equipe",
  "impostos",
  "manutencao",
  "servicos",
  "marketing",
  "outros",
] as const;
export type PayableCategory = (typeof PAYABLE_CATEGORIES)[number];

export const PAYABLE_CATEGORY_LABELS: Record<PayableCategory, string> = {
  fornecedores: "Fornecedores / Mercadorias",
  insumos: "Insumos e Estoque",
  aluguel: "Aluguel e Condomínio",
  energia_agua: "Energia, Água e Gás",
  folha_equipe: "Folha e Equipe",
  impostos: "Impostos e Taxas",
  manutencao: "Manutenção e Equipamentos",
  servicos: "Serviços e Sistemas",
  marketing: "Marketing e Divulgação",
  outros: "Outras Despesas",
};

export const PAYABLE_STATUSES = [
  "aberto",
  "parcial",
  "pago",
  "cancelado",
] as const;
export type PayableStatus = (typeof PAYABLE_STATUSES)[number];

export const PAYABLE_STATUS_LABELS: Record<PayableStatus, string> = {
  aberto: "Em aberto",
  parcial: "Pago parcial",
  pago: "Pago",
  cancelado: "Cancelado",
};

export const PAYABLE_METHODS = [
  "dinheiro",
  "pix",
  "transferencia",
  "boleto",
  "cartao",
  "outros",
] as const;
export type PayableMethod = (typeof PAYABLE_METHODS)[number];

export const PAYABLE_METHOD_LABELS: Record<PayableMethod, string> = {
  dinheiro: "Dinheiro",
  pix: "PIX",
  transferencia: "Transferência / TED",
  boleto: "Boleto bancário",
  cartao: "Cartão corporativo",
  outros: "Outros",
};

export const payableCategorySchema = z.enum(PAYABLE_CATEGORIES);
export const payableStatusSchema = z.enum(PAYABLE_STATUSES);
export const payableMethodSchema = z.enum(PAYABLE_METHODS);

export interface SupplierRow {
  id: string;
  name: string;
  trade_name: string;
  cnpj: string | null;
  phone: string;
  email: string;
  default_term_days: number;
  notes: string;
  active: boolean;
  version: number;
  created_at: string;
  open_payables_count?: number;
  open_balance_cents?: number;
}

export interface PayableRow {
  id: string;
  supplier_id: string | null;
  supplier_name: string;
  supplier_cnpj: string | null;
  purchase_id: string | null;
  document_number: string;
  description: string;
  category: PayableCategory;
  installment_number: number;
  installment_total: number;
  issue_date: string;
  due_date: string;
  amount_cents: number;
  paid_cents: number;
  remaining_cents: number;
  status: PayableStatus;
  notes: string;
  cancelled_at: string | null;
  cancel_reason: string | null;
  actor_id: string;
  actor_name?: string;
  version: number;
  created_at: string;
  is_overdue: boolean;
  is_due_today: boolean;
  is_due_soon: boolean;
  days_until_due: number;
}

export interface PayablePaymentRow {
  id: string;
  payable_id: string;
  amount_cents: number;
  method: PayableMethod;
  paid_date: string;
  reference: string;
  notes: string;
  shift_id: string | null;
  cash_movement_id: string | null;
  financial_account_id?: string | null;
  financial_account_name?: string | null;
  bank_transaction_id?: string | null;
  actor_id: string;
  actor_name: string;
  created_at: string;
  reversed_at: string | null;
  reversal_reason: string | null;
  reversed_by: string | null;
  reversed_by_name: string | null;
  reversal_shift_id: string | null;
  reversal_cash_movement_id: string | null;
}

export interface PayableDetailResponse {
  payable: PayableRow;
  payments: PayablePaymentRow[];
}

export interface PayablesSummary {
  referenceDate: string;
  openCount: number;
  openTotalCents: number;
  overdueCount: number;
  overdueTotalCents: number;
  dueTodayCount: number;
  dueTodayTotalCents: number;
  dueNext7DaysCount: number;
  dueNext7DaysTotalCents: number;
  paidThisMonthCount: number;
  paidThisMonthCents: number;
}

export interface PayablesListResponse {
  referenceDate: string;
  summary: PayablesSummary;
  rows: PayableRow[];
}

export interface PurchaseInstallmentPreview {
  number: number;
  dueDate: string;
  amountCents: number;
  documentNumber: string;
}

export interface PurchasePayableCandidate {
  purchaseId: string;
  accessKey: string;
  supplierName: string;
  issuerCnpj: string;
  issuedDate: string;
  totalCents: number;
  documentNumber: string;
  alreadyLinked: boolean;
  installments: PurchaseInstallmentPreview[];
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split("-").map(Number);
  const [y2, m2, d2] = toIso.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export function buildInstallments(
  totalCents: number,
  count: number,
  firstDueDate: string,
  intervalDays = 30,
): { installmentNumber: number; installmentTotal: number; dueDate: string; amountCents: number }[] {
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  const result = [];
  for (let i = 0; i < count; i++) {
    result.push({
      installmentNumber: i + 1,
      installmentTotal: count,
      dueDate: i === 0 ? firstDueDate : addDaysIso(firstDueDate, intervalDays * i),
      amountCents: base + (i === 0 ? remainder : 0),
    });
  }
  return result;
}

export function formatCnpj(cnpj: string | null | undefined): string {
  if (!cnpj) return "";
  const d = cnpj.replace(/\D/g, "");
  if (d.length !== 14) return cnpj;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}
