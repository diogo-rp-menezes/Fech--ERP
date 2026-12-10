import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { ensure } from "../../shared/domain.js";
import type { AuthService } from "../services/authService.js";
import type { Database } from "../repositories/Database.js";
import {
  getReconciliationView,
  importBankStatement,
} from "../services/bankReconciliation.js";

const schema = { security: [{ session: [] }] };

export function registerBankReconciliation(
  app: FastifyInstance,
  db: Database,
  auth: AuthService,
) {
  async function requireFinanceReader(req: FastifyRequest) {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Contador"].includes(actor.role),
      "Perfil sem permissão para conciliação bancária.",
      403,
    );
    return actor;
  }

  app.get("/v1/reconciliation/view", { schema }, async (req) => {
    await requireFinanceReader(req);
    const query = z
      .object({
        accountId: z.uuid(),
        status: z.enum(["all", "pendente", "conciliado", "ignorado"]).optional(),
      })
      .parse(req.query);
    return getReconciliationView(db.pool, query);
  });

  app.post(
    "/v1/reconciliation/import",
    { schema, bodyLimit: 8_000_000 },
    async (req) => {
      const actor = await auth.actor(req.cookies.fecho);
      ensure(
        actor.role === "Gerente",
        "Somente o Gerente pode importar extratos bancários.",
        403,
      );
      const body = z
        .strictObject({
          accountId: z.uuid(),
          filename: z.string().trim().min(1).max(200),
          raw: z.string().min(1).max(6_000_000),
        })
        .parse(req.body);
      return importBankStatement(db.pool, actor, body);
    },
  );
}
