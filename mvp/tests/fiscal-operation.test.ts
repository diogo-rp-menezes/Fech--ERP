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
