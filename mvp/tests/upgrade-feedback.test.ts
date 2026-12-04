import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { fixture } from "./helpers.js";
import { Database } from "../server/repositories/Database.js";
import { provisionRuntimeRole } from "../server/repositories/runtimeRole.js";
import { OperationService } from "../server/services/operationService.js";
test("atualização do esquema original preserva registros e permite nova comanda pelo papel já provisionado", async () => {
  const id = randomUUID().replaceAll("-", ""),
    dir = resolve(
      fileURLToPath(new URL("../.validation", import.meta.url)),
      "legacy-" + id,
    );
  await mkdir(dir, { recursive: true });
  await writeFile(
    resolve(dir, "001-foundation.sql"),
    await readFile(
      new URL("../server/migrations/001-foundation.sql", import.meta.url),
    ),
  );
  const f = await fixture(dir),
    db = new Database(f.url),
    role = "fecho_app_" + id,
    password = "password-test-" + id;
  let runtime: Database | undefined;
  try {
    const legacy = randomUUID();
    await f.db.pool.query("INSERT INTO orders(id,table_number) VALUES($1,1)", [
      legacy,
    ]);
    await provisionRuntimeRole(f.db, password, role);
    await db.migrate();
    await db.migrate();
    const original = (
      await db.pool.query("SELECT * FROM orders WHERE id=$1", [legacy])
    ).rows[0];
    assert.equal(original.status, "aberta");
    assert.equal(original.table_number, 1);
    assert.equal(typeof original.order_number, "number");
    assert.equal(original.guest_name, "");
    const url = new URL(f.url);
    url.username = role;
    url.password = password;
    runtime = new Database(url.toString());
    await new OperationService(runtime).execute(f.actors.Garçom, {
      commandId: randomUUID(),
      command: {
        type: "order.name",
        orderId: legacy,
        expectedVersion: 1,
        guestName: "Nome após atualização",
      },
    });
    assert.equal(
      (
        await db.pool.query("SELECT guest_name FROM orders WHERE id=$1", [
          legacy,
        ])
      ).rows[0].guest_name,
      "Nome após atualização",
    );
    await new OperationService(runtime).execute(f.actors.Gerente, {
      commandId: randomUUID(),
      command: { type: "order.open", tableNumber: 1 },
    });
    assert.equal(
      (
        await db.pool.query(
          "SELECT count(*)::int n FROM orders WHERE table_number=1",
        )
      ).rows[0].n,
      2,
    );
    const managerService = new OperationService(runtime);
    const product = await managerService.execute(f.actors.Gerente, {
      commandId: randomUUID(),
      command: {
        type: "product.create",
        name: "Produto após migração",
        unit: "UN",
        stockControl: true,
        priceCents: 100,
        costCents: 0,
      },
    });
    await managerService.execute(f.actors.Gerente, {
      commandId: randomUUID(),
      command: {
        type: "inventory.start",
        countId: randomUUID(),
        productId: product.id,
        expectedVersion: 1,
      },
    });
  } finally {
    await runtime?.close();
    await db.close();
    const url = new URL(f.url);
    url.pathname = "/fecho";
    const admin = new Pool({ connectionString: url.toString() });
    await f.close();
    await admin.query('DROP ROLE IF EXISTS "' + role + '"');
    await admin.end();
  }
});
