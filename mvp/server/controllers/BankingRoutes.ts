import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { ensure } from "../../shared/domain.js";
import type { AuthService } from "../services/authService.js";
import type { Database } from "../repositories/Database.js";
import {
  listBankTransactions,
  listFinancialAccounts,
} from "../services/banking.js";

const schema = { security: [{ session: [] }] };

export function registerBanking(
  app: FastifyInstance,
  db: Database,
  auth: AuthService,
) {
  async function requireFinanceReader(req: FastifyRequest) {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Perfil sem permissão para consultar contas financeiras.",
      403,
    );
    return actor;
  }

  app.get("/v1/banking/accounts", { schema }, async (req) => {
    await requireFinanceReader(req);
    const { includeInactive } = z
      .object({ includeInactive: z.enum(["true", "false"]).optional() })
      .parse(req.query);
    return {
      accounts: await listFinancialAccounts(
        db.pool,
        includeInactive === "true",
      ),
    };
  });

  app.get("/v1/banking/transactions", { schema }, async (req) => {
    await requireFinanceReader(req);
    const query = z
      .object({
        accountId: z.uuid().optional(),
        from: z.iso.date().optional(),
        to: z.iso.date().optional(),
        kind: z.string().trim().max(40).optional(),
        q: z.string().trim().max(120).optional(),
        limit: z.coerce.number().int().min(1).max(300).optional(),
      })
      .parse(req.query);
    return listBankTransactions(db.pool, query);
  });
}
