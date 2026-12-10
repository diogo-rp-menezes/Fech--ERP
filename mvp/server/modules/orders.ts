import { randomUUID } from "node:crypto";
import { OperationRepository } from "../repositories/OperationRepository.js";
import {
  ensure,
  totals,
  type Actor,
  type OrderItem,
} from "../../shared/domain.js";
import type { Command } from "../../shared/commands.js";
export async function handleOrders(
  repo: OperationRepository,
  actor: Actor,
  command: Extract<
    Command,
    {
      type:
        | "order.open"
        | "order.name"
        | "order.customer"
        | "order.send"
        | "order.cancel"
        | "ticket.advance";
    }
  >,
): Promise<{ id: string; [key: string]: unknown }> {
  const c = repo.client;
  const id = randomUUID();
  switch (command.type) {
    case "order.name": {
      const order = await repo.one("orders", command.orderId);
      repo.version(order, command.expectedVersion);
      ensure(order.status === "aberta", "Comanda encerrada.");
      await c.query(
        "UPDATE orders SET guest_name=$2,version=version+1 WHERE id=$1",
        [order.id, command.guestName.trim()],
      );
      return { id: order.id };
    }
    case "order.customer": {
      const order = await repo.one("orders", command.orderId);
      repo.version(order, command.expectedVersion);
      ensure(order.status === "aberta", "Comanda encerrada.");
      if (command.customerId) {
        const customer = await repo.one("customers", command.customerId);
        ensure(customer.active, "Cliente inativo.");
      }
      await c.query(
        "UPDATE orders SET customer_id=$2,version=version+1 WHERE id=$1",
        [order.id, command.customerId],
      );
      return { id: order.id };
    }
    case "order.open":
      await c.query(
        "INSERT INTO orders(id,table_number,guest_name) VALUES($1,$2,$3)",
        [id, command.tableNumber, command.guestName?.trim() ?? ""],
      );
      return { id };

    case "order.send": {
      const order = await repo.one("orders", command.orderId);
      repo.version(order, command.expectedVersion);
      ensure(order.status === "aberta", "Comanda encerrada.");
      const items: OrderItem[] = [];
      const stations = new Map<string, OrderItem[]>();
      for (const input of command.items) {
        const p = await repo.one("products", input.productId);
        ensure(p.active, "Produto inativo.");
        ensure(p.kind !== "insumo", "Insumo não pode ser vendido diretamente.");
        ensure(
          p.unit !== "UN" || input.quantityMilli % 1000 === 0,
          "Produto UN exige quantidade inteira.",
        );
        const parts = (
          await c.query("SELECT * FROM recipe_components WHERE product_id=$1", [
            p.id,
          ])
        ).rows;
        ensure(
          p.kind !== "preparado" || parts.length > 0,
          "Configure a ficha do produto preparado antes de enviar.",
        );
        if (p.stock_control)
          await repo.stock(
            p.id,
            -input.quantityMilli,
            "venda",
            "Envio de pedido",
            order.id,
          );
        else if (parts.length) {
          for (const part of parts) {
            const amount = Number(
              (BigInt(Math.round(Number(part.quantity) * 1000)) *
                BigInt(input.quantityMilli) +
                999n) /
                1000n,
            );
            await repo.stock(
              part.component_id,
              -amount,
              "receita",
              "Envio por ficha simples",
              order.id,
            );
          }
        }
        items.push({
          productId: p.id,
          name: p.name,
          unitCents: p.price_cents,
          costCents: p.cost_cents,
          quantityMilli: input.quantityMilli,
          note: input.note,
        });
        if (p.kind !== "servico" && p.route !== "nenhum")
          stations.set(p.route, [
            ...(stations.get(p.route) ?? []),
            items[items.length - 1],
          ]);
      }
      const all = [...order.items, ...items];
      totals(all);
      ensure(all.length <= 500, "Limite de itens da comanda atingido.");
      await c.query(
        "UPDATE orders SET items=$2,version=version+1 WHERE id=$1",
        [order.id, JSON.stringify(all)],
      );
      const ticketIds: string[] = [];
      for (const [station, lot] of stations) {
        const ticketId = ticketIds.length ? randomUUID() : id;
        ticketIds.push(ticketId);
        await c.query(
          "INSERT INTO tickets(id,order_id,table_number,items,station) VALUES($1,$2,$3,$4,$5)",
          [
            ticketId,
            order.id,
            order.table_number,
            JSON.stringify(lot),
            station,
          ],
        );
      }
      return { id: order.id, ticketId: ticketIds[0], ticketIds };
    }

    case "order.cancel": {
      const order = await repo.one("orders", command.orderId);
      repo.version(order, command.expectedVersion);
      ensure(order.status === "aberta", "Comanda encerrada.");
      if (command.returnStock) {
        await repo.checkPhysicalReturn(order.id);
        await repo.restoreStock(order.id, command.reason);
      }
      await c.query(
        "UPDATE orders SET status='cancelada',version=version+1 WHERE id=$1",
        [order.id],
      );
      await c.query(
        "UPDATE tickets SET status='cancelado',version=version+1,updated_at=now() WHERE order_id=$1 AND status<>'entregue'",
        [order.id],
      );
      return { id: order.id };
    }

    case "ticket.advance": {
      const ticket = await repo.one("tickets", command.ticketId);
      repo.version(ticket, command.expectedVersion);
      const next: Record<string, string> = {
        fila: "preparo",
        preparo: "pronto",
        pronto: "entregue",
      };
      ensure(
        next[ticket.status] === command.status,
        "Transição inválida do pedido.",
        409,
      );
      ensure(
        actor.role !== "Cozinha" || command.status !== "entregue",
        "Entrega é confirmada pelo salão.",
        403,
      );
      ensure(
        actor.role !== "Garçom" || command.status === "entregue",
        "Preparo é confirmado pela cozinha.",
        403,
      );
      await c.query(
        "UPDATE tickets SET status=$2,version=version+1,updated_at=now() WHERE id=$1",
        [ticket.id, command.status],
      );
      return { id: ticket.id };
    }
  }
}
