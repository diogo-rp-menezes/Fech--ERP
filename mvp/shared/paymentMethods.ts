import { z } from "zod";
import type { Payment } from "./domain.js";

export const PAYMENT_TYPES = [
  "dinheiro",
  "pix",
  "debito",
  "credito",
  "vale_alimentacao",
  "vale_refeicao",
  "fiado",
  "outros",
] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  dinheiro: "Dinheiro",
  pix: "PIX",
  debito: "Cartão de Débito",
  credito: "Cartão de Crédito",
  vale_alimentacao: "Vale Alimentação",
  vale_refeicao: "Vale Refeição",
  fiado: "Fiado / Conta Cliente",
  outros: "Outros",
};

export const SEFAZ_TPAG_CODES = [
  "01",
  "03",
  "04",
  "05",
  "10",
  "11",
  "17",
  "20",
  "99",
] as const;
export type SefazTpag = (typeof SEFAZ_TPAG_CODES)[number];

export const SEFAZ_TPAG_LABELS: Record<SefazTpag, string> = {
  "01": "01 · Dinheiro",
  "03": "03 · Cartão de Crédito",
  "04": "04 · Cartão de Débito",
  "05": "05 · Crédito Loja (Fiado)",
  "10": "10 · Vale Alimentação",
  "11": "11 · Vale Refeição",
  "17": "17 · PIX Dinâmico",
  "20": "20 · PIX Estático",
  "99": "99 · Outros",
};

export const CARD_BRANDS = [
  "visa",
  "mastercard",
  "elo",
  "amex",
  "hipercard",
  "alelo",
  "sodexo",
  "ticket",
  "vr",
  "cabal",
  "outros",
] as const;
export type CardBrand = (typeof CARD_BRANDS)[number];

export const CARD_BRAND_LABELS: Record<CardBrand, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  elo: "Elo",
  amex: "American Express",
  hipercard: "Hipercard",
  alelo: "Alelo",
  sodexo: "Sodexo / Pluxee",
  ticket: "Ticket",
  vr: "VR Benefícios",
  cabal: "Cabal",
  outros: "Outra bandeira",
};

export const CARD_BRAND_SEFAZ_TBAND: Record<CardBrand, string> = {
  visa: "01",
  mastercard: "02",
  amex: "03",
  elo: "06",
  hipercard: "07",
  cabal: "09",
  alelo: "99",
  sodexo: "99",
  ticket: "99",
  vr: "99",
  outros: "99",
};

export const INTEGRATION_MODES = ["nenhum", "pos", "tef"] as const;
export type IntegrationMode = (typeof INTEGRATION_MODES)[number];

export const INTEGRATION_MODE_LABELS: Record<IntegrationMode, string> = {
  nenhum: "Sem maquininha (direto)",
  pos: "Maquininha POS avulsa",
  tef: "TEF integrado (automático)",
};

export const paymentTypeSchema = z.enum(PAYMENT_TYPES);
export const sefazTpagSchema = z.enum(SEFAZ_TPAG_CODES);
export const cardBrandSchema = z.enum(CARD_BRANDS);
export const integrationModeSchema = z.enum(INTEGRATION_MODES);

export function baseMethodOfType(type: PaymentType): Payment["method"] {
  if (type === "dinheiro") return "dinheiro";
  if (type === "pix") return "pix";
  if (type === "fiado") return "fiado";
  return "cartao";
}

export function defaultSefazTpag(type: PaymentType): SefazTpag {
  switch (type) {
    case "dinheiro":
      return "01";
    case "credito":
      return "03";
    case "debito":
      return "04";
    case "fiado":
      return "05";
    case "vale_alimentacao":
      return "10";
    case "vale_refeicao":
      return "11";
    case "pix":
      return "17";
    case "outros":
      return "99";
  }
}

export function isCardPaymentType(type: PaymentType): boolean {
  return (
    type === "debito" ||
    type === "credito" ||
    type === "vale_alimentacao" ||
    type === "vale_refeicao"
  );
}

export interface PaymentMethodRateRow {
  id: string;
  payment_method_id: string;
  brand: CardBrand;
  sefaz_tband: string;
  min_installments: number;
  max_installments: number;
  fee_bps: number;
  fixed_fee_cents: number;
  settlement_days: number;
  active: boolean;
}

export interface PaymentMethodRow {
  id: string;
  name: string;
  base_method: Payment["method"];
  payment_type: PaymentType;
  sefaz_tpag: SefazTpag;
  acquirer: string;
  acquirer_cnpj: string;
  destination_account_id: string | null;
  destination_account_name?: string | null;
  integration_mode: IntegrationMode;
  requires_reference: boolean;
  allows_installments: boolean;
  max_installments: number;
  default_fee_bps: number;
  default_fixed_fee_cents: number;
  default_settlement_days: number;
  sort_order: number;
  active: boolean;
  version: number;
  rates: PaymentMethodRateRow[];
}

export function resolvePaymentRate(
  method: Pick<
    PaymentMethodRow,
    | "default_fee_bps"
    | "default_fixed_fee_cents"
    | "default_settlement_days"
    | "rates"
  >,
  brand?: CardBrand | null,
  installments = 1,
): { feeBps: number; fixedFeeCents: number; settlementDays: number } {
  const inst = Math.max(1, Math.trunc(installments));
  if (brand && method.rates?.length) {
    const exact = method.rates.find(
      (r) =>
        r.active &&
        r.brand === brand &&
        inst >= r.min_installments &&
        inst <= r.max_installments,
    );
    if (exact) {
      return {
        feeBps: exact.fee_bps,
        fixedFeeCents: exact.fixed_fee_cents,
        settlementDays: exact.settlement_days,
      };
    }
  }
  return {
    feeBps: method.default_fee_bps,
    fixedFeeCents: method.default_fixed_fee_cents,
    settlementDays: method.default_settlement_days,
  };
}

export function calculatePaymentFee(
  amountCents: number,
  feeBps: number,
  fixedFeeCents = 0,
): { feeCents: number; netCents: number } {
  const pctFee = Math.round((amountCents * feeBps) / 10_000);
  const feeCents = Math.min(amountCents, Math.max(0, pctFee + fixedFeeCents));
  return {
    feeCents,
    netCents: Math.max(0, amountCents - feeCents),
  };
}

export function addDaysIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function formatBps(bps: number): string {
  return (bps / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + "%";
}

export function parsePercentToBps(raw: string): number {
  const clean = raw.trim().replace("%", "").replace(",", ".");
  if (!/^\d{1,2}(?:\.\d{1,2})?$/.test(clean)) {
    throw Error("Informe uma taxa válida (ex.: 1,49 ou 2,99).");
  }
  const bps = Math.round(Number(clean) * 100);
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 5000) {
    throw Error("Taxa deve estar entre 0% e 50%.");
  }
  return bps;
}
