import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture } from "./helpers.js";
import { commandSchema } from "../shared/commands.js";
import { OperationService } from "../server/services/operationService.js";
import { provisionRuntimeRole } from "../server/repositories/runtimeRole.js";
import { Database } from "../server/repositories/Database.js";

let f: Awaited<ReturnType<typeof fixture>>;
before(async () => {
  f = await fixture();
});
after(async () => {
  await f?.close();
});
beforeEach(async () => {
  await f.reset();
});
const exec = (command: unknown, commandId = randomUUID()) =>
  new OperationService(f.db).execute(f.actors.Gerente, {
    commandId,
    command: commandSchema.parse(command),
  });
async function prepare(unit = "UN") {
  const p = await exec({
    type: "product.create",
    name: "Produto inventariado",
    unit,
    stockControl: true,
    priceCents: 600,
    costCents: 200,
  });
  await exec({
    type: "stock.adjust",
    productId: p.id,
    expectedVersion: 1,
    kind: "entrada",
    quantityMilli: 40000,
    reason: "Entrada do cenário",
  });
  const countId = randomUUID();
  await exec({
    type: "inventory.start",
    countId,
    productId: p.id,
    expectedVersion: 2,
  });
  return { p, countId };
}
test("conta 38 de 40, continua vendendo cinco, sincroniza e ajusta para 33 uma única vez", async () => {
  const { p, countId } = await prepare();
  const countedAt = new Date().toISOString();
  // A margem de relógio é 5 s. A saída deve ser posterior a essa margem.
  await new Promise((resolve) => setTimeout(resolve, 5100));
  const order = await exec({ type: "order.open", tableNumber: 1 });
  await exec({
    type: "order.send",
    orderId: order.id,
    expectedVersion: 1,
    items: [{ productId: p.id, quantityMilli: 5000, note: "" }],
  });
  const recordId = randomUUID();
  const record = {
    type: "inventory.record",
    countId,
    expectedVersion: 1,
    quantityMilli: 38000,
    countedAt,
  };
  await exec(record, recordId);
  await exec(record, recordId);
  const applyId = randomUUID();
  const apply = {
    type: "inventory.apply",
    countId,
    expectedVersion: 2,
    reason: "Contagem física conferida",
  };
  const result = await exec(apply, applyId);
  assert.equal(result.deltaMilli, -2000);
  assert.equal(result.balanceMilli, 33000);
  assert.deepEqual(await exec(apply, applyId), result);
  await assert.rejects(exec(apply), /aplicada|mudou/i);
  const quantity = (
    await f.db.pool.query("SELECT quantity FROM products WHERE id=$1", [p.id])
  ).rows[0].quantity;
  assert.equal(quantity, "33.000");
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT count(*)::int n FROM stock_movements WHERE kind='inventario'",
      )
    ).rows[0].n,
    1,
  );
  const count = (
    await f.db.pool.query("SELECT * FROM inventory_counts WHERE id=$1", [
      countId,
    ])
  ).rows[0];
  assert.equal(count.status, "applied");
  assert.equal(count.delta_milli, -2000);
  assert.ok(count.applied_at && count.received_at);
  const login = await f.app.inject({
    method: "POST",
    url: "/v1/auth/login",
    headers: { "x-fecho-request": "1" },
    payload: { username: "user0", credential: "test-password-123" },
  });
  const cookie = login.cookies[0].name + "=" + login.cookies[0].value;
  const ledger = await f.app.inject({
    url: `/v1/stock/ledger?productId=${p.id}`,
    headers: { cookie },
  });
  assert.equal(ledger.statusCode, 200);
  assert.deepEqual(
    ledger
      .json()
      .movements.map((m: { balance_milli: number }) => m.balance_milli),
    [33000, 35000, 40000],
  );
  const cursor = ledger.json().movements[0].ledger_number;
  const earlier = await f.app.inject({
    url: `/v1/stock/ledger?productId=${p.id}&before=${cursor}`,
    headers: { cookie },
  });
  assert.deepEqual(
    earlier
      .json()
      .movements.map((m: { balance_milli: number }) => m.balance_milli),
    [35000, 40000],
  );
  const csv = await f.app.inject({
    url: `/v1/stock/ledger?productId=${p.id}&format=csv`,
    headers: { cookie },
  });
  assert.match(csv.body, /33000/);
  const history = await f.app.inject({
    url: `/v1/inventory?productId=${p.id}`,
    headers: { cookie },
  });
  assert.equal(history.json().counts[0].resultingMilli, 33000);
  assert.equal(
    (await f.app.inject({ url: `/v1/inventory?productId=${p.id}` })).statusCode,
    401,
  );
});
test("movimento durante a janela bloqueia aprovação e permite recontar sem parar a venda", async () => {
  const { p, countId } = await prepare();
  await exec({
    type: "stock.adjust",
    productId: p.id,
    expectedVersion: 2,
    kind: "perda",
    quantityMilli: 1000,
    reason: "Movimento durante contagem",
  });
  await exec({
    type: "inventory.record",
    countId,
    expectedVersion: 1,
    quantityMilli: 38000,
    countedAt: new Date().toISOString(),
  });
  await assert.rejects(
    exec({
      type: "inventory.apply",
      countId,
      expectedVersion: 2,
      reason: "Conferência da contagem",
    }),
    /movimento|recont/i,
  );
  await exec({
    type: "inventory.cancel",
    countId,
    expectedVersion: 2,
    reason: "Recontar com outra referência",
  });
  await exec({
    type: "inventory.start",
    countId: randomUUID(),
    productId: p.id,
    expectedVersion: 3,
  });
});
test("início concorrente, data inválida, fração de UN e mudança de unidade são recusados", async () => {
  const { p, countId } = await prepare();
  await assert.rejects(
    exec({
      type: "inventory.start",
      countId: randomUUID(),
      productId: p.id,
      expectedVersion: 2,
    }),
    /contagem/i,
  );
  await assert.rejects(
    exec({
      type: "inventory.record",
      countId,
      expectedVersion: 1,
      quantityMilli: 500,
      countedAt: new Date().toISOString(),
    }),
    /inteira/i,
  );
  await assert.rejects(
    exec({
      type: "inventory.record",
      countId,
      expectedVersion: 1,
      quantityMilli: 38000,
      countedAt: "2099-01-01T00:00:00Z",
    }),
    /horário|hora|data/i,
  );
  await assert.rejects(
    exec({
      type: "stock.adjust",
      productId: p.id,
      expectedVersion: 2,
      kind: "contagem",
      quantityMilli: 39000,
      reason: "Outra contagem simultânea",
    }),
    /contagem/i,
  );
});
test("contagem fracionada e zero preservam precisão e só gerente opera inventário", async () => {
  const { p, countId } = await prepare("KG");
  await exec({
    type: "inventory.record",
    countId,
    expectedVersion: 1,
    quantityMilli: 39750,
    countedAt: new Date().toISOString(),
  });
  await assert.rejects(
    new OperationService(f.db).execute(f.actors.Caixa, {
      commandId: randomUUID(),
      command: commandSchema.parse({
        type: "inventory.apply",
        countId,
        expectedVersion: 2,
        reason: "Tentativa sem permissão",
      }),
    }),
    /permissão/i,
  );
  const result = await exec({
    type: "inventory.apply",
    countId,
    expectedVersion: 2,
    reason: "Peso conferido na balança",
  });
  assert.equal(result.balanceMilli, 39750);
  const second = randomUUID();
  await exec({
    type: "inventory.start",
    countId: second,
    productId: p.id,
    expectedVersion: 3,
  });
  await exec({
    type: "inventory.record",
    countId: second,
    expectedVersion: 1,
    quantityMilli: 0,
    countedAt: new Date().toISOString(),
  });
  assert.equal(
    (
      await exec({
        type: "inventory.apply",
        countId: second,
        expectedVersion: 2,
        reason: "Sem saldo físico",
      })
    ).balanceMilli,
    0,
  );
});

