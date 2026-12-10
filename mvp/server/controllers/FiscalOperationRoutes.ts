import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { businessDate, ensure } from "../../shared/domain.js";
import {
  chapterOfNcm,
  searchNcmEntries,
} from "../../shared/ncmHierarchy.js";
import type { AuthService } from "../services/authService.js";
import type { Database } from "../repositories/Database.js";
import {
  fiscalProductHistory,
  fiscalProductList,
} from "../services/fiscalProductProfiles.js";
import {
  fiscalPurchaseDetail,
  fiscalPurchaseList,
} from "../services/fiscalPurchases.js";
import {
  ncmSnapshotAt,
  parseNcmSnapshot,
  storeNcmSnapshot,
} from "../services/ncmCatalog.js";
import {
  cancelNfceForSale,
  emitNfceForSale,
  flushPendingContingency,
  getIssuerConfig,
  getNfceHealth,
  getNfceXmlForSale,
  saveIssuerConfig,
  saveIssuerCredentials,
} from "../fiscal/nfceService.js";
import {
  getDanfeNfceData,
  renderDanfeNfceHtml,
} from "../fiscal/danfeNfce.js";

export function registerFiscalOperation(
  app: FastifyInstance,
  db: Database,
  auth: AuthService,
) {
  const schema = { security: [{ session: [] }] };
  async function fiscalActor(req: FastifyRequest) {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Contador"].includes(actor.role),
      "Sem acesso à área fiscal.",
      403,
    );
    return actor;
  }
  app.get("/v1/fiscal/products", { schema }, async (req) => {
    await fiscalActor(req);
    return db.transaction(fiscalProductList);
  });
  app.get("/v1/fiscal/products/:productId/history", { schema }, async (req) => {
    await fiscalActor(req);
    const { productId } = z.object({ productId: z.uuid() }).parse(req.params);
    return fiscalProductHistory(db.pool, productId);
  });
  app.get("/v1/fiscal/ncm/summary", { schema }, async (req) => {
    await fiscalActor(req);
    return db.transaction(async (c) => {
      const catalog = await ncmSnapshotAt(c, businessDate(new Date()));
      const entries = catalog?.entries ?? [];
      const chapterCounts: Record<string, number> = {};
      for (const entry of entries) {
        const ch = chapterOfNcm(entry.code);
        chapterCounts[ch] = (chapterCounts[ch] ?? 0) + 1;
      }
      return {
        referenceDate: catalog?.reference_date ?? null,
        legalAct: catalog?.legal_act ?? null,
        totalEntries: entries.length,
        chapterCounts,
      };
    });
  });
  app.get("/v1/fiscal/ncm", { schema }, async (req) => {
    await fiscalActor(req);
    const params = z
      .object({
        q: z.string().trim().max(100).optional(),
        section: z
          .string()
          .trim()
          .regex(/^[IVX]{1,4}$/i)
          .optional(),
        chapter: z
          .string()
          .trim()
          .regex(/^\d{1,2}$/)
          .optional(),
        exact: z.enum(["true", "false", "1", "0"]).optional(),
        limit: z.coerce.number().int().min(1).max(200).optional(),
      })
      .parse(req.query);
    const hasQuery = Boolean(params.q && params.q.length >= 2);
    ensure(
      hasQuery || Boolean(params.section) || Boolean(params.chapter),
      "Informe ao menos 2 caracteres na busca ou selecione uma Seção/Capítulo.",
    );
    return db.transaction(async (c) => {
      const catalog = await ncmSnapshotAt(c, businessDate(new Date()));
      const entries = catalog?.entries ?? [];
      return searchNcmEntries(entries, {
        q: params.q,
        section: params.section,
        chapter: params.chapter,
        exact: params.exact === "true" || params.exact === "1",
        limit: params.limit ?? (params.chapter && !hasQuery ? 200 : 50),
      });
    });
  });
  app.post(
    "/v1/fiscal/ncm/import",
    { schema, bodyLimit: 16_000_000 },
    async (req) => {
      const actor = await fiscalActor(req);
      const { raw } = z
        .strictObject({ raw: z.string().min(1).max(12_000_000) })
        .parse(req.body);
      const snapshot = parseNcmSnapshot(raw);
      ensure(
        snapshot.referenceDate <= businessDate(new Date()),
        "A data de referência do Classif está no futuro.",
      );
      return db.transaction(async (c) => {
        ensure(
          (
            await c.query(
              "SELECT 1 FROM users WHERE id=$1 AND active AND role=$2",
              [actor.id, actor.role],
            )
          ).rowCount,
          "Acesso fiscal alterado. Entre novamente.",
          401,
        );
        const inserted = await storeNcmSnapshot(c, snapshot);
        if (inserted.rowCount) {
          await c.query(
            "INSERT INTO audit(actor_id,command_id,action,detail) VALUES($1,$2,'fiscal.ncmImport',$3)",
            [
              actor.id,
              randomUUID(),
              JSON.stringify({
                sha256: snapshot.sha256,
                date: snapshot.referenceDate,
                count: snapshot.entries.length,
              }),
            ],
          );
        }
        return { date: snapshot.referenceDate, count: snapshot.entries.length };
      });
    },
  );
  app.get("/v1/fiscal/purchases", { schema }, async (req) => {
    await fiscalActor(req);
    return fiscalPurchaseList(db.pool);
  });
  app.get("/v1/fiscal/purchases/:purchaseId", { schema }, async (req) => {
    await fiscalActor(req);
    const { purchaseId } = z.object({ purchaseId: z.uuid() }).parse(req.params);
    return db.transaction((c) => fiscalPurchaseDetail(c, purchaseId));
  });
  app.get("/v1/fiscal/issuer", { schema }, async (req) => {
    await fiscalActor(req);
    return getIssuerConfig(db.pool);
  });
  app.put("/v1/fiscal/issuer", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(actor.role === "Gerente", "Somente Gerente configura emitente.", 403);
    return saveIssuerConfig(db.pool, actor, req.body);
  });
  app.post("/v1/fiscal/issuer", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(actor.role === "Gerente", "Somente Gerente configura emitente.", 403);
    return saveIssuerConfig(db.pool, actor, req.body);
  });
  app.post(
    "/v1/fiscal/issuer/credentials",
    { schema, bodyLimit: 2_000_000 },
    async (req) => {
      const actor = await auth.actor(req.cookies.fecho);
      ensure(
        actor.role === "Gerente",
        "Somente Gerente configura certificado A1 e CSC.",
        403,
      );
      return saveIssuerCredentials(db.pool, actor, req.body);
    },
  );
  app.get("/v1/fiscal/nfce/health", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Sem permissão para consultar saúde NFC-e.",
      403,
    );
    return getNfceHealth(db.pool);
  });
  app.post("/v1/fiscal/nfce/flush-contingency", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa"].includes(actor.role),
      "Sem permissão para retransmitir contingência NFC-e.",
      403,
    );
    return flushPendingContingency(db);
  });
  app.post("/v1/fiscal/nfce/emit", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa"].includes(actor.role),
      "Sem permissão para emitir NFC-e.",
      403,
    );
    const { saleId } = z.strictObject({ saleId: z.uuid() }).parse(req.body);
    return emitNfceForSale(db, actor, saleId);
  });
  app.post("/v1/fiscal/nfce/:saleId/cancel", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      actor.role === "Gerente",
      "Somente Gerente pode cancelar NFC-e na SEFAZ.",
      403,
    );
    const { saleId } = z.object({ saleId: z.uuid() }).parse(req.params);
    const { reason } = z
      .strictObject({ reason: z.string().trim().min(15).max(255) })
      .parse(req.body);
    return cancelNfceForSale(db, actor, saleId, reason);
  });
  app.get("/v1/fiscal/nfce/:saleId/xml", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Sem permissão para baixar XML NFC-e.",
      403,
    );
    const { saleId } = z.object({ saleId: z.uuid() }).parse(req.params);
    const { filename, xml } = await getNfceXmlForSale(db.pool, saleId);
    return reply
      .header("Content-Type", "application/xml; charset=utf-8")
      .header("Content-Disposition", `attachment; filename="${filename}"`)
      .send(xml);
  });
  app.get("/v1/fiscal/nfce/:saleId", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Sem permissão para consultar NFC-e.",
      403,
    );
    const { saleId } = z.object({ saleId: z.uuid() }).parse(req.params);
    return (
      (
        await db.pool.query(
          "SELECT id,sale_id,environment,series,number,access_key,status,tp_emis,contingency_at,protocol,cancel_protocol,cancelled_at,cstat,xmotivo,last_error,qr_url,created_at,updated_at FROM fiscal_nfce_emissions WHERE sale_id=$1",
          [saleId],
        )
      ).rows[0] ?? null
    );
  });
  app.get("/v1/fiscal/nfce/:saleId/danfe-data", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Sem permissão para visualizar DANFE NFC-e.",
      403,
    );
    const { saleId } = z.object({ saleId: z.uuid() }).parse(req.params);
    return getDanfeNfceData(db.pool, saleId);
  });
  app.post("/v1/fiscal/nfce/:saleId/email", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa"].includes(actor.role),
      "Sem permissão para enviar DANFE por e-mail.",
      403,
    );
    const { saleId } = z.object({ saleId: z.uuid() }).parse(req.params);
    const { email } = z
      .strictObject({ email: z.string().trim().email().max(200) })
      .parse(req.body);
    const data = await getDanfeNfceData(db.pool, saleId);
    const subject = `NFC-e ${data.series}/${data.number} - ${data.tradeName}`;
    const body = [
      `${data.tradeName} (CNPJ ${data.cnpj})`,
      `DANFE NFC-e nº ${data.number} · Série ${data.series}`,
      `Valor total: R$ ${(data.totalCents / 100).toFixed(2).replace(".", ",")}`,
      data.protocol ? `Protocolo SEFAZ: ${data.protocol}` : "",
      `Chave de acesso: ${data.formattedKey}`,
      `Consultar NFC-e: ${data.qrUrl}`,
    ]
      .filter(Boolean)
      .join("\n");
    const mailtoUrl = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    return {
      sent: false,
      email,
      mailtoUrl,
      subject,
      body,
      message:
        "Dados preparados para envio. Configure SMTP ou use o cliente de e-mail/copiar resumo.",
    };
  });
  app.get("/v1/fiscal/nfce/:saleId/danfe", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Sem permissão para visualizar DANFE NFC-e.",
      403,
    );
    const { saleId } = z.object({ saleId: z.uuid() }).parse(req.params);
    const html = await renderDanfeNfceHtml(db.pool, saleId);
    return reply.header("Content-Type", "text/html; charset=utf-8").send(html);
  });
}
