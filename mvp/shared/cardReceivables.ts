import { addDaysIsoDate } from "./paymentMethods.js";

export const RECEIVABLE_STATUSES = [
  "pendente",
  "liquidado",
  "antecipado",
  "estornado",
] as const;
export type ReceivableStatus = (typeof RECEIVABLE_STATUSES)[number];

export const RECEIVABLE_STATUS_LABELS: Record<ReceivableStatus, string> = {
  pendente: "A receber",
  liquidado: "Liquidado",
  antecipado: "Antecipado",
  estornado: "Estornado",
};

export interface CardReceivableRow {
  id: string;
  sale_id: string;
  payment_index: number;
  payment_method_id: string | null;
  payment_method_name: string;
  destination_account_id: string | null;
  destination_account_name: string | null;
  acquirer: string;
  brand: string;
  installment_number: number;
  installment_total: number;
  sale_date: string;
  expected_settlement_date: string;
  gross_cents: number;
  fee_bps: number;
  fee_cents: number;
  net_cents: number;
  nsu_reference: string;
  status: ReceivableStatus;
  settled_at: string | null;
  settled_date: string | null;
  settled_amount_cents: number | null;
  anticipation_fee_cents: number;
  bank_transaction_id: string | null;
  version: number;
  created_at: string;
}

export interface CardReceivablesSummary {
  dueTodayCents: number;
  dueTodayCount: number;
  next7DaysCents: number;
  next7DaysCount: number;
  totalPendingNetCents: number;
  totalPendingGrossCents: number;
  totalPendingCount: number;
  periodFeesCents: number;
  periodSettledCents: number;
}

/**
 * Divide um pagamento de cartão em N parcelas com distribuição exata de centavos
 * (sem perda de arredondamento) e datas de liquidação espaçadas a cada 30 dias.
 */
export function buildCardReceivableInstallments(params: {
  grossCents: number;
  feeCents: number;
  installments: number;
  firstSettlementDate: string;
}): Array<{
  installmentNumber: number;
  installmentTotal: number;
  expectedSettlementDate: string;
  grossCents: number;
  feeCents: number;
  netCents: number;
}> {
  const n = Math.max(1, Math.trunc(params.installments));
  const baseGross = Math.floor(params.grossCents / n);
  const remGross = params.grossCents - baseGross * n;
  const baseFee = Math.floor(params.feeCents / n);
  const remFee = params.feeCents - baseFee * n;

  const out = [];
  for (let i = 0; i < n; i++) {
    const gross = baseGross + (i === 0 ? remGross : 0);
    const fee = Math.min(gross, baseFee + (i === 0 ? remFee : 0));
    out.push({
      installmentNumber: i + 1,
      installmentTotal: n,
      expectedSettlementDate:
        i === 0
          ? params.firstSettlementDate
          : addDaysIsoDate(params.firstSettlementDate, i * 30),
      grossCents: gross,
      feeCents: fee,
      netCents: Math.max(0, gross - fee),
    });
  }
  return out;
}
