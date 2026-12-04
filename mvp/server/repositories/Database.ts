import { Pool, types, type PoolClient } from "pg";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
types.setTypeParser(20, (value) => {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw Error("Inteiro fora do limite seguro");
  return n;
});
types.setTypeParser(1082, (value) => value);
export type DatabaseOptions = {
  migrationDirectory?: string;
  applicationName?: string;
  onConnectionError?: (error: Error) => void;
};
export class Database {
  readonly pool: Pool;
  private readonly reportConnectionError: (error: Error) => void;
  constructor(
    url: string,
    private options: DatabaseOptions = {},
  ) {
    this.pool = new Pool({
      connectionString: url,
      max: 8,
      statement_timeout: 15000,
      application_name: options.applicationName ?? "fecho-operacional",
    });
    this.reportConnectionError =
      options.onConnectionError ??
      ((error) => {
        const code =
          "code" in error && typeof error.code === "string"
            ? error.code
            : "unknown";
        process.stderr.write(
          JSON.stringify({
            level: "error",
            component: "postgres",
            event: "connection-error",
            code,
          }) + "\n",
        );
      });
    this.pool.on("error", this.reportConnectionError);
  }
  async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    let discard = false;
    const onConnectionError = (error: Error) => {
      discard = true;
      this.reportConnectionError(error);
    };
    client.on("error", onConnectionError);
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(441017)");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        discard = true;
      }
      throw error;
    } finally {
      client.release(discard);
      client.removeListener("error", onConnectionError);
    }
  }
  async migrate() {
    const dir =
      this.options.migrationDirectory ??
      fileURLToPath(new URL("../migrations/", import.meta.url));
    await this.transaction(async (c) => {
      const exists = (
        await c.query("SELECT to_regclass('public.schema_migrations') AS name")
      ).rows[0].name;
      const applied = exists
        ? (await c.query("SELECT version,checksum FROM schema_migrations")).rows
        : [];
      const files = (await readdir(dir))
        .filter((f) => f.endsWith(".sql"))
        .sort();
      for (const migration of applied)
        if (!files.includes(migration.version))
          throw Error(
            "Banco contém migração ausente nesta versão: " +
              migration.version +
              ". Use uma versão compatível ou restaure em banco separado.",
          );
      for (const file of files) {
        const sql = await readFile(dir + "/" + file, "utf8");
        const checksum = createHash("sha256").update(sql).digest("hex");
        const previous = applied.find((r) => r.version === file);
        if (previous) {
          if (previous.checksum !== checksum)
            throw Error("Migração aplicada foi alterada: " + file);
          continue;
        }
        await c.query(sql);
        await c.query(
          "INSERT INTO schema_migrations(version,checksum) VALUES($1,$2)",
          [file, checksum],
        );
      }
    });
  }
  async close() {
    await this.pool.end();
  }
}
