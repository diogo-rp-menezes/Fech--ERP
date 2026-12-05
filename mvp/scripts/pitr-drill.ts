import { reviewTestCommand } from "../tests/helpers.js";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { Database } from "../server/repositories/Database.js";
import { AuthService } from "../server/services/authService.js";
import { OperationService } from "../server/services/operationService.js";
import type { Command } from "../shared/commands.js";
import {
  docker,
  takeBaseBackup,
  prepareRecovery,
  inspectRecovery,
  promoteRecovery,
  RecoveryPreparationError,
} from "./pitr.js";

const id = randomUUID().replaceAll("-", ""),
  source = "fecho-pitr-source-" + id,
  archive = "fecho-pitr-archive-" + id,
  data = "fecho-pitr-data-" + id,
  corrupt = "fecho-pitr-corrupt-" + id;
const backupId = "base-" + id,
  targetName = "fecho_target_" + id;
const password = randomBytes(24).toString("hex");
const containers: string[] = [],
  volumes: string[] = [];
let db: Database | undefined, admin: Pool | undefined;
const started = Date.now();
const sourceTables = [
  "schema_migrations",
  "site",
  "users",
  "sessions",
  "terminals",
  "login_attempts",
  "products",
  "recipe_components",
  "customers",
  "shifts",
  "orders",
  "tickets",
  "sales",
  "cash_movements",
  "stock_movements",
  "credit_receipts",
  "credit_allocations",
  "fiscal_documents",
  "audit",
  "commands",
  "events",
  "integration_jobs",
  "fiscal_ncm_snapshots",
  "fiscal_classification_trials",
  "fiscal_supplier_item_reviews",
  "fiscal_product_profiles",
  "fiscal_purchases",
  "fiscal_purchase_lines",
  "fiscal_purchase_line_reviews",
  "fiscal_purchase_receipts",
  "sale_adjustments",
  "fiscal_issuer_config",
  "fiscal_nfce_emissions",
  "fiscal_nfce_inutilizations",
  "shift_conferences",
  "inventory_counts",
];
const snapshotSQL = (table: string) =>
  `SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]')::text AS payload FROM ${table} t`;
