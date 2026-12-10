import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatNcmCode,
  NCM_CHAPTERS,
  NCM_SECTIONS,
  searchNcmEntries,
} from "../shared/ncmHierarchy.js";

const SAMPLE = [
  {
    code: "09012100",
    description: "Café, mesmo torrado ou descafeinado › Torrado › Não descafeinado",
  },
  {
    code: "19053100",
    description:
      "Produtos de padaria, pastelaria ou da indústria de bolachas e biscoitos › Bolachas e biscoitos, adicionados de edulcorante",
  },
  {
    code: "22011000",
    description:
      "Águas, incluindo as águas minerais, naturais ou artificiais, e as águas gaseificadas, não adicionadas de açúcar › Águas minerais e águas gaseificadas",
  },
  {
    code: "22021000",
    description:
      "Águas, incluindo as águas minerais e as águas gaseificadas, adicionadas de açúcar ou de outros edulcorantes ou aromatizadas",
  },
  {
    code: "22030000",
    description: "Cervejas de malte",
  },
];

test("hierarquia oficial contém 21 seções e formata código NCM em XXXX.XX.XX", () => {
  assert.equal(NCM_SECTIONS.length, 21);
  assert.equal(NCM_CHAPTERS.length, 96); // Capítulos 01..76 e 78..97 (77 reservado no SH)
  assert.equal(formatNcmCode("22011000"), "2201.10.00");
});

test("busca tolerante encontra água mineral mesmo com plural, acento e medidas (500ML)", () => {
  const results = searchNcmEntries(SAMPLE, { q: "AGUA MINERAL SEM GAS 500ML" });
  assert.ok(results.length >= 1);
  assert.equal(results[0].code, "22011000");
});

test("filtro por Seção, Capítulo, código formatado e Expressão exata funcionam conforme Classif", () => {
  // Por Seção IV (Alimentos e Bebidas)
  const secIV = searchNcmEntries(SAMPLE, { section: "IV" });
  assert.deepEqual(
    secIV.map((e) => e.code),
    ["19053100", "22011000", "22021000", "22030000"],
  );

  // Por Capítulo 22 (Bebidas)
  const cap22 = searchNcmEntries(SAMPLE, { chapter: "22" });
  assert.deepEqual(
    cap22.map((e) => e.code),
    ["22011000", "22021000", "22030000"],
  );

  // Por código com ponto
  const byCode = searchNcmEntries(SAMPLE, { q: "2201.10" });
  assert.deepEqual(
    byCode.map((e) => e.code),
    ["22011000"],
  );

  // Expressão exata
  const exactHit = searchNcmEntries(SAMPLE, {
    q: "cervejas de malte",
    exact: true,
  });
  assert.deepEqual(
    exactHit.map((e) => e.code),
    ["22030000"],
  );

  const exactMiss = searchNcmEntries(SAMPLE, {
    q: "agua mineral sem gas",
    exact: true,
  });
  assert.equal(exactMiss.length, 0);
});
