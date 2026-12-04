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
  const customer = await run({
    type: "customer.create",
    name: "João Silva",
    creditLimitCents: 10000,
  });
  const other = await run({
    type: "customer.create",
    name: "João Silveira",
    creditLimitCents: 10000,
  });
  const diogo = await run({
    type: "customer.create",
    name: "Diogo",
    creditLimitCents: 10000,
  });
  const orders: { id: string }[] = [];
  for (let i = 0; i < 20; i++) {
    const order = await run({
      type: "order.open",
      tableNumber: i < 2 ? 7 : i === 6 ? 2 : i + 20,
    });
    orders.push(order);
    const client = i < 2 ? customer : i === 3 ? other : i === 6 ? diogo : null;
    if (client)
      await run({
        type: "order.customer",
        orderId: order.id,
        expectedVersion: 1,
        customerId: client.id,
      });
  }
  await run({
    type: "order.cancel",
    orderId: orders[19].id,
    expectedVersion: 1,
    reason: "Encerramento de ensaio",
    returnStock: false,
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
  const search = page.getByRole("combobox", {
    name: "Buscar comandas",
    exact: true,
  });
  const listbox = page.getByRole("listbox", { name: "Comandas encontradas" });
  const options = listbox.getByRole("option");
  const quick = page.getByLabel("Lançamento rápido F3", { exact: true });
  const detail = page.locator(".module-salão > .workspace > .panel");
  const lookup = async (text: string) => {
    await page!.keyboard.press("F4");
    await expect(search).toBeFocused();
    await search.fill(text);
  };
  const counts = async () =>
    (
      await f.db.pool.query(
        "SELECT (SELECT count(*)::int FROM commands) AS commands,(SELECT count(*)::int FROM tickets) AS tickets",
      )
    ).rows[0];
  const initialCounts = await counts();
  await expect(
    page
      .getByRole("button", { name: "Mesa 7 · Comanda #1", exact: true })
      .getByText("João Silva", { exact: true }),
  ).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.screenshot({
      path: `.validation/order-search-default-${width}.png`,
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  // Escape preserva campo de abertura, origem de foco e comanda atual.
  const table = page.getByLabel("Número da mesa", { exact: true });
  await table.fill("42");
  await lookup("JOAO SILVA");
  await expect(options).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(table).toHaveValue("42");
  await expect(table).toBeFocused();
  await page
    .getByRole("button", { name: "Mesa 7 · Comanda #1", exact: true })
    .click();
  await quick.fill("1 * 0001");
  await quick.press("Enter");
  await expect(
    page.getByText(/Enter novamente para enviar todo o rascunho/),
  ).toBeVisible();
  await lookup("#1");
  await search.press("Enter");
  await expect(quick).toBeFocused();
  await quick.press("Enter");
  expect(await counts()).toEqual(initialCounts);
  await expect(
    page.getByText(/Enter novamente para enviar todo o rascunho/),
  ).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".draft-row")).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: ".validation/order-search-selected-390.png" });
  await page.setViewportSize({ width: 1440, height: 900 });
  // Número simples distingue mesa e comanda; prefixo # é exato.
  await lookup("7");
  await expect(options).toHaveCount(3);
  await expect(options.first()).toContainText("Comanda #7 · Mesa 2");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.screenshot({
      path: `.validation/order-search-results-${width}.png`,
    });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollHeight <= innerHeight + 1 &&
          document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await expect(options.first()).toBeInViewport({ ratio: 1 });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await search.fill("#7");
  await expect(options).toHaveCount(1);
  await page.keyboard.down("Enter");
  await expect(quick).toBeFocused();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(
    detail.getByRole("heading", { name: "Mesa 2 · Comanda #7", exact: true }),
  ).toBeVisible();
  expect(await counts()).toEqual(initialCounts);
  // Rascunho da comanda anterior permanece; mouse também seleciona a busca.
  await lookup("joao silva");
  await options.filter({ hasText: "Comanda #1 ·" }).click();
  await expect(quick).toBeFocused();
  await expect(page.locator(".draft-row")).toContainText("1 × Água");
  // F4 seleciona o texto já digitado; filtro não rola com resultados longos.
  await lookup("joao");
  await page.keyboard.press("F4");
  expect(
    await search.evaluate((element: HTMLInputElement) => [
      element.selectionStart,
      element.selectionEnd,
    ]),
  ).toEqual([0, 4]);
  await search.fill("");
  const y = (await search.boundingBox())!.y;
  for (let i = 0; i < 18; i++) await search.press("ArrowDown");
  expect((await search.boundingBox())!.y).toBe(y);
  await expect(listbox.getByRole("option", { selected: true })).toBeInViewport({
    ratio: 0.99,
  });
  await page.screenshot({ path: ".validation/order-search-scrolled.png" });
  await search.fill("não existe");
  await expect(
    page.getByText(/Nenhuma comanda aberta encontrada/),
  ).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.screenshot({
      path: `.validation/order-search-empty-${width}.png`,
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await search.press("Enter");
  await expect(
    detail.getByRole("heading", { name: "Mesa 7 · Comanda #1", exact: true }),
  ).toBeVisible();
  await search.fill("#20");
  await expect(options).toHaveCount(0);
  await search.press("Escape");
  await expect(quick).toBeFocused();
  // Nenhum atalho de busca atravessa uma janela de tarefa.
  await page.keyboard.press("F2");
  const modal = page.getByRole("dialog");
  const productSearch = modal.getByLabel("Buscar produto por código ou nome");
  await expect(productSearch).toBeFocused();
  await page.keyboard.press("F4");
  await expect(productSearch).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  await page.getByRole("tab", { name: "Cozinha", exact: true }).click();
  await page.keyboard.press("F4");
  await expect(
    page.locator('.order-browser input[role="combobox"]'),
  ).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("tab", { name: "Salão", exact: true }).click();
  await lookup("#7");
  await search.press("Enter");
  await expect(quick).toBeFocused();
  // Novas comandas não trocam o destaque; encerramento remoto exige nova escolha.
  await lookup("mesa 7");
  const activeBefore = await search.getAttribute("aria-activedescendant");
  const extra = await run({ type: "order.open", tableNumber: 7 });
  await expect(options).toHaveCount(3);
  expect(await search.getAttribute("aria-activedescendant")).toBe(activeBefore);
  await search.press("ArrowDown");
  await search.press("ArrowDown");
  await expect(listbox.getByRole("option", { selected: true })).toContainText(
    "Comanda #21",
  );
  await run({
    type: "order.cancel",
    orderId: extra.id,
    expectedVersion: 1,
    reason: "Encerramento em outro terminal",
    returnStock: false,
  });
  await expect(options).toHaveCount(2);
  await expect(listbox.getByRole("option", { selected: true })).toHaveCount(0);
  await expect(
    page.getByText(/A comanda destacada saiu dos resultados/),
  ).toBeVisible();
  await search.press("Enter");
  await expect(
    detail.getByRole("heading", { name: "Mesa 2 · Comanda #7", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: ".validation/order-search-remote-closed.png" });
  await search.press("Escape");
  const waiter = await browser.newPage();
  await login(waiter, "user2");
  await waiter.keyboard.press("F4");
  const waiterSearch = waiter.getByRole("combobox", {
    name: "Buscar comandas",
    exact: true,
  });
  await waiterSearch.fill("JOAO SILVA");
  await expect(
    waiter
      .getByRole("listbox", { name: "Comandas encontradas" })
      .getByRole("option"),
  ).toHaveCount(2);
  await waiterSearch.press("Enter");
  await expect(
    waiter.getByLabel("Lançamento rápido F3", { exact: true }),
  ).toBeFocused();
  const waiterState = await waiter.evaluate(
    async () => await (await fetch("/v1/state")).json(),
  );
  expect(waiterState.customers).toEqual([]);
  expect(
    waiterState.orders.find((o: { id: string }) => o.id === orders[0].id)
      .customer_name,
  ).toBe("João Silva");
  await writeFile(
    ".validation/order-search-result.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        checks: [
          "F4/↑↓/Enter/Escape",
          "nome sem acentos e nomes nos cartões",
          "número/mesa e homônimos",
          "busca fixa e resultados roláveis",
          "origem de foco/campo preservados",
          "foco no lançamento com envio desarmado",
          "Enter mantido não envia",
          "rascunho preservado entre comandas",
          "atalho suspenso fora do Salão e em modal",
          "abertura remota não muda destaque",
          "encerramento remoto não escolhe outra comanda",
          "garçom busca nome sem cadastro financeiro",
          "1440/390px",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "Busca de comandas: teclado, nomes, foco, rascunhos e atualização remota aprovados.",
  );
} catch (error) {
  await page
    ?.screenshot({ path: ".validation/order-search-failure.png" })
    .catch(() => {});
  throw error;
} finally {
  await browser.close();
  await f.close();
}