const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");
async function waitUntil(
  check: () => boolean | Promise<boolean>,
  description: string,
) {
  const limit = Date.now() + 45000;
  while (Date.now() < limit) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw Error("Tempo excedido: " + description);
}
function createVolume(name: string) {
  docker(["volume", "create", "--label", "com.fecho.test=" + id, name]);
  volumes.push(name);
}
function sql(container: string, query: string, allowFailure = false) {
  return docker(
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
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      query,
    ],
    undefined,
    allowFailure,
  );
}
await mkdir(".validation", { recursive: true });
await writeFile(
  ".validation/pitr-result.json",
  JSON.stringify({
    passed: false,
    phase: "running",
    startedAt: new Date().toISOString(),
  }),
);
try {
  createVolume(archive);
  createVolume(data);
  createVolume(corrupt);
  const archiveScript = resolve("infra/archive-wal.sh");
  docker([
    "run",
    "-d",
    "--name",
    source,
    "--label",
    "com.fecho.test=" + id,
    "-e",
    "POSTGRES_USER=fecho",
    "-e",
    "POSTGRES_DB=fecho",
    "-e",
    "POSTGRES_PASSWORD=" + password,
    "-p",
    "127.0.0.1::5432",
    "--mount",
    `type=volume,source=${data},target=/var/lib/postgresql/data`,
    "--mount",
    `type=volume,source=${archive},target=/archive`,
    "--mount",
    `type=bind,source=${archiveScript},target=/opt/fecho/archive-wal.sh,readonly`,
    "postgres:17",
    "sh",
    "-eu",
    "-c",
    'mkdir -p /archive/base; chown postgres:postgres /archive /archive/base; exec docker-entrypoint.sh "$@"',
    "--",
    "postgres",
    "-c",
    "archive_mode=on",
    "-c",
    "archive_timeout=0",
    "-c",
    "archive_command=sh /opt/fecho/archive-wal.sh %p %f",
  ]);
  containers.push(source);
  await waitUntil(
    () =>
      docker(
        [
          "exec",
          source,
          "pg_isready",
          "-h",
          "127.0.0.1",
          "-U",
          "fecho",
          "-d",
          "fecho",
        ],
        undefined,
        true,
      ).status === 0,
    "inicializar origem",
  );
  const port = Number(
    docker(["port", source, "5432/tcp"]).stdout.split(":").at(-1),
  );
  const url = `postgres://fecho:${password}@127.0.0.1:${port}/fecho`;
  db = new Database(url);
  admin = new Pool({ connectionString: url });
  await db.migrate();
  const auth = new AuthService(db);
  const user = await auth.createUser({
    username: "gerente_pitr",
    name: "Gerente de ensaio",
    password,
    pin: "654321",
    role: "Gerente",
  });
  const actor = { id: user.id, name: user.name, role: "Gerente" as const };
  const login = await auth.login(user.username, password);
  const operations = new OperationService(db);
  const execute = async (command: Command) => {
    const commandId = randomUUID();
    return operations.execute(actor, {
      commandId,
      command: await reviewTestCommand(db!, command, commandId),
    });
  };
  const product = await execute({
    type: "product.create",
    name: "Produto de ensaio PITR",
    priceCents: 1000,
    costCents: 200,
    unit: "UN",
    stockControl: true,
  });
  await execute({
    type: "stock.adjust",
    productId: product.id,
    expectedVersion: 1,
    kind: "entrada",
    quantityMilli: 10000,
    reason: "Inventário inicial do ensaio",
  });
  const shift = await execute({ type: "shift.open", openingCents: 5000 });
  const order = await execute({ type: "order.open", tableNumber: 3 });
  await execute({
    type: "order.send",
    orderId: order.id,
    expectedVersion: 1,
    items: [
      {
        productId: product.id,
        quantityMilli: 2000,
        note: "Ensaio de recuperação",
      },
    ],
  });
  process.stdout.write(
    "Origem preparada; criando backup base com manifesto SHA256.\n",
  );
  takeBaseBackup(source, backupId);
  const baseHadSales = Number(sql(source, "SELECT count(*) FROM sales").stdout);
  if (baseHadSales !== 0)
    throw Error("Pré-condição inválida: venda já existia no backup base.");
  const failedBackup = "failed-" + id;
  const baseScript = await readFile("infra/base-backup-container.sh", "utf8");
  const failed = docker(
    [
      "exec",
      "-i",
      "--user",
      "postgres",
      source,
      "sh",
      "-s",
      "--",
      failedBackup,
      "usuario_inexistente",
    ],
    baseScript,
    true,
  );
  if (
    failed.status === 0 ||
    docker(
      ["exec", source, "test", "-e", "/archive/base/" + failedBackup],
      undefined,
      true,
    ).status === 0
  )
    throw Error("Backup que falhou foi publicado como completo.");
  const payCommandId = randomUUID();
  const sale = await operations.execute(actor, {
    commandId: payCommandId,
    command: await reviewTestCommand(
      db,
      {
        type: "sale.pay",
        orderId: order.id,
        expectedVersion: 2,
        discountCents: 0,
        service: false,
        payments: [{ method: "dinheiro", amountCents: 2000, reference: "" }],
      },
      payCommandId,
    ),
  });
  await execute({ type: "order.open", tableNumber: 8 });
  const expected: Record<string, string> = {};
  for (const table of sourceTables)
    expected[table] = digest(
      (await admin.query(snapshotSQL(table))).rows[0].payload,
    );
  const point = (
    await admin.query("SELECT pg_create_restore_point($1) AS lsn", [targetName])
  ).rows[0].lsn;
  const targetTime = (
    await admin.query(
      `SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS time`,
    )
  ).rows[0].time as string;
  const wal = (
    await admin.query("SELECT pg_walfile_name($1::pg_lsn) AS name", [point])
  ).rows[0].name;
  await execute({
    type: "stock.adjust",
    productId: product.id,
    expectedVersion: 3,
    kind: "perda",
    quantityMilli: 1000,
    reason: "Mudança posterior ao alvo",
  });
  await execute({
    type: "cash.move",
    kind: "sangria",
    amountCents: 500,
    reason: "Movimento posterior ao alvo",
  });
  await execute({ type: "order.open", tableNumber: 9 });
  await admin.query("SELECT pg_switch_wal()");
  await waitUntil(
    () =>
      docker(["exec", source, "test", "-s", "/archive/" + wal], undefined, true)
        .status === 0,
    "arquivar WAL com o ponto de recuperação",
  );
  // Reenvio do mesmo arquivo tem sucesso; conteúdo divergente não substitui o original.
  const walHash = docker([
    "exec",
    source,
    "sha256sum",
    "/archive/" + wal,
  ]).stdout;
  docker([
    "exec",
    "--user",
    "postgres",
    source,
    "sh",
    "/opt/fecho/archive-wal.sh",
    "/archive/" + wal,
    wal,
  ]);
  docker([
    "exec",
    source,
    "sh",
    "-eu",
    "-c",
    "printf divergente > /tmp/wal-conflict",
  ]);
  if (
    docker(
      [
        "exec",
        "--user",
        "postgres",
        source,
        "sh",
        "/opt/fecho/archive-wal.sh",
        "/tmp/wal-conflict",
        wal,
      ],
      undefined,
      true,
    ).status === 0
  )
    throw Error("WAL divergente aceito.");
  if (
    docker(["exec", source, "sha256sum", "/archive/" + wal]).stdout !== walHash
  )
    throw Error("Arquivo WAL original foi alterado.");
  process.stdout.write(
    "Venda posterior ao backup e ponto WAL arquivados; preparando outro servidor isolado.\n",
  );
  const recovery = await prepareRecovery({ volume: archive }, backupId, {
    name: targetName,
  });
  containers.push(recovery.container);
  volumes.push(recovery.volume);
  await waitUntil(() => {
    try {
      const state = inspectRecovery(recovery.container);
      return state.inRecovery && state.pauseState === "paused";
    } catch {
      return false;
    }
  }, "pausar no ponto escolhido");
  const observed: Record<string, string> = {};
  for (const table of sourceTables) {
    observed[table] = digest(
      sql(recovery.container, snapshotSQL(table)).stdout,
    );
    if (expected[table] !== observed[table])
      throw Error("Dados restaurados divergentes: " + table);
  }
  const restoredSale = JSON.parse(
    sql(
      recovery.container,
      `SELECT json_build_object('id',s.id,'totalCents',s.total_cents,'commandResultId',c.result->>'id') FROM sales s CROSS JOIN commands c WHERE c.id='${payCommandId}'`,
    ).stdout,
  );
  if (restoredSale.id !== sale.id || restoredSale.commandResultId !== sale.id)
    throw Error("Venda/identidade do comando não foi recuperada.");
  const restoredSession = Number(
    sql(
      recovery.container,
      "SELECT count(*) FROM sessions WHERE token_hash='" +
        digest(login.token) +
        "'",
    ).stdout,
  );
  const restoredCash = Number(
    sql(
      recovery.container,
      "SELECT opening_cents+COALESCE((SELECT sum(amount_cents) FROM cash_movements WHERE shift_id='" +
        shift.id +
        "'),0) FROM shifts WHERE id='" +
        shift.id +
        "'",
    ).stdout,
  );
  if (restoredSession !== 1 || restoredCash !== 7000)
    throw Error("Sessão ou gaveta não foi recuperada no alvo.");
  if (
    sql(recovery.container, "CREATE TABLE forbidden_write(id integer)", true)
      .status === 0
  )
    throw Error("Servidor recebeu escrita antes da liberação.");
  const prepareScript = await readFile("infra/recovery-prepare.sh", "utf8");
  const existing = docker(
    [
      "run",
      "--rm",
      "--network",
      "none",
      "--mount",
      `type=volume,source=${archive},target=/archive,readonly`,
      "--mount",
      `type=volume,source=${recovery.volume},target=/var/lib/postgresql/data`,
      "-i",
      "postgres:17",
      "sh",
      "-s",
      "--",
      backupId,
      "name",
      targetName,
    ],
    prepareScript,
    true,
  );
  if (existing.status === 0)
    throw Error("Destino preenchido não foi recusado.");
  // Uma cópia de ensaio recebe corrupção; o arquivo original permanece somente leitura.
  docker([
    "run",
    "--rm",
    "--network",
    "none",
    "--mount",
    `type=volume,source=${archive},target=/archive,readonly`,
    "--mount",
    `type=volume,source=${corrupt},target=/bad`,
    "postgres:17",
    "sh",
    "-eu",
    "-c",
    'mkdir -p /bad/base; cp -a "/archive/base/$1" /bad/base/; printf alterado >> "/bad/base/$1/backup_manifest"',
    "--",
    backupId,
  ]);
  let corruptionRejected = false;
  try {
    const unexpected = await prepareRecovery({ volume: corrupt }, backupId, {
      name: targetName,
    });
    containers.push(unexpected.container);
    volumes.push(unexpected.volume);
  } catch (error) {
    if (error instanceof RecoveryPreparationError) {
      volumes.push(error.volume);
      corruptionRejected = /checksum|did not match|FAILED/i.test(error.message);
    }
  }
  if (!corruptionRejected)
    throw Error("Corrupção do backup não foi detectada pelos hashes.");
  const timed = await prepareRecovery({ volume: archive }, backupId, {
    time: targetTime,
  });
  containers.push(timed.container);
  volumes.push(timed.volume);
  await waitUntil(() => {
    try {
      return inspectRecovery(timed.container).pauseState === "paused";
    } catch {
      return false;
    }
  }, "pausar no instante escolhido");
  for (const table of sourceTables)
    if (
      digest(sql(timed.container, snapshotSQL(table)).stdout) !==
      expected[table]
    )
      throw Error("Recuperação por instante divergente: " + table);
  const unreachable = await prepareRecovery({ volume: archive }, backupId, {
    name: "ponto_inexistente_" + id,
  });
  containers.push(unreachable.container);
  volumes.push(unreachable.volume);
  await waitUntil(
    () =>
      docker([
        "inspect",
        unreachable.container,
        "--format",
        "{{.State.Status}}",
      ]).stdout === "exited",
    "recusar alvo não alcançado",
  );
  const missingLogs = docker(["logs", unreachable.container], undefined, true);
  if (
    !/recovery ended before configured recovery target was reached/.test(
      missingLogs.stdout + missingLogs.stderr,
    )
  )
    throw Error("Servidor não identificou o ponto não alcançado.");
  let refusedPromotion = false;
  try {
    promoteRecovery(unreachable.container);
  } catch {
    refusedPromotion = true;
  }
  if (!refusedPromotion)
    throw Error("Ponto não alcançado foi liberado indevidamente.");
  promoteRecovery(recovery.container);
  await waitUntil(() => {
    try {
      return !inspectRecovery(recovery.container).inRecovery;
    } catch {
      return false;
    }
  }, "liberar após conferência explícita");
  const sourceStock = sql(source, "SELECT quantity FROM products").stdout,
    restoredStock = sql(
      recovery.container,
      "SELECT quantity FROM products",
    ).stdout;
  if (sourceStock !== "7.000" || restoredStock !== "8.000")
    throw Error("Estado posterior ao alvo foi reproduzido.");
  const result = {
    at: new Date().toISOString(),
    passed: true,
    elapsedMs: Date.now() - started,
    baseHadSales,
    restoredSales: 1,
    restoredSession,
    restoredCashCents: restoredCash,
    tablesCompared: sourceTables,
    tableDigests: observed,
    restoredSaleId: sale.id,
    sourceStock,
    restoredStock,
    recoveredPostBackupSale: true,
    excludedPostTargetChanges: true,
    pausedReadOnlyUntilReviewed: true,
    explicitPromotion: true,
    failedBackupNotPublished: true,
    archiveRetrySafe: true,
    conflictingWalRejected: true,
    existingDestinationRejected: true,
    corruptBackupRejected: true,
    timestampTargetVerified: true,
    targetTime,
    unreachableTargetRejected: true,
    sourceStillRunning:
      docker(["inspect", source, "--format", "{{.State.Running}}"]).stdout ===
      "true",
    scope:
      "Dois servidores PostgreSQL em containers e volumes distintos no mesmo computador. Não prova recuperação em outro equipamento nem RPO/RTO da loja.",
  };
  await writeFile(
    ".validation/pitr-result.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  process.stdout.write(
    "PITR aprovado: venda recuperada via WAL, 21 tabelas idênticas no alvo e alterações posteriores excluídas.\n",
  );
} catch (error) {
  await writeFile(
    ".validation/pitr-result.json",
    JSON.stringify(
      {
        passed: false,
        at: new Date().toISOString(),
        error: error instanceof Error ? error.message : String(error),
      },
      null,
      2,
    ),
  );
  for (const container of containers) {
    const logs = docker(["logs", container], undefined, true);
    await writeFile(
      ".validation/" + container + ".log",
      logs.stdout + "\n" + logs.stderr,
    );
  }
  throw error;
} finally {
  await admin?.end();
  await db?.close();
  for (const container of containers.reverse())
    docker(["rm", "-f", container], undefined, true);
  for (const volume of volumes.reverse()) {
    if (
      !/^fecho-(pitr-(archive|data|corrupt)-[a-f0-9]{32}|recovery-[a-f0-9]{32}-data)$/.test(
        volume,
      )
    )
      throw Error("Destino de limpeza inseguro.");
    const label = docker(
      ["volume", "inspect", volume, "--format", "{{json .Labels}}"],
      undefined,
      true,
    );
    if (label.status === 0) {
      const labels = JSON.parse(label.stdout);
      if (
        labels["com.fecho.test"] !== id &&
        labels["com.fecho.purpose"] !== "recovery"
      )
        throw Error("Volume sem identificação do ensaio.");
      docker(["volume", "rm", volume]);
    }
  }
}
