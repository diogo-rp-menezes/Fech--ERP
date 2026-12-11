import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const serverPkg = existsSync(join(process.cwd(), "package.json"))
  ? join(process.cwd(), "package.json")
  : resolve(__dirname, "..", "server", "package.json");
const requireFromServer = createRequire(serverPkg);
const pg = requireFromServer("pg");

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

function escapeIdent(name) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(name)) {
    throw new Error("Nome de banco de dados inválido: " + name);
  }
  return '"' + name.replace(/"/g, '""') + '"';
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const action = args.action || "ensure-db";
  const host = args.host || "127.0.0.1";
  const port = Number(args.port || "5432");
  const user = args.user || "postgres";
  const password = process.env.PGPASSWORD || args.password || "";
  const database = args.database || "fecho";

  const client = new pg.Client({
    host,
    port,
    user,
    password,
    database: action === "check-role" ? database : "postgres",
    connectionTimeoutMillis: 8000,
  });

  await client.connect();
  try {
    if (action === "test") {
      const ver = await client.query("SHOW server_version");
      process.stdout.write(
        JSON.stringify({ ok: true, version: ver.rows[0]?.server_version || "unknown" }) + "\n",
      );
      return;
    }

    if (action === "ensure-db") {
      const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
      let created = false;
      if (!exists.rowCount) {
        await client.query(`CREATE DATABASE ${escapeIdent(database)} ENCODING 'UTF8'`);
        created = true;
      }
      const roleExists = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'fecho_app'");
      process.stdout.write(
        JSON.stringify({
          ok: true,
          database,
          created,
          runtimeRoleExists: Boolean(roleExists.rowCount),
        }) + "\n",
      );
      return;
    }

    if (action === "check-role") {
      const roleExists = await client.query("SELECT 1 FROM pg_roles WHERE rolname = 'fecho_app'");
      const userCount = await client
        .query("SELECT count(*)::int AS total FROM users")
        .then((r) => r.rows[0]?.total ?? 0)
        .catch(() => 0);
      process.stdout.write(
        JSON.stringify({
          ok: true,
          runtimeRoleExists: Boolean(roleExists.rowCount),
          userCount,
        }) + "\n",
      );
      return;
    }

    if (action === "rotate-runtime-password") {
      const runtimePassword = process.env.FECHO_RUNTIME_PASSWORD || "";
      if (runtimePassword.length < 20) {
        throw new Error("Senha de execução deve ter pelo menos 20 caracteres.");
      }
      const escapedPwd = "'" + runtimePassword.replace(/'/g, "''") + "'";
      await client.query(`ALTER ROLE fecho_app WITH LOGIN PASSWORD ${escapedPwd}`);
      process.stdout.write(JSON.stringify({ ok: true, rotated: true }) + "\n");
      return;
    }

    throw new Error("Ação desconhecida: " + action);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  process.stderr.write((error instanceof Error ? error.message : String(error)) + "\n");
  process.exit(1);
});

