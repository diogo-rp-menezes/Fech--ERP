import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { businessDate } from "../shared/domain.js";
import { validCnpj } from "../shared/fiscalIdentity.js";
import type { Command } from "../shared/commands.js";
import {
  buyer,
  supplier,
  testGtin,
  classifFile,
  purchaseXml,
} from "./fiscal-operation-fixtures.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());
const date = businessDate(new Date());
const headers = { "x-fecho-request": "1" };
async function login(username: string) {
  const response = await f.app.inject({
    method: "POST",
    url: "/v1/auth/login",
    headers,
    payload: { username, credential: "test-password-123" },
  });
  assert.equal(response.statusCode, 200, response.body);
  return "fecho=" + response.cookies[0].value;
}
const [manager, cashier, accountant] = await Promise.all([
  login("user0"),
  login("user1"),
  login("user4"),
]);
const command = (
  command: Command,
  cookie = manager,
  commandId = randomUUID(),
) =>
  f.app.inject({
    method: "POST",
    url: "/v1/commands",
    headers: { ...headers, cookie },
    payload: { command, commandId },
  });
const get = (path: string, cookie = manager) =>
  f.app.inject({ url: "/v1/fiscal/" + path, headers: { cookie } });
const expectedProduct = {
  name: "Água fiscal",
  kind: "revenda",
  unit: "UN",
} as const;
const created = await command({
  type: "product.create",
  ...expectedProduct,
  priceCents: 600,
  costCents: 100,
  stockControl: true,
});
assert.equal(created.statusCode, 200, created.body);
const productId = created.json().id;
const draft: Command = {
  type: "fiscal.productDraft",
  productId,
  expectedProduct,
  effectiveFrom: date,
  expectedRevision: 0,
  data: {
    ncm: "22011000",
    cestStatus: "informed",
    cest: "0300504",
    origin: "0",
    taxUnit: "UN",
    taxFactor: "1",
    gtin: testGtin,
  },
};

test("operação isola laboratório e controla acesso ao cadastro fiscal", async () => {
  assert.equal(
    (await get(`classification/latest?productId=${productId}`)).statusCode,
    404,
  );
  assert.equal(
    (await command({ type: "catalog.seedDemo", confirm: true })).statusCode,
    404,
  );
  assert.equal((await get("products", cashier)).statusCode, 403);
  assert.equal((await command(draft, cashier)).statusCode, 403);
  assert.equal((await get("products", accountant)).statusCode, 200);
});

test("cadastro fiscal preserva rascunho, aprovação e referência Classif", async () => {
  assert.equal(validCnpj(supplier), true);
  assert.equal(
    (
      await command({
        ...draft,
        expectedProduct: { ...expectedProduct, unit: "L" },
      })
    ).statusCode,
    409,
  );
  const created = await command(draft);
  assert.equal(created.statusCode, 200, created.body);
  assert.equal((await command(draft)).statusCode, 409);
  const approval: Command = {
    type: "fiscal.productApprove",
    productId,
    expectedRevision: 1,
    reviewReference: "Revisão fiscal de teste",
  };
  assert.equal((await command(approval, accountant)).statusCode, 422);
  const raw = classifFile(date);
  const importRef = () =>
    f.app.inject({
      method: "POST",
      url: "/v1/fiscal/ncm/import",
      headers: { ...headers, cookie: accountant },
      payload: { raw },
    });
  assert.equal((await importRef()).statusCode, 200);
  assert.equal((await importRef()).statusCode, 200);
  assert.equal((await get("ncm?q=agua")).json()[0].code, "22011000");
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT count(*) AS n FROM audit WHERE action='fiscal.ncmImport'",
      )
    ).rows[0].n,
    1,
  );
  const approved = await command(approval, accountant);
  assert.equal(approved.statusCode, 200, approved.body);
  const profile = (await get("products")).json().products[0];
  assert.equal(profile.effective.id, approved.json().id);
  assert.equal(profile.effective.actor, "Contador");
  assert.equal(profile.requiresReview, false);
  const next = await command({
    ...draft,
    expectedRevision: 2,
    data: { ...draft.data, ncm: "10000000" },
  });
  assert.equal(next.statusCode, 200, next.body);
  const after = (await get("products")).json().products[0];
  assert.equal(after.latest.status, "draft");
  assert.equal(after.effective.data.ncm, "22011000");
  const history = (await get(`products/${productId}/history`)).json();
  assert.deepEqual(
    history.map(({ status }: { status: string }) => status),
    ["draft", "approved", "draft"],
  );
});

