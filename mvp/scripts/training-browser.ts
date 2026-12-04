import { chromium, expect, type Browser, type Page } from "playwright/test";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { prepareTraining, reportTraining } from "./training.js";
import { Database } from "../server/repositories/Database.js";
import { readConfig } from "../server/config.js";
import { createApp } from "../server/app.js";

const adminUrl =
  process.env.FECHO_TEST_DATABASE_URL ??
  `postgres://fecho:fecho-development-only@127.0.0.1:${process.env.FECHO_DEV_DB_PORT ?? "15432"}/fecho`;
const output = resolve(".validation");
const tab = (page: Page, name: string) =>
  page.getByRole("tab", { name, exact: true }).click();
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const table = (page: Page, number: number) =>
  page.getByRole("button", { name: new RegExp(`^Mesa ${number} · Comanda`) });
const quick = (page: Page) =>
  page.getByLabel("Lançamento rápido F3", { exact: true });

async function draft(page: Page, quantity: number, code: string) {
  await quick(page).fill(`${quantity} * ${code}`);
  await quick(page).press("Enter");
  await expect(quick(page)).toHaveValue("");
}
async function openOrder(page: Page, number: number, name?: string) {
  await tab(page, "Salão");
  await page.getByLabel("Número da mesa").fill(String(number));
  if (name) await page.getByLabel("Nome na comanda (opcional)").fill(name);
  await button(page, "Abrir comanda").click();
  await table(page, number).click();
}
async function openCash(page: Page) {
  await tab(page, "Caixa");
  await button(page, "Abrir caixa").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Fundo contado em reais").fill("100");
  await dialog
    .getByRole("button", { name: "Abrir caixa", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Turno aberto", exact: true }),
  ).toBeVisible();
}
async function receive(page: Page, number: number, total: string) {
  await tab(page, "Salão");
  await table(page, number).click();
  await button(page, "Receber e encerrar comanda").click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText(new RegExp(`^Total R\\$\\s?${total}$`)),
  ).toBeVisible();
  return dialog;
}
async function checkStock(page: Page, water: number, sandwich: number) {
  await tab(page, "Cadastros");
  for (const [code, name, quantity] of [
    ["0001", "Água", water],
    ["0002", "Sanduíche", sandwich],
  ] as const) {
    const product = page
      .locator("article.list-row")
      .filter({ hasText: `TREINO · ${name}` });
    await expect(product).toContainText(code);
    await expect(product.locator(".catalog-cell-stock")).toContainText(
      new RegExp(`^${quantity}(?:\\.000)? UN`),
    );
  }
}

