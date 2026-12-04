import { randomBytes, randomUUID, createHash } from "node:crypto";
import {
  mkdir,
  readFile,
  writeFile,
  rename,
  readdir,
  unlink,
} from "node:fs/promises";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Pool, type PoolClient } from "pg";
import argon2 from "argon2";
import { Database } from "../server/repositories/Database.js";
import { AuthService } from "../server/services/authService.js";
import { OperationService } from "../server/services/operationService.js";
import type { Role, Actor } from "../shared/domain.js";

export type TrainingManifest = {
  version: 1;
  id: string;
  databaseName: string;
  databaseUrl: string;
  createdAt: string;
  sourceFingerprint: string;
  credentials: {
    id: string;
    username: string;
    password: string;
    role: Role;
    label: string;
  }[];
  scenario: { waterId: string; sandwichId: string; customerId: string };
  seedCommands: { catalog: string; customer: string };
};
const json = async (path: string) => JSON.parse(await readFile(path, "utf8"));
async function optionalJSON(path: string) {
  try {
    return await json(path);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}
async function save(path: string, value: unknown) {
  const temp = path + "." + randomUUID() + ".partial";
  await writeFile(temp, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
  await rename(temp, path);
}
function localURL(raw: string) {
  const u = new URL(raw);
  if (
    !["postgres:", "postgresql:"].includes(u.protocol) ||
    u.hostname !== "127.0.0.1" ||
    !u.port ||
    u.search ||
    u.hash
  )
    throw Error("Treinamento exige PostgreSQL local explícito.");
  return u;
}
export function validateManifest(value: TrainingManifest) {
  if (
    value.version !== 1 ||
    !/^[a-f0-9]{32}$/.test(value.id) ||
    value.databaseName !== "fecho_training_" + value.id
  )
    throw Error("Identidade de treinamento inválida.");
  const u = localURL(value.databaseUrl);
  if (u.pathname !== "/" + value.databaseName)
    throw Error("Banco não corresponde à identidade de treinamento.");
  if (
    !Array.isArray(value.credentials) ||
    value.credentials.length !== 3 ||
    !value.seedCommands
  )
    throw Error("Manifesto de treinamento incompleto.");
  return value;
}
export async function readManifest(directory: string) {
  return validateManifest(await json(join(resolve(directory), "current.json")));
}
async function identity(
  client: PoolClient,
  m: TrainingManifest,
  ready = false,
) {
  const table = (
    await client.query(
      "SELECT to_regclass('public.fecho_training_identity') AS name",
    )
  ).rows[0].name;
  if (!table)
    throw Error(
      "Banco sem identidade de treinamento; nenhuma alteração foi aplicada.",
    );
  const rows = (
    await client.query("SELECT id,version,ready FROM fecho_training_identity")
  ).rows;
  if (
    rows.length !== 1 ||
    rows[0].id !== m.id ||
    rows[0].version !== 1 ||
    (ready && !rows[0].ready)
  )
    throw Error(
      "Identidade de treinamento incompatível ou preparação incompleta.",
    );
  return rows[0];
}
async function sourceFingerprint() {
  const hash = createHash("sha256");
  let base = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  if (base.endsWith("build")) base = resolve(base, "..");
  for (const part of ["server", "shared", "web"]) {
    async function visit(path: string) {
      for (const e of (await readdir(path, { withFileTypes: true })).sort(
        (a, b) => a.name.localeCompare(b.name),
      )) {
        const p = join(path, e.name);
        if (e.isDirectory()) await visit(p);
        else {
          hash.update(p.slice(base.length));
          hash.update(await readFile(p));
        }
      }
    }
    await visit(join(base, part));
  }
  return hash.digest("hex");
}

export async function prepareTraining(
  directory: string,
  options: { adminUrl?: string; fresh?: boolean } = {},
): Promise<TrainingManifest> {
  directory = resolve(directory);
  await mkdir(directory, { recursive: true });
  const adminUrl =
    options.adminUrl ??
    `postgres://fecho:fecho-development-only@127.0.0.1:${process.env.FECHO_DEV_DB_PORT ?? "15432"}/fecho`;
  const adminAddress = localURL(adminUrl),
    admin = new Pool({
      connectionString: adminUrl,
      connectionTimeoutMillis: 5000,
    });
  const lock = await admin.connect();
  let db: Database | undefined;
  try {
    await lock.query("SELECT pg_advisory_lock(hashtext($1))", [
      "fecho-training:" + directory.toLowerCase(),
    ]);
    const currentPath = join(directory, "current.json"),
      pendingPath = join(directory, "pending.json");
    let current = await optionalJSON(currentPath),
      pending = await optionalJSON(pendingPath);
    if (current) validateManifest(current);
    if (pending) validateManifest(pending);
    if (options.fresh) {
      await mkdir(join(directory, "history"), { recursive: true });
      for (const old of [current, pending])
        if (old) await save(join(directory, "history", old.id + ".json"), old);
      if (pending) await unlink(pendingPath);
      pending = null;
      current = null;
    }
    let m: TrainingManifest = pending ?? current;
    if (!m) {
      const id = randomBytes(16).toString("hex"),
        u = new URL(adminAddress);
      u.pathname = "/fecho_training_" + id;
      m = {
        version: 1,
        id,
        databaseName: "fecho_training_" + id,
        databaseUrl: u.toString(),
        createdAt: new Date().toISOString(),
        sourceFingerprint: await sourceFingerprint(),
        credentials: [
          { username: "salao", role: "Garçom", label: "Salão" },
          { username: "cozinha", role: "Cozinha", label: "Cozinha" },
          { username: "caixa", role: "Gerente", label: "Caixa" },
        ].map((c) => ({
          ...c,
          role: c.role as Role,
          id: "",
          password: randomBytes(18).toString("base64url"),
        })),
        scenario: { waterId: "", sandwichId: "", customerId: "" },
        seedCommands: { catalog: randomUUID(), customer: randomUUID() },
      };
      await save(pendingPath, m);
    }
    validateManifest(m);
    const target = localURL(m.databaseUrl);
    if (
      target.host !== adminAddress.host ||
      target.username !== adminAddress.username
    )
      throw Error(
        "Identidade do servidor PostgreSQL difere do treinamento salvo.",
      );
    const exists = (
      await lock.query("SELECT 1 FROM pg_database WHERE datname=$1", [
        m.databaseName,
      ])
    ).rowCount;
    if (!exists && current && !pending && !options.fresh)
      throw Error(
        "Banco do treinamento ausente; use Novo treinamento sem substituir seu histórico.",
      );
    if (!exists) await lock.query(`CREATE DATABASE ${m.databaseName}`);
    db = new Database(m.databaseUrl);
    const check = await db.pool.connect();
    let marker;
    try {
      if (!exists) {
        await check.query("BEGIN");
        if (
          (
            await check.query(
              "SELECT 1 FROM information_schema.tables WHERE table_schema='public'",
            )
          ).rowCount
        )
          throw Error("Banco novo não está vazio.");
        await check.query(
          "CREATE TABLE fecho_training_identity(id text PRIMARY KEY,version integer NOT NULL,ready boolean NOT NULL DEFAULT false)",
        );
        await check.query(
          "INSERT INTO fecho_training_identity(id,version) VALUES($1,1)",
          [m.id],
        );
        await check.query("COMMIT");
      }
      marker = await identity(check, m);
    } finally {
      check.release();
    }
    if (marker.ready) {
      await db.migrate();
      await save(currentPath, m);
      if (await optionalJSON(pendingPath)) await unlink(pendingPath);
      return m;
    }
    await db.migrate();
    const auth = new AuthService(db);
    for (const credential of m.credentials) {
      const existing = (
        await db.pool.query(
          "SELECT id,role,password_hash FROM users WHERE username=$1",
          [credential.username],
        )
      ).rows[0];
      if (existing) {
        if (
          existing.role !== credential.role ||
          !(await argon2.verify(existing.password_hash, credential.password))
        )
          throw Error("Credencial existente incompatível com o treinamento.");
        credential.id = existing.id;
      } else
        credential.id = (
          await auth.createUser({
            username: credential.username,
            name: credential.label,
            role: credential.role,
            password: credential.password,
            pin: String(100000 + (randomBytes(4).readUInt32BE() % 900000)),
          })
        ).id;
    }
    const manager = m.credentials.find((c) => c.role === "Gerente")!,
      actor: Actor = {
        id: manager.id,
        name: manager.label,
        role: manager.role,
      };
    const service = new OperationService(db);
    await service.execute(actor, {
      commandId: m.seedCommands.catalog,
      command: {
        type: "catalog.import",
        reason: "Preparação do treinamento v1",
        items: [
          {
            externalId: "training:water",
            name: "TREINO · Água",
            priceCents: 600,
            costCents: 200,
            quantityMilli: 24000,
            unit: "UN",
            stockControl: true,
            kind: "revenda",
            route: "nenhum",
          },
          {
            externalId: "training:sandwich",
            name: "TREINO · Sanduíche",
            priceCents: 2000,
            costCents: 800,
            quantityMilli: 10000,
            unit: "UN",
            stockControl: true,
            kind: "revenda",
            route: "cozinha",
          },
        ],
      },
    });
    const customer = await service.execute(actor, {
      commandId: m.seedCommands.customer,
      command: {
        type: "customer.create",
        name: "Cliente do treinamento",
        creditLimitCents: 10000,
      },
    });
    const products = (
      await db.pool.query(
        "SELECT id,external_id,product_number FROM products ORDER BY product_number",
      )
    ).rows;
    if (
      products.length !== 2 ||
      products[0].external_id !== "training:water" ||
      Number(products[0].product_number) !== 1 ||
      products[1].external_id !== "training:sandwich" ||
      Number(products[1].product_number) !== 2
    )
      throw Error("Produtos do treinamento divergem do cenário.");
    m.scenario = {
      waterId: products[0].id,
      sandwichId: products[1].id,
      customerId: customer.id,
    };
    await save(pendingPath, m);
    await db.pool.query(
      "UPDATE fecho_training_identity SET ready=true WHERE id=$1",
      [m.id],
    );
    await save(currentPath, m);
    await unlink(pendingPath);
    return m;
  } finally {
    await db?.close();
    await lock.query("SELECT pg_advisory_unlock_all()").catch(() => {});
    lock.release();
    await admin.end();
  }
}

export async function reportTraining(directory: string) {
  const m = await readManifest(directory),
    db = new Database(m.databaseUrl),
    c = await db.pool.connect();
  try {
    await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await identity(c, m, true);
    const sales = (await c.query("SELECT * FROM sales")).rows,
      receipts = (await c.query("SELECT * FROM credit_receipts")).rows,
      shifts = (await c.query("SELECT * FROM shifts")).rows,
      products = (
        await c.query("SELECT * FROM products ORDER BY product_number")
      ).rows,
      customers = (await c.query("SELECT * FROM customers")).rows,
      orders = (await c.query("SELECT * FROM orders")).rows,
      tickets = (await c.query("SELECT * FROM tickets")).rows;
    const sum = (rows: any[], key: string) =>
      rows.reduce((s, r) => s + Number(r[key]), 0);
    const pix =
      sales.reduce(
        (s, r) =>
          s +
          r.payments
            .filter((p: any) => p.method === "pix")
            .reduce((v: number, p: any) => v + p.amountCents, 0),
        0,
      ) +
      sum(
        receipts.filter((r) => r.method === "pix"),
        "amount_cents",
      );
    const actual = {
      salesCents: sum(sales, "total_cents"),
      cashReceiptsCents:
        sum(sales, "cash_cents") +
        sum(
          receipts.filter((r) => r.method === "dinheiro"),
          "amount_cents",
        ),
      pixCents: pix,
      receivedCents:
        sum(sales, "cash_cents") +
        sales.reduce(
          (s, r) =>
            s +
            r.payments
              .filter((p: any) => ["pix", "cartao"].includes(p.method))
              .reduce((v: number, p: any) => v + p.amountCents, 0),
          0,
        ) +
        sum(receipts, "amount_cents"),
      debtCents: sum(customers, "debt_cents"),
      waterQuantity: Number(
        products.find((p) => p.id === m.scenario.waterId)?.quantity ?? -1,
      ),
      sandwichQuantity: Number(
        products.find((p) => p.id === m.scenario.sandwichId)?.quantity ?? -1,
      ),
      openingCents: sum(shifts, "opening_cents"),
      expectedCents: shifts.length === 1 ? shifts[0].expected_cents : null,
      countedCents: shifts.length === 1 ? shifts[0].counted_cents : null,
      retainedCents: shifts.length === 1 ? shifts[0].retained_cents : null,
      remittedCents: shifts.length === 1 ? shifts[0].remitted_cents : null,
      differenceCents: shifts.length === 1 ? shifts[0].difference_cents : null,
    };
    const expected = {
      salesCents: 10400,
      cashReceiptsCents: 6200,
      pixCents: 2600,
      receivedCents: 8800,
      debtCents: 1600,
      waterQuantity: 20,
      sandwichQuantity: 6,
      openingCents: 10000,
      expectedCents: 16200,
      countedCents: 16200,
      retainedCents: 10000,
      remittedCents: 6200,
      differenceCents: 0,
    };
    const checks = Object.entries(expected).map(([name, value]) => ({
      name,
      expected: value,
      actual: actual[name as keyof typeof actual],
      passed: actual[name as keyof typeof actual] === value,
    }));
    const extra = (name: string, passed: boolean) =>
      checks.push({ name, expected: 1, actual: passed ? 1 : 0, passed });
    extra(
      "três vendas sem estorno",
      sales.length === 3 && sales.every((s) => !s.reversed_at),
    );
    extra(
      "três comandas pagas nas mesas 1,2,3",
      orders.length === 3 &&
        orders.every((o) => o.status === "paga") &&
        orders
          .map((o) => o.table_number)
          .sort()
          .join(",") === "1,2,3",
    );
    extra(
      "três tickets de cozinha entregues",
      tickets.length === 3 &&
        tickets.every(
          (t) => t.status === "entregue" && t.station === "cozinha",
        ),
    );
    extra("um turno fechado", shifts.length === 1 && !!shifts[0].closed_at);
    extra(
      "cadastros do cenário",
      products.length === 2 &&
        customers.length === 1 &&
        customers[0].id === m.scenario.customerId,
    );
    extra(
      "recebimento parcial único",
      receipts.length === 1 &&
        receipts[0].amount_cents === 1000 &&
        receipts[0].method === "dinheiro",
    );
    extra(
      "vendas, meios de pagamento e troco por mesa",
      sales
        .map((s) =>
          [
            s.snapshot.tableNumber,
            s.total_cents,
            s.change_cents,
            s.payments
              .map(
                (payment: { method: string; amountCents: number }) =>
                  `${payment.method}=${payment.amountCents}`,
              )
              .sort()
              .join("+"),
          ].join(":"),
        )
        .sort()
        .join(",") ===
        "1:3200:1800:dinheiro=5000,2:4600:0:dinheiro=2000+pix=2600,3:2600:0:fiado=2600",
    );
    const cash = (await c.query("SELECT * FROM cash_movements")).rows;
    extra(
      "movimentos de gaveta sem extras",
      cash
        .map((row) => `${row.kind}=${row.amount_cents}`)
        .sort()
        .join(",") === "recebimento_fiado=1000,venda=2000,venda=3200",
    );
    await c.query("COMMIT");
    const labels: Record<keyof typeof expected, string> = {
      salesCents: "Vendas",
      cashReceiptsCents: "Recebimentos em dinheiro",
      pixCents: "Recebimentos em PIX",
      receivedCents: "Total recebido",
      debtCents: "Fiado em aberto",
      waterQuantity: "Água em estoque",
      sandwichQuantity: "Sanduíche em estoque",
      openingCents: "Fundo inicial",
      expectedCents: "Gaveta esperada",
      countedCents: "Gaveta contada",
      retainedCents: "Fundo retido",
      remittedCents: "Recolhimento",
      differenceCents: "Diferença de caixa",
    };
    const currency = new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
    const detailedChecks = checks.map((check) => {
      const label = labels[check.name as keyof typeof labels];
      const display = (value: number | null) =>
        value == null
          ? "pendente"
          : !label
            ? value === 1
              ? "sim"
              : "não"
            : check.name.endsWith("Cents")
              ? currency.format(value / 100)
              : String(value);
      return {
        ...check,
        label: label ?? check.name,
        displayExpected: display(check.expected),
        displayActual: display(check.actual),
      };
    });
    const report = {
      at: new Date().toISOString(),
      trainingId: m.id,
      sourceFingerprint: m.sourceFingerprint,
      currentSourceFingerprint: await sourceFingerprint(),
      passed: checks.every((x) => x.passed),
      actual,
      expected,
      checks: detailedChecks,
    };
    const reportDirectory = join(resolve(directory), "reports", m.id);
    await mkdir(reportDirectory, { recursive: true });
    const stem = new Date().toISOString().replace(/[:.]/g, "-");
    const jsonPath = join(reportDirectory, stem + ".json"),
      textPath = join(reportDirectory, stem + ".md");
    await save(jsonPath, report);
    await writeFile(
      textPath,
      "# Conferência do treinamento\n\n" +
        (report.passed ? "APROVADO" : "DIFERENÇAS / TURNO INCOMPLETO") +
        "\n\n| Conferência | Esperado | Encontrado | Resultado |\n|---|---:|---:|---|\n" +
        detailedChecks
          .map(
            (x) =>
              `| ${x.label} | ${x.displayExpected} | ${x.displayActual} | ${x.passed ? "OK" : "Revisar"} |`,
          )
          .join("\n") +
        "\n",
    );
    return { ...report, jsonPath, textPath };
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
    await db.close();
  }
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const action = process.argv[2],
      index = process.argv.indexOf("--directory"),
      directory = index >= 0 ? process.argv[index + 1] : undefined;
    if (!directory || !["prepare", "new", "report"].includes(action))
      throw Error("Use prepare|new|report --directory CAMINHO.");
    const result =
      action === "report"
        ? await reportTraining(directory)
        : await prepareTraining(directory, { fresh: action === "new" });
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(
      (error instanceof Error ? error.message : "Falha no treinamento") + "\n",
    );
    process.exitCode = 1;
  }
}
