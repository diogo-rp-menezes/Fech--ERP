import type { CardBrand, PaymentType } from "../../shared/paymentMethods.js";

export interface TefDriverConfig {
  reqDir: string;
  respDir: string;
  timeoutMs: number;
  automationName: string;
  automationVersion: string;
  environment: "homologacao" | "producao";
}

export interface TefAuthorizeRequest {
  reqId: number;
  amountCents: number;
  preferredType?: "debito" | "credito" | "pix" | "vale_alimentacao" | "vale_refeicao";
  installments?: number;
  financingType?: "avista" | "lojista" | "administradora";
  documentNumber?: string;
}

export interface TefAuthorizeResult {
  approved: boolean;
  requiresConfirm: boolean;
  paymentType: PaymentType;
  installments: number;
  financingType: "avista" | "lojista" | "administradora";
  brandRaw: string;
  cardBrand: CardBrand | null;
  sefazTband: string | null;
  acquirerName: string;
  acquirerCnpj: string;
  authCode: string;
  nsuHost: string;
  nsuLocal: string;
  finalizationKey: string;
  txTimestamp: string;
  receiptMerchant: string;
  receiptCustomer: string;
  receiptReduced: string;
  statusMessage: string;
  rawRequest: Record<string, string>;
  rawResponse: Record<string, string>;
}

export interface TefConfirmUndoRequest {
  reqId: number;
  finalizationKey: string;
  acquirerName: string;
  nsuHost: string;
  documentNumber?: string;
}

export interface TefCancelRequest {
  reqId: number;
  amountCents: number;
  acquirerName: string;
  nsuHost: string;
  txTimestamp: string;
}

export interface TefAdminResult {
  ok: boolean;
  statusMessage: string;
  receiptMerchant: string;
  receiptCustomer: string;
  rawRequest: Record<string, string>;
  rawResponse: Record<string, string>;
}

export interface TefDriver {
  readonly kind: "paygo_file" | "mock";
  checkActive(reqId: number): Promise<{ online: boolean; message: string }>;
  authorize(req: TefAuthorizeRequest): Promise<TefAuthorizeResult>;
  confirm(req: TefConfirmUndoRequest): Promise<{ ok: boolean; message: string; rawRequest: Record<string, string> }>;
  undo(req: TefConfirmUndoRequest): Promise<{ ok: boolean; message: string; rawRequest: Record<string, string> }>;
  cancel(req: TefCancelRequest): Promise<TefAuthorizeResult>;
  admin(reqId: number): Promise<TefAdminResult>;
}