type Round = {
  hall: Page;
  kitchen: Page;
  cashier: Page;
  directory: string;
  db: Database;
  customerId: string;
  restart: () => Promise<void>;
};
async function withRound(
  browser: Browser,
  label: string,
  exercise: (round: Round) => Promise<void>,
) {
  const directory = await mkdtemp(
    join(output, `training-playwright-${label}-`),
  );
  const manifest = await prepareTraining(directory, { adminUrl });
  const db = new Database(manifest.databaseUrl);
  const config = readConfig({
    DATABASE_URL: manifest.databaseUrl,
    NODE_ENV: "test",
    FECHO_ENVIRONMENT: "training",
    FECHO_TRAINING_ID: manifest.id,
  });
  let app: Awaited<ReturnType<typeof createApp>> | undefined;
  const pages: Page[] = [];
  try {
    app = await createApp(config, db, false);
    const address = await app.listen({ host: config.HOST, port: 0 });
    config.APP_ORIGIN = address;
    config.PORT = Number(new URL(address).port);
    for (const credential of manifest.credentials) {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 1000 },
      });
      pages.push(page);
      page.setDefaultTimeout(8000);
      await page.goto(address);
      await expect(page.locator(".training-notice")).toBeVisible();
      await page
        .getByLabel("Usuário", { exact: true })
        .fill(credential.username);
      await page.getByLabel("Senha ou PIN").fill(credential.password);
      await button(page, "Entrar").click();
      await expect(page.locator(".application-header .identity")).toContainText(
        credential.role,
      );
    }
    const [hall, kitchen, cashier] = pages;
    await exercise({
      hall,
      kitchen,
      cashier,
      directory,
      db,
      customerId: manifest.scenario.customerId,
      restart: async () => {
        await app?.close();
        app = await createApp(config, db, false);
        await app.listen({ host: config.HOST, port: config.PORT });
      },
    });
  } catch (error) {
    await Promise.allSettled(
      pages.map((page, i) =>
        page.screenshot({ path: join(directory, `falha-${i + 1}.png`) }),
      ),
    );
    console.error(`Evidências da falha em ${directory}`);
    throw error;
  } finally {
    await Promise.allSettled(pages.map((page) => page.context().close()));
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
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch(
  process.env.FECHO_BROWSER_CHANNEL
    ? { channel: process.env.FECHO_BROWSER_CHANNEL }
    : {},
);
try {
  await withRound(
    browser,
    "turno",
    async ({ hall, kitchen, cashier, directory, customerId }) => {
      await openCash(cashier);
      await checkStock(cashier, 24, 10);
      for (const [number, water, sandwich, total] of [
        [1, 2, 1, "32,00"],
        [2, 1, 2, "46,00"],
        [3, 1, 1, "26,00"],
      ] as const) {
        await openOrder(hall, number);
        await hall.keyboard.press("F3");
        await expect(quick(hall)).toBeFocused();
        await draft(hall, water, "0001");
        await draft(hall, sandwich, "0002");
        await button(hall, "Enviar pedido à cozinha").click();
        await expect(
          kitchen.getByText(`${sandwich} × TREINO · Sanduíche`, {
            exact: true,
          }),
        ).toBeVisible();
        await expect(kitchen.getByText(/× TREINO · Água/)).toHaveCount(0);
        await button(kitchen, "Iniciar preparo").click();
        await button(kitchen, "Marcar pronto").click();
        await tab(hall, "Cozinha");
        await button(hall, "Confirmar entrega").click();
        await expect(button(hall, "Confirmar entrega")).toHaveCount(0);
        const payment = await receive(cashier, number, total);
        if (number === 1) {
          await payment
            .getByLabel("Dinheiro recebido (R$)", { exact: true })
            .fill("50");
          await expect(payment.getByText(/Troco R\$\s?18,00/)).toBeVisible();
        } else if (number === 2) {
          await payment
            .getByLabel("Dinheiro recebido (R$)", { exact: true })
            .fill("20");
          await payment
            .getByLabel("PIX externo (R$)", { exact: true })
            .fill("26");
          await payment
            .getByLabel("Referência externa do PIX")
            .fill("PIX-TREINO-02");
          await payment
            .getByLabel("Confirmei o pagamento no equipamento externo")
            .check();
        } else {
          await payment.getByLabel("Fiado (R$)", { exact: true }).fill("26");
          await payment
            .getByLabel("Cliente para fiado")
            .selectOption(customerId);
        }
        await payment
          .getByRole("button", { name: "Confirmar recebimento", exact: true })
          .click();
        await expect(payment).toHaveCount(0);
        await expect(table(cashier, number)).toHaveCount(0);
        console.log(`Mesa ${number} concluída por Salão, Cozinha e Caixa.`);
      }
      await tab(cashier, "Fiado");
      await button(cashier, "Receber fiado").click();
      const debtor = cashier.getByRole("button", {
        name: /^Receber de Cliente do treinamento/,
      });
      await debtor.click();
      const receipt = cashier.getByRole("dialog");
      await receipt.getByLabel("Valor recebido", { exact: true }).fill("10");
      await receipt
        .getByRole("button", { name: "Confirmar recebimento", exact: true })
        .click();
      await expect(receipt).toHaveCount(0);
      await expect(debtor).toContainText(/R\$\s?16,00/);
      await tab(cashier, "Gestão");
      await expect(cashier.getByText(/R\$\s?104,00/).first()).toBeVisible();
      await expect(cashier.getByText(/R\$\s?88,00/).first()).toBeVisible();
      await expect(
        cashier.getByRole("row", { name: /^Dinheiro/ }),
      ).toContainText(/R\$\s?62,00/);
      await expect(
        cashier.getByRole("row", { name: /^PIX externo/ }),
      ).toContainText(/R\$\s?26,00/);
      await cashier.screenshot({ path: join(directory, "gestao.png") });
      await checkStock(cashier, 20, 6);
      await tab(cashier, "Caixa");
      await button(cashier, "Conferir e fechar caixa").click();
      await cashier.getByLabel("Dinheiro contado em reais").fill("162");
      await cashier
        .getByLabel("Fundo que fica para o próximo turno em reais")
        .fill("100");
      await button(cashier, "Confirmar fechamento").click();
      await expect(cashier.getByText(/Diferença R\$\s?0,00/)).toBeVisible();
      await cashier.screenshot({ path: join(directory, "fechamento.png") });
      await tab(cashier, "Gestão");
      await button(cashier, "Conferir caixas fechados").click();
      const closing = cashier.getByRole("dialog", {
        name: "Conferência dos caixas fechados",
      });
      await expect(
        closing.getByText("Recolhimento", { exact: true }).locator(".."),
      ).toContainText(/R\$\s?62,00/);
      await closing.getByText("Ver composição da gaveta").click();
      await expect(
        closing.getByText("Saldo pelos movimentos").locator(".."),
      ).toContainText(/R\$\s?162,00/);
      await cashier.keyboard.press("Escape");
      await expect(closing).toHaveCount(0);
      const report = await reportTraining(directory);
      expect(
        report.checks.filter((check) => !check.passed),
        "Conferência do turno gravado",
      ).toEqual([]);
      await writeFile(
        join(output, "training-playwright-result.json"),
        JSON.stringify(report, null, 2),
      );
      console.log(`Turno aprovado. Relatório em ${report.textPath}`);
    },
  );
  await withRound(
    browser,
    "exercicios",
    async ({ hall, kitchen, cashier, directory, db, restart }) => {
      await openCash(cashier);
      await openOrder(hall, 7, "João do balcão");
      await draft(hall, 2, "0001");
      for (const query of ["#1", "mesa 7", "João do balcão"]) {
        await hall.keyboard.press("F4");
        const search = hall.getByRole("combobox", {
          name: "Buscar comandas",
          exact: true,
        });
        await expect(search).toBeFocused();
        await search.fill(query);
        await search.press("Enter");
        await expect(quick(hall)).toBeFocused();
        await expect(hall.locator(".order-identity-name")).toHaveText(
          "João do balcão",
        );
        await expect(
          hall.getByText("2 × TREINO · Água", { exact: true }),
        ).toBeVisible();
      }
      await draft(hall, 1, "0002");
      await tab(cashier, "Salão");
      await table(cashier, 7).click();
      await draft(cashier, 2, "0002");

      // Both windows submit from the same order version. Pause one real request
      // until the other has committed, so the conflict is reproducible.
      let requestHeld = false;
      let releaseRequest!: () => void;
      const gate = new Promise<void>((resolve) => {
        releaseRequest = resolve;
      });
      await cashier.route(
        "**/v1/commands",
        async (route) => {
          requestHeld = true;
          await gate;
          await route.continue();
        },
        { times: 1 },
      );
      try {
        await button(cashier, "Enviar pedido à cozinha").click();
        await expect.poll(() => requestHeld).toBe(true);
        await expect(
          hall.getByText(/Enter novamente para enviar todo o rascunho/),
        ).toBeVisible();
        await quick(hall).press("Enter");
        await expect(
          kitchen.getByText("1 × TREINO · Sanduíche", { exact: true }),
        ).toBeVisible();
      } finally {
        releaseRequest();
      }
      await expect(
        cashier.getByText(/O registro mudou em outro terminal/),
      ).toBeVisible();
      await expect(
        cashier.getByText("Rascunho · ainda não enviado"),
      ).toBeVisible();
      await expect(
        cashier.getByText("2 × TREINO · Sanduíche", { exact: true }),
      ).toBeVisible();
      await expect(
        kitchen.getByText("2 × TREINO · Sanduíche", { exact: true }),
      ).toHaveCount(0);
      await button(kitchen, "Iniciar preparo").click();
      await expect(button(kitchen, "Marcar pronto")).toBeVisible();
      await restart();
      await Promise.all([hall.reload(), kitchen.reload(), cashier.reload()]);
      await expect(button(kitchen, "Marcar pronto")).toBeVisible();
      await table(hall, 7).click();
      await expect(hall.locator(".order-identity-name")).toHaveText(
        "João do balcão",
      );
      await table(cashier, 7).click();
      await expect(
        cashier.getByText("Rascunho · ainda não enviado"),
      ).toBeVisible();

      await openOrder(hall, 8);
      await draft(hall, 1, "0001");
      await quick(hall).press("Enter");
      await expect(hall.getByText("Rascunho · ainda não enviado")).toHaveCount(
        0,
      );
      const payment = await receive(cashier, 8, "6,00");
      await payment
        .getByLabel("Dinheiro recebido (R$)", { exact: true })
        .fill("6");
      await payment
        .getByRole("button", { name: "Confirmar recebimento", exact: true })
        .dblclick();
      await expect(payment).toHaveCount(0);
      const sales = (await db.pool.query("SELECT total_cents FROM sales")).rows;
      const cash = (
        await db.pool.query("SELECT amount_cents FROM cash_movements")
      ).rows;
      expect(sales).toEqual([{ total_cents: 600 }]);
      expect(cash).toEqual([{ amount_cents: 600 }]);
      await writeFile(
        join(directory, "exercicios.json"),
        JSON.stringify(
          {
            passed: true,
            buscaF4: true,
            envioF3: true,
            conflitoPreservouRascunho: true,
            retomadaDeSessaoComandaECozinha: true,
            confirmacaoDupla: { vendas: sales.length, movimentos: cash.length },
          },
          null,
          2,
        ),
      );
      console.log(`Exercícios aprovados. Evidências em ${directory}`);
    },
  );
} finally {
  await browser.close();
}
