import { before, after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { WebSocket } from "ws";
import { once } from "node:events";
import { mkdir, readFile, writeFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fixture, reviewTestCommand } from "./helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { QueryService } from "../server/services/queryService.js";
import { createApp } from "../server/app.js";
import { readConfig } from "../server/config.js";
import { Database } from "../server/repositories/Database.js";
import { provisionRuntimeRole } from "../server/repositories/runtimeRole.js";
import type { Command } from "../shared/commands.js";
let f: Awaited<ReturnType<typeof fixture>>;
let service: OperationService;
before(async () => {
  f = await fixture();
  service = new OperationService(f.db);
});
after(async () => {
  await f?.close();
});
beforeEach(async () => {
  await f.reset();
});
const exec = async (
  command: Command,
  role: keyof typeof f.actors = "Gerente",
  commandId = randomUUID(),
) =>
  service.execute(f.actors[role], {
    commandId,
    command: await reviewTestCommand(f.db, command, commandId),
  });
async function product(stock = 10000) {
  const p = await exec({
    type: "product.create",
    name: "Água",
    priceCents: 1000,
    costCents: 300,
    unit: "UN",
    stockControl: true,
  });
  await exec({
    type: "stock.adjust",
    productId: p.id,
    expectedVersion: 1,
    kind: "entrada",
    quantityMilli: stock,
    reason: "Inventário inicial",
  });
  return p.id;
}
async function order(p: string) {
  const o = await exec({ type: "order.open", tableNumber: 3 });
  const send = await exec({
    type: "order.send",
    orderId: o.id,
    expectedVersion: 1,
    items: [{ productId: p, quantityMilli: 2000, note: "Sem gelo" }],
  });
  return { ...o, ticketId: send.ticketId as string };
}
async function login(role: keyof typeof f.actors = "Gerente") {
  const users = (
    await f.db.pool.query("SELECT username FROM users WHERE id=$1", [
      f.actors[role].id,
    ])
  ).rows;
  const res = await f.app.inject({
    method: "POST",
    url: "/v1/auth/login",
    headers: { "x-fecho-request": "1" },
    payload: { username: users[0].username, credential: "test-password-123" },
  });
  assert.equal(res.statusCode, 200, res.body);
  return res.cookies[0].name + "=" + res.cookies[0].value;
}
test("mesma confirmação de abertura não duplica comanda; intenções distintas compartilham a mesa", async () => {
  await f.db.migrate();
  const command: Command = { type: "order.open", tableNumber: 5 };
  const commandId = randomUUID();
  const results = await Promise.allSettled([
    exec(command, "Gerente", commandId),
    exec(command, "Gerente", commandId),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 2);
  assert.equal(
    (await f.db.pool.query("SELECT COUNT(*)::int AS n FROM orders")).rows[0].n,
    1,
  );
  await exec(command);
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT count(*)::int AS n FROM orders WHERE table_number=5",
      )
    ).rows[0].n,
    2,
  );
});
test("dois terminais enviam versão igual: apenas um altera pedido e estoque", async () => {
  const p = await product();
  const o = await exec({ type: "order.open", tableNumber: 1 });
  const command: Command = {
    type: "order.send",
    orderId: o.id,
    expectedVersion: 1,
    items: [{ productId: p, quantityMilli: 1000, note: "" }],
  };
  const results = await Promise.allSettled([
    exec(command, "Caixa"),
    exec(command, "Garçom"),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    (await f.db.pool.query("SELECT quantity FROM products WHERE id=$1", [p]))
      .rows[0].quantity,
    "9.000",
  );
  assert.equal(
    (await f.db.pool.query("SELECT COUNT(*)::int AS n FROM tickets")).rows[0].n,
    1,
  );
});
test("reenvio de pagamento retorna mesma venda sem repetir gaveta ou estoque", async () => {
  const p = await product();
  const o = await order(p);
  await exec({ type: "shift.open", openingCents: 10000 });
  const command: Command = {
    type: "sale.pay",
    orderId: o.id,
    expectedVersion: 2,
    discountCents: 100,
    service: true,
    payments: [
      { method: "pix", amountCents: 1000, reference: "PIX-001" },
      { method: "dinheiro", amountCents: 2000, reference: "" },
    ],
  };
  const id = randomUUID();
  const results = await Promise.all([
    exec(command, "Caixa", id),
    exec(command, "Caixa", id),
  ]);
  assert.deepEqual(results[0], results[1]);
  assert.equal(results[0].totalCents, 2100);
  assert.equal(results[0].changeCents, 900);
  assert.equal(
    (await f.db.pool.query("SELECT COUNT(*)::int AS n FROM sales")).rows[0].n,
    1,
  );
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT SUM(amount_cents)::int AS n FROM cash_movements WHERE kind='venda'",
      )
    ).rows[0].n,
    1100,
  );
  await assert.rejects(
    exec({ ...command, discountCents: 0 }, "Caixa", id),
    /Identificador/,
  );
  await assert.rejects(exec(command, "Gerente", id), /Identificador/);
});
test("falha de auditoria desfaz venda, caixa, dívida e recibo idempotente", async () => {
  const p = await product();
  const o = await order(p);
  await exec({ type: "shift.open", openingCents: 0 });
  const customer = await exec({
    type: "customer.create",
    name: "Cliente",
    creditLimitCents: 5000,
  });
  await f.db.pool.query(
    "CREATE FUNCTION fail_audit_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='sale.pay' THEN RAISE EXCEPTION 'falha injetada'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_audit_test BEFORE INSERT ON audit FOR EACH ROW EXECUTE FUNCTION fail_audit_test()",
  );
  try {
    await assert.rejects(
      exec({
        type: "sale.pay",
        orderId: o.id,
        expectedVersion: 2,
        discountCents: 0,
        service: false,
        customerId: customer.id,
        payments: [{ method: "fiado", amountCents: 2000, reference: "" }],
      }),
      /falha injetada/,
    );
  } finally {
    await f.db.pool.query(
      "DROP TRIGGER fail_audit_test ON audit; DROP FUNCTION fail_audit_test()",
    );
  }
  assert.equal(
    (await f.db.pool.query("SELECT COUNT(*)::int AS n FROM sales")).rows[0].n,
    0,
  );
  assert.equal(
    (await f.db.pool.query("SELECT debt_cents FROM customers")).rows[0]
      .debt_cents,
    0,
  );
  assert.equal(
    (await f.db.pool.query("SELECT status FROM orders")).rows[0].status,
    "aberta",
  );
});
test("insumo insuficiente reverte todo lote, ficha baixa uma vez e não permite retorno de preparo", async () => {
  const ingredient = await product(3000);
  const p = await exec({
    type: "product.create",
    name: "Preparado",
    priceCents: 2000,
    costCents: 600,
    unit: "UN",
    stockControl: false,
  });
  await exec({
    type: "recipe.set",
    productId: p.id,
    expectedVersion: 1,
    components: [{ productId: ingredient, quantityMilli: 2000 }],
  });
  const o = await exec({ type: "order.open", tableNumber: 1 });
  await assert.rejects(
    exec({
      type: "order.send",
      orderId: o.id,
      expectedVersion: 1,
      items: [{ productId: p.id, quantityMilli: 2000, note: "" }],
    }),
    /Estoque insuficiente/,
  );
  assert.equal(
    (await f.db.pool.query("SELECT COUNT(*)::int AS n FROM tickets")).rows[0].n,
    0,
  );
  await exec({
    type: "order.send",
    orderId: o.id,
    expectedVersion: 1,
    items: [{ productId: p.id, quantityMilli: 1000, note: "" }],
  });
  await assert.rejects(
    exec({
      type: "order.cancel",
      orderId: o.id,
      expectedVersion: 2,
      reason: "Pedido cancelado",
      returnStock: true,
    }),
    /Preparo consumido/,
  );
  await exec({
    type: "order.cancel",
    orderId: o.id,
    expectedVersion: 2,
    reason: "Pedido cancelado",
    returnStock: false,
  });
  assert.equal(
    (
      await f.db.pool.query("SELECT quantity FROM products WHERE id=$1", [
        ingredient,
      ])
    ).rows[0].quantity,
    "1.000",
  );
});
test("fiado respeita limite, recebe por antiguidade e impede estornar valor já recebido", async () => {
  const p = await product();
  const o = await order(p);
  await exec({ type: "shift.open", openingCents: 0 });
  const customer = await exec({
    type: "customer.create",
    name: "Maria",
    creditLimitCents: 1500,
  });
  const pay: Command = {
    type: "sale.pay",
    orderId: o.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    customerId: customer.id,
    payments: [{ method: "fiado", amountCents: 2000, reference: "" }],
  };
  await assert.rejects(exec(pay), /Limite/);
  await f.db.pool.query(
    "UPDATE customers SET credit_limit_cents=5000 WHERE id=$1",
    [customer.id],
  );
  const sale = await exec(pay);
  await exec({
    type: "credit.receive",
    customerId: customer.id,
    expectedVersion: 2,
    amountCents: 500,
    method: "dinheiro",
    reference: "",
  });
  assert.equal(
    (await f.db.pool.query("SELECT debt_cents FROM customers")).rows[0]
      .debt_cents,
    1500,
  );
  assert.equal(
    (await f.db.pool.query("SELECT credit_remaining_cents FROM sales")).rows[0]
      .credit_remaining_cents,
    1500,
  );
  await assert.rejects(
    exec({
      type: "sale.reverse",
      saleId: sale.id,
      reason: "Venda lançada errada",
      returnStock: true,
    }),
    /já recebido/,
  );
});
test("caixa preserva comandas e data operacional, diferença exige motivo e fechamento obsoleto é recusado", async () => {
  const p = await product();
  const o = await order(p);
  const shift = await exec({ type: "shift.open", openingCents: 1000 });
  await f.db.pool.query(
    "UPDATE shifts SET business_date='2026-10-27' WHERE id=$1",
    [shift.id],
  );
  await exec({
    type: "sale.pay",
    orderId: o.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [{ method: "dinheiro", amountCents: 2000, reference: "" }],
  });
  assert.equal(
    (await f.db.pool.query("SELECT business_date FROM sales")).rows[0]
      .business_date,
    "2026-10-27",
  );
  await assert.rejects(
    exec({
      type: "shift.close",
      shiftId: shift.id,
      expectedVersion: 1,
      countedCents: 3000,
      reason: "",
      handover: "",
    }),
    /registro mudou/,
  );
  await assert.rejects(
    exec({
      type: "shift.close",
      shiftId: shift.id,
      expectedVersion: 2,
      countedCents: 2900,
      reason: "",
      handover: "",
    }),
    /Justifique/,
  );
  const open = await exec({ type: "order.open", tableNumber: 7 });
  const result = await exec({
    type: "shift.close",
    shiftId: shift.id,
    expectedVersion: 2,
    countedCents: 2900,
    reason: "Falta conferida no turno",
    handover: "Mesa 7 aberta",
  });
  assert.equal(result.differenceCents, -100);
  assert.equal(
    (await f.db.pool.query("SELECT status FROM orders WHERE id=$1", [open.id]))
      .rows[0].status,
    "aberta",
  );
  assert.equal(
    (
      await f.db.pool.query("SELECT counted_cents FROM shifts WHERE id=$1", [
        shift.id,
      ])
    ).rows[0].counted_cents,
    2900,
  );
});
test("cancelamento e estorno conservam histórico e só devolvem revenda por confirmação", async () => {
  const p = await product();
  const o = await order(p);
  await exec({ type: "shift.open", openingCents: 0 });
  const sale = await exec({
    type: "sale.pay",
    orderId: o.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [{ method: "dinheiro", amountCents: 2000, reference: "" }],
  });
  await exec({
    type: "sale.reverse",
    saleId: sale.id,
    reason: "Cancelamento conferido",
    returnStock: true,
  });
  assert.equal(
    (await f.db.pool.query("SELECT quantity FROM products WHERE id=$1", [p]))
      .rows[0].quantity,
    "10.000",
  );
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT SUM(amount_cents)::int AS n FROM cash_movements",
      )
    ).rows[0].n,
    0,
  );
  await assert.rejects(
    f.db.pool.query("DELETE FROM audit"),
    /Histórico imutável/,
  );
  await assert.rejects(
    exec({
      type: "sale.reverse",
      saleId: sale.id,
      reason: "Repetição recusada",
      returnStock: true,
    }),
    /já estornada/,
  );
});
test("permissões de API, autenticação, CSRF e dados da cozinha são restritos", async () => {
  assert.equal((await f.app.inject("/v1/state")).statusCode, 401);
  assert.equal(
    (
      await f.app.inject({
        method: "POST",
        url: "/v1/auth/login",
        payload: { username: "user0", credential: "test-password-123" },
      })
    ).statusCode,
    403,
  );
  const cookie = await login("Cozinha");
  const state = await f.app.inject({ url: "/v1/state", headers: { cookie } });
  assert.equal(state.statusCode, 200);
  assert.deepEqual(state.json().customers, []);
  assert.deepEqual(state.json().shifts, []);
  assert.deepEqual(state.json().orders, []);
  const res = await f.app.inject({
    method: "POST",
    url: "/v1/commands",
    headers: { cookie, "x-fecho-request": "1" },
    payload: {
      commandId: randomUUID(),
      command: { type: "shift.open", openingCents: 0 },
    },
  });
  assert.equal(res.statusCode, 403);
  assert.equal(
    (
      await f.app.inject({
        url: "/v1/reports/daily?date=2026-10-28",
        headers: { cookie },
      })
    ).statusCode,
    403,
  );
  assert.equal(
    (
      await f.app.inject({
        method: "POST",
        url: "/v1/auth/login",
        headers: { "x-fecho-request": "1", origin: "https://outro.exemplo" },
        payload: { username: "user0", credential: "test-password-123" },
      })
    ).statusCode,
    403,
  );
});
test("login por PIN exige terminal cadastrado e desativação revoga sessão", async () => {
  const cookie = await login();
  const terminal = await f.app.inject({
    method: "POST",
    url: "/v1/terminals",
    headers: { cookie, "x-fecho-request": "1" },
    payload: { name: "Caixa 1" },
  });
  assert.equal(terminal.statusCode, 201);
  const tc = terminal.cookies[0].name + "=" + terminal.cookies[0].value;
  const pin = await f.app.inject({
    method: "POST",
    url: "/v1/auth/login",
    headers: { cookie: tc, "x-fecho-request": "1" },
    payload: { username: "user1", credential: "654321", pin: true },
  });
  assert.equal(pin.statusCode, 200, pin.body);
  const cashierCookie = pin.cookies[0].name + "=" + pin.cookies[0].value;
  await exec({ type: "user.active", userId: f.actors.Caixa.id, active: false });
  try {
    assert.equal(
      (
        await f.app.inject({
          url: "/v1/state",
          headers: { cookie: cashierCookie },
        })
      ).statusCode,
      401,
    );
    await assert.rejects(
      exec({ type: "user.active", userId: f.actors.Gerente.id, active: false }),
      /pelo menos/,
    );
  } finally {
    await exec({
      type: "user.active",
      userId: f.actors.Caixa.id,
      active: true,
    });
  }
});
test("persistência sobrevive recriação do servidor e websocket avisa outro terminal após commit", async () => {
  const cookie = await login("Garçom");
  const server = await createApp(
    readConfig({ DATABASE_URL: f.url, NODE_ENV: "test" }),
    f.db,
    false,
  );
  const address = await server.listen({ port: 0, host: "127.0.0.1" });
  const ws = new WebSocket(address.replace("http", "ws") + "/v1/events", {
    headers: { cookie },
  });
  try {
    await once(ws, "open");
    const refreshed = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("WebSocket sem atualização")),
        2500,
      );
      ws.on("message", (data) => {
        if (JSON.parse(data.toString()).revision !== undefined) {
          clearTimeout(timer);
          resolve(data.toString());
        }
      });
    });
    const p = await product();
    const o = await order(p);
    await refreshed;
    const state = await new QueryService(f.db).state(f.actors["Garçom"]);
    assert(state.orders.some((x) => x.id === o.id));
    assert(state.tickets.some((x) => x.order_id === o.id));
    ws.close();
    await once(ws, "close");
    await server.close();
    const restarted = await createApp(
      readConfig({ DATABASE_URL: f.url, NODE_ENV: "test" }),
      f.db,
      false,
    );
    try {
      const response = await restarted.inject({
        url: "/v1/state",
        headers: { cookie },
      });
      assert(response.json().orders.some((x: { id: string }) => x.id === o.id));
    } finally {
      await restarted.close();
    }
  } finally {
    ws.terminate();
    await server.close();
  }
});
test("XML externo exige protocolo, chave/total coerentes, revisão explícita e unicidade", async () => {
  const p = await product();
  const o = await order(p);
  await exec({ type: "shift.open", openingCents: 0 });
  const sale = await exec({
    type: "sale.pay",
    orderId: o.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [{ method: "dinheiro", amountCents: 2000, reference: "" }],
  });
  const key = "53261011444777000161550010000048211000048210";
  await exec({
    type: "site.configure",
    name: "Loja teste",
    issuerCnpj: "11444777000161",
  });
  const xml = `<nfeProc><NFe><infNFe Id="NFe${key}"><ide><mod>55</mod><tpNF>1</tpNF></ide><emit><CNPJ>11444777000161</CNPJ></emit><total><ICMSTot><vNF>20.00</vNF></ICMSTot></total></infNFe></NFe><protNFe><infProt><chNFe>${key}</chNFe><cStat>100</cStat><nProt>123456789012345</nProt></infProt></protNFe></nfeProc>`;
  await assert.rejects(
    exec({
      type: "fiscal.import",
      saleId: sale.id,
      xml: xml.replace("20.00", "21.00"),
    }),
    /Total/,
  );
  const doc = await exec({ type: "fiscal.import", saleId: sale.id, xml });
  assert.equal(doc.status, "informado_pelo_xml");
  await assert.rejects(
    exec({ type: "fiscal.import", saleId: sale.id, xml }),
    /já vinculada/,
  );
  let report = await new QueryService(f.db).report(
    f.actors.Gerente,
    businessToday(),
  );
  assert.equal(report.summary.fiscalPending, 1);
  await exec({
    type: "fiscal.review",
    documentId: doc.id,
    reason: "Conferido no emissor existente",
  });
  report = await new QueryService(f.db).report(
    f.actors.Gerente,
    businessToday(),
  );
  assert.equal(report.summary.fiscalPending, 0);
  await assert.rejects(
    exec({
      type: "sale.reverse",
      saleId: sale.id,
      reason: "Venda cancelada pelo cliente",
      returnStock: true,
    }),
    /Documento vinculado/,
  );
  await exec({
    type: "fiscal.cancelExternal",
    documentId: doc.id,
    reason: "Cancelamento confirmado no emissor",
    reference: "PROTOCOLO-EXTERNO-001",
  });
  await exec({
    type: "sale.reverse",
    saleId: sale.id,
    reason: "Venda cancelada pelo cliente",
    returnStock: true,
  });
});
function businessToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
}
test("atualização interrompida reverte esquema e dados e pode ser reaplicada sem duplicação", async () => {
  const id = randomUUID().replaceAll("-", "");
  const directory = resolve(
    fileURLToPath(new URL("../.validation", import.meta.url)),
    "migration-" + id,
  );
  await mkdir(directory, { recursive: true });
  const migrations = new URL("../server/migrations/", import.meta.url);
  for (const file of await readdir(migrations))
    if (file.endsWith(".sql"))
      await writeFile(
        directory + "/" + file,
        await readFile(new URL(file, migrations)),
      );
  await writeFile(
    directory + "/998-upgrade.sql",
    "UPDATE site SET name='alteração não confirmada'; CREATE TABLE fecho_upgrade_probe(id integer PRIMARY KEY); SELECT pg_sleep(60);",
  );
  await f.db.pool.query("UPDATE site SET name='base preservada' WHERE id=1");
  const applicationName = "fecho_upgrade_" + id;
  const upgrading = new Database(f.url, {
    migrationDirectory: directory,
    applicationName,
  });
  const running = upgrading.migrate().then(
    () => ({ ok: true as const }),
    (error) => ({ ok: false as const, error }),
  );
  try {
    let pid: number | undefined;
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      pid = (
        await f.db.pool.query(
          "SELECT pid FROM pg_stat_activity WHERE application_name=$1 AND state='active' AND query LIKE '%pg_sleep(60)%'",
          [applicationName],
        )
      ).rows[0]?.pid;
      if (pid) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert(
      pid,
      "A migração deve estar realmente executando antes de interromper.",
    );
    assert.equal(
      (
        await f.db.pool.query("SELECT pg_terminate_backend($1) AS terminated", [
          pid,
        ])
      ).rows[0].terminated,
      true,
    );
    const outcome = await running;
    assert.equal(outcome.ok, false);
    assert.equal(
      (
        await f.db.pool.query(
          "SELECT to_regclass('public.fecho_upgrade_probe') AS name",
        )
      ).rows[0].name,
      null,
    );
    assert.equal(
      (await f.db.pool.query("SELECT name FROM site WHERE id=1")).rows[0].name,
      "base preservada",
    );
    assert.equal(
      (
        await f.db.pool.query(
          "SELECT COUNT(*)::int AS count FROM schema_migrations WHERE version='998-upgrade.sql'",
        )
      ).rows[0].count,
      0,
    );
  } finally {
    await running;
    await upgrading.close();
  }
  await writeFile(
    directory + "/998-upgrade.sql",
    "UPDATE site SET name='atualização confirmada'; CREATE TABLE fecho_upgrade_probe(id integer PRIMARY KEY); INSERT INTO fecho_upgrade_probe VALUES(1);",
  );
  const retry = new Database(f.url, { migrationDirectory: directory });
  try {
    await retry.migrate();
    await retry.migrate();
    assert.equal(
      (
        await f.db.pool.query(
          "SELECT COUNT(*)::int AS count FROM fecho_upgrade_probe",
        )
      ).rows[0].count,
      1,
    );
    assert.equal(
      (await f.db.pool.query("SELECT name FROM site WHERE id=1")).rows[0].name,
      "atualização confirmada",
    );
  } finally {
    await retry.close();
    await f.db.pool.query("DROP TABLE IF EXISTS fecho_upgrade_probe");
    await f.db.pool.query(
      "DELETE FROM schema_migrations WHERE version='998-upgrade.sql'",
    );
  }
});
test("aplicação com migrações incompletas recusa banco de uma versão posterior", async () => {
  await f.db.pool.query(
    "INSERT INTO schema_migrations(version,checksum) VALUES('999-future.sql','future')",
  );
  try {
    await assert.rejects(f.db.migrate(), /migração ausente nesta versão/);
    assert.equal(
      (await f.db.pool.query("SELECT count(*)::int AS count FROM users"))
        .rows[0].count,
      5,
    );
  } finally {
    await f.db.pool.query(
      "DELETE FROM schema_migrations WHERE version='999-future.sql'",
    );
  }
});
test("sangria usa saldo numérico, recusa valor acima da gaveta e fecha sem diferença", async () => {
  const shift = await exec({ type: "shift.open", openingCents: 5000 });
  await exec({
    type: "cash.move",
    kind: "suprimento",
    amountCents: 2000,
    reason: "Fundo adicional conferido",
  });
  await exec({
    type: "cash.move",
    kind: "sangria",
    amountCents: 500,
    reason: "Recolhimento ao cofre",
  });
  await assert.rejects(
    exec({
      type: "cash.move",
      kind: "sangria",
      amountCents: 6501,
      reason: "Valor acima da gaveta",
    }),
    /Gaveta insuficiente/,
  );
  const result = await exec({
    type: "shift.close",
    shiftId: shift.id,
    expectedVersion: 3,
    countedCents: 6500,
    reason: "",
    handover: "",
  });
  assert.equal(result.expectedCents, 6500);
  assert.equal(typeof result.expectedCents, "number");
  assert.equal(result.differenceCents, 0);
});
test("serviço destacado exige base documental explícita e snapshots não podem ser reescritos", async () => {
  const p = await product();
  const o = await order(p);
  const shift = await exec({ type: "shift.open", openingCents: 0 });
  const sale = await exec({
    type: "sale.pay",
    orderId: o.id,
    expectedVersion: 2,
    discountCents: 0,
    service: true,
    payments: [{ method: "dinheiro", amountCents: 2200, reference: "" }],
  });
  await exec({
    type: "site.configure",
    name: "Loja teste",
    issuerCnpj: "11444777000161",
  });
  const key = "53261011444777000161550010000048211000048210";
  const xml = `<nfeProc><NFe><infNFe Id="NFe${key}"><ide><mod>55</mod><tpNF>1</tpNF></ide><emit><CNPJ>11444777000161</CNPJ></emit><total><ICMSTot><vNF>20.00</vNF></ICMSTot></total></infNFe></NFe><protNFe><infProt><chNFe>${key}</chNFe><cStat>100</cStat><nProt>123456789012345</nProt></infProt></protNFe></nfeProc>`;
  await assert.rejects(
    exec({ type: "fiscal.import", saleId: sale.id, xml }),
    /Total/,
  );
  await exec({
    type: "fiscal.import",
    saleId: sale.id,
    xml,
    basis: "sem_servico",
  });
  assert.equal(
    (await f.db.pool.query("SELECT basis,total_cents FROM fiscal_documents"))
      .rows[0].basis,
    "sem_servico",
  );
  await assert.rejects(
    f.db.pool.query("UPDATE sales SET total_cents=0 WHERE id=$1", [sale.id]),
    /Snapshot da venda/,
  );
  await exec({
    type: "shift.close",
    shiftId: shift.id,
    expectedVersion: 2,
    countedCents: 2200,
    reason: "",
    handover: "",
  });
  await assert.rejects(
    f.db.pool.query("UPDATE shifts SET counted_cents=0 WHERE id=$1", [
      shift.id,
    ]),
    /Fechamento confirmado/,
  );
});
test("importação inicial é atômica, referencia origem e recusa repetição", async () => {
  const item = {
    externalId: "cadastro-01",
    name: "Produto importado",
    priceCents: 900,
    costCents: 300,
    unit: "UN" as const,
    stockControl: true,
    quantityMilli: 5000,
  };
  const command: Command = {
    type: "catalog.import",
    reason: "Inventário conferido",
    items: [item, { ...item, externalId: "cadastro-02", quantityMilli: 500 }],
  };
  await assert.rejects(exec(command), /quantidade inteira/);
  assert.equal(
    (await f.db.pool.query("SELECT COUNT(*)::int AS n FROM products")).rows[0]
      .n,
    0,
  );
  await exec({ ...command, items: [item] });
  await assert.rejects(exec({ ...command, items: [item] }), /já importada/);
  assert.equal(
    (await f.db.pool.query("SELECT quantity FROM products")).rows[0].quantity,
    "5.000",
  );
});
test("custo médio da entrada e alteração de preço preservam pedido enviado", async () => {
  const p = await product();
  const o = await order(p);
  // Restaram 8 unidades a 300 centavos; entrada de 2 a 800 resulta em custo médio 400.
  const version = (
    await f.db.pool.query("SELECT version FROM products WHERE id=$1", [p])
  ).rows[0].version;
  await exec({
    type: "stock.adjust",
    productId: p,
    expectedVersion: version,
    kind: "entrada",
    quantityMilli: 2000,
    unitCostCents: 800,
    reason: "Compra conferida",
  });
  const row = (await f.db.pool.query("SELECT * FROM products WHERE id=$1", [p]))
    .rows[0];
  assert.equal(row.cost_cents, 400);
  await exec({
    type: "product.update",
    productId: p,
    expectedVersion: row.version,
    name: "Novo nome",
    priceCents: 2000,
    costCents: 400,
    unit: "UN",
    stockControl: true,
    active: true,
  });
  const old = (
    await f.db.pool.query("SELECT items FROM orders WHERE id=$1", [o.id])
  ).rows[0].items;
  assert.equal(old[0].unitCents, 1000);
  assert.equal(old[0].costCents, 300);
  assert.equal(old[0].name, "Água");
});
test("estorno eletrônico exige evidência da restituição externa", async () => {
  const p = await product();
  const o = await order(p);
  await exec({ type: "shift.open", openingCents: 0 });
  const sale = await exec({
    type: "sale.pay",
    orderId: o.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [{ method: "cartao", amountCents: 2000, reference: "NSU-001" }],
  });
  await assert.rejects(
    exec({
      type: "sale.reverse",
      saleId: sale.id,
      reason: "Cancelamento conferido",
      returnStock: true,
    }),
    /referência da restituição/,
  );
  await exec({
    type: "sale.reverse",
    saleId: sale.id,
    reason: "Cancelamento conferido",
    returnStock: true,
    externalRefundReference: "ESTORNO-NSU-001",
  });
  assert.equal(
    (await f.db.pool.query("SELECT external_refund_reference FROM sales"))
      .rows[0].external_refund_reference,
    "ESTORNO-NSU-001",
  );
});
test("usuário de banco da aplicação opera sem poder apagar histórico ou modificar esquema", async () => {
  const role = "fecho_app_" + randomUUID().replaceAll("-", ""),
    password = "runtime-test-password-12345";
  await provisionRuntimeRole(f.db, password, role);
  const url = new URL(f.url);
  url.username = role;
  url.password = password;
  const restricted = new Database(url.toString());
  try {
    await restricted.migrate();
    const service = new OperationService(restricted);
    await service.execute(f.actors.Gerente, {
      commandId: randomUUID(),
      command: { type: "order.open", tableNumber: 9 },
    });
    await assert.rejects(
      restricted.pool.query("DELETE FROM commands"),
      /permission denied/,
    );
    await assert.rejects(
      restricted.pool.query("ALTER TABLE orders ADD COLUMN forbidden integer"),
      /must be owner/,
    );
    await assert.rejects(
      restricted.pool.query("DELETE FROM audit"),
      /permission denied/,
    );
  } finally {
    await restricted.close();
    await f.db.pool.query('DROP OWNED BY "' + role + '"');
    await f.db.pool.query('DROP ROLE "' + role + '"');
  }
});
test("cinco erros bloqueiam a conta inclusive quando a senha correta chega depois", async () => {
  for (let i = 0; i < 5; i++)
    await assert.rejects(
      f.auth.login("user2", "credencial-errada"),
      /inválida/,
    );
  await assert.rejects(f.auth.login("user2", "test-password-123"), /bloqueado/);
  await f.db.pool.query(
    "UPDATE login_attempts SET locked_until=now()-interval '1 minute' WHERE username='user2'",
  );
  const login = await f.auth.login("user2", "test-password-123");
  assert.equal(login.actor.role, "Garçom");
});
