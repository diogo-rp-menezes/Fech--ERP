import { promises as fs } from "node:fs";
import path from "node:path";
import {
  mapPayGoPaymentType,
  normalizePayGoBrand,
} from "../../shared/tef.js";
import type {
  TefAdminResult,
  TefAuthorizeRequest,
  TefAuthorizeResult,
  TefCancelRequest,
  TefConfirmUndoRequest,
  TefDriver,
  TefDriverConfig,
} from "./types.js";

const POLL_INTERVAL_MS = 120;
const STS_TIMEOUT_MS = 7000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Serializa um dicionário de campos no formato PayGo Windows (IntPos.001):
 *   XXX-YYY = VALOR\r\n
 *   999-999 = 0\r\n
 */
export function serializeIntPos(fields: Record<string, string>): string {
  const entries = Object.entries(fields).filter(
    ([k, v]) => k !== "999-999" && v !== undefined && v !== null,
  );
  entries.sort(([a], [b]) => a.localeCompare(b));
  const lines = entries.map(([k, v]) => `${k} = ${String(v).replace(/\r?\n/g, " ")}`);
  lines.push("999-999 = 0");
  return lines.join("\r\n") + "\r\n";
}

/**
 * Faz o parse de um arquivo IntPos.001 / IntPos.sts no formato PayGo Windows.
 */
export function parseIntPos(content: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    out[key] = val;
  }
  return out;
}

/**
 * Extrai comprovantes multi-linha do padrão PayGo (029-xxx, 711-xxx, 713-xxx, 715-xxx).
 */
function extractReceipt(
  fields: Record<string, string>,
  prefix: string,
): string {
  const lines: [number, string][] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (!k.startsWith(`${prefix}-`)) continue;
    const idx = Number(k.slice(prefix.length + 1));
    if (!Number.isFinite(idx) || idx === 0) continue;
    // PayGo envolve linhas de comprovante em aspas duplas ("...")
    const clean =
      v.startsWith('"') && v.endsWith('"') && v.length >= 2
        ? v.slice(1, -1)
        : v;
    lines.push([idx, clean]);
  }
  lines.sort((a, b) => a[0] - b[0]);
  return lines.map(([, text]) => text).join("\n");
}

function sanitizeResponseForAudit(
  fields: Record<string, string>,
): Record<string, string> {
  const safe: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) {
    // Nunca persistir trilhas ou PAN completo em log se algum campo extra vier preenchido
    if (k.startsWith("740-") || k.startsWith("741-")) {
      safe[k] = v.length > 4 ? `****${v.slice(-4)}` : "****";
      continue;
    }
    safe[k] = v;
  }
  return safe;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function safeUnlink(filePath: string): Promise<void> {
  try {
    await fs.unlink(filePath);
  } catch {
    // Arquivo já removido pelo PayGo Windows
  }
}

/**
 * Driver oficial de integração PayGo Windows por Troca de Arquivos (IntPos.001 / IntPos.sts).
 * Utiliza escrita atômica (IntPos.tmp -> rename IntPos.001) conforme especificação PayGo.
 */
export class PayGoFileDriver implements TefDriver {
  readonly kind = "paygo_file" as const;

  constructor(private readonly cfg: TefDriverConfig) {}

  private reqFile(name: string) {
    return path.join(this.cfg.reqDir, name);
  }

  private respFile(name: string) {
    return path.join(this.cfg.respDir, name);
  }

  private async ensureDirs() {
    await fs.mkdir(this.cfg.reqDir, { recursive: true });
    await fs.mkdir(this.cfg.respDir, { recursive: true });
  }

  private async writeRequest(fields: Record<string, string>) {
    await this.ensureDirs();
    // Limpa sobras antigas de resposta antes da nova requisição
    await safeUnlink(this.respFile("IntPos.sts"));
    await safeUnlink(this.respFile("IntPos.001"));

    const payload = serializeIntPos(fields);
    const tmpPath = this.reqFile("IntPos.tmp");
    const finalPath = this.reqFile("IntPos.001");
    await fs.writeFile(tmpPath, payload, "latin1");
    await fs.rename(tmpPath, finalPath);
  }

