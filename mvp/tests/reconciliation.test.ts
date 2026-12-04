import type { Payment } from "../shared/domain.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { reconcileDay } from "../shared/reconciliation.js";
import {
  salesCSV,
  receiptsCSV,
  type QueryService,
} from "../server/services/queryService.js";
test("venda mista desconta troco e separa fiado novo de dívida recebida", () => {
  const active = {
    cash_cents: 2000,
    payments: [
      { method: "dinheiro", amountCents: 3000 },
      { method: "cartao", amountCents: 2000 },
      { method: "pix", amountCents: 1000 },
      { method: "fiado", amountCents: 5000 },
    ],
    reversed_at: null,
  } satisfies { cash_cents: number; payments: Payment[]; reversed_at: null };
  const result = reconcileDay(
    [active, { ...active, reversed_at: "2026-10-29" }],
    [{ method: "dinheiro", amount_cents: 1500 }],
  );
  assert.deepEqual(result.salesByMethod, {
    dinheiro: 2000,
    cartao: 2000,
    pix: 1000,
    fiado: 5000,
  });
  assert.deepEqual(result.receiptsByMethod, {
    dinheiro: 1500,
    cartao: 0,
    pix: 0,
  });
  assert.deepEqual(result.receivedByMethod, {
    dinheiro: 3500,
    cartao: 2000,
    pix: 1000,
  });
  assert.equal(result.receivedCents, 6500);
  assert.equal(result.newCreditCents, 5000);
  assert.equal(result.creditReceiptsCents, 1500);
});
test("CSV mantém uma linha por recebimento mesmo com várias alocações e neutraliza fórmulas", () => {
  const report = {
    date: "2026-10-29",
    sales: [
      {
        id: "sale",
        total_cents: 10000,
        cash_cents: 2000,
        change_cents: 1000,
        credit_cents: 5000,
        payments: [
          {
            method: "cartao",
            amountCents: 2000,
            reference: ' =HYPERLINK("malicioso")',
          },
          { method: "pix", amountCents: 1000, reference: 'NSU;"123"' },
        ],
        snapshot: { serviceCents: 0 },
        shift_id: "shift",
      },
    ],
    receipts: [
      {
        id: "receipt",
        customer_name: "=1+2",
        amount_cents: 1500,
        method: "dinheiro",
        reference: "@SUM(1)",
        allocations: [
          { saleId: "old1", amountCents: 1000 },
          { saleId: "old2", amountCents: 500 },
        ],
      },
    ],
  } as unknown as Awaited<ReturnType<QueryService["report"]>>;
  const receipts = receiptsCSV(report),
    sales = salesCSV(report);
  assert.equal(receipts.split("\r\n").length, 2);
  assert.equal(sales.split("\r\n").length, 2);
  assert.match(receipts, /"'=1\+2"/);
  assert.match(receipts, /"'@SUM\(1\)"/);
  assert.match(sales, /"' =HYPERLINK\(""malicioso""\)"/);
  assert.match(sales, /"NSU;""123"""/);
  assert.match(receipts, /old1/);
  assert.match(receipts, /old2/);
  assert.equal(receipts.match(/"1500"/g)?.length, 1);
  assert.match(sales, /"cartao_centavos"/);
  assert.match(sales, /"troco_centavos"/);
});
