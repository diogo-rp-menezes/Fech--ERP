import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { ensure } from "../../shared/domain.js";
import type { AuthService } from "../services/authService.js";
import type { Database } from "../repositories/Database.js";
import {
  listBankTransactions,
  listFinancialAccounts,
} from "../services/banking.js";

import { BANK_TRANSACTION_KIND_LABELS } from "../../shared/banking.js";

const schema = { security: [{ session: [] }] };

function csvCell(v: string): string {
  const s = v.replaceAll('"', '""');
  return /[";\r\n]/.test(s) ? `"${s}"` : s;
}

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
    const [accounts, drawerRes] = await Promise.all([
      listFinancialAccounts(db.pool, includeInactive === "true"),
      db.pool.query(
        `SELECT s.id AS shift_id, u.name AS operator_name,
                (s.opening_cents + COALESCE((SELECT SUM(cm.amount_cents) FROM cash_movements cm WHERE cm.shift_id = s.id), 0))::bigint AS balance_cents
           FROM shifts s
           JOIN users u ON u.id = s.operator_id
          WHERE s.closed_at IS NULL
          ORDER BY s.opened_at DESC
          LIMIT 1`,
      ),
    ]);
    const d = drawerRes.rows[0];
    return {
      accounts,
      openDrawer: d
        ? {
            shiftId: String(d.shift_id),
            operatorName: String(d.operator_name),
            balanceCents: Number(d.balance_cents),
          }
        : null,
    };
  });

  app.get("/v1/banking/transactions", { schema }, async (req, reply) => {
    await requireFinanceReader(req);
    const query = z
      .object({
        accountId: z.uuid().optional(),
        from: z.iso.date().optional(),
        to: z.iso.date().optional(),
        kind: z.string().trim().max(40).optional(),
        q: z.string().trim().max(120).optional(),
        limit: z.coerce.number().int().min(1).max(1000).optional(),
        offset: z.coerce.number().int().min(0).max(100_000).optional(),
        format: z.enum(["json", "csv"]).optional(),
      })
      .parse(req.query);
    if (query.format === "csv") {
      const data = await listBankTransactions(db.pool, {
        ...query,
        limit: 1000,
        offset: 0,
      });
      const header = [
        "Data",
        "Conta",
        "Tipo",
        "Descricao",
        "Referencia",
        "Valor_R$",
        "Saldo_Apos_R$",
        "Conciliado",
        "Operador",
      ].join(";");
      const body = data.transactions
        .map((tx) =>
          [
            tx.transaction_date.split("-").reverse().join("/"),
            tx.account_name ?? "",
            BANK_TRANSACTION_KIND_LABELS[tx.kind] ?? tx.kind,
            tx.description,
            tx.reference,
            (tx.amount_cents / 100).toFixed(2).replace(".", ","),
            (tx.balance_after_cents / 100).toFixed(2).replace(".", ","),
            tx.reconciled_at ? "Sim" : "Nao",
            tx.actor_name ?? "Sistema",
          ]
            .map(csvCell)
            .join(";"),
        )
        .join("\r\n");
      reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header(
          "Content-Disposition",
          `attachment; filename="extrato-bancario-${query.from ?? "inicio"}-a-${query.to ?? "hoje"}.csv"`,
        );
      return "\uFEFF" + header + "\r\n" + body;
    }
    return listBankTransactions(db.pool, query);
  });
}
