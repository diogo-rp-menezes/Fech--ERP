import { normalizePayGoBrand } from "../../shared/tef.js";
import type {
  TefAdminResult,
  TefAuthorizeRequest,
  TefAuthorizeResult,
  TefCancelRequest,
  TefConfirmUndoRequest,
  TefDriver,
  TefDriverConfig,
} from "./types.js";

function brlText(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function nowCompact(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}${p(d.getMonth() + 1)}${d.getFullYear()}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/**
 * Simulador determinístico embutido para homologação offline e testes automatizados.
 * Regra prática para simular recusa no PDV: valores terminando em ,99 (ex: R$ 10,99).
 */
export class MockTefDriver implements TefDriver {
  readonly kind = "mock" as const;

  constructor(private readonly cfg: TefDriverConfig) {}

  async checkActive(_reqId: number) {
    return {
      online: true,
      message: `Simulador TEF PayGo (${this.cfg.environment}) ativo e pronto para testes.`,
    };
  }

  async authorize(req: TefAuthorizeRequest): Promise<TefAuthorizeResult> {
    const denied = req.amountCents % 100 === 99;
    const type = req.preferredType ?? "credito";
    const installments = Math.max(1, req.installments ?? 1);
    const financingType =
      installments > 1 ? (req.financingType ?? "lojista") : "avista";
    const brandRaw =
      type === "pix"
        ? "PIX C6 BANK"
        : type === "debito"
          ? "VISA ELECTRON"
          : type === "vale_alimentacao"
            ? "ALELO ALIMENTACAO"
            : type === "vale_refeicao"
              ? "TICKET RESTAURANTE"
              : "MASTERCARD";
    const acquirerName = type === "pix" ? "PIX C6 BANK" : "C6PAY DEMO";
    const acquirerCnpj = "31872495000172";
    const nsuHost = String(100000 + (req.reqId % 899999));
    const authCode = String(200000 + ((req.reqId * 7) % 799999));
    const txTimestamp = nowCompact();
    const finalizationKey = `PGDEMO${txTimestamp}${nsuHost}`;
    const { brand, sefazTband } = normalizePayGoBrand(brandRaw);

    const rawRequest: Record<string, string> = {
      "000-000": "CRT",
      "001-000": String(req.reqId),
      "003-000": String(req.amountCents),
      "716-000": this.cfg.automationName,
    };

    if (denied) {
      return {
        approved: false,
        requiresConfirm: false,
        paymentType: type,
        installments,
        financingType,
        brandRaw,
        cardBrand: brand,
        sefazTband,
        acquirerName,
        acquirerCnpj,
        authCode: "",
        nsuHost: "",
        nsuLocal: String(req.reqId),
        finalizationKey: "",
        txTimestamp,
        receiptMerchant: "",
        receiptCustomer: "",
        receiptReduced: "",
        statusMessage: "51 - SALDO INSUFICIENTE (SIMULADO · VALOR ,99)",
        rawRequest,
        rawResponse: {
          "000-000": "CRT",
          "001-000": String(req.reqId),
          "009-000": "51",
          "030-000": "51 - SALDO INSUFICIENTE (SIMULADO)",
        },
      };
    }

    const header = [
      "        PAYGO TEF - HOMOLOGACAO         ",
      `REDE: ${acquirerName.padEnd(34)}`,
      `BANDEIRA: ${brandRaw.padEnd(30)}`,
      `MODALIDADE: ${type.toUpperCase()} ${installments > 1 ? `${installments}X` : "A VISTA"}`,
      `VALOR: ${brlText(req.amountCents)}`,
      `NSU: ${nsuHost}   AUT: ${authCode}`,
      `DATA/HORA: ${new Date().toLocaleString("pt-BR")}`,
      "----------------------------------------",
    ];
    const receiptMerchant = [
      ...header,
      "        VIA DO ESTABELECIMENTO          ",
      "  DOCUMENTO DE HOMOLOGACAO (SIMULADO)   ",
    ].join("\n");
    const receiptCustomer = [
      ...header,
      "            VIA DO CLIENTE              ",
      "  DOCUMENTO DE HOMOLOGACAO (SIMULADO)   ",
    ].join("\n");

    return {
      approved: true,
      requiresConfirm: true,
      paymentType: type,
      installments,
      financingType,
      brandRaw,
      cardBrand: brand,
      sefazTband,
      acquirerName,
      acquirerCnpj,
      authCode,
      nsuHost,
      nsuLocal: String(req.reqId),
      finalizationKey,
      txTimestamp,
      receiptMerchant,
      receiptCustomer,
      receiptReduced: receiptCustomer,
      statusMessage: "TRANSACAO AUTORIZADA (SIMULADOR PAYGO)",
      rawRequest,
      rawResponse: {
        "000-000": "CRT",
        "001-000": String(req.reqId),
        "009-000": "0",
        "010-000": acquirerName,
        "012-000": nsuHost,
        "013-000": authCode,
        "018-000": String(installments),
        "027-000": finalizationKey,
        "030-000": "TRANSACAO AUTORIZADA",
        "739-000": brandRaw,
        "740-000": acquirerCnpj,
      },
    };
  }

  async confirm(req: TefConfirmUndoRequest) {
    return {
      ok: true,
      message: `Confirmação CNF registrada (Simulador · 027-000=${req.finalizationKey}).`,
      rawRequest: {
        "000-000": "CNF",
        "001-000": String(req.reqId),
        "010-000": req.acquirerName,
        "012-000": req.nsuHost,
        "027-000": req.finalizationKey,
      },
    };
  }

  async undo(req: TefConfirmUndoRequest) {
    return {
      ok: true,
      message: `Desfazimento NCN registrado (Simulador · 027-000=${req.finalizationKey}).`,
      rawRequest: {
        "000-000": "NCN",
        "001-000": String(req.reqId),
        "010-000": req.acquirerName,
        "012-000": req.nsuHost,
        "027-000": req.finalizationKey,
      },
    };
  }

  async cancel(req: TefCancelRequest): Promise<TefAuthorizeResult> {
    const txTimestamp = nowCompact();
    const nsuCancel = String(900000 + (req.reqId % 99999));
    const authCancel = String(800000 + (req.reqId % 99999));
    const finalizationKey = `PGCANC${txTimestamp}${nsuCancel}`;
    const receipt = [
      "   PAYGO TEF - COMPROVANTE ESTORNO      ",
      `REDE: ${req.acquirerName || "C6PAY DEMO"}`,
      `NSU ORIGINAL: ${req.nsuHost}`,
      `NSU ESTORNO: ${nsuCancel}  AUT: ${authCancel}`,
      `VALOR ESTORNADO: ${brlText(req.amountCents)}`,
      `DATA/HORA: ${new Date().toLocaleString("pt-BR")}`,
      "----------------------------------------",
      "    CANCELAMENTO APROVADO (SIMULADO)    ",
    ].join("\n");

    return {
      approved: true,
      requiresConfirm: true,
      paymentType: "credito",
      installments: 1,
      financingType: "avista",
      brandRaw: "ESTORNO",
      cardBrand: null,
      sefazTband: null,
      acquirerName: req.acquirerName || "C6PAY DEMO",
      acquirerCnpj: "31872495000172",
      authCode: authCancel,
      nsuHost: nsuCancel,
      nsuLocal: String(req.reqId),
      finalizationKey,
      txTimestamp,
      receiptMerchant: receipt,
      receiptCustomer: receipt,
      receiptReduced: receipt,
      statusMessage: "CANCELAMENTO AUTORIZADO (SIMULADOR PAYGO)",
      rawRequest: {
        "000-000": "CNC",
        "001-000": String(req.reqId),
        "003-000": String(req.amountCents),
        "012-000": req.nsuHost,
      },
      rawResponse: {
        "000-000": "CNC",
        "001-000": String(req.reqId),
        "009-000": "0",
        "012-000": nsuCancel,
        "027-000": finalizationKey,
      },
    };
  }

  async admin(reqId: number): Promise<TefAdminResult> {
    const receipt = [
      "   PAYGO TEF - MENU ADMINISTRATIVO      ",
      `AMBIENTE: ${this.cfg.environment.toUpperCase()}`,
      `DATA/HORA: ${new Date().toLocaleString("pt-BR")}`,
      "STATUS: COMUNICACAO OK (SIMULADOR)      ",
    ].join("\n");
    return {
      ok: true,
      statusMessage: "Operação administrativa concluída (Simulador PayGo).",
      receiptMerchant: receipt,
      receiptCustomer: receipt,
      rawRequest: { "000-000": "ADM", "001-000": String(reqId) },
      rawResponse: { "000-000": "ADM", "001-000": String(reqId), "009-000": "0" },
    };
  }
}
