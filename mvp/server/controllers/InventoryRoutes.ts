import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ensure } from "../../shared/domain.js";
import type { AuthService } from "../services/authService.js";
import type { Database } from "../repositories/Database.js";
import { inventoryPreview } from "../services/inventory.js";

export function registerInventory(
  app: FastifyInstance,
  db: Database,
  auth: AuthService,
) {
  const schema = { security: [{ session: [] }] };
  app.get("/v1/inventory", { schema }, async (req) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(actor.role === "Gerente", "Sem acesso ao inventário.", 403);
    const { productId } = z.object({ productId: z.uuid() }).parse(req.query);
    return db.transaction(async (c) => {
      const rows = (
        await c.query(
          "SELECT * FROM inventory_counts WHERE product_id=$1 ORDER BY started_at DESC,id DESC LIMIT 30",
          [productId],
        )
      ).rows;
      const counts = [];
      for (const row of rows)
        counts.push({ ...row, ...(await inventoryPreview(c, row)) });
      return { serverTime: new Date().toISOString(), counts };
    });
  });
  app.get("/v1/stock/ledger", { schema }, async (req, reply) => {
    const actor = await auth.actor(req.cookies.fecho);
    ensure(
      ["Gerente", "Contador"].includes(actor.role),
      "Sem acesso ao histórico de estoque.",
      403,
    );
    const query = z
      .object({
        productId: z.uuid(),
        before: z.coerce.number().int().positive().safe().optional(),
        format: z.enum(["json", "csv"]).default("json"),
      })
      .parse(req.query);
    const isCsv = query.format === "csv";
    const rows = (
      await db.pool.query(
        `WITH ledger AS (
         SELECT m.id,m.ledger_number,m.recorded_at,m.unit,m.kind,m.reason,m.order_id,
                u.name AS actor_name,(m.quantity*1000)::bigint AS quantity_milli,
                (SUM(m.quantity) OVER (ORDER BY m.ledger_number)*1000)::bigint AS balance_milli
           FROM stock_movements m LEFT JOIN users u ON u.id=m.actor_id
          WHERE m.product_id=$1
       ) SELECT * FROM ledger WHERE ($2::bigint IS NULL OR ledger_number<$2)
         ORDER BY ledger_number DESC
         LIMIT CASE WHEN $3::boolean THEN NULL ELSE 100 END`,
        [query.productId, isCsv ? null : (query.before ?? null), isCsv],
      )
    ).rows;
    if (isCsv) {
      const cell = (value: unknown) =>
        '"' +
        String(value instanceof Date ? value.toISOString() : (value ?? ""))
          .replace(/^(?=\s*[=+@-])/u, "'")
          .replaceAll('"', '""') +
        '"';
      const columns = [
        "ledger_number",
        "recorded_at",
        "unit",
        "kind",
        "quantity_milli",
        "balance_milli",
        "order_id",
        "actor_name",
        "reason",
      ] as const;
      const csv =
        "\ufeff" +
        [
          columns.map(cell).join(";"),
          ...rows.map((row) => columns.map((key) => cell(row[key])).join(";")),
        ].join("\r\n");
      const sha256 = createHash("sha256").update(csv).digest("hex");
      reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header("X-Fecho-SHA256", sha256)
        .header(
          "Content-Disposition",
          `attachment; filename="fecho-estoque-${query.productId}.csv"`,
        );
      return csv;
    }
    return {
      movements: rows,
      nextBefore: rows.length === 100 ? rows.at(-1)!.ledger_number : null,
    };
  });
}