test("nota de compra guarda todos os itens e registra revisões sem alterar estoque ou vendas", async () => {
  const site = await command({
    type: "site.configure",
    name: "Loja teste",
    issuerCnpj: buyer,
  });
  assert.equal(site.statusCode, 200, site.body);
  assert.equal(
    (
      await command({
        type: "fiscal.purchaseImport",
        xml: purchaseXml(date, supplier),
      })
    ).statusCode,
    422,
  );
  assert.equal(
    (
      await command({
        type: "fiscal.purchaseImport",
        xml: purchaseXml(date, buyer, "2"),
      })
    ).statusCode,
    422,
  );
  const xml = purchaseXml(date);
  const imported = await command(
    { type: "fiscal.purchaseImport", xml },
    accountant,
  );
  assert.equal(imported.statusCode, 200, imported.body);
  const purchaseId = imported.json().id;
  assert.equal(
    (await command({ type: "fiscal.purchaseImport", xml })).json().id,
    purchaseId,
  );
  assert.equal(
    (
      await command({
        type: "fiscal.purchaseImport",
        xml: xml.replace("Água de teste UN", "Outro item"),
      })
    ).statusCode,
    409,
  );
  const detail = (await get(`purchases/${purchaseId}`)).json();
  assert.equal(detail.lines.length, 2);
  assert.equal(detail.lines[0].suggestedProductId, productId);
  assert.equal(detail.lines[1].suggestedProductId, null);
  const profileId = detail.products[0].profileId;
  const review = {
    type: "fiscal.purchaseReview",
    purchaseId,
    line: 2,
    productId,
    expectedProfileId: profileId,
    expectedReviewRevision: 0,
    reason: "Caixa conferida manualmente",
  } as const;
  assert.equal(
    (await command({ ...review, expectedProfileId: randomUUID() })).statusCode,
    409,
  );
  const reviewed = await command(review, accountant);
  assert.equal(reviewed.statusCode, 200, reviewed.body);
  assert.match(
    reviewed.json().differences.join(" "),
    /Unidade comercial diferente/,
  );
  assert.equal((await command(review)).statusCode, 409);
  assert.equal(
    (
      await command({
        ...review,
        expectedReviewRevision: 1,
        productId: null,
        expectedProfileId: null,
      })
    ).statusCode,
    200,
  );
  assert.equal((await get("purchases")).json()[0].pending, 1);
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT count(*) AS n FROM fiscal_purchase_line_reviews",
      )
    ).rows[0].n,
    2,
  );
  assert.equal(
    (await f.db.pool.query("SELECT xml FROM fiscal_purchases")).rows[0].xml,
    xml,
  );
  assert.equal(
    (await f.db.pool.query("SELECT count(*) AS n FROM stock_movements")).rows[0]
      .n,
    0,
  );
  assert.equal(
    (await f.db.pool.query("SELECT count(*) AS n FROM fiscal_documents"))
      .rows[0].n,
    0,
  );
  assert.ok(
    (
      await f.db.pool.query(
        "SELECT detail FROM audit WHERE action='fiscal.purchaseImport'",
      )
    ).rows.every(({ detail }) => !detail.xml),
  );
});

