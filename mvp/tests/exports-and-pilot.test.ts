import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { businessDate } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const headers = { "x-fecho-request": "1" };

async function login(username: string) {
  const res = await f.app.inject({
    method: "POST",
    url: "/v1/auth/login",
    headers,
    payload: { username, credential: "test-password-123" },
  });
  assert.equal(res.statusCode, 200, res.body);
  return "fecho=" + res.cookies[0].value;
}

const manager = await login("user0");
const exec = (command: Command, cookie = manager) =>
  f.app.inject({
    method: "POST",
    url: "/v1/commands",
    headers: { ...headers, cookie },
    payload: { commandId: randomUUID(), command },
  });

test("exportação CSV de estoque retorna todos os movimentos além do limite de 100 da paginação JSON", async () => {
  const created = await exec({
    type: "product.create",
    name: "Item Razão Completa",
    kind: "revenda",
    unit: "UN",
    priceCents: 1000,
    costCents: 500,
    stockControl: true,
  });
  assert.equal(created.statusCode, 200, created.body);
  const productId = created.json().id;

  const stateRes = await f.app.inject({
    url: "/v1/state",
    headers: { cookie: manager },
  });
  let version = stateRes
    .json()
    .products.find((p: { id: string }) => p.id === productId).version;

  for (let i = 1; i <= 105; i++) {
    const res = await exec({
      type: "stock.adjust",
      productId,
      expectedVersion: version,
      kind: "entrada",
      quantityMilli: 1000,
      reason: `Lote ${i} de entrada`,
    });
    assert.equal(res.statusCode, 200, res.body);
    version += 1;
  }

  const jsonRes = await f.app.inject({
    url: `/v1/stock/ledger?productId=${productId}`,
    headers: { cookie: manager },
  });
  assert.equal(jsonRes.statusCode, 200);
  assert.equal(jsonRes.json().movements.length, 100);
  assert.ok(jsonRes.json().nextBefore !== null);

  const csvRes = await f.app.inject({
    url: `/v1/stock/ledger?productId=${productId}&format=csv`,
    headers: { cookie: manager },
  });
  assert.equal(csvRes.statusCode, 200);
  const lines = csvRes.body.trim().split(/\r?\n/);
  assert.equal(lines.length, 106, "Cabeçalho + 105 movimentos devem constar no CSV.");
  const expectedHash = createHash("sha256").update(csvRes.body).digest("hex");
  assert.equal(csvRes.headers["x-fecho-sha256"], expectedHash);
});

test("pacote diário verificável e CSV de turnos fechados preservam integridade SHA-256", async () => {
  const open = await exec({
    type: "shift.open",
    openingCents: 5000,
    openingReason: "Abertura para pacote diário",
  });
  assert.equal(open.statusCode, 200, open.body);
  const shiftId = open.json().id;

  const close = await exec({
    type: "shift.close",
    shiftId,
    expectedVersion: 1,
    countedCents: 5000,
    retainedCents: 5000,
    handover: "Gerente",
    reason: "Fechamento para pacote diário",
  });
  assert.equal(close.statusCode, 200, close.body);

  const today = businessDate(new Date());
  const shiftsCsv = await f.app.inject({
    url: `/v1/reports/daily?date=${today}&format=shifts-csv`,
    headers: { cookie: manager },
  });
  assert.equal(shiftsCsv.statusCode, 200);
  assert.match(shiftsCsv.body, /"turno";"data_operacional"/);
  assert.equal(
    shiftsCsv.headers["x-fecho-sha256"],
    createHash("sha256").update(shiftsCsv.body).digest("hex"),
  );

  const pkgRes = await f.app.inject({
    url: `/v1/reports/daily?date=${today}&format=package`,
    headers: { cookie: manager },
  });
  assert.equal(pkgRes.statusCode, 200);
  const pkg = pkgRes.json();
  assert.equal(pkg.schemaVersion, "1.0");
  assert.equal(pkg.files.length, 3);
  assert.equal(pkgRes.headers["x-fecho-sha256"], pkg.packageSha256);

  const recomputedPackageSha = createHash("sha256")
    .update(
      pkg.files
        .map((file: { filename: string; content: string; sha256: string }) => {
          const fileSha = createHash("sha256")
            .update(file.content)
            .digest("hex");
          assert.equal(file.sha256, fileSha);
          return `${file.filename}:${file.sha256}`;
        })
        .join("\n"),
    )
    .digest("hex");
  assert.equal(pkg.packageSha256, recomputedPackageSha);
});
