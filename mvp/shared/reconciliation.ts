import type { Payment } from "./domain.js";
export type DayReconciliation = {
  salesByMethod: Record<Payment["method"], number>;
  receiptsByMethod: Record<"dinheiro" | "cartao" | "pix", number>;
  receivedByMethod: Record<"dinheiro" | "cartao" | "pix", number>;
  receivedCents: number;
  newCreditCents: number;
  creditReceiptsCents: number;
};
export function reconcileDay(
  sales: { cash_cents: number; payments: Payment[]; reversed_at: unknown }[],
  receipts: { method: "dinheiro" | "cartao" | "pix"; amount_cents: number }[],
): DayReconciliation {
  const salesByMethod = { dinheiro: 0, cartao: 0, pix: 0, fiado: 0 },
    receiptsByMethod = { dinheiro: 0, cartao: 0, pix: 0 };
  for (const sale of sales) {
    if (sale.reversed_at) continue;
    salesByMethod.dinheiro += sale.cash_cents;
    for (const p of sale.payments)
      if (p.method !== "dinheiro") salesByMethod[p.method] += p.amountCents;
  }
  for (const receipt of receipts)
    receiptsByMethod[receipt.method] += receipt.amount_cents;
  const receivedByMethod = {
    dinheiro: salesByMethod.dinheiro + receiptsByMethod.dinheiro,
    cartao: salesByMethod.cartao + receiptsByMethod.cartao,
    pix: salesByMethod.pix + receiptsByMethod.pix,
  };
  return {
    salesByMethod,
    receiptsByMethod,
    receivedByMethod,
    receivedCents: Object.values(receivedByMethod).reduce((a, b) => a + b, 0),
    newCreditCents: salesByMethod.fiado,
    creditReceiptsCents: Object.values(receiptsByMethod).reduce(
      (a, b) => a + b,
      0,
    ),
  };
}