test("papel SQL provisionado após migração executa contagem e protege exclusão do histórico", async () => {
  const { countId } = await prepare();
  const role = "fecho_app_" + randomUUID().replaceAll("-", "");
  const password = "inventory-password-test-" + randomUUID();
  await provisionRuntimeRole(f.db, password, role);
  const url = new URL(f.url);
  url.username = role;
  url.password = password;
  const runtime = new Database(url.toString());
  try {
    const service = new OperationService(runtime);
    await service.execute(f.actors.Gerente, {
      commandId: randomUUID(),
      command: commandSchema.parse({
        type: "inventory.record",
        countId,
        expectedVersion: 1,
        quantityMilli: 39000,
        countedAt: new Date().toISOString(),
      }),
    });
    await assert.rejects(
      runtime.pool.query("DELETE FROM inventory_counts"),
      /permission denied/i,
    );
  } finally {
    await runtime.close();
    await f.db.pool.query(`DROP OWNED BY "${role}"`);
    await f.db.pool.query(`DROP ROLE "${role}"`);
  }
});

test("produto com contagem aberta preserva unidade e controle até concluir ou cancelar", async () => {
  const p = await exec({
    type: "product.create",
    name: "Sem saldo",
    unit: "UN",
    stockControl: true,
    priceCents: 600,
    costCents: 200,
  });
  await exec({
    type: "inventory.start",
    countId: randomUUID(),
    productId: p.id,
    expectedVersion: 1,
  });
  for (const change of [
    { stockControl: false },
    { unit: "KG" },
    { active: false },
  ])
    await assert.rejects(
      exec({
        type: "product.update",
        productId: p.id,
        expectedVersion: 1,
        name: "Sem saldo",
        unit: "UN",
        stockControl: true,
        priceCents: 600,
        costCents: 200,
        active: true,
        ...change,
      }),
      /contagem/i,
    );
});

