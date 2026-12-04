import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { fixture } from "../tests/helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { Database } from "../server/repositories/Database.js";
import { QueryService } from "../server/services/queryService.js";
// @ts-expect-error Ferramenta operacional JavaScript sem emissão TypeScript.
import { backup, restoreDump } from "./backup.mjs";
const f = await fixture();
const target = "fecho_restore_" + randomUUID().replaceAll("-", "");
const admin = new Pool({
  connectionString:
    process.env.FECHO_TEST_DATABASE_URL ??
    `postgres://fecho:fecho-development-only@127.0.0.1:${process.env.FECHO_DEV_DB_PORT ?? "15432"}/fecho`,
});
const started = Date.now();
let restored: Database | undefined;
try {
  const service = new OperationService(f.db);
  await service.execute(f.actors.Gerente, {
    commandId: randomUUID(),
    command: {
      type: "order.open",
      tableNumber: 8,
      guestName: "Nome preservado no backup",
    },
  });
  const productCommand = {
    type: "product.create" as const,
    name: "Produto antes do backup",
    priceCents: 100,
    costCents: 0,
    unit: "UN" as const,
    stockControl: false,
  };
  const originalProduct = await service.execute(f.actors.Gerente, {
    commandId: randomUUID(),
    command: productCommand,
  });
  const originalCode = (
    await new QueryService(f.db).state(f.actors.Gerente)
  ).products.find((p) => p.id === originalProduct.id)!.code;
  const path = await backup(new URL(f.url).pathname.slice(1));
  await admin.query(`CREATE DATABASE ${target}`);
  await restoreDump(path, target);
  const url = new URL(f.url);
  url.pathname = "/" + target;
  restored = new Database(url.toString());
  await restored.migrate();
  const state = await new QueryService(restored).state(f.actors.Gerente);
  if (!state.orders.some((o) => o.table_number === 8) || state.revision !== 2)
    throw Error("Restauração não preservou comanda/evento.");
  assert.equal(
    state.orders.find((o) => o.table_number === 8)!.guest_name,
    "Nome preservado no backup",
  );
  assert.equal(
    state.products.find((p) => p.id === originalProduct.id)!.code,
    originalCode,
  );
  const newProduct = await new OperationService(restored).execute(
    f.actors.Gerente,
    {
      commandId: randomUUID(),
      command: { ...productCommand, name: "Produto após restauração" },
    },
  );
  const afterCreation = await new QueryService(restored).state(
    f.actors.Gerente,
  );
  const newCode = afterCreation.products.find(
    (p) => p.id === newProduct.id,
  )!.code;
  assert.ok(BigInt(newCode) > BigInt(originalCode));
  await assert.rejects(
    restoreDump(path, target),
    /destino da restauração deve estar vazio/,
  );
  const afterRefusal = await new QueryService(restored).state(f.actors.Gerente);
  assert.deepEqual(afterRefusal.orders, state.orders);
  assert.equal(afterRefusal.revision, afterCreation.revision);
  assert.deepEqual(afterRefusal.products, afterCreation.products);
  await mkdir(".validation", { recursive: true });
  await writeFile(
    ".validation/recovery-result.json",
    JSON.stringify(
      {
        passed: true,
        elapsedMs: Date.now() - started,
        backup: path,
        restoredOrders: state.orders.length,
        revision: state.revision,
        originalProductCode: originalCode,
        newProductCode: newCode,
        productCodeSequencePreserved: true,
        guestNamePreserved: true,
        nonEmptyDestinationRefused: true,
        existingDataPreserved: true,
        scope:
          "Backup lógico e banco novo no mesmo host; não comprova RPO/RTO físico nem PITR.",
      },
      null,
      2,
    ),
  );
  process.stdout.write("Backup e restauração em banco novo conferidos.\n");
} finally {
  await restored?.close();
  await admin.query(`DROP DATABASE IF EXISTS ${target} WITH (FORCE)`);
  await admin.end();
  await f.close();
}
