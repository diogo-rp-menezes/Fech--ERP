import { test } from "node:test";
import assert from "node:assert/strict";
import { draftItem, parseQuickEntry } from "../shared/order-entry.js";
import type { Product } from "../shared/views.js";
const product: Product = {
  id: "p1",
  code: "0001",
  name: "Água",
  price_cents: 600,
  quantity: "10",
  unit: "UN",
  active: true,
  stock_control: true,
  version: 1,
  kind: "revenda",
  route: "balcao",
  minimum_quantity: "0",
};
test("atalho resolve código permanente com zeros e quantidade exata", () => {
  assert.equal(
    parseQuickEntry(" 2 * 0001 ", [product]).item.quantityMilli,
    2000,
  );
  assert.equal(parseQuickEntry("2*1", [product]).item.productId, "p1");
  assert.equal(parseQuickEntry("0001", [product]).item.quantityMilli, 1000);
  const large = { ...product, code: "10000" };
  assert.equal(parseQuickEntry("3 * 10000", [large]).product.code, "10000");
});
test("KG e L aceitam decimal sem arredondar; UN exige inteiro", () => {
  for (const unit of ["KG", "L"] as const)
    assert.equal(
      parseQuickEntry("0,125 * 1", [{ ...product, unit }]).item.quantityMilli,
      125,
    );
  assert.throws(() => parseQuickEntry("0.5 * 1", [product]), /inteira/);
  assert.equal(draftItem(product, "2,000", " sem gelo ").note, "sem gelo");
});
test("atalho recusa sintaxe ambígua, zero, negativos e excesso de precisão/quantidade", () => {
  for (const text of [
    "0 * 1",
    "-1 * 1",
    "2 * 1 * 3",
    "1e3 * 1",
    "0.0001 * 1",
    "1.000,50 * 1",
    "1000001 * 1",
    "2 * abc",
    "",
    "2 *",
  ])
    assert.throws(() => parseQuickEntry(text, [product]), Error, text);
});
test("código não pode depender da posição nem permitir insumo ou inativo", () => {
  const other = { ...product, id: "p2", code: "0002", name: "Açaí" };
  assert.equal(
    parseQuickEntry("1 * 1", [other, product]).item.productId,
    product.id,
  );
  assert.throws(
    () => parseQuickEntry("1 * 3", [product, other]),
    /não encontrado/,
  );
  assert.throws(
    () => parseQuickEntry("1 * 1", [{ ...product, active: false }]),
    /disponível/,
  );
  assert.throws(
    () => parseQuickEntry("1 * 1", [{ ...product, kind: "insumo" }]),
    /disponível/,
  );
});
