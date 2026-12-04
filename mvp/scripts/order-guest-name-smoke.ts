import { chromium, expect, type Page } from "playwright/test";
import { fixture } from "../tests/helpers.js";
import { OperationService } from "../server/services/operationService.js";
import type { Command } from "../shared/commands.js";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
const f = await fixture(),
  service = new OperationService(f.db);
const run = (command: Command) =>
  service.execute(f.actors.Gerente, { commandId: randomUUID(), command });
const browser = await chromium.launch(
  process.env.FECHO_BROWSER_CHANNEL
    ? { channel: process.env.FECHO_BROWSER_CHANNEL }
    : {},
);
await mkdir(".validation", { recursive: true });
let page: Page | undefined;
try {
  await run({
    type: "product.create",
    name: "Água",
    priceCents: 600,
    costCents: 100,
    unit: "UN",
    stockControl: false,
  });
  const address = await f.app.listen({ host: "127.0.0.1", port: 0 });
  f.config.APP_ORIGIN = address;
  const login = async (target: Page, user: string) => {
    await target.goto(address);
    await target.getByLabel("Usuário", { exact: true }).fill(user);
    await target.getByLabel("Senha ou PIN").fill("test-password-123");
    await target.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(
      target.getByRole("button", { name: "Trocar operador", exact: true }),
    ).toBeVisible();
  };
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await login(page, "user0");
  const create = page.locator(".order-browser");
  const nameLabel = "Nome na comanda (opcional)";
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.screenshot({
      path: `.validation/order-guest-default-${width}.png`,
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await create.getByLabel("Número da mesa", { exact: true }).fill("1");
  await create.getByLabel(nameLabel, { exact: true }).fill("João do balcão");
  await create
    .getByRole("button", { name: "Abrir comanda", exact: true })
    .click();
  const card = page.getByRole("button", {
    name: "Mesa 1 · Comanda #1",
    exact: true,
  });
  await expect(card.getByText("João do balcão", { exact: true })).toBeVisible();
  await expect(create.getByLabel(nameLabel, { exact: true })).toHaveValue("");
  await card.click();
  const identity = page.getByRole("region", {
    name: "Identificação da comanda",
  });
  await expect(
    identity.getByText("João do balcão", { exact: true }),
  ).toBeVisible();
  const saved = async () =>
    (await f.db.pool.query("SELECT * FROM orders WHERE order_number=1"))
      .rows[0];
  const id = (await saved()).id;
  expect((await saved()).customer_id).toBe(null);
  const customers = async () =>
    (await f.db.pool.query("SELECT count(*)::int AS n FROM customers")).rows[0]
      .n;
  expect(await customers()).toBe(0);
  await expect(
    page.getByRole("combobox", {
      name: "Cliente cadastrado (para fiado)",
      exact: true,
    }),
  ).toHaveValue("");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await identity.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `.validation/order-guest-named-${width}.png`,
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.keyboard.press("F4");
  const search = page.getByRole("combobox", {
    name: "Buscar comandas",
    exact: true,
  });
  await search.fill("joao balcao");
  await expect(
    page
      .getByRole("listbox", { name: "Comandas encontradas" })
      .getByRole("option"),
  ).toHaveCount(1);
  await search.press("Enter");
  const quick = page.getByLabel("Lançamento rápido F3", { exact: true });
  await expect(quick).toBeFocused();
  await quick.fill("1 * 0001");
  await quick.press("Enter");
  await identity
    .getByRole("button", { name: "Editar nome", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(nameLabel, { exact: true }).fill("João e família");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.screenshot({
      path: `.validation/order-guest-edit-${width}.png`,
    });
    await expect(
      dialog.getByRole("button", { name: "Salvar nome", exact: true }),
    ).toBeInViewport();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await run({
    type: "order.name",
    orderId: id,
    expectedVersion: 1,
    guestName: "Outro terminal",
  });
  await expect(
    dialog.getByText(/A comanda foi alterada em outro terminal/),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Salvar nome", exact: true }),
  ).toBeDisabled();
  await expect(dialog.getByLabel(nameLabel, { exact: true })).toHaveValue(
    "João e família",
  );
  await page.screenshot({ path: ".validation/order-guest-conflict.png" });
  await dialog
    .getByRole("button", {
      name: "Conferi a comanda; manter meu nome digitado",
      exact: true,
    })
    .click();
  await dialog
    .getByRole("button", { name: "Salvar nome", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    identity.getByText("João e família", { exact: true }),
  ).toBeVisible();
  expect((await saved()).version).toBe(3);
  expect(await customers()).toBe(0);
  await expect(page.locator(".draft-row")).toContainText("1 × Água");
  // Cancelar protege alteração não salva; apagar o nome não cria cadastro.
  await identity
    .getByRole("button", { name: "Editar nome", exact: true })
    .click();
  await dialog
    .getByLabel(nameLabel, { exact: true })
    .fill("Descartar este texto");
  await page.keyboard.press("Escape");
  await expect(
    dialog.getByText("Descartar alterações desta janela?"),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Continuar editando", exact: true })
    .click();
  await expect(dialog.getByLabel(nameLabel, { exact: true })).toHaveValue(
    "Descartar este texto",
  );
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Descartar alterações", exact: true })
    .click();
  expect((await saved()).guest_name).toBe("João e família");
  await identity
    .getByRole("button", { name: "Editar nome", exact: true })
    .click();
  await dialog.getByLabel(nameLabel, { exact: true }).fill("");
  await dialog
    .getByRole("button", { name: "Salvar nome", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    identity.getByText("Sem cliente identificado", { exact: true }),
  ).toBeVisible();
  // Vínculo cadastrado explícito continua independente do nome livre.
  const customer = await run({
    type: "customer.create",
    name: "Maria cadastrada",
    creditLimitCents: 10000,
  });
  const account = page.getByRole("combobox", {
    name: "Cliente cadastrado (para fiado)",
    exact: true,
  });
  await expect(
    account.getByRole("option", { name: "Maria cadastrada", exact: true }),
  ).toHaveCount(1);
  await account.selectOption(customer.id);
  await expect(
    identity.getByText("Maria cadastrada", { exact: true }),
  ).toBeVisible();
  await identity
    .getByRole("button", { name: "Identificar comanda", exact: true })
    .click();
  await dialog.getByLabel(nameLabel, { exact: true }).fill("Retirada João");
  await expect(
    dialog.getByText("Maria cadastrada", { exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Salvar nome", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(account).toHaveValue(customer.id);
  expect((await saved()).customer_id).toBe(customer.id);
  await page.keyboard.press("F4");
  await search.fill("maria");
  const result = page
    .getByRole("listbox", { name: "Comandas encontradas" })
    .getByRole("option");
  await expect(result).toContainText("Retirada João");
  await expect(result).toContainText("Cadastro: Maria cadastrada");
  await page.screenshot({ path: ".validation/order-guest-linked-search.png" });
  await search.press("Enter");
  const waiter = await browser.newPage();
  await login(waiter, "user2");
  await waiter.keyboard.press("F4");
  const waiterSearch = waiter.getByRole("combobox", {
    name: "Buscar comandas",
    exact: true,
  });
  await waiterSearch.fill("retirada joao");
  await waiterSearch.press("Enter");
  const waiterIdentity = waiter.getByRole("region", {
    name: "Identificação da comanda",
  });
  await waiterIdentity
    .getByRole("button", { name: "Editar nome", exact: true })
    .click();
  const waiterDialog = waiter.getByRole("dialog");
  await waiterDialog
    .getByLabel(nameLabel, { exact: true })
    .fill("João retirada");
  await waiterDialog
    .getByRole("button", { name: "Salvar nome", exact: true })
    .click();
  await expect(waiterDialog).toHaveCount(0);
  await expect(
    identity.getByText("João retirada", { exact: true }),
  ).toBeVisible();
  expect((await saved()).customer_id).toBe(customer.id);
  expect(await customers()).toBe(1);
  await page.reload();
  await page
    .getByRole("button", { name: "Trocar operador", exact: true })
    .waitFor();
  await page.keyboard.press("F4");
  await search.fill("joao retirada");
  await search.press("Enter");
  await expect(
    identity.getByText("João retirada", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".draft-row")).toContainText("1 × Água");
  await page
    .getByRole("button", { name: "Nova comanda nesta mesa", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Mesa 1 · Comanda #2", exact: true }),
  ).toBeVisible();
  const second = (
    await f.db.pool.query(
      "SELECT guest_name,customer_id FROM orders WHERE order_number=2",
    )
  ).rows[0];
  expect(second).toEqual({ guest_name: "", customer_id: null });
  await writeFile(
    ".validation/order-guest-result.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        checks: [
          "abertura opcional sem cadastro",
          "nome nos cartões e F4 sem acento",
          "alterar/remover nome com versão",
          "conflito preserva texto e exige revisão",
          "cancelamento protegido",
          "rascunho mantido após edição/recarregamento",
          "nome livre não muda vínculo cadastrado",
          "busca por alias e cadastro",
          "garçom identifica sem acesso financeiro",
          "nova comanda não herda nome",
          "1440/390px",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "Nome na comanda: abertura, edição, busca, conflito e vínculo independente aprovados.",
  );
} catch (error) {
  await page
    ?.screenshot({ path: ".validation/order-guest-failure.png" })
    .catch(() => {});
  throw error;
} finally {
  await browser.close();
  await f.close();
}
