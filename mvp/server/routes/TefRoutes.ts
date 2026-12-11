import type { FastifyInstance } from "fastify";
import { AuthService } from "../services/authService.js";
import { Database } from "../repositories/Database.js";
import { TefService } from "../services/tefService.js";

export function registerTefRoutes(
  app: FastifyInstance,
  db: Database,
  auth: AuthService,
) {
  const tef = new TefService(db);

  app.get("/v1/tef/config", async (req, reply) => {
    await auth.actor(req.cookies.fecho);
    const config = await tef.getConfig();
    return reply.send({ config });
  });

  app.post("/v1/tef/config", async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const config = await tef.updateConfig(actor, req.body);
    return reply.send({ config });
  });

  app.post("/v1/tef/health", async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const status = await tef.checkStatus(actor);
    return reply.send(status);
  });

  app.get("/v1/tef/pending", async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const pending = await tef.listPending(actor);
    return reply.send({ pending });
  });

  app.get("/v1/tef/transactions", async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const q = (req.query ?? {}) as { limit?: string; status?: string };
    const transactions = await tef.listTransactions(actor, {
      limit: q.limit ? Number(q.limit) : 100,
      status: q.status,
    });
    return reply.send({ transactions });
  });

  app.post("/v1/tef/authorize", async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const transaction = await tef.authorize(actor, req.body);
    return reply.send({ transaction });
  });

  app.post("/v1/tef/confirm", async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const result = await tef.confirmBatch(actor, req.body);
    return reply.send(result);
  });

  app.post("/v1/tef/undo", async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const transaction = await tef.undo(actor, req.body);
    return reply.send({ transaction });
  });

  app.post("/v1/tef/cancel", async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const transaction = await tef.cancel(actor, req.body);
    return reply.send({ transaction });
  });

  app.post("/v1/tef/admin", async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const result = await tef.runAdmin(actor);
    return reply.send(result);
  });

  app.get("/v1/tef/export-logs", async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    const log = await tef.exportHomologationLog(actor);
    const stamp = new Date().toISOString().slice(0, 10);
    return reply
      .header("Content-Type", "text/plain; charset=utf-8")
      .header(
        "Content-Disposition",
        `attachment; filename="fecho-tef-paygo-homologacao-${stamp}.txt"`,
      )
      .send(log);
  });
}
