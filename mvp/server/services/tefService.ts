import { randomUUID } from "node:crypto";
import { ensure, type Actor } from "../../shared/domain.js";
import { hasPermission } from "../../shared/rbac.js";
import {
  tefAuthorizeSchema,
  tefCancelSchema,
  tefConfigUpdateSchema,
  tefConfirmSchema,
  tefUndoSchema,
  type TefConfigRow,
  type TefTransactionRow,
} from "../../shared/tef.js";
import { Database } from "../repositories/Database.js";
import { MockTefDriver } from "../tef/mockTefDriver.js";
import { PayGoFileDriver } from "../tef/paygoFileDriver.js";
import type { TefDriver } from "../tef/types.js";

export class TefService {
  private lock: Promise<void> = Promise.resolve();

  constructor(private readonly db: Database) {}

  /** Garante acesso exclusivo ao PinPad / pasta Req-Resp do PayGo Windows */
  private async withPinPadLock<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.lock;
    let release!: () => void;
    this.lock = new Promise<void>((r) => {
      release = r;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  async getConfig(): Promise<TefConfigRow> {
    const row = (
      await this.db.pool.query<TefConfigRow>(
        "SELECT * FROM tef_configs WHERE id = 1",
      )
    ).rows[0];
    if (row) return row;
    await this.db.pool.query(
      "INSERT INTO tef_configs(id) VALUES(1) ON CONFLICT (id) DO NOTHING",
    );
    return (
      await this.db.pool.query<TefConfigRow>(
        "SELECT * FROM tef_configs WHERE id = 1",
      )
    ).rows[0];
  }

  async updateConfig(actor: Actor, input: unknown): Promise<TefConfigRow> {
    ensure(
      hasPermission(actor, "payment_methods.manage"),
      "Perfil sem permissão para configurar o TEF.",
      403,
    );
    const data = tefConfigUpdateSchema.parse(input);
    const updated = await this.db.transaction(async (c) => {
      const res = await c.query<TefConfigRow>(
        `UPDATE tef_configs
            SET provider=$1, environment=$2, req_dir=$3, resp_dir=$4,
                timeout_ms=$5, auto_confirm=$6, print_two_copies=$7,
                automation_name=$8, automation_version=$9, pdc_code=$10,
                updated_at=now()
          WHERE id = 1
          RETURNING *`,
        [
          data.provider,
          data.environment,
          data.reqDir,
          data.respDir,
          data.timeoutMs,
          data.autoConfirm,
          data.printTwoCopies,
          data.automationName,
          data.automationVersion,
          data.pdcCode,
        ],
      );
      await c.query(
        "INSERT INTO audit(actor_id,command_id,action,detail) VALUES($1,$2,'tef.config',$3)",
        [
          actor.id,
          randomUUID(),
          JSON.stringify({
            provider: data.provider,
            environment: data.environment,
            reqDir: data.reqDir,
            respDir: data.respDir,
          }),
        ],
      );
      return res.rows[0];
    });
    return updated;
  }

  private async resolveDriver(): Promise<{
    cfg: TefConfigRow;
    driver: TefDriver;
  }> {
    const cfg = await this.getConfig();
    ensure(
      cfg.provider !== "disabled",
      "O TEF está desativado. Habilite PayGo Windows ou Simulador em Cadastros → Formas de Pagamento.",
      400,
    );
    const driverCfg = {
      reqDir: cfg.req_dir,
      respDir: cfg.resp_dir,
      timeoutMs: cfg.timeout_ms,
      automationName: cfg.automation_name,
      automationVersion: cfg.automation_version,
      environment: cfg.environment,
    };
    const driver: TefDriver =
      cfg.provider === "paygo_file"
        ? new PayGoFileDriver(driverCfg)
        : new MockTefDriver(driverCfg);
    return { cfg, driver };
  }

  private async nextReqId(): Promise<number> {
    const r = await this.db.pool.query<{ id: string }>(
      "SELECT nextval('tef_req_id_seq') AS id",
    );
    return Number(r.rows[0].id);
  }

  async checkStatus(actor: Actor) {
    ensure(
      hasPermission(actor, "shift.operate") ||
        hasPermission(actor, "payment_methods.manage"),
      "Perfil sem permissão para verificar o status do TEF.",
      403,
    );
    const cfg = await this.getConfig();
    if (cfg.provider === "disabled") {
      return {
        provider: cfg.provider,
        environment: cfg.environment,
        online: false,
        message: "TEF desativado nas configurações.",
      };
    }
    return this.withPinPadLock(async () => {
      const { driver } = await this.resolveDriver();
      const reqId = await this.nextReqId();
      const res = await driver.checkActive(reqId);
      return {
        provider: cfg.provider,
        environment: cfg.environment,
        ...res,
      };
    });
  }

  async listPending(actor: Actor): Promise<TefTransactionRow[]> {
    ensure(
      hasPermission(actor, "shift.operate") ||
        hasPermission(actor, "sale.pay") ||
        hasPermission(actor, "payment_methods.manage"),
      "Perfil sem permissão para consultar pendências TEF.",
      403,
    );
    const res = await this.db.pool.query<TefTransactionRow>(
      `SELECT t.*, u.name AS created_by_name
         FROM tef_transactions t
         JOIN users u ON u.id = t.created_by
        WHERE t.status = 'authorized_pending_confirm'
        ORDER BY t.created_at ASC`,
    );
    return res.rows.map((r) => ({
      ...r,
      req_id: Number(r.req_id),
      amount_cents: Number(r.amount_cents),
    }));
  }

  async listTransactions(
    actor: Actor,
    filters: { limit?: number; status?: string } = {},
  ): Promise<TefTransactionRow[]> {
    ensure(
      hasPermission(actor, "shift.operate") ||
        hasPermission(actor, "reports.view") ||
        hasPermission(actor, "payment_methods.manage"),
      "Perfil sem permissão para listar transações TEF.",
      403,
    );
    const limit = Math.min(Math.max(filters.limit ?? 100, 1), 500);
    const params: unknown[] = [];
    let where = "";
    if (filters.status && filters.status !== "all") {
      params.push(filters.status);
      where = `WHERE t.status = $${params.length}`;
    }
    const res = await this.db.pool.query<TefTransactionRow>(
      `SELECT t.*, u.name AS created_by_name
         FROM tef_transactions t
         JOIN users u ON u.id = t.created_by
        ${where}
        ORDER BY t.created_at DESC
        LIMIT ${limit}`,
      params,
    );
    return res.rows.map((r) => ({
      ...r,
      req_id: Number(r.req_id),
      amount_cents: Number(r.amount_cents),
    }));
  }

  async authorize(actor: Actor, input: unknown): Promise<TefTransactionRow> {
    ensure(
      hasPermission(actor, "sale.pay"),
      "Perfil sem permissão para autorizar pagamento TEF.",
      403,
    );
    const data = tefAuthorizeSchema.parse(input);

    return this.withPinPadLock(async () => {
      const { driver } = await this.resolveDriver();
      const id = randomUUID();
      const reqId = await this.nextReqId();

      // 1. Grava intenção no banco antes de acionar o PinPad
      await this.db.pool.query(
        `INSERT INTO tef_transactions
          (id, req_id, order_id, shift_id, payment_method_id, provider, operation, status,
           amount_cents, payment_type, installments, financing_type, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,'CRT','initiated',$7,$8,$9,$10,$11)`,
        [
          id,
          reqId,
          data.orderId ?? null,
          data.shiftId ?? null,
          data.paymentMethodId ?? null,
          driver.kind,
          data.amountCents,
          data.preferredType ?? null,
          data.installments ?? 1,
          data.financingType ?? "avista",
          actor.id,
        ],
      );

      try {
        // 2. Executa transação no PayGo Windows / Simulador
        const result = await driver.authorize({
          reqId,
          amountCents: data.amountCents,
          preferredType: data.preferredType,
          installments: data.installments,
          financingType: data.financingType,
          documentNumber: data.documentNumber,
        });

        const nextStatus = result.approved
          ? result.requiresConfirm
            ? "authorized_pending_confirm"
            : "confirmed"
          : "denied";

        // 3. Persiste imediatamente em memória não-volátil (exigência PayGo pós-queda)
        const updated = await this.db.transaction(async (c) => {
          const r = await c.query<TefTransactionRow>(
            `UPDATE tef_transactions
                SET status=$2, payment_type=$3, installments=$4, financing_type=$5,
                    brand_raw=$6, card_brand=$7, sefaz_tband=$8, acquirer_name=$9,
                    acquirer_cnpj=$10, auth_code=$11, nsu_host=$12, nsu_local=$13,
                    finalization_key=$14, tx_timestamp=$15,
                    receipt_merchant=$16, receipt_customer=$17, receipt_reduced=$18,
                    status_message=$19, raw_request=$20, raw_response=$21,
                    updated_at=now()
              WHERE id=$1
              RETURNING *`,
            [
              id,
              nextStatus,
              result.paymentType,
              result.installments,
              result.financingType,
              result.brandRaw,
              result.cardBrand,
              result.sefazTband,
              result.acquirerName,
              result.acquirerCnpj,
              result.authCode,
              result.nsuHost,
              result.nsuLocal,
              result.finalizationKey,
              result.txTimestamp,
              result.receiptMerchant,
              result.receiptCustomer,
              result.receiptReduced,
              result.statusMessage,
              JSON.stringify(result.rawRequest),
              JSON.stringify(result.rawResponse),
            ],
          );
          await c.query(
            "INSERT INTO audit(actor_id,command_id,action,entity_id,detail) VALUES($1,$2,'tef.authorize',$3,$4)",
            [
              actor.id,
              randomUUID(),
              id,
              JSON.stringify({
                status: nextStatus,
                amountCents: data.amountCents,
                brand: result.brandRaw,
                nsuHost: result.nsuHost,
                authCode: result.authCode,
                statusMessage: result.statusMessage,
              }),
            ],
          );
          return r.rows[0];
        });

        return {
          ...updated,
          req_id: Number(updated.req_id),
          amount_cents: Number(updated.amount_cents),
        };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Erro ao comunicar com o TEF.";
        await this.db.pool.query(
          `UPDATE tef_transactions SET status='error', status_message=$2, updated_at=now() WHERE id=$1`,
          [id, msg],
        );
        throw err;
      }
    });
  }

  async confirmBatch(actor: Actor, input: unknown) {
    ensure(
      hasPermission(actor, "sale.pay") || hasPermission(actor, "shift.operate"),
      "Perfil sem permissão para confirmar transações TEF.",
      403,
    );
    const { transactionIds } = tefConfirmSchema.parse(input);

    return this.withPinPadLock(async () => {
      const { driver } = await this.resolveDriver();
      const confirmed: TefTransactionRow[] = [];

      for (const txId of transactionIds) {
        const tx = (
          await this.db.pool.query<TefTransactionRow>(
            "SELECT * FROM tef_transactions WHERE id=$1",
            [txId],
          )
        ).rows[0];
        ensure(tx, "Transação TEF não encontrada.", 404);
        if (tx.status === "confirmed") {
          confirmed.push({
            ...tx,
            req_id: Number(tx.req_id),
            amount_cents: Number(tx.amount_cents),
          });
          continue;
        }
        ensure(
          tx.status === "authorized_pending_confirm",
          `Transação TEF não está pendente de confirmação (status atual: ${tx.status}).`,
          409,
        );
        const reqId = await this.nextReqId();
        await driver.confirm({
          reqId,
          finalizationKey: tx.finalization_key,
          acquirerName: tx.acquirer_name,
          nsuHost: tx.nsu_host,
        });
        const updated = await this.db.transaction(async (c) => {
          const r = await c.query<TefTransactionRow>(
            `UPDATE tef_transactions
                SET status='confirmed', updated_at=now()
              WHERE id=$1
              RETURNING *`,
            [tx.id],
          );
          await c.query(
            "INSERT INTO audit(actor_id,command_id,action,entity_id,detail) VALUES($1,$2,'tef.confirm',$3,$4)",
            [
              actor.id,
              randomUUID(),
              tx.id,
              JSON.stringify({
                nsuHost: tx.nsu_host,
                finalizationKey: tx.finalization_key,
              }),
            ],
          );
          return r.rows[0];
        });
        confirmed.push({
          ...updated,
          req_id: Number(updated.req_id),
          amount_cents: Number(updated.amount_cents),
        });
      }
      return { confirmed };
    });
  }

  async undo(actor: Actor, input: unknown): Promise<TefTransactionRow> {
    ensure(
      hasPermission(actor, "sale.pay") ||
        hasPermission(actor, "sale.reverse") ||
        hasPermission(actor, "shift.operate"),
      "Perfil sem permissão para desfazer transação TEF.",
      403,
    );
    const data = tefUndoSchema.parse(input);

    return this.withPinPadLock(async () => {
      const { driver } = await this.resolveDriver();
      const tx = (
        await this.db.pool.query<TefTransactionRow>(
          "SELECT * FROM tef_transactions WHERE id=$1",
          [data.transactionId],
        )
      ).rows[0];
      ensure(tx, "Transação TEF não encontrada.", 404);
      ensure(
        tx.status === "authorized_pending_confirm",
        "Somente transações pendentes de confirmação podem ser desfeitas via NCN.",
        409,
      );
      const reqId = await this.nextReqId();
      await driver.undo({
        reqId,
        finalizationKey: tx.finalization_key,
        acquirerName: tx.acquirer_name,
        nsuHost: tx.nsu_host,
      });

      const updated = await this.db.transaction(async (c) => {
        const r = await c.query<TefTransactionRow>(
          `UPDATE tef_transactions
              SET status='undone_ncn',
                  status_message=$2,
                  updated_at=now()
            WHERE id=$1
            RETURNING *`,
          [
            tx.id,
            data.reason
              ? `Desfeita (NCN): ${data.reason}`
              : "Transação desfeita via NCN.",
          ],
        );
        await c.query(
          "INSERT INTO audit(actor_id,command_id,action,entity_id,detail) VALUES($1,$2,'tef.undo',$3,$4)",
          [
            actor.id,
            randomUUID(),
            tx.id,
            JSON.stringify({
              nsuHost: tx.nsu_host,
              finalizationKey: tx.finalization_key,
              reason: data.reason ?? "Desfazimento operacional / queda",
            }),
          ],
        );
        return r.rows[0];
      });
      return {
        ...updated,
        req_id: Number(updated.req_id),
        amount_cents: Number(updated.amount_cents),
      };
    });
  }

  async cancel(actor: Actor, input: unknown): Promise<TefTransactionRow> {
    ensure(
      hasPermission(actor, "sale.reverse"),
      "Perfil sem permissão para cancelar transação TEF.",
      403,
    );
    const data = tefCancelSchema.parse(input);

    return this.withPinPadLock(async () => {
      const { driver } = await this.resolveDriver();
      const orig = (
        await this.db.pool.query<TefTransactionRow>(
          "SELECT * FROM tef_transactions WHERE id=$1",
          [data.transactionId],
        )
      ).rows[0];
      ensure(orig, "Transação TEF não encontrada.", 404);
      ensure(
        orig.status === "confirmed",
        "Somente transações confirmadas podem ser canceladas via CNC.",
        409,
      );
      const reqId = await this.nextReqId();
      const cancelResult = await driver.cancel({
        reqId,
        amountCents: Number(orig.amount_cents),
        acquirerName: orig.acquirer_name,
        nsuHost: orig.nsu_host,
        txTimestamp: orig.tx_timestamp,
      });
      ensure(
        cancelResult.approved,
        cancelResult.statusMessage || "Cancelamento TEF negado pelo PayGo.",
        409,
      );
      if (cancelResult.requiresConfirm && cancelResult.finalizationKey) {
        const cnfReqId = await this.nextReqId();
        await driver.confirm({
          reqId: cnfReqId,
          finalizationKey: cancelResult.finalizationKey,
          acquirerName: cancelResult.acquirerName,
          nsuHost: cancelResult.nsuHost,
        });
      }

      const cancelId = randomUUID();
      const updated = await this.db.transaction(async (c) => {
        await c.query(
          `INSERT INTO tef_transactions
            (id, req_id, order_id, sale_id, shift_id, payment_method_id, provider, operation, status,
             amount_cents, acquirer_name, acquirer_cnpj, auth_code, nsu_host, nsu_local,
             finalization_key, tx_timestamp, receipt_merchant, receipt_customer, receipt_reduced,
             status_message, raw_request, raw_response, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,'CNC','confirmed',$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
          [
            cancelId,
            reqId,
            orig.order_id,
            orig.sale_id,
            orig.shift_id,
            orig.payment_method_id,
            driver.kind,
            Number(orig.amount_cents),
            cancelResult.acquirerName,
            cancelResult.acquirerCnpj,
            cancelResult.authCode,
            cancelResult.nsuHost,
            cancelResult.nsuLocal,
            cancelResult.finalizationKey,
            cancelResult.txTimestamp,
            cancelResult.receiptMerchant,
            cancelResult.receiptCustomer,
            cancelResult.receiptReduced,
            cancelResult.statusMessage,
            JSON.stringify(cancelResult.rawRequest),
            JSON.stringify(cancelResult.rawResponse),
            actor.id,
          ],
        );
        const r = await c.query<TefTransactionRow>(
          `UPDATE tef_transactions
              SET status='cancelled_cnc', updated_at=now()
            WHERE id=$1
            RETURNING *`,
          [orig.id],
        );
        await c.query(
          "INSERT INTO audit(actor_id,command_id,action,entity_id,detail) VALUES($1,$2,'tef.cancel',$3,$4)",
          [
            actor.id,
            randomUUID(),
            orig.id,
            JSON.stringify({
              cancelTxId: cancelId,
              originalNsu: orig.nsu_host,
              cancelNsu: cancelResult.nsuHost,
              reason: data.reason ?? "Cancelamento operacional",
            }),
          ],
        );
        return r.rows[0];
      });
      return {
        ...updated,
        req_id: Number(updated.req_id),
        amount_cents: Number(updated.amount_cents),
        receipt_merchant: cancelResult.receiptMerchant,
        receipt_customer: cancelResult.receiptCustomer,
      };
    });
  }

  async runAdmin(actor: Actor) {
    ensure(
      hasPermission(actor, "shift.operate") ||
        hasPermission(actor, "payment_methods.manage"),
      "Perfil sem permissão para abrir o menu administrativo TEF.",
      403,
    );
    return this.withPinPadLock(async () => {
      const { driver } = await this.resolveDriver();
      const reqId = await this.nextReqId();
      const result = await driver.admin(reqId);
      await this.db.pool.query(
        "INSERT INTO audit(actor_id,command_id,action,detail) VALUES($1,$2,'tef.admin',$3)",
        [
          actor.id,
          randomUUID(),
          JSON.stringify({ ok: result.ok, statusMessage: result.statusMessage }),
        ],
      );
      return result;
    });
  }

  async exportHomologationLog(actor: Actor): Promise<string> {
    ensure(
      hasPermission(actor, "payment_methods.manage") ||
        hasPermission(actor, "reports.view"),
      "Perfil sem permissão para exportar logs de homologação TEF.",
      403,
    );
    const cfg = await this.getConfig();
    const rows = (
      await this.db.pool.query(
        `SELECT t.*, u.name AS operator_name
           FROM tef_transactions t
           JOIN users u ON u.id = t.created_by
          ORDER BY t.created_at DESC
          LIMIT 500`,
      )
    ).rows;
    const lines = [
      "============================================================",
      `FECHO ERP — LOG DE HOMOLOGACAO TEF PAYGO`,
      `Gerado em: ${new Date().toISOString()}`,
      `Provedor: ${cfg.provider} | Ambiente: ${cfg.environment} | PDC: ${cfg.pdc_code || "NAO INFORMADO"}`,
      `Automacao: ${cfg.automation_name} v${cfg.automation_version}`,
      "============================================================",
      "",
    ];
    for (const r of rows) {
      lines.push(
        `[${new Date(r.created_at).toISOString()}] ID=${r.id} REQ=${r.req_id} OP=${r.operation} STATUS=${r.status}`,
      );
      lines.push(
        `  Operador=${r.operator_name} Valor=${(Number(r.amount_cents) / 100).toFixed(2)} Tipo=${r.payment_type ?? "-"} Parcelas=${r.installments}x Bandeira=${r.brand_raw || "-"} (tBand=${r.sefaz_tband ?? "-"})`,
      );
      lines.push(
        `  Rede=${r.acquirer_name || "-"} CNPJ=${r.acquirer_cnpj || "-"} NSU=${r.nsu_host || "-"} Aut=${r.auth_code || "-"} 027-000=${r.finalization_key || "-"}`,
      );
      lines.push(`  Mensagem=${r.status_message || "-"}`);
      lines.push(`  Req=${JSON.stringify(r.raw_request ?? {})}`);
      lines.push(`  Resp=${JSON.stringify(r.raw_response ?? {})}`);
      lines.push("");
    }
    return lines.join("\r\n");
  }
}
