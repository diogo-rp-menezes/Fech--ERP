import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type ArchiveSource = { volume: string } | { directory: string };
export type RecoveryTarget = { name: string } | { time: string };
const resourcePattern = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
export function resource(value: string) {
  if (!resourcePattern.test(value))
    throw Error("Nome de recurso Docker inválido.");
  return value;
}
export function docker(args: string[], input?: string, allowFailure = false) {
  const result = spawnSync("docker", args, {
    input,
    encoding: "utf8",
    windowsHide: true,
    timeout: 240_000,
    maxBuffer: 8_000_000,
  });
  if (result.error) throw result.error;
  if (!allowFailure && result.status !== 0)
    throw Error("Operação Docker falhou: " + result.stderr.slice(-3000));
  return {
    status: result.status,
    stdout: result.stdout.trim(),
    stderr: result.stderr.trim(),
  };
}
export function recoveryTarget(target: RecoveryTarget): [string, string] {
  if ("name" in target) {
    if (!/^[a-zA-Z0-9_-]{1,63}$/.test(target.name))
      throw Error("Ponto de recuperação inválido.");
    return ["name", target.name];
  }
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.test(
      target.time,
    ) ||
    !Number.isFinite(Date.parse(target.time))
  )
    throw Error("Informe instante ISO com fuso explícito.");
  const [year, month, day] = target.time.slice(0, 10).split("-").map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = [
    31,
    leap ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  if (year < 1 || day > monthDays[month - 1])
    throw Error("Data de recuperação inválida.");
  // A configuração de recuperação é lida antes das abreviações de fuso do servidor.
  // O sufixo ISO Z é normalizado para um deslocamento numérico sem perder microssegundos.
  return ["time", target.time.replace(/Z$/, "+00:00")];
}
function archiveMount(source: ArchiveSource) {
  if ("volume" in source) {
    docker(["volume", "inspect", resource(source.volume)]);
    return `type=volume,source=${source.volume},target=/archive,readonly`;
  }
  const directory = resolve(source.directory);
  if (/[\r\n,]/.test(directory) || !statSync(directory).isDirectory())
    throw Error("Diretório de arquivo inválido.");
  return `type=bind,source=${directory},target=/archive,readonly`;
}
function script(name: string) {
  return readFileSync(new URL("../infra/" + name, import.meta.url), "utf8");
}
export function takeBaseBackup(
  container: string,
  backupId: string,
  username = "fecho",
) {
  resource(container);
  resource(backupId);
  resource(username);
  docker([
    "exec",
    container,
    "sh",
    "-eu",
    "-c",
    "mkdir -p /archive/base; chown postgres:postgres /archive/base",
  ]);
  return docker(
    [
      "exec",
      "-i",
      "--user",
      "postgres",
      container,
      "sh",
      "-s",
      "--",
      backupId,
      username,
    ],
    script("base-backup-container.sh"),
  ).stdout;
}
export async function prepareRecovery(
  source: ArchiveSource,
  backupId: string,
  target: RecoveryTarget,
) {
  resource(backupId);
  const [kind, value] = recoveryTarget(target);
  const image = "postgres:17";
  const id = randomUUID().replaceAll("-", "");
  const container = "fecho-recovery-" + id,
    volume = container + "-data";
  const mount = archiveMount(source);
  // Criar um volume Docker de mesmo nome é idempotente; verificamos antes para nunca reutilizar dados.
  const existing = docker(["volume", "inspect", volume], undefined, true);
  if (existing.status === 0) throw Error("O volume de destino já existe.");
  if (!/no such volume/i.test(existing.stderr))
    throw Error("Não foi possível verificar o destino: " + existing.stderr);
  docker(["volume", "create", "--label", "com.fecho.purpose=recovery", volume]);
  try {
    docker(
      [
        "run",
        "--rm",
        "--network",
        "none",
        "--mount",
        mount,
        "--mount",
        `type=volume,source=${volume},target=/var/lib/postgresql/data`,
        "-i",
        image,
        "sh",
        "-s",
        "--",
        backupId,
        kind,
        value,
      ],
      script("recovery-prepare.sh"),
    );
    docker([
      "run",
      "-d",
      "--name",
      container,
      "--label",
      "com.fecho.purpose=recovery",
      "--network",
      "none",
      "--mount",
      mount,
      "--mount",
      `type=volume,source=${volume},target=/var/lib/postgresql/data`,
      image,
      "postgres",
    ]);
    return {
      container,
      volume,
      backupId,
      target,
      phase: "aguardando_verificacao" as const,
    };
  } catch (error) {
    throw new RecoveryPreparationError(volume, error);
  }
}
export class RecoveryPreparationError extends Error {
  constructor(
    readonly volume: string,
    cause: unknown,
  ) {
    super(
      (cause instanceof Error ? cause.message : String(cause)) +
        "\nVolume novo preservado para diagnóstico: " +
        volume,
      { cause },
    );
  }
}
export function inspectRecovery(container: string, username = "fecho") {
  if (!/^fecho-recovery-[a-f0-9]{32}$/.test(container))
    throw Error(
      "Selecione um container de recuperação criado por esta ferramenta.",
    );
  resource(username);
  const label = docker([
    "inspect",
    container,
    "--format",
    '{{index .Config.Labels "com.fecho.purpose"}}',
  ]).stdout;
  if (label !== "recovery")
    throw Error("Container sem identificação de recuperação.");
  const result = docker([
    "exec",
    container,
    "psql",
    "-U",
    username,
    "-d",
    "fecho",
    "-t",
    "-A",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    "SELECT json_build_object('inRecovery',pg_is_in_recovery(),'pauseState',CASE WHEN pg_is_in_recovery() THEN pg_get_wal_replay_pause_state() ELSE 'not in recovery' END)",
  ]);
  return JSON.parse(result.stdout) as {
    inRecovery: boolean;
    pauseState: string;
  };
}
export function promoteRecovery(container: string, username = "fecho") {
  const state = inspectRecovery(container, username);
  if (!state.inRecovery || state.pauseState !== "paused")
    throw Error(
      "A recuperação precisa estar pausada no alvo para liberação explícita.",
    );
  docker([
    "exec",
    container,
    "psql",
    "-U",
    username,
    "-d",
    "fecho",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    "SELECT pg_wal_replay_resume()",
  ]);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const args = process.argv.slice(2),
    action = args.shift();
  const option = (name: string) => {
    const at = args.indexOf(name);
    return at >= 0 ? args[at + 1] : undefined;
  };
  if (action === "prepare") {
    const volume = option("--archive-volume"),
      directory = option("--archive-directory");
    const name = option("--target-name"),
      time = option("--target-time"),
      backupId = option("--backup-id");
    if (!volume === !directory || !name === !time || !backupId)
      throw Error(
        "Informe uma origem, --backup-id e um alvo (--target-name ou --target-time).",
      );
    const result = await prepareRecovery(
      volume ? { volume } : { directory: directory! },
      backupId,
      name ? { name } : { time: time! },
    );
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } else if (action === "inspect" || action === "promote") {
    const container = option("--container");
    if (!container) throw Error("Informe --container.");
    if (action === "promote") {
      if (!args.includes("--confirm-reviewed"))
        throw Error(
          "A promoção exige --confirm-reviewed após conferir os dados restaurados.",
        );
      promoteRecovery(container);
      process.stdout.write(
        "Reprodução liberada. O container continua isolado da rede; não há troca automática de produção.\n",
      );
    } else
      process.stdout.write(
        JSON.stringify(inspectRecovery(container), null, 2) + "\n",
      );
  } else
    throw Error(
      "Use prepare, inspect ou promote. Consulte o procedimento PITR.",
    );
}
