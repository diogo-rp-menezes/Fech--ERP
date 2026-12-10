import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ensure } from "../../shared/domain.js";
import type { AuthService } from "../services/authService.js";
import type { Database } from "../repositories/Database.js";
import {
  getProductionOrderDetail,
  listProductionOrders,
} from "../services/production.js";

const listQuerySchema = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  productId: z.uuid().optional(),
  status: z
    .enum(["all", "em_producao", "concluida", "cancelada", "estornada"])
    .optional(),
});

export function registerProduction(
  app: FastifyInstance,
  db: Database,
  auth: AuthService,
) {
  const schema = { security: [{ session: [] }] };

  app.get("/v1/production", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Cozinha", "Contador"].includes(actor.role),
      "Sem acesso ao módulo de produção.",
      403,
    );
    const query = listQuerySchema.parse(req.query);
    return listProductionOrders(db.pool, query);
  });

  app.get("/v1/production/:id", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Cozinha", "Contador"].includes(actor.role),
      "Sem acesso ao detalhe da ordem de produção.",
      403,
    );
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    return getProductionOrderDetail(db.pool, id);
  });
}