test("falha de auditoria reverte aplicação e duas aprovações concorrentes ajustam uma vez", async () => {
  const { p, countId } = await prepare();
  await exec({
    type: "inventory.record",
    countId,
    expectedVersion: 1,
    quantityMilli: 39000,
    countedAt: new Date().toISOString(),
  });
  await f.db.pool
    .query(`CREATE FUNCTION fail_inventory_audit() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.action='inventory.apply' THEN RAISE EXCEPTION 'auditoria indisponível'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER inventory_audit_failure BEFORE INSERT ON audit FOR EACH ROW EXECUTE FUNCTION fail_inventory_audit()`);
  const command = {
    type: "inventory.apply",
    countId,
    expectedVersion: 2,
    reason: "Aprovar contagem conferida",
  };
  await assert.rejects(exec(command), /auditoria indisponível/);
  assert.equal(
    (await f.db.pool.query("SELECT quantity FROM products WHERE id=$1", [p.id]))
      .rows[0].quantity,
    "40.000",
  );
  assert.equal(
    (
      await f.db.pool.query("SELECT status FROM inventory_counts WHERE id=$1", [
        countId,
      ])
    ).rows[0].status,
    "recorded",
  );
  await f.db.pool.query(
    "DROP TRIGGER inventory_audit_failure ON audit; DROP FUNCTION fail_inventory_audit()",
  );
  const results = await Promise.allSettled([exec(command), exec(command)]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    (
      await f.db.pool.query(
        "SELECT count(*)::int n FROM stock_movements WHERE kind='inventario'",
      )
    ).rows[0].n,
    1,
  );
});

test("saída posterior à contagem não permite saldo negativo e não perde o rascunho sincronizado", async () => {
  const { p, countId } = await prepare();
  await exec({
    type: "inventory.record",
    countId,
    expectedVersion: 1,
    quantityMilli: 0,
    countedAt: new Date().toISOString(),
  });
  await new Promise((resolve) => setTimeout(resolve, 5100));
  await exec({
    type: "stock.adjust",
    productId: p.id,
    expectedVersion: 2,
    kind: "perda",
    quantityMilli: 1000,
    reason: "Saída após conclusão",
  });
  await assert.rejects(
    exec({
      type: "inventory.apply",
      countId,
      expectedVersion: 2,
      reason: "Contagem com saldo insuficiente",
    }),
    /negativo/i,
  );
  assert.equal(
    (
      await f.db.pool.query("SELECT status FROM inventory_counts WHERE id=$1", [
        countId,
      ])
    ).rows[0].status,
    "recorded",
  );
});