  private async waitForStatus(
    expectedReqId: number,
    timeoutMs = STS_TIMEOUT_MS,
  ): Promise<Record<string, string> | null> {
    const stsPath = this.respFile("IntPos.sts");
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await fileExists(stsPath)) {
        const raw = await fs.readFile(stsPath, "latin1");
        const parsed = parseIntPos(raw);
        if (!parsed["001-000"] || Number(parsed["001-000"]) === expectedReqId) {
          await safeUnlink(stsPath);
          return parsed;
        }
      }
      await sleep(POLL_INTERVAL_MS);
    }
    return null;
  }

  private async waitForResponse(
    expectedReqId: number,
    timeoutMs: number,
  ): Promise<Record<string, string>> {
    const respPath = this.respFile("IntPos.001");
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await fileExists(respPath)) {
        const raw = await fs.readFile(respPath, "latin1");
        const parsed = parseIntPos(raw);
        if (parsed["999-999"] !== undefined) {
          if (!parsed["001-000"] || Number(parsed["001-000"]) === expectedReqId) {
            await safeUnlink(respPath);
            await safeUnlink(this.respFile("IntPos.sts"));
            return parsed;
          }
        }
      }
      await sleep(POLL_INTERVAL_MS);
    }
    throw new Error(
      `Tempo limite esgotado aguardando resposta do PayGo Windows em ${this.cfg.respDir}.`,
    );
  }

  async checkActive(reqId: number): Promise<{ online: boolean; message: string }> {
    const reqFields: Record<string, string> = {
      "000-000": "ATV",
      "001-000": String(reqId),
      "706-000": "3", // Capacidades: troco/desconto/vias diferenciadas
      "716-000": this.cfg.automationName,
      "735-000": this.cfg.automationName,
      "736-000": this.cfg.automationVersion,
    };
    try {
      await this.writeRequest(reqFields);
      const sts = await this.waitForStatus(reqId, STS_TIMEOUT_MS);
      if (sts) {
        return {
          online: true,
          message: "PayGo Windows ativo e respondendo ao comando ATV.",
        };
      }
      await safeUnlink(this.reqFile("IntPos.001"));
      return {
        online: false,
        message: `PayGo Windows não respondeu ao comando ATV em ${this.cfg.respDir}. Verifique se o PayGo Windows está aberto na bandeja do sistema.`,
      };
    } catch (err) {
      return {
        online: false,
        message:
          err instanceof Error ? err.message : "Falha ao acessar pastas do PayGo.",
      };
    }
  }

  private parseAuthResponse(
    reqFields: Record<string, string>,
    resp: Record<string, string>,
    fallbackType?: TefAuthorizeRequest["preferredType"],
    fallbackInstallments = 1,
  ): TefAuthorizeResult {
    const statusCode = (resp["009-000"] ?? "").trim();
    const approved = statusCode === "0";
    const brandRaw =
      resp["739-000"] ?? resp["010-000"] ?? resp["748-000"] ?? "";
    const acquirerName = resp["010-000"] ?? resp["739-000"] ?? "PAYGO";
    const acquirerCnpj = (resp["740-000"] ?? "").replace(/\D/g, "");
    const paymentType = mapPayGoPaymentType({
      cardType731: resp["731-000"],
      txType011: resp["011-000"],
      brandRaw,
      fallback: fallbackType ?? "credito",
    });
    const { brand, sefazTband } = normalizePayGoBrand(brandRaw);
    const installments = Math.max(
      1,
      Number(resp["018-000"] ?? fallbackInstallments) || 1,
    );
    const fin732 = resp["732-000"];
    const financingType =
      fin732 === "2"
        ? "lojista"
        : fin732 === "3"
          ? "administradora"
          : installments > 1
            ? "lojista"
            : "avista";

    const full029 = extractReceipt(resp, "029");
    const merchant715 = extractReceipt(resp, "715");
    const customer713 = extractReceipt(resp, "713");
    const reduced711 = extractReceipt(resp, "711");

    const finalizationKey = resp["027-000"] ?? "";
    const dateStr = resp["022-000"] ?? "";
    const timeStr = resp["023-000"] ?? "";
    const txTimestamp =
      dateStr && timeStr ? `${dateStr}${timeStr}` : resp["027-000"] ?? "";

    return {
      approved,
      requiresConfirm: approved && Boolean(finalizationKey),
      paymentType,
      installments,
      financingType,
      brandRaw,
      cardBrand: brand,
      sefazTband,
      acquirerName,
      acquirerCnpj,
      authCode: resp["013-000"] ?? "",
      nsuHost: resp["012-000"] ?? "",
      nsuLocal: resp["001-000"] ?? "",
      finalizationKey,
      txTimestamp,
      receiptMerchant: merchant715 || full029,
      receiptCustomer: customer713 || full029,
      receiptReduced: reduced711 || customer713 || full029,
      statusMessage:
        resp["030-000"] ??
        (approved ? "Transação autorizada" : `Transação negada (${statusCode || "erro"})`),
      rawRequest: reqFields,
      rawResponse: sanitizeResponseForAudit(resp),
    };
  }

  async authorize(req: TefAuthorizeRequest): Promise<TefAuthorizeResult> {
    const reqFields: Record<string, string> = {
      "000-000": "CRT",
      "001-000": String(req.reqId),
      "003-000": String(req.amountCents),
      "004-000": "0", // Real (BRL)
      "706-000": "3", // Suporta vias diferenciadas
      "716-000": this.cfg.automationName,
      "735-000": this.cfg.automationName,
      "736-000": this.cfg.automationVersion,
    };
    if (req.documentNumber) {
      reqFields["002-000"] = req.documentNumber;
    }
    if (req.preferredType === "credito") reqFields["731-000"] = "1";
    else if (req.preferredType === "debito") reqFields["731-000"] = "2";
    else if (
      req.preferredType === "vale_alimentacao" ||
      req.preferredType === "vale_refeicao"
    ) {
      reqFields["731-000"] = "3";
    } else if (req.preferredType === "pix") {
      reqFields["731-000"] = "6";
    }
    if (req.installments && req.installments > 1) {
      reqFields["018-000"] = String(req.installments);
      reqFields["732-000"] =
        req.financingType === "administradora" ? "3" : "2";
    } else if (req.preferredType === "credito") {
      reqFields["732-000"] = "1";
    }

    await this.writeRequest(reqFields);
    const sts = await this.waitForStatus(req.reqId, STS_TIMEOUT_MS);
    if (!sts) {
      await safeUnlink(this.reqFile("IntPos.001"));
      throw new Error(
        "PayGo Windows não confirmou o recebimento da requisição (IntPos.sts ausente). Verifique se o aplicativo PayGo Windows está em execução.",
      );
    }
    const resp = await this.waitForResponse(req.reqId, this.cfg.timeoutMs);
    return this.parseAuthResponse(
      reqFields,
      resp,
      req.preferredType,
      req.installments ?? 1,
    );
  }

  async confirm(req: TefConfirmUndoRequest) {
    const reqFields: Record<string, string> = {
      "000-000": "CNF",
      "001-000": String(req.reqId),
      "010-000": req.acquirerName || "PAYGO",
      "012-000": req.nsuHost,
      "027-000": req.finalizationKey,
    };
    if (req.documentNumber) reqFields["002-000"] = req.documentNumber;
    await this.writeRequest(reqFields);
    const sts = await this.waitForStatus(req.reqId, STS_TIMEOUT_MS);
    if (!sts) {
      await safeUnlink(this.reqFile("IntPos.001"));
      throw new Error(
        "PayGo Windows não confirmou o comando CNF (IntPos.sts ausente).",
      );
    }
    return {
      ok: true,
      message: "Transação confirmada (CNF) no PayGo Windows.",
      rawRequest: reqFields,
    };
  }

  async undo(req: TefConfirmUndoRequest) {
    const reqFields: Record<string, string> = {
      "000-000": "NCN",
      "001-000": String(req.reqId),
      "010-000": req.acquirerName || "PAYGO",
      "012-000": req.nsuHost,
      "027-000": req.finalizationKey,
    };
    if (req.documentNumber) reqFields["002-000"] = req.documentNumber;
    await this.writeRequest(reqFields);
    const sts = await this.waitForStatus(req.reqId, STS_TIMEOUT_MS);
    if (!sts) {
      await safeUnlink(this.reqFile("IntPos.001"));
      throw new Error(
        "PayGo Windows não confirmou o desfazimento NCN (IntPos.sts ausente).",
      );
    }
    return {
      ok: true,
      message: "Transação desfeita (NCN) no PayGo Windows.",
      rawRequest: reqFields,
    };
  }

  async cancel(req: TefCancelRequest): Promise<TefAuthorizeResult> {
    const reqFields: Record<string, string> = {
      "000-000": "CNC",
      "001-000": String(req.reqId),
      "003-000": String(req.amountCents),
      "010-000": req.acquirerName || "PAYGO",
      "012-000": req.nsuHost,
      "706-000": "3",
      "716-000": this.cfg.automationName,
      "735-000": this.cfg.automationName,
      "736-000": this.cfg.automationVersion,
    };
    if (req.txTimestamp.length >= 14) {
      reqFields["022-000"] = req.txTimestamp.slice(0, 8);
      reqFields["023-000"] = req.txTimestamp.slice(8, 14);
    }
    await this.writeRequest(reqFields);
    const sts = await this.waitForStatus(req.reqId, STS_TIMEOUT_MS);
    if (!sts) {
      await safeUnlink(this.reqFile("IntPos.001"));
      throw new Error(
        "PayGo Windows não confirmou o comando de cancelamento CNC.",
      );
    }
    const resp = await this.waitForResponse(req.reqId, this.cfg.timeoutMs);
    return this.parseAuthResponse(reqFields, resp);
  }

  async admin(reqId: number): Promise<TefAdminResult> {
    const reqFields: Record<string, string> = {
      "000-000": "ADM",
      "001-000": String(reqId),
      "706-000": "3",
      "716-000": this.cfg.automationName,
      "735-000": this.cfg.automationName,
      "736-000": this.cfg.automationVersion,
    };
    await this.writeRequest(reqFields);
    const sts = await this.waitForStatus(reqId, STS_TIMEOUT_MS);
    if (!sts) {
      await safeUnlink(this.reqFile("IntPos.001"));
      throw new Error(
        "PayGo Windows não confirmou o comando administrativo ADM.",
      );
    }
    const resp = await this.waitForResponse(reqId, this.cfg.timeoutMs);
    const ok = (resp["009-000"] ?? "").trim() === "0";
    const full029 = extractReceipt(resp, "029");
    return {
      ok,
      statusMessage:
        resp["030-000"] ??
        (ok ? "Operação administrativa concluída." : "Operação administrativa cancelada."),
      receiptMerchant: extractReceipt(resp, "715") || full029,
      receiptCustomer: extractReceipt(resp, "713") || full029,
      rawRequest: reqFields,
      rawResponse: sanitizeResponseForAudit(resp),
    };
  }
}
