import type { Order } from "./views.js";
export const orderDisplayName = (order: Order) =>
  order.guest_name || order.customer_name || "Sem cliente identificado";
export function normalizeOrderSearch(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}
export function searchOrders(orders: Order[], text: string): Order[] {
  const query = normalizeOrderSearch(text);
  const table = /^mesa\s*(\d+)$/.exec(query);
  const number = /^(#\s*)?(\d+)$/.exec(query);
  const numeric = table
    ? BigInt(table[1]).toString()
    : number
      ? BigInt(number[2]).toString()
      : null;
  const score = (order: Order): number => {
    if (!query) return 0;
    if (table) return String(order.table_number) === numeric ? 0 : -1;
    if (number) {
      if (String(order.order_number) === numeric) return 0;
      return !number[1] && String(order.table_number) === numeric ? 1 : -1;
    }
    const matches = [order.guest_name ?? "", order.customer_name ?? ""]
      .map(normalizeOrderSearch)
      .filter((name) => query.split(/\s+/).every((word) => name.includes(word)))
      .map((name) => (name === query ? 0 : name.startsWith(query) ? 1 : 2));
    return matches.length ? Math.min(...matches) : -1;
  };
  return orders
    .map((order) => ({ order, score: score(order) }))
    .filter((result) => result.score >= 0)
    .sort(
      (a, b) =>
        a.score - b.score ||
        a.order.table_number - b.order.table_number ||
        a.order.order_number - b.order.order_number,
    )
    .map((result) => result.order);
}
