import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ensure } from "../../shared/domain.js";
import type { AuthService } from "../services/authService.js";
import type { Database } from "../repositories/Database.js";
import {
  getPayableDetail,
  listPayables,
  listPurchaseCandidates,
  listSuppliers,
} from "../services/payables.js";

const listQuerySchema = z.object({
  status: z
    .enum([
      "all",
      "em_aberto",
      "vencidas",
      "vence_7d",
      "aberto",
      "parcial",
      "pago",
      "cancelado",
    ])
    .optional(),
  category: z.string().max(40).optional(),
  supplierId: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  q: z.string().max(120).optional(),
  referenceDate: z.iso.date().optional(),
});

const suppliersQuerySchema = z.object({
  q: z.string().max(120).optional(),
  activeOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export function registerPayables(
  app: FastifyInstance,
  db: Database,
  auth: AuthService,
) {
  const schema = { security: [{ session: [] }] };

  app.get("/v1/payables", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Sem acesso ao contas a pagar.",
      403,
    );
    const query = listQuerySchema.parse(req.query);
    return listPayables(db.pool, query);
  });

  app.get("/v1/payables/suppliers", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Sem acesso aos fornecedores.",
      403,
    );
    const query = suppliersQuerySchema.parse(req.query);
    return { suppliers: await listSuppliers(db.pool, query) };
  });

  app.get("/v1/payables/purchases-available", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Contador"].includes(actor.role),
      "Sem acesso às NF-e para contas a pagar.",
      403,
    );
    return { purchases: await listPurchaseCandidates(db.pool) };
  });

  app.get("/v1/payables/:id", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Caixa", "Contador"].includes(actor.role),
      "Sem acesso ao detalhe da conta a pagar.",
      403,
    );
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    return getPayableDetail(db.pool, id);
  });
}
