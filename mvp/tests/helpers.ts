import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { Database } from "../server/repositories/Database.js";
import { AuthService } from "../server/services/authService.js";
import { readConfig } from "../server/config.js";
import { createApp } from "../server/app.js";
import type { Actor, Role } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
const reviewedContexts = new WeakMap<
  Database,
  Map<string, Promise<{ shiftId?: string; expectedShiftVersion?: number }>>
>();
// Apenas preparação de testes antigos: cada identidade captura o turno uma vez.
// Testes do contrato público fornecem ou omitem o contexto sem usar este helper.
export async function reviewTestCommand(
  db: Database,
  command: Command,
  commandId: string,
): Promise<Command> {
  if (
    !["cash.move", "sale.pay", "sale.reverse", "credit.receive"].includes(
      command.type,
    ) ||
    "shiftId" in command ||
    "expectedShiftVersion" in command
  )
    return command;
  let cache = reviewedContexts.get(db);
  if (!cache) {
    cache = new Map();
    reviewedContexts.set(db, cache);
  }
  let context = cache.get(commandId);
  if (!context) {
    context = db.pool
      .query("SELECT id,version FROM shifts WHERE closed_at IS NULL")
      .then((result) => {
        const row = result.rows[0];
        return row
          ? { shiftId: row.id, expectedShiftVersion: row.version }
          : {};
      });
    cache.set(commandId, context);
  }
  return { ...command, ...(await context) } as Command;
}
export async function fixture(
  migrationDirectory?: string,
  environment: "operation" | "training" = "operation",
) {
  const adminUrl =
    process.env.FECHO_TEST_DATABASE_URL ??
    `postgres://fecho:fecho-development-only@127.0.0.1:${process.env.FECHO_DEV_DB_PORT ?? "15432"}/fecho`;
  const url = new URL(adminUrl);
  const id = randomUUID().replaceAll("-", "");
  const name =
    (environment === "training" ? "fecho_training_" : "fecho_test_") + id;
  const admin = new Pool({
    connectionString: adminUrl,
    connectionTimeoutMillis: 5000,
  });
  await admin.query(`CREATE DATABASE ${name}`);
  url.pathname = "/" + name;
  const db = new Database(url.toString(), { migrationDirectory });
  await db.migrate();
  if (environment === "training") {
    await db.pool.query(
      "CREATE TABLE fecho_training_identity(id text PRIMARY KEY,version integer NOT NULL,ready boolean NOT NULL)",
    );
    await db.pool.query(
      "INSERT INTO fecho_training_identity VALUES($1,1,true)",
      [id],
    );
  }
  const auth = new AuthService(db);
  const actors = {} as Record<Role, Actor>;
  for (const [i, role] of (
    ["Gerente", "Caixa", "Garçom", "Cozinha", "Contador"] as const
  ).entries()) {
    const user = await auth.createUser({
      username: "user" + i,
      name: role,
      role,
      password: "test-password-123",
      pin: "654321",
    });
    actors[role] = { id: user.id, name: user.name, role };
  }
  let app: Awaited<ReturnType<typeof createApp>>;
  const config = readConfig({
    DATABASE_URL: url.toString(),
    NODE_ENV: "test",
    FECHO_ENVIRONMENT: environment,
    FECHO_TRAINING_ID: environment === "training" ? id : undefined,
  });
  try {
    app = await createApp(config, db, false);
  } catch (error) {
    await db.close();
    await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await admin.end();
    throw error;
  }
  return {
    db,
    auth,
    actors,
    app,
    config,
    url: url.toString(),
    async reset() {
      await db.pool.query(
        "TRUNCATE orders,products,customers,shifts,audit,commands,events,terminals,login_attempts CASCADE",
      );
    },
    async close() {
      await app.close();
      await db.close();
      if (!/^fecho_(?:test|training)_[a-f0-9]{32}$/.test(name))
        throw Error("Nome inseguro");
      await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
      await admin.end();
    },
  };
}
