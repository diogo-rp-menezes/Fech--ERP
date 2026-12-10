import { z } from "zod";

export const FINANCIAL_ACCOUNT_TYPES = [
  "conta_corrente",
  "poupanca",
  "cofre",
  "carteira_digital",
] as const;
export type FinancialAccountType = (typeof FINANCIAL_ACCOUNT_TYPES)[number];

export const FINANCIAL_ACCOUNT_TYPE_LABELS: Record<
  FinancialAccountType,
  string
> = {
  conta_corrente: "Conta Corrente",
  poupanca: "Poupança",
  cofre: "Cofre da Loja",
  carteira_digital: "Carteira Digital",
};

export const BANK_TRANSACTION_KINDS = [
  "saldo_inicial",
  "venda_pix",
  "liquidacao_cartao",
  "pagamento_fornecedor",
  "estorno_pagamento",
  "transferencia_entrada",
  "transferencia_saida",
  "deposito_caixa",
  "tarifa_bancaria",
  "ajuste_manual",
] as const;
export type BankTransactionKind = (typeof BANK_TRANSACTION_KINDS)[number];

export const BANK_TRANSACTION_KIND_LABELS: Record<BankTransactionKind, string> =
  {
    saldo_inicial: "Saldo inicial",
    venda_pix: "Venda PIX",
    liquidacao_cartao: "Liquidação cartão",
    pagamento_fornecedor: "Contas a Pagar",
    estorno_pagamento: "Estorno pagamento",
    transferencia_entrada: "Transferência (+)",
    transferencia_saida: "Transferência (-)",
    deposito_caixa: "Depósito do caixa",
    tarifa_bancaria: "Tarifa bancária",
    ajuste_manual: "Ajuste manual",
  };

export const MANUAL_TRANSACTION_KINDS = [
  "deposito_caixa",
  "tarifa_bancaria",
  "ajuste_manual",
] as const;
export type ManualTransactionKind = (typeof MANUAL_TRANSACTION_KINDS)[number];

export const financialAccountTypeSchema = z.enum(FINANCIAL_ACCOUNT_TYPES);
export const manualTransactionKindSchema = z.enum(MANUAL_TRANSACTION_KINDS);

export interface FinancialAccountRow {
  id: string;
  name: string;
  type: FinancialAccountType;
  bank_code: string;
  agency: string;
  account_number: string;
  pix_key: string;
  opening_balance_cents: number;
  opening_balance_date: string;
  current_balance_cents: number;
  is_default: boolean;
  active: boolean;
  notes: string;
  version: number;
  created_at: string;
}

export interface BankTransactionRow {
  id: string;
  account_id: string;
  account_name?: string;
  ledger_number: number;
  transaction_date: string;
  amount_cents: number;
  balance_after_cents: number;
  kind: BankTransactionKind;
  description: string;
  reference: string;
  payable_payment_id: string | null;
  shift_id: string | null;
  transfer_pair_id: string | null;
  reconciled_at: string | null;
  actor_id: string | null;
  actor_name: string | null;
  created_at: string;
}

export const COMMON_BANKS: readonly { code: string; name: string }[] = [
  { code: "336", name: "C6 Bank" },
  { code: "341", name: "Itaú Unibanco" },
  { code: "001", name: "Banco do Brasil" },
  { code: "237", name: "Bradesco" },
  { code: "033", name: "Santander" },
  { code: "104", name: "Caixa Econômica" },
  { code: "077", name: "Banco Inter" },
  { code: "260", name: "Nubank" },
  { code: "748", name: "Sicredi" },
  { code: "756", name: "Sicoob" },
  { code: "290", name: "PagBank" },
  { code: "323", name: "Mercado Pago" },
  { code: "197", name: "Stone" },
];
