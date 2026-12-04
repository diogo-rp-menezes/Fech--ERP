import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fixture } from "./helpers.js";
import { Database } from "../server/repositories/Database.js";
import { OperationService } from "../server/services/operationService.js";
import { QueryService } from "../server/services/queryService.js";
import { provisionRuntimeRole } from "../server/repositories/runtimeRole.js";
test("migração atribui códigos aos cadastros existentes e mantém identidade após alteração/importação e nova criação pelo papel operacional", async () => {
  const folder = resolve(
    fileURLToPath(new URL("../.validation", import.meta.url)),
    "pre-product-codes-" + randomUUID(),
  );
  await mkdir(folder, { recursive: true });
  const source = new URL("../server/migrations/", import.meta.url);
  for (const file of await readdir(source))
    if (file < "006")
      await writeFile(
        resolve(folder, file),
        await readFile(new URL(file, source)),
      );
  const f = await fixture(folder);
  const migrated = new Database(f.url);
  const role = "fecho_app_" + randomUUID().replaceAll("-", "");
  const password = randomUUID();
  let runtime: Database | undefined;
  try {
    const oldService = new OperationService(f.db);
    const create = (name: string) =>
      oldService.execute(f.actors.Gerente, {
        commandId: randomUUID(),
        command: {
          type: "product.create",
          name,
          priceCents: 600,
          costCents: 200,
          unit: "UN",
          stockControl: false,
        },
      });
    const original = await create("Produto antigo");
    await create("Outro produto antigo");
    await provisionRuntimeRole(f.db, password, role);
    await migrated.migrate();
    const queries = new QueryService(migrated);
    const first = (await queries.state(f.actors.Gerente)).products;
    const code = first.find((p) => p.id === original.id)!.code;
    assert.match(code, /^\d{4}$/);
    assert.equal(new Set(first.map((p) => p.code)).size, 2);
    await migrated.pool.query(
      "UPDATE products SET name='ZZ Renomeado',active=false WHERE id=$1",
      [original.id],
    );
    await migrated.migrate();
    assert.equal(
      (await queries.state(f.actors.Gerente)).products.find(
        (p) => p.id === original.id,
      )!.code,
      code,
    );
    const url = new URL(f.url);
    url.username = role;
    url.password = password;
    runtime = new Database(url.toString());
    await migrated.pool.query("SELECT setval(pg_get_serial_sequence('products','product_number'),9999)");
    const envelope = {
      commandId: randomUUID(),
      command: {
        type: "product.create" as const,
        name: "Novo produto",
        priceCents: 100,
        costCents: 0,
        unit: "UN" as const,
        stockControl: false,
      },
    };
    const runtimeService = new OperationService(runtime);
    const created = await runtimeService.execute(f.actors.Gerente, envelope);
    assert.equal(
      (await runtimeService.execute(f.actors.Gerente, envelope)).id,
      created.id,
    );
    const imported = {
      commandId: randomUUID(),
      command: {
        type: "catalog.import" as const,
        reason: "Inventário importado",
        items: [
          {
            externalId: "0001",
            name: "Produto importado",
            priceCents: 100,
            costCents: 0,
            unit: "UN" as const,
            stockControl: false,
            quantityMilli: 0,
          },
        ],
      },
    };
    await runtimeService.execute(f.actors.Gerente, imported);
    await runtimeService.execute(f.actors.Gerente, imported);
    const after = (await queries.state(f.actors.Garçom)).products;
    assert.equal(after.length, 4);
    assert.equal(new Set(after.map((p) => p.code)).size, 4);
    assert.equal(after.find((p) => p.id === original.id)!.code, code);
    assert.equal(after.find((p) => p.id === created.id)!.code, "10000");
    assert.ok(after.every((p) => !("cost_cents" in p)));
  } finally {
    await runtime?.close();
    await migrated.pool.query(`DROP OWNED BY ${role}`);
    await migrated.pool.query(`DROP ROLE ${role}`);
    await migrated.close();
    await f.close();
  }
});
