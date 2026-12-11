import Fastify, { type FastifyServerOptions } from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import websocket from "@fastify/websocket";
import swagger from "@fastify/swagger";
import staticFiles from "@fastify/static";
import type { WebSocket } from "ws";
import { X509Certificate } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z, ZodError } from "zod";
import type { Config } from "./config.js";
import { Database } from "./repositories/Database.js";
import { AuthService, userSchema } from "./services/authService.js";
import { QueryService } from "./services/queryService.js";
import { OperationService } from "./services/operationService.js";
import { OperationController } from "./controllers/OperationController.js";
import { AuthController } from "./controllers/AuthController.js";
import { DomainError, ensure } from "../shared/domain.js";
import { envelopeSchema } from "../shared/commands.js";
import { classificationInput } from "../shared/fiscalClassification.js";
import { registerFiscalOperation } from "./controllers/FiscalOperationRoutes.js";
import { registerInventory } from "./controllers/InventoryRoutes.js";
import { registerPayables } from "./controllers/PayablesRoutes.js";
import { registerProduction } from "./controllers/ProductionRoutes.js";
import { registerReports } from "./controllers/ReportRoutes.js";
import { registerBanking } from "./controllers/BankingRoutes.js";
import { registerPaymentMethods } from "./controllers/PaymentMethodsRoutes.js";
import { registerCardReceivables } from "./controllers/CardReceivablesRoutes.js";
import { registerBankReconciliation } from "./controllers/BankReconciliationRoutes.js";
import { registerTefRoutes } from "./routes/TefRoutes.js";
import { classifyProduct } from "./services/fiscalClassification.js";
import { validateEnvironment } from "./trainingEnvironment.js";
export async function createApp(config: Config, db: Database, logger = true) {
  await validateEnvironment(config, db.pool);
  const https =
    config.TLS_CERT_FILE && config.TLS_KEY_FILE
      ? {
          cert: readFileSync(config.TLS_CERT_FILE),
          key: readFileSync(config.TLS_KEY_FILE),
        }
      : undefined;
  const certificateExpiresAt = https
    ? new X509Certificate(https.cert).validTo
    : null;
  if (certificateExpiresAt && Date.parse(certificateExpiresAt) <= Date.now())
    throw Error("Certificado TLS expirado.");
  const options: FastifyServerOptions = {
    logger: logger
      ? {
          redact: [
            "req.headers.cookie",
            "req.headers.authorization",
            "res.headers.set-cookie",
          ],
        }
      : false,
    ...(https ? { https } : {}),
    bodyLimit: 1_200_000,
    ajv: { customOptions: { removeAdditional: false, useDefaults: false } },
  };
  const app = Fastify(options);
  await app.register(cookie);
  await app.register(rateLimit, { max: 500, timeWindow: "1 minute" });
  await app.register(swagger, {
    openapi: {
      info: { title: "Fechô · Servidor da loja", version: "0.1.0" },
      components: {
        securitySchemes: {
          session: { type: "apiKey", in: "cookie", name: "fecho" },
        },
      },
    },
  });
  await app.register(websocket, { options: { maxPayload: 1024 } });
  const auth = new AuthService(db);
  registerInventory(app, db, auth);
  registerPayables(app, db, auth);
  registerProduction(app, db, auth);
  registerReports(app, db, auth);
  registerBanking(app, db, auth);
  registerPaymentMethods(app, db, auth);
  registerCardReceivables(app, db, auth);
  registerBankReconciliation(app, db, auth);
  registerTefRoutes(app, db, auth);
  const operations = new OperationController(
    auth,
    new OperationService(db, config.FECHO_ENVIRONMENT),
    new QueryService(db),
  );
  const access = new AuthController(
    auth,
    config.APP_ORIGIN.startsWith("https://"),
  );
  app.addHook("onRequest", async (req, reply) => {
    reply
      .header("X-Content-Type-Options", "nosniff")
      .header("Referrer-Policy", "same-origin")
      .header("X-Frame-Options", "DENY");
    reply.header(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    );
    if (req.url.startsWith("/v1/")) reply.header("Cache-Control", "no-store");
    if (
      req.url.startsWith("/v1/") &&
      !["GET", "HEAD", "OPTIONS"].includes(req.method)
    ) {
      if (
        req.headers["x-fecho-request"] !== "1" ||
        (req.headers.origin && req.headers.origin !== config.APP_ORIGIN)
      )
        throw new DomainError(403, "Origem da requisição não permitida.");
    }
  });
  app.setErrorHandler(
    (
      error: Error & {
        code?: string;
        validation?: unknown;
        statusCode?: number;
      },
      req,
      reply,
    ) => {
      if (error instanceof ZodError)
        return reply.code(400).send({
          error: "Revise os campos informados.",
          fields: error.issues.map((i) => ({
            path: i.path.join("."),
            message: i.message,
          })),
        });
      if (error instanceof DomainError)
        return reply.code(error.status).send({ error: error.message });
      if (error.validation)
        return reply
          .code(400)
          .send({ error: "Pedido inválido. Confira os campos e limites." });
      if (error.code === "23505")
        return reply
          .code(409)
          .send({ error: "Registro já existe. Atualize os dados." });
      if (error.statusCode && error.statusCode < 500)
        return reply.code(error.statusCode).send({
          error:
            error.statusCode === 429
              ? "Muitas tentativas. Aguarde um minuto."
              : "Pedido não permitido.",
        });
      req.log.error(
        { err: { name: error.name, code: error.code }, requestId: req.id },
        "Falha na operação",
      );
      return reply.code(503).send({
        error:
          "Operação não confirmada. Verifique a conexão e repita o mesmo pedido.",
      });
    },
  );
  const secured = { security: [{ session: [] }] };
  app.get("/health", async (_req, reply) => {
    await db.pool.query("SELECT 1");
    return reply.send({
      status: "ok",
      mode: "local-authority",
      environment: config.FECHO_ENVIRONMENT,
      trainingId: config.FECHO_TRAINING_ID ?? null,
      certificateExpiresAt,
    });
  });
  app.post(
    "/v1/auth/login",
    {
      config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object",
          required: ["username", "credential"],
          properties: {
            username: { type: "string", maxLength: 80 },
            credential: { type: "string", maxLength: 200 },
            pin: { type: "boolean" },
          },
          additionalProperties: false,
        },
      },
    },
    access.login.bind(access),
  );
  app.post("/v1/auth/logout", access.logout.bind(access));
  app.get("/v1/state", { schema: secured }, operations.state.bind(operations));
  if (config.FECHO_ENVIRONMENT === "operation")
    registerFiscalOperation(app, db, auth);
  else {
    app.post(
      "/v1/fiscal/classification/preview",
      {
        schema: {
          ...secured,
          body: z.toJSONSchema(classificationInput, {
            io: "input",
            target: "draft-7",
          }),
        },
      },
      async (req) => {
        const actor = await auth.actor(req.cookies.fecho);
        ensure(
          actor.role === "Gerente",
          "Sem permissão para o laboratório fiscal.",
          403,
        );
        const input = classificationInput.parse(req.body);
        return db.transaction(
          async (c) => (await classifyProduct(c, input)).result,
        );
      },
    );
    app.get(
      "/v1/fiscal/classification/latest",
      { schema: secured },
      async (req) => {
        const actor = await auth.actor(req.cookies.fecho);
        ensure(
          actor.role === "Gerente",
          "Sem permissão para o laboratório fiscal.",
          403,
        );
        const { productId } = z
          .object({ productId: z.uuid() })
          .parse(req.query);
        const { rows } = await db.pool.query(
          `SELECT product_version AS "productVersion", reference_date AS date,
              snapshot->'classification' AS classification, snapshot->'issues' AS issues
       FROM fiscal_classification_trials WHERE product_id=$1 ORDER BY created_at DESC,id LIMIT 1`,
          [productId],
        );
        return rows[0] ?? null;
      },
    );
  }
  app.post(
    "/v1/commands",
    {
      schema: {
        ...secured,
        description:
          "Novos sale.pay, sale.reverse, credit.receive e cash.move exigem shiftId e expectedShiftVersion conferidos. Omissão só permite replay de um commandId já confirmado com o payload histórico original; nunca uma nova escrita. Turno fechado, substituído ou versão alterada retorna conflito sem mutação.",
        body: z.toJSONSchema(envelopeSchema, {
          io: "input",
          target: "draft-7",
        }),
      },
    },
    operations.execute.bind(operations),
  );
  app.get(
    "/v1/shifts/closed",
    {
      schema: {
        ...secured,
        querystring: {
          type: "object",
          required: ["from", "to"],
          properties: {
            from: { type: "string", format: "date" },
            to: { type: "string", format: "date" },
          },
        },
      },
    },
    operations.closedShifts.bind(operations),
  );
  app.post(
    "/v1/shifts/:shiftId/conferences",
    { schema: secured },
    operations.createShiftConference.bind(operations),
  );
  app.get(
    "/v1/sales",
    {
      schema: {
        ...secured,
        querystring: {
          type: "object",
          required: ["from", "to"],
          properties: {
            from: { type: "string", format: "date" },
            to: { type: "string", format: "date" },
          },
        },
      },
    },
    operations.sales.bind(operations),
  );
  app.get(
    "/v1/reports/daily",
    {
      schema: {
        ...secured,
        querystring: {
          type: "object",
          required: ["date"],
          properties: {
            date: { type: "string", format: "date" },
            format: {
              type: "string",
              enum: ["csv", "json", "receipts-csv", "shifts-csv", "package"],
            },
          },
        },
      },
    },
    operations.report.bind(operations),
  );
  app.get("/v1/audit", { schema: secured }, operations.audit.bind(operations));
  app.get("/v1/users", { schema: secured }, operations.users.bind(operations));
  app.get(
    "/v1/rbac/roles",
    { schema: secured },
    operations.roles.bind(operations),
  );
  app.post(
    "/v1/users",
    {
      schema: {
        ...secured,
        body: z.toJSONSchema(userSchema, { io: "input", target: "draft-7" }),
      },
    },
    access.createUser.bind(access),
  );
  app.post(
    "/v1/users/:id/credentials",
    { schema: secured },
    async (req) => {
      const actor = await auth.actor(req.cookies.fecho);
      const { id } = z.object({ id: z.uuid() }).parse(req.params);
      return auth.resetUserCredentials(actor, id, req.body);
    },
  );
  app.post("/v1/users/:id/unlock", { schema: secured }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    return auth.unlockUser(actor, id);
  });
  app.get("/v1/terminals", { schema: secured }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    return { terminals: await auth.listTerminals(actor) };
  });
  app.post("/v1/terminals/:id/revoke", { schema: secured }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    return auth.revokeTerminal(actor, id);
  });
  app.post(
    "/v1/terminals",
    {
      schema: {
        ...secured,
        body: {
          type: "object",
          required: ["name"],
          properties: { name: { type: "string", minLength: 1, maxLength: 80 } },
          additionalProperties: false,
        },
      },
    },
    access.terminal.bind(access),
  );
  app.get("/v1/openapi.json", async (req) => {
    await auth.actor(req.cookies.fecho);
    return app.swagger();
  });
  const sockets = new Map<WebSocket, string>();
  app.get(
    "/v1/events",
    {
      websocket: true,
      preValidation: async (req) => {
        if (req.headers.origin && req.headers.origin !== config.APP_ORIGIN)
          throw new DomainError(403, "Origem não permitida.");
        await auth.actor(req.cookies.fecho);
      },
    },
    (socket, req) => {
      sockets.set(socket, req.cookies.fecho!);
      socket.on("error", () => sockets.delete(socket));
      socket.on("close", () => sockets.delete(socket));
      socket.send(JSON.stringify({ type: "refresh" }));
      socket.on("message", () => socket.close(1008, "Canal de leitura"));
    },
  );
  let revision = -1;
  let polling = false;
  const timer = setInterval(async () => {
    if (polling || !sockets.size) return;
    polling = true;
    try {
      const current = Number(
        (await db.pool.query("SELECT COALESCE(MAX(id),0) AS id FROM events"))
          .rows[0].id,
      );
      for (const [socket, token] of sockets) {
        try {
          await auth.actor(token);
          if (current !== revision && socket.readyState === 1)
            socket.send(JSON.stringify({ type: "refresh", revision: current }));
        } catch {
          socket.close(1008, "Sessão encerrada");
          sockets.delete(socket);
        }
      }
      revision = current;
    } catch {
      app.log.error("Banco indisponível durante atualização de terminais");
    } finally {
      polling = false;
    }
  }, 500);
  timer.unref();
  app.addHook("onClose", async () => {
    clearInterval(timer);
    for (const socket of sockets.keys()) socket.close(1001);
  });
  const dist = fileURLToPath(new URL("../dist/", import.meta.url));
  if (existsSync(dist)) {
    await app.register(staticFiles, { root: dist });
    app.setNotFoundHandler((req, reply) =>
      req.url.startsWith("/v1/")
        ? reply.code(404).send({ error: "Rota não encontrada." })
        : reply.sendFile("index.html"),
    );
  }
  await app.ready();
  return app;
}
