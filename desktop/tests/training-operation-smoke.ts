import { _electron as electron, expect } from "playwright/test";
import { createRequire } from "node:module";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { prepareTraining } from "../../mvp/scripts/training.js";
import { Database } from "../../mvp/server/repositories/Database.js";
import { createApp } from "../../mvp/server/app.js";
import { readConfig } from "../../mvp/server/config.js";

const adminUrl =
  process.env.FECHO_TEST_DATABASE_URL ??
  "postgres://fecho:fecho-development-only@127.0.0.1:15432/fecho";
const origin = "http://127.0.0.1:4311";
const output = resolve(".validation");
await mkdir(output, { recursive: true });
const directory = await mkdtemp(join(output, "training-operation-"));
const manifest = await prepareTraining(directory, { adminUrl });
const db = new Database(manifest.databaseUrl);
const config = readConfig({
  DATABASE_URL: manifest.databaseUrl,
  NODE_ENV: "test",
  PORT: "4311",
  APP_ORIGIN: origin,
  FECHO_ENVIRONMENT: "training",
  FECHO_TRAINING_ID: manifest.id,
});
const apps: Awaited<ReturnType<typeof electron.launch>>[] = [];
let app: Awaited<ReturnType<typeof createApp>> | undefined;
try {
  app = await createApp(config, db, false);
  await app.listen({ host: config.HOST, port: config.PORT });
  const windows = [];
  const roles = ["salao", "cozinha", "caixa"];
  for (const [index, credential] of manifest.credentials.entries()) {
    const role = roles[index];
    const client = await electron.launch({
      executablePath: createRequire(import.meta.url)("electron"),
      args: [resolve("build/main.js")],
      env: {
        ...process.env,
        FECHO_DESKTOP_TEST: "0",
        FECHO_TRAINING_ID: manifest.id,
        FECHO_TRAINING_ROLE: role,
        FECHO_TRAINING_ORIGIN: origin,
        FECHO_TRAINING_PROFILE: resolve(
          "../mvp/.training/runs",
          manifest.id,
          "profiles",
          role,
        ),
      },
    });
    apps.push(client);
    const page = await client.firstWindow();
    windows.push(page);
    await expect(page.locator(".training-notice")).toHaveText(
      "TREINAMENTO — dados fictícios",
    );
    await page.getByLabel("Usuário", { exact: true }).fill(credential.username);
    await page.getByLabel("Senha ou PIN").fill(credential.password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page.locator(".application-header .identity")).toContainText(
      credential.role,
    );
    await expect(
      page.locator(".application-header .training-notice"),
    ).toBeVisible();
  }
  const [hall, kitchen, cashier] = windows;
  await expect(
    hall.getByRole("tab", { name: "Caixa", exact: true }),
  ).toHaveCount(0);
  await expect(
    cashier.getByRole("tab", { name: "Caixa", exact: true }),
  ).toBeVisible();
  await hall.getByLabel("Número da mesa").fill("1");
  await hall
    .getByRole("button", { name: "Abrir comanda", exact: true })
    .click();
  await hall.getByRole("button", { name: /Mesa 1 · Comanda/ }).click();
  const quick = hall.getByLabel("Lançamento rápido F3", { exact: true });
  await quick.fill("1 * 0002");
  await quick.press("Enter");
  await hall
    .getByRole("button", { name: "Enviar pedido à cozinha", exact: true })
    .click();
  await expect(kitchen.getByText(/1 × TREINO · Sanduíche/)).toBeVisible();
  await cashier.getByRole("tab", { name: "Cozinha", exact: true }).click();
  await expect(cashier.getByText(/1 × TREINO · Sanduíche/)).toBeVisible();
  await writeFile(
    join(output, "training-operation-result.json"),
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        authenticatedRoles: 3,
        trainingBanner: true,
        quickEntry: true,
        kitchenUpdatedAcrossSessions: true,
      },
      null,
      2,
    ),
  );
  console.log(
    "Treinamento Electron: três papéis autenticados, lançamento por código e cozinha sincronizada.",
  );
} finally {
  for (const client of apps) await client.close().catch(() => {});
  await app?.close();
  await db.close();
  const admin = new Database(adminUrl);
  try {
    if (!/^fecho_training_[a-f0-9]{32}$/.test(manifest.databaseName))
      throw Error("Banco de teste inválido.");
    await admin.pool.query(
      `DROP DATABASE ${manifest.databaseName} WITH (FORCE)`,
    );
  } finally {
    await admin.close();
  }
}
