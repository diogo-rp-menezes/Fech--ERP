import type { PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import { ensure, safeInt } from "../../shared/domain.js";
export class OperationRepository {
  constructor(readonly client: PoolClient) {}
  async one(
    table:
      | "orders"
      | "products"
      | "tickets"
      | "customers"
      | "sales"
      | "shifts"
      | "fiscal_documents",
    id: string,
  ) {
    const row = (
      await this.client.query(`SELECT * FROM ${table} WHERE id=$1 FOR UPDATE`, [
        id,
      ])
    ).rows[0];
    ensure(row, "Registro não encontrado.", 404);
    return row;
  }
  version(row: { version: number }, expected: number) {
    ensure(
      row.version === expected,
      "O registro mudou em outro terminal. Atualize e confira antes de repetir.",
      409,
    );
  }
  async shift(review: { shiftId?: string; expectedShiftVersion?: number }) {
    ensure(
      review.shiftId && Number.isSafeInteger(review.expectedShiftVersion),
      "Este comando não informa o turno do caixa conferido. Atualize e reabra a operação.",
      422,
    );
    const row = (
      await this.client.query("SELECT * FROM shifts WHERE id=$1 FOR UPDATE", [
        review.shiftId,
      ])
    ).rows[0];
    ensure(
      row && !row.closed_at,
      "O turno conferido foi encerrado ou substituído. Confira o caixa antes de repetir.",
      409,
    );
    this.version(row, review.expectedShiftVersion!);
    return row;
  }
  async expectedCash(shiftId: string) {
    const value = (
      await this.client.query(
        "SELECT opening_cents + COALESCE((SELECT SUM(amount_cents) FROM cash_movements WHERE shift_id=$1),0) AS value FROM shifts WHERE id=$1",
        [shiftId],
      )
    ).rows[0].value;
    // SUM(bigint) é numeric no PostgreSQL e chega como texto pelo pg.
    return safeInt(Number(value));
  }
  async cash(
    shiftId: string,
    amount: number,
    kind: string,
    reason: string,
    saleId?: string,
  ) {
    const id = randomUUID();
    await this.client.query(
      "INSERT INTO cash_movements(id,shift_id,sale_id,amount_cents,kind,reason) VALUES($1,$2,$3,$4,$5,$6)",
      [id, shiftId, saleId, amount, kind, reason],
    );
    return id;
  }
  async stock(
    productId: string,
    deltaMilli: number,
    kind: string,
    reason: string,
    orderId?: string,
  ) {
    const p = await this.one("products", productId);
    const current = Math.round(Number(p.quantity) * 1000);
    ensure(current + deltaMilli >= 0, "Estoque insuficiente: " + p.name);
    await this.client.query(
      "UPDATE products SET quantity=quantity+$2::numeric/1000,version=version+1 WHERE id=$1",
      [productId, deltaMilli],
    );
    const movementId = randomUUID();
    await this.client.query(
      "INSERT INTO stock_movements(id,product_id,order_id,quantity,kind,reason,cost_cents,unit,command_id,actor_id) VALUES($1,$2,$3,$4::numeric/1000,$5,$6,$7,$8,NULLIF(current_setting('fecho.command_id',true),'')::uuid,NULLIF(current_setting('fecho.actor_id',true),'')::uuid)",
      [
        movementId,
        productId,
        orderId,
        deltaMilli,
        kind,
        reason,
        p.cost_cents,
        p.unit,
      ],
    );
    return movementId;
  }
  async restoreStock(orderId: string, reason: string) {
    const rows = (
      await this.client.query(
        "SELECT product_id,SUM(quantity)*1000 AS milli FROM stock_movements WHERE order_id=$1 GROUP BY product_id HAVING SUM(quantity)<0",
        [orderId],
      )
    ).rows;
    for (const row of rows)
      await this.stock(
        row.product_id,
        -Number(row.milli),
        "retorno",
        reason,
        orderId,
      );
  }
  async checkPhysicalReturn(orderId: string) {
    ensure(
      !(
        await this.client.query(
          "SELECT 1 FROM stock_movements WHERE order_id=$1 AND kind='receita'",
          [orderId],
        )
      ).rowCount,
      "Preparo consumido não retorna como ingrediente. Registre a perda; retorno automático é só de revenda conferida.",
    );
  }
  async touchShift(shiftId: string) {
    await this.client.query("UPDATE shifts SET version=version+1 WHERE id=$1", [
      shiftId,
    ]);
  }
}
