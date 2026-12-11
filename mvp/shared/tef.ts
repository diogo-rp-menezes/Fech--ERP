import { z } from "zod";
import {
  CARD_BRAND_SEFAZ_TBAND,
  type CardBrand,
  type PaymentType,
} from "./paymentMethods.js";

export const TEF_PROVIDERS = ["disabled", "paygo_file", "mock"] as const;
export type TefProvider = (typeof TEF_PROVIDERS)[number];

export const TEF_PROVIDER_LABELS: Record<TefProvider, string> = {
  disabled: "Desativado (somente POS manual)",
  paygo_file: "PayGo Windows (Troca de Arquivos · IntPos.001)",
  mock: "Simulador TEF embutido (Testes / Homologação offline)",
};

export const TEF_ENVIRONMENTS = ["homologacao", "producao"] as const;
export type TefEnvironment = (typeof TEF_ENVIRONMENTS)[number];

export const TEF_TX_STATUSES = [
  "initiated",
  "authorized_pending_confirm",
  "confirmed",
  "undone_ncn",
  "cancelled_cnc",
  "denied",
  "error",
] as const;
export type TefTransactionStatus = (typeof TEF_TX_STATUSES)[number];

export const TEF_STATUS_LABELS: Record<TefTransactionStatus, string> = {
  initiated: "Iniciada",
  authorized_pending_confirm: "Aprovada · Aguardando confirmação (CNF)",
  confirmed: "Confirmada (CNF)",
  undone_ncn: "Desfeita (NCN)",
  cancelled_cnc: "Cancelada (CNC)",
  denied: "Negada",
  error: "Erro de comunicação",
};

export const tefConfigUpdateSchema = z
  .object({
    provider: z.enum(TEF_PROVIDERS),
    environment: z.enum(TEF_ENVIRONMENTS),
    reqDir: z.string().trim().min(1).max(260),
    respDir: z.string().trim().min(1).max(260),
    timeoutMs: z.number().int().min(5000).max(300000),
    autoConfirm: z.boolean(),
    printTwoCopies: z.boolean(),
    automationName: z.string().trim().min(1).max(80),
    automationVersion: z.string().trim().min(1).max(40),
    pdcCode: z.string().trim().max(40).default(""),
  })
  .strict();

export const tefAuthorizeSchema = z
  .object({
    orderId: z.string().uuid().optional(),
    shiftId: z.string().uuid().optional(),
    paymentMethodId: z.string().uuid().optional(),
    amountCents: z.number().int().min(1).max(100_000_000),
    preferredType: z
      .enum(["debito", "credito", "pix", "vale_alimentacao", "vale_refeicao"])
      .optional(),
    installments: z.number().int().min(1).max(24).optional(),
    financingType: z.enum(["avista", "lojista", "administradora"]).optional(),
    documentNumber: z.string().trim().max(40).optional(),
  })
  .strict();

export const tefConfirmSchema = z
  .object({
    transactionIds: z.array(z.string().uuid()).min(1).max(12),
  })
  .strict();

export const tefUndoSchema = z
  .object({
    transactionId: z.string().uuid(),
    reason: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

export const tefCancelSchema = z
  .object({
    transactionId: z.string().uuid(),
    reason: z.string().trim().min(3).max(200).optional(),
  })
  .strict();

export interface TefConfigRow {
  id: number;
  provider: TefProvider;
  environment: TefEnvironment;
  req_dir: string;
  resp_dir: string;
  timeout_ms: number;
  auto_confirm: boolean;
  print_two_copies: boolean;
  automation_name: string;
  automation_version: string;
  pdc_code: string;
  updated_at: string;
}

export interface TefTransactionRow {
  id: string;
  req_id: number;
  order_id: string | null;
  sale_id: string | null;
  shift_id: string | null;
  payment_method_id: string | null;
  provider: "paygo_file" | "mock";
  operation: "CRT" | "CNC" | "ADM";
  status: TefTransactionStatus;
  amount_cents: number;
  payment_type: PaymentType | null;
  installments: number;
  financing_type: "avista" | "lojista" | "administradora";
  brand_raw: string;
  card_brand: CardBrand | null;
  sefaz_tband: string | null;
  acquirer_name: string;
  acquirer_cnpj: string;
  auth_code: string;
  nsu_host: string;
  nsu_local: string;
  finalization_key: string;
  tx_timestamp: string;
  receipt_merchant: string;
  receipt_customer: string;
  receipt_reduced: string;
  status_message: string;
  created_by: string;
  created_by_name?: string;
  created_at: string;
  updated_at: string;
}

/**
 * Normaliza a string de bandeira/rede retornada pelo PayGo Windows
 * para os códigos padronizados do Fechô ERP e SEFAZ (tBand).
 */
export function normalizePayGoBrand(raw: string): {
  brand: CardBrand | null;
  sefazTband: string | null;
} {
  const s = (raw || "").toUpperCase().trim();
  if (!s || s.includes("PIX")) return { brand: null, sefazTband: null };
  let brand: CardBrand = "outros";
  if (s.includes("VISA")) brand = "visa";
  else if (s.includes("MASTER") || s.includes("MAESTRO") || s.includes("REDECARD"))
    brand = "mastercard";
  else if (s.includes("ELO")) brand = "elo";
  else if (s.includes("AMEX") || s.includes("AMERICAN")) brand = "amex";
  else if (s.includes("HIPER")) brand = "hipercard";
  else if (s.includes("ALELO")) brand = "alelo";
  else if (s.includes("SODEXO") || s.includes("PLUXEE")) brand = "sodexo";
  else if (s.includes("TICKET")) brand = "ticket";
  else if (s.includes("VR ") || s === "VR" || s.includes("VR BENEF")) brand = "vr";
  else if (s.includes("CABAL")) brand = "cabal";
  return {
    brand,
    sefazTband: CARD_BRAND_SEFAZ_TBAND[brand],
  };
}

/**
 * Mapeia os campos de tipo de transação do PayGo (011-000, 731-000, 732-000)
 * para PaymentType do Fechô ERP.
 * Referência PayGo IntPos.001:
 *  - 731-000: 1=Crédito, 2=Débito, 3=Voucher, 4=Private Label, 5=Frota, 6=PIX/Carteira
 *  - 011-000 (legado): 10=Crédito à vista, 11=Parc. Estab, 12=Parc. Adm, 20=Débito à vista, etc.
 */
export function mapPayGoPaymentType(fields: {
  cardType731?: string;
  txType011?: string;
  brandRaw?: string;
  fallback?: PaymentType;
}): PaymentType {
  const b = (fields.brandRaw ?? "").toUpperCase();
  if (b.includes("PIX") || fields.cardType731 === "6") return "pix";
  if (fields.cardType731 === "1") return "credito";
  if (fields.cardType731 === "2") return "debito";
  if (fields.cardType731 === "3") {
    if (b.includes("REFEIC") || b.includes("VR")) return "vale_refeicao";
    return "vale_alimentacao";
  }
  const t011 = Number(fields.txType011 ?? "0");
  if (t011 >= 10 && t011 <= 19) return "credito";
  if (t011 >= 20 && t011 <= 29) return "debito";
  if (t011 >= 40 && t011 <= 49) return "vale_alimentacao";
  return fields.fallback ?? "credito";
}
