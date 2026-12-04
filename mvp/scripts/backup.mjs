import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { createHash } from "node:crypto";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
const identifier = (value) => {
  if (!/^[a-zA-Z0-9_.-]+$/.test(value)) throw Error("Identificador inválido");
  return value;
};
export async function dockerStream(args, source, destination) {
  const child = spawn("docker", args, {
    windowsHide: true,
    stdio: [source ? "pipe" : "ignore", "pipe", "pipe"],
  });
  let diagnostic = "";
  child.stderr.on("data", (d) => {
    diagnostic += d.toString().slice(0, 2000);
  });
  const finished = new Promise((res, rej) => {
    child.once("error", rej);
    child.once("exit", (code) =>
      code === 0
        ? res(undefined)
        : rej(Error("Comando PostgreSQL falhou: " + diagnostic)),
    );
  });
  await Promise.all([
    finished,
    ...(source ? [pipeline(source, child.stdin)] : []),
    ...(destination ? [pipeline(child.stdout, destination)] : []),
  ]);
}
export async function backup(database = "fecho", directory = ".backups") {
  const container = identifier(
    process.env.FECHO_PG_CONTAINER ?? "fecho-mvp-dev-postgres-1",
  );
  const username = identifier(process.env.FECHO_PG_USER ?? "fecho");
  identifier(database);
  await mkdir(directory, { recursive: true });
  const name =
    database + "-" + new Date().toISOString().replace(/[:.]/g, "-") + ".dump";
  const path = join(resolve(directory), name),
    partial = path + ".partial";
  await dockerStream(
    [
      "exec",
      container,
      "pg_dump",
      "--username=" + username,
      "--format=custom",
      "--no-owner",
      "--no-acl",
      "--dbname=" + database,
    ],
    undefined,
    createWriteStream(partial, { flags: "wx", mode: 0o600 }),
  );
  await rename(partial, path);
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(path)) digest.update(chunk);
  const manifest = {
    file: name,
    database,
    createdAt: new Date().toISOString(),
    sha256: digest.digest("hex"),
  };
  await writeFile(path + ".json", JSON.stringify(manifest, null, 2), {
    mode: 0o600,
  });
  return path;
}
export async function restoreDump(path, target) {
  if (!/^fecho_restore_[a-f0-9]{32}$/.test(target))
    throw Error(
      "Restaure somente em banco novo com prefixo fecho_restore_ e UUID sem hífens.",
    );
  const manifest = JSON.parse(await readFile(path + ".json", "utf8"));
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  if (hash.digest("hex") !== manifest.sha256)
    throw Error("Backup corrompido: SHA256 divergente.");
  const container = identifier(
    process.env.FECHO_PG_CONTAINER ?? "fecho-mvp-dev-postgres-1",
  );
  const username = identifier(process.env.FECHO_PG_USER ?? "fecho");
  const { stdout } = await promisify(execFile)(
    "docker",
    [
      "exec",
      container,
      "psql",
      "--username=" + username,
      "--dbname=" + target,
      "--no-psqlrc",
      "--tuples-only",
      "--no-align",
      "--set",
      "ON_ERROR_STOP=1",
      "--command",
      "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname<>'information_schema' AND n.nspname!~'^pg_'",
    ],
    { windowsHide: true, timeout: 15000, maxBuffer: 4096 },
  );
  if (stdout.trim() !== "0")
    throw Error(
      "O destino da restauração deve estar vazio. Nenhum dado foi alterado.",
    );
  await dockerStream(
    [
      "exec",
      "-i",
      container,
      "pg_restore",
      "--username=" + username,
      "--dbname=" + target,
      "--no-owner",
      "--no-acl",
      "--exit-on-error",
      "--single-transaction",
    ],
    createReadStream(path),
    undefined,
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const path = await backup(process.argv[2], process.argv[3]);
  process.stdout.write("Backup verificado: " + path + "\n");
}
