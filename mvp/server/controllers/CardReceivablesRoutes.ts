import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { ensure } from "../../shared/domain.js";
import type { AuthService } from "../services/authService.js";
import type { Database } from "../repositories/Database.js";
import { listCardReceivables } from "../services/cardReceivables.js";

const schema = { security: [{ session: [] }] };

export function registerCardReceivables(
  app: FastifyInstance,
  db: Database,
  auth: AuthService,
) {
  async function requireFinanceReader(req: FastifyRequest) {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Perfil sem permissão para consultar recebíveis de cartão.",
      403,
    );
    return actor;
  }

  app.get("/v1/card-receivables", { schema }, async (req) => {
    await requireFinanceReader(req);
    const query = z
      .object({
        status: z.string().trim().max(30).optional(),
        from: z.iso.date().optional(),
        to: z.iso.date().optional(),
        accountId: z.uuid().optional(),
        q: z.string().trim().max(100).optional(),
      })
      .parse(req.query);
    return listCardReceivables(db.pool, query);
  });
}