test("recebimento físico parcial com conversão, custo médio, controle de duplicidade e imutabilidade", async () => {
  const purchases = (await get("purchases")).json();
  const purchaseId = purchases[0].id;
  const detail = (await get(`purchases/${purchaseId}`)).json();
  const profileId = detail.products[0].profileId;
  // Linha 2 estava revisada sem vínculo (revisão 2); não pode receber sem produto
  assert.equal(
    (
      await command({
        type: "fiscal.purchaseReceive",
        purchaseId,
        line: 2,
        expectedReviewRevision: 2,
        expectedReceivedCommercial: "0",
        commercialQuantity: "1",
        conversionFactor: "12",
        reason: "Tentativa sem vínculo",
      })
    ).statusCode,
    422,
  );
  // Vincula novamente a linha 2 ao produto (revisão 3)
  assert.equal(
    (
      await command({
        type: "fiscal.purchaseReview",
        purchaseId,
        line: 2,
        productId,
        expectedProfileId: profileId,
        expectedReviewRevision: 2,
        reason: "Caixa 12 UN vinculada para recebimento",
      })
    ).statusCode,
    200,
  );
  // Contador não tem permissão para movimentar estoque no recebimento
  assert.equal(
    (
      await command(
        {
          type: "fiscal.purchaseReceive",
          purchaseId,
          line: 2,
          expectedReviewRevision: 3,
          expectedReceivedCommercial: "0",
          commercialQuantity: "1",
          conversionFactor: "12",
          reason: "Contador não recebe estoque",
        },
        accountant,
      )
    ).statusCode,
    403,
  );
  // 1º recebimento parcial: 1 CX × 12 = 12 UN com custo R$ 2,00/UN (produto estava com 0 UN e custo 100c)
  const first = await command({
    type: "fiscal.purchaseReceive",
    purchaseId,
    line: 2,
    expectedReviewRevision: 3,
    expectedReceivedCommercial: "0",
    commercialQuantity: "1",
    conversionFactor: "12",
    unitCostCents: 200,
    reason: "Recebimento parcial 1a caixa",
  });
  assert.equal(first.statusCode, 200, first.body);
  assert.equal(first.json().stockQuantityMilli, 12000);
  // Repetição com expectedReceivedCommercial desatualizado falha com 409
  assert.equal(
    (
      await command({
        type: "fiscal.purchaseReceive",
        purchaseId,
        line: 2,
        expectedReviewRevision: 3,
        expectedReceivedCommercial: "0",
        commercialQuantity: "1",
        conversionFactor: "12",
        reason: "Concorrência desatualizada",
      })
    ).statusCode,
    409,
  );
  const afterFirst = (await get(`purchases/${purchaseId}`)).json();
  const line2AfterFirst = afterFirst.lines[1];
  assert.equal(line2AfterFirst.receivedCommercial, "1");
  const remainingAfterFirst = Number(line2AfterFirst.remainingCommercial);
  assert.ok(remainingAfterFirst > 0);
  // Tentar receber além do saldo restante da nota falha com 422
  assert.equal(
    (
      await command({
        type: "fiscal.purchaseReceive",
        purchaseId,
        line: 2,
        expectedReviewRevision: 3,
        expectedReceivedCommercial: "1",
        commercialQuantity: String(remainingAfterFirst + 1),
        conversionFactor: "12",
        reason: "Excesso acima da nota",
      })
    ).statusCode,
    422,
  );
  // 2º recebimento: quita o saldo restante com custo R$ 4,00/UN
  const second = await command({
    type: "fiscal.purchaseReceive",
    purchaseId,
    line: 2,
    expectedReviewRevision: 3,
    expectedReceivedCommercial: "1",
    commercialQuantity: line2AfterFirst.remainingCommercial,
    conversionFactor: "12",
    unitCostCents: 400,
    reason: "Recebimento final da caixa restante",
  });
  assert.equal(second.statusCode, 200, second.body);
  const afterSecond = (await get(`purchases/${purchaseId}`)).json();
  assert.equal(afterSecond.lines[1].remainingCommercial, "0");
  assert.equal(afterSecond.lines[1].receipts.length, 2);

  const productRow = (
    await f.db.pool.query(
      "SELECT quantity::text AS quantity, cost_cents FROM products WHERE id=$1",
      [productId],
    )
  ).rows[0];
  const expectedTotalQty = 12 + remainingAfterFirst * 12;
  assert.equal(Number(productRow.quantity), expectedTotalQty);
  const expectedCost = Math.round(
    (12 * 200 + remainingAfterFirst * 12 * 400) / expectedTotalQty,
  );
  assert.equal(productRow.cost_cents, expectedCost);

  // Imutabilidade de fiscal_purchase_receipts
  await assert.rejects(() =>
    f.db.pool.query("DELETE FROM fiscal_purchase_receipts WHERE id=$1", [
      first.json().receiptId,
    ]),
  );
  await assert.rejects(() =>
    f.db.pool.query(
      "UPDATE fiscal_purchase_receipts SET reason='alterado' WHERE id=$1",
      [first.json().receiptId],
    ),
  );
});
