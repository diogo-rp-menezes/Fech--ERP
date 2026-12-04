import { readdir, readFile, statfs, stat } from "node:fs/promises";
import { X509Certificate } from "node:crypto";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
const directory =
  process.env.FECHO_BACKUP_DIRECTORY ?? "/media/fecho-backup/logical";
const files = (await readdir(directory))
  .filter((f) => f.endsWith(".dump.json"))
  .sort();
if (!files.length) throw Error("Nenhum backup completo encontrado.");
const manifests = await Promise.all(
  files.map(async (file) =>
    JSON.parse(await readFile(join(directory, file), "utf8")),
  ),
);
const latest = Math.max(...manifests.map((m) => Date.parse(m.createdAt)));
if (!Number.isFinite(latest) || Date.now() - latest > 15 * 60 * 1000)
  throw Error("Backup mais recente ultrapassou quinze minutos.");
const latestManifest = manifests.find(
  (m) => Date.parse(m.createdAt) === latest,
);
if (!/^[a-zA-Z0-9_.-]+\.dump$/.test(latestManifest.file))
  throw Error("Manifesto inválido.");
if ((await stat(join(directory, latestManifest.file))).size === 0)
  throw Error("Backup vazio.");
if (process.env.FECHO_CHECK_WAL === "1") {
  const container = process.env.FECHO_PG_CONTAINER ?? "fecho-loja-postgres-1";
  if (!/^[a-zA-Z0-9_.-]+$/.test(container))
    throw Error("Nome de container inválido.");
  const archive = JSON.parse(
    execFileSync(
      "docker",
      [
        "exec",
        container,
        "psql",
        "-U",
        "fecho",
        "-d",
        "fecho",
        "-t",
        "-A",
        "-c",
        "SELECT json_build_object('mode',current_setting('archive_mode'),'failedSinceSuccess',COALESCE(last_failed_time>last_archived_time,true) AND failed_count>0) FROM pg_stat_archiver",
      ],
      { encoding: "utf8", windowsHide: true },
    ),
  );
  if (archive.mode !== "on" || archive.failedSinceSuccess)
    throw Error("Arquivamento WAL indisponível ou falhando.");
}
const disk = await statfs(directory);
if (disk.bavail / disk.blocks < 0.1)
  throw Error("Disco de backup com menos de 10% livre.");
if (process.env.TLS_CERT_FILE) {
  const certificate = new X509Certificate(
    await readFile(process.env.TLS_CERT_FILE),
  );
  if (Date.parse(certificate.validTo) - Date.now() < 14 * 86400000)
    throw Error("Certificado TLS vence em menos de 14 dias.");
}
if (process.env.APP_ORIGIN) {
  const health = await fetch(process.env.APP_ORIGIN + "/health", {
    signal: AbortSignal.timeout(5000),
  });
  if (!health.ok) throw Error("Servidor da loja indisponível.");
}
process.stdout.write(
  JSON.stringify({
    status: "ok",
    lastBackup: new Date(latest).toISOString(),
    freeBytes: disk.bavail * disk.bsize,
  }) + "\n",
);
