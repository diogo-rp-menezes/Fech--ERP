import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { prepareTraining, reportTraining } from "../scripts/training.js";
import { Database } from "../server/repositories/Database.js";
import { OperationService } from "../server/services/operationService.js";
import { reviewTestCommand } from "./helpers.js";
import type { Command } from "../shared/commands.js";
const adminUrl =
  process.env.FECHO_TEST_DATABASE_URL ??
  "postgres://fecho:fecho-development-only@127.0.0.1:15432/fecho";
test("treinamento isola, retoma sem repor e confere turno sem escrever no banco", async () => {
  const directory = await mkdtemp(join(tmpdir(), "fecho-training-test-"));
  const admin = new Pool({ connectionString: adminUrl });
  const names: string[] = [];
  let db: Database | undefined;
  try {
    const m = await prepareTraining(directory, { adminUrl });
    names.push(m.databaseName);
    db = new Database(m.databaseUrl);
    const manager = m.credentials.find((c) => c.role === "Gerente")!;
    const actor = { id: manager.id, name: manager.label, role: manager.role };
    const service = new OperationService(db);
    const run = async (command: Command) => {
      const commandId = randomUUID();
      return service.execute(actor, {
        commandId,
        command: await reviewTestCommand(db!, command, commandId),
      });
    };
    assert.equal((await reportTraining(directory)).passed, false);
    await run({ type: "shift.open", openingCents: 10000 });
    for (const [tableNumber, water, sandwich] of [
      [1, 2, 1],
      [2, 1, 2],
      [3, 1, 1],
    ]) {
      const order = await run({ type: "order.open", tableNumber });
      const send = {
        type: "order.send",
        orderId: order.id,
        expectedVersion: 1,
        items: [
          {
            productId: m.scenario.waterId,
            quantityMilli: water * 1000,
            note: "",
          },
          {
            productId: m.scenario.sandwichId,
            quantityMilli: sandwich * 1000,
            note: "",
          },
        ],
      } as Command;
      const commandId = randomUUID();
      await service.execute(actor, { commandId, command: send });
      await service.execute(actor, { commandId, command: send });
      for (const ticket of (
        await db.pool.query("SELECT id FROM tickets WHERE order_id=$1", [
          order.id,
        ])
      ).rows)
        for (const [i, status] of (
          ["preparo", "pronto", "entregue"] as const
        ).entries())
          await run({
            type: "ticket.advance",
            ticketId: ticket.id,
            expectedVersion: i + 1,
            status,
          });
      await run({
        type: "sale.pay",
        orderId: order.id,
        expectedVersion: 2,
        discountCents: 0,
        service: false,
        ...(tableNumber === 3 ? { customerId: m.scenario.customerId } : {}),
        payments:
          tableNumber === 1
            ? [{ method: "dinheiro", amountCents: 5000, reference: "" }]
            : tableNumber === 2
              ? [
                  { method: "dinheiro", amountCents: 2000, reference: "" },
                  {
                    method: "pix",
                    amountCents: 2600,
                    reference: "PIX fictício",
                  },
                ]
              : [{ method: "fiado", amountCents: 2600, reference: "" }],
      });
    }
    await run({
      type: "credit.receive",
      customerId: m.scenario.customerId,
      expectedVersion: 2,
      amountCents: 1000,
      method: "dinheiro",
      reference: "",
    });
    const shift = (await db.pool.query("SELECT id,version FROM shifts"))
      .rows[0];
    await run({
      type: "shift.close",
      shiftId: shift.id,
      expectedVersion: shift.version,
      countedCents: 16200,
      retainedCents: 10000,
      reason: "",
      handover: "",
    });
    const auditBefore = (await db.pool.query("SELECT count(*) AS n FROM audit"))
      .rows[0].n;
    const report = await reportTraining(directory);
    assert.equal(report.passed, true, JSON.stringify(report.checks));
    assert.equal(report.actual.receivedCents, 8800);
    const resumed = await prepareTraining(directory, { adminUrl });
    assert.equal(resumed.id, m.id);
    assert.equal((await reportTraining(directory)).passed, true);
    assert.equal(
      (await db.pool.query("SELECT count(*) AS n FROM audit")).rows[0].n,
      auditBefore,
    );
    const fresh = await prepareTraining(directory, { adminUrl, fresh: true });
    names.push(fresh.databaseName);
    assert.notEqual(fresh.id, m.id);
    assert.equal(
      (await db.pool.query("SELECT count(*) AS n FROM sales")).rows[0].n,
      3,
    );
    const forged = { ...fresh, databaseName: "fecho", databaseUrl: adminUrl };
    await writeFile(join(directory, "current.json"), JSON.stringify(forged));
    await assert.rejects(
      () => prepareTraining(directory, { adminUrl }),
      /identidade|treinamento/i,
    );
    await writeFile(
      join(directory, "current.json"),
      JSON.stringify({ ...fresh, id: "a".repeat(32) }),
    );
    await assert.rejects(
      () => reportTraining(directory),
      /identidade|treinamento/i,
    );
  } finally {
    await db?.close();
    for (const name of names) {
      assert.match(name, /^fecho_training_[a-f0-9]{32}$/);
      await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
    }
    await admin.end();
    await rm(directory, { recursive: true, force: true });
  }
});
