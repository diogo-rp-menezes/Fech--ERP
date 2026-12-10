import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { ensure } from "../../shared/domain.js";
import type { AuthService } from "../services/authService.js";
import type { Database } from "../repositories/Database.js";
import { listPaymentMethods } from "../services/paymentMethods.js";

const schema = { security: [{ session: [] }] };

export function registerPaymentMethods(
  app: FastifyInstance,
  db: Database,
  auth: AuthService,
) {
  async function requireActor(req: FastifyRequest) {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa", "Garçom", "Contador"].includes(actor.role),
      "Perfil sem permissão para consultar formas de pagamento.",
      403,
    );
    return actor;
  }

  app.get("/v1/payment-methods", { schema }, async (req) => {
    await requireActor(req);
    const { includeInactive } = z
      .object({ includeInactive: z.enum(["true", "false"]).optional() })
      .parse(req.query);
    return {
      paymentMethods: await listPaymentMethods(
        db.pool,
        includeInactive === "true",
      ),
    };
  });
}
