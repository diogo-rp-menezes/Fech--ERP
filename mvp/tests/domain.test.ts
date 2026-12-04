import { test } from "node:test";
import assert from "node:assert/strict";
import {
  businessDate,
  lineTotal,
  paymentTotals,
  totals,
} from "../shared/domain.js";
import { decimal } from "../web/api.js";
test("centavos, quantidade fracionária e serviço preservam os valores da regra atual", () => {
  assert.equal(lineTotal(1005, 1000), 1005);
  assert.equal(lineTotal(1990, 1250), 2488);
  assert.deepEqual(
    totals(
      [
        {
          productId: "x",
          name: "x",
          unitCents: 1990,
          costCents: 800,
          quantityMilli: 2000,
          note: "",
        },
      ],
      300,
      true,
    ),
    {
      grossCents: 3980,
      discountCents: 300,
      serviceCents: 398,
      totalCents: 4078,
    },
  );
  assert.throws(() => lineTotal(Number.MAX_SAFE_INTEGER, 2000));
  assert.throws(() => totals([], 1));
});
test("pagamento misto, confirmação externa, troco e formas duplicadas", () => {
  assert.deepEqual(
    paymentTotals(4000, [
      { method: "pix", amountCents: 2000, reference: "comprovante" },
      { method: "dinheiro", amountCents: 3000 },
    ]),
    { changeCents: 1000, cashCents: 2000 },
  );
  assert.throws(() =>
    paymentTotals(4000, [{ method: "pix", amountCents: 5000, reference: "x" }]),
  );
  assert.throws(() =>
    paymentTotals(4000, [{ method: "cartao", amountCents: 4000 }]),
  );
  assert.throws(() =>
    paymentTotals(4000, [
      { method: "dinheiro", amountCents: 2000 },
      { method: "dinheiro", amountCents: 2000 },
    ]),
  );
});
test("data no fuso da loja e interpretação decimal sem ponto flutuante", () => {
  assert.equal(businessDate("2026-10-29T02:00:00Z"), "2026-10-28");
  assert.equal(decimal("1,05"), 105);
  assert.equal(decimal("0.125", 3), 125);
  assert.throws(() => decimal("1.005"));
  assert.throws(() => decimal("-1"));
  assert.throws(() => decimal("1e3"));
});
