import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateConvertedUnitCost,
  inferPurchaseConversionFactor,
  suggestStoreProductName,
} from "../shared/purchaseConversion.js";

test("inferPurchaseConversionFactor reconhece embalagens CX/FD/PACK sem confundir com 350ML ou 500G", () => {
  assert.equal(
    inferPurchaseConversionFactor(
      "CX",
      "CERVEJA PILSEN PURO MALTE LATA 350ML CX C/12",
      "UN",
    ),
    "12",
  );
  assert.equal(
    inferPurchaseConversionFactor(
      "FD",
      "REFRIGERANTE COLA 12X350ML",
      "UN",
    ),
    "12",
  );
  assert.equal(
    inferPurchaseConversionFactor("CX", "AGUA MINERAL 500ML CX 24", "UN"),
    "24",
  );
  assert.equal(
    inferPurchaseConversionFactor("PCT", "COPO DESCARTAVEL 200ML COM 100 UN", "UN"),
    "100",
  );
  assert.equal(
    inferPurchaseConversionFactor("UN", "BISCOITO COOKIE 100G", "UN"),
    "1",
  );
  // Sem indicação de quantidade na descrição: exige preenchimento manual
  assert.equal(
    inferPurchaseConversionFactor("CX", "CERVEJA LATA 350ML", "UN"),
    "",
  );
});

test("suggestStoreProductName remove sufixos de caixa/fardo quando venda é em UN", () => {
  assert.equal(
    suggestStoreProductName(
      "CX",
      "CERVEJA PILSEN PURO MALTE LATA 350ML CX C/12",
      "UN",
    ),
    "CERVEJA PILSEN PURO MALTE LATA 350ML",
  );
  assert.equal(
    suggestStoreProductName("FD", "REFRIGERANTE 12X350ML", "UN"),
    "REFRIGERANTE 350ML",
  );
  assert.equal(
    suggestStoreProductName("UN", "BISCOITO COOKIE GOTAS CHOCOLATE 100G", "UN"),
    "BISCOITO COOKIE GOTAS CHOCOLATE 100G",
  );
});

test("calculateConvertedUnitCost divide custo da caixa pelo fator e nunca retorna preço da caixa sem fator", () => {
  // Caixa R$ 39,15 com 12 unidades -> R$ 3,2625/UN
  const cost = calculateConvertedUnitCost(39.15, "CX", "UN", 12);
  assert.ok(cost !== null);
  assert.equal(cost.toFixed(2), "3.26");

  // Sem fator informado em CX -> UN: retorna null (bloqueia sugerir R$ 39,15 como custo unitário)
  assert.equal(calculateConvertedUnitCost(39.15, "CX", "UN", 0), null);
  assert.equal(calculateConvertedUnitCost(39.15, "CX", "UN", Number.NaN), null);

  // Mesma unidade (UN -> UN): usa o valor direto
  assert.equal(calculateConvertedUnitCost(2.96, "UN", "UN", 1), 2.96);
});
