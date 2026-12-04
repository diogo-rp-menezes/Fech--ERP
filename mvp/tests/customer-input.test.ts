import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatCustomerPhone,
  parseCustomerPhone,
  matchesCustomerPhone,
  caretAfterDigits,
  parseCustomerLimit,
  formatCustomerLimit,
} from "../shared/customer-input.js";

test("telefone nacional: fixo, celular, vazio e colagem com +55", () => {
  for (const [raw, display, digits] of [
    ["6132221234", "(61) 3222-1234", "6132221234"],
    ["61981490156", "(61) 98149-0156", "61981490156"],
    ["(61) 98149-0156", "(61) 98149-0156", "61981490156"],
    ["+55 (61) 98149-0156", "(61) 98149-0156", "61981490156"],
    ["", "", ""],
  ]) {
    assert.equal(formatCustomerPhone(raw), display);
    assert.equal(parseCustomerPhone(display), digits);
    assert.equal(parseCustomerPhone(raw), digits);
  }
  assert.equal(formatCustomerPhone("6198"), "(61) 98");
});
test("telefone inválido permanece corrigível sem cortes nem remoção de letras", () => {
  for (const raw of [
    "619814901567",
    "61981490156 ramal 2",
    "+55 123",
    "123abc",
  ]) {
    assert.equal(formatCustomerPhone(raw), raw);
    assert.throws(() => parseCustomerPhone(raw));
  }
  for (const raw of ["61", "619814901", "() --"])
    assert.throws(() => parseCustomerPhone(raw));
});
test("busca ignora pontuação do telefone, preservando busca textual separada", () => {
  for (const query of [
    "61981490156",
    "(61) 98149-0156",
    "98149-0156",
    "+55 (61) 98149",
  ])
    assert.equal(matchesCustomerPhone("61981490156", query), true);
  for (const query of ["", "()", "cliente61", "11981490156"])
    assert.equal(matchesCustomerPhone("61981490156", query), false);
});
test("cursor mantém a posição lógica entre dígitos após a formatação", () => {
  const phone = "(61) 98149-0156";
  assert.equal(caretAfterDigits(phone, 0), 0);
  assert.equal(caretAfterDigits(phone, 2), 3);
  assert.equal(caretAfterDigits(phone, 7), 10);
  assert.equal(caretAfterDigits(phone, 11), 15);
});
test("limite usa reais, centavos exatos e agrupamento brasileiro sem deslocar valor", () => {
  for (const [raw, cents] of [
    ["100", 10000],
    ["100.00", 10000],
    ["100,50", 10050],
    ["0,01", 1],
    ["1.234,56", 123456],
    ["1.234", 123400],
    ["R$ 1.234,56", 123456],
    ["10.000.000,00", 1000000000],
    ["0", 0],
  ] as const)
    assert.equal(parseCustomerLimit(raw), cents);
  for (const cents of [0, 1, 19, 100, 10000, 123456, 999999999, 1000000000]) {
    assert.equal(parseCustomerLimit(formatCustomerLimit(cents)), cents);
    assert.equal(parseCustomerLimit(formatCustomerLimit(cents, false)), cents);
  }
});
test("limite inválido não é arredondado, truncado nem aceito com agrupamento ambíguo", () => {
  for (const raw of [
    "",
    "-1",
    "1e3",
    "NaN",
    "1,234",
    "12.34,56",
    "1,234.56",
    "10.000.000,01",
    "100,001",
    "1 000",
    "100,",
  ])
    assert.throws(() => parseCustomerLimit(raw), raw);
});
