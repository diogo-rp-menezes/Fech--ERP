import { chromium, expect, type Page } from "playwright/test";
import { fixture } from "../tests/helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import type { Command } from "../shared/commands.js";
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
  const product = await run({
    type: "product.create",
    name: "Porção de ensaio",
    priceCents: 1000,
    costCents: 200,
    unit: "UN",
    stockControl: false,
  });
  const addTicket = async (table: number) => {
    const order = await run({ type: "order.open", tableNumber: table });
    const sent = await run({
      type: "order.send",
      orderId: order.id,
      expectedVersion: 1,
      items: [
        {
          productId: product.id,
          quantityMilli: 1000,
          note: table === 1 ? "Sem sal" : "",
        },
      ],
    });
    return sent.ticketId as string;
  };
  const ids: string[] = [];
  for (let i = 1; i <= 18; i++) ids.push(await addTicket(i));
  for (const id of ids.slice(12))
    await run({
      type: "ticket.advance",
      ticketId: id,
      expectedVersion: 1,
      status: "preparo",
    });
  for (const id of ids.slice(16))
    await run({
      type: "ticket.advance",
      ticketId: id,
      expectedVersion: 2,
      status: "pronto",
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
    await target.getByRole("tab", { name: "Cozinha", exact: true }).click();
  };
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await login(page, "user0");
  const kitchen = await browser.newPage();
  await login(kitchen, "user3");
  const waiter = await browser.newPage();
  await login(waiter, "user2");
  const selected = page.locator(".ticket-selected");
  const status = async (id: string) =>
    (
      await f.db.pool.query("SELECT status,version FROM tickets WHERE id=$1", [
        id,
      ])
    ).rows[0];
  const entry = page.locator('.kds-column > h2[tabindex="0"]');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.screenshot({
      path: `.validation/kds-keyboard-default-${width}.png`,
    });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          document.documentElement.scrollHeight <= innerHeight + 1,
      ),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("tab", { name: "Cozinha", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(entry).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(selected).toHaveAttribute("data-ticket-id", ids[0]);
  await expect(
    selected.getByRole("button", { name: "Iniciar preparo", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("End");
  await expect(selected).toHaveAttribute("data-ticket-id", ids[11]);
  await expect(selected).toBeInViewport();
  expect(
    await selected.locator("xpath=..").evaluate((e) => e.scrollTop),
  ).toBeGreaterThan(0);
  await page.keyboard.press("Home");
  await expect(selected).toHaveAttribute("data-ticket-id", ids[0]);
  await page.keyboard.press("ArrowRight");
  await expect(selected).toHaveAttribute("data-ticket-id", ids[12]);
  await page.keyboard.press("ArrowRight");
  await expect(selected).toHaveAttribute("data-ticket-id", ids[16]);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(selected).toHaveAttribute("data-ticket-id", ids[0]);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let commands = 0;
  await page.route("**/v1/commands", async (route) => {
    commands++;
    await gate;
    await route.continue();
  });
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await expect(page.locator(".kds-feedback")).toContainText(
    "aguardando confirmação",
  );
  await expect(selected.getByRole("button")).toBeDisabled();
  expect(commands).toBe(1);
  release();
  await expect
    .poll(() => status(ids[0]))
    .toEqual({ status: "preparo", version: 2 });
  await expect(
    selected.getByRole("button", { name: "Marcar pronto", exact: true }),
  ).toBeFocused();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  expect(commands).toBe(1);
  expect((await status(ids[0])).status).toBe("preparo");
  await page.unroute("**/v1/commands");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await expect(selected).toBeInViewport({ ratio: 1 });
    await page.screenshot({
      path: `.validation/kds-keyboard-moved-${width}.png`,
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.keyboard.press("Enter");
  await expect
    .poll(() => status(ids[0]))
    .toEqual({ status: "pronto", version: 3 });
  await expect(
    selected.getByRole("button", { name: "Confirmar entrega", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect
    .poll(() => status(ids[0]))
    .toEqual({ status: "entregue", version: 4 });
  await expect(selected).toHaveCount(0);
  await expect(entry).toBeFocused();
  await page.keyboard.press("Enter");
  expect((await status(ids[16])).status).toBe("pronto");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Home");
  await expect(selected).toHaveAttribute("data-ticket-id", ids[1]);
  await addTicket(30);
  await expect(page.locator(".ticket")).toHaveCount(18);
  await expect(selected).toHaveAttribute("data-ticket-id", ids[1]);
  await expect(selected.getByRole("button")).toBeFocused();
  // Outro terminal move o selecionado; identidade e foco acompanham a coluna.
  await kitchen
    .locator(`[data-ticket-id="${ids[1]}"]`)
    .getByRole("button", { name: "Iniciar preparo", exact: true })
    .click();
  await expect
    .poll(() => status(ids[1]))
    .toEqual({ status: "preparo", version: 2 });
  await expect(
    selected.getByRole("button", { name: "Marcar pronto", exact: true }),
  ).toBeFocused();
  await expect(selected).toHaveAttribute("data-ticket-id", ids[1]);
  // Não capturar teclas no navegador de abas.
  await page.getByRole("tab", { name: "Cozinha", exact: true }).focus();
  await page.keyboard.press("Enter");
  expect((await status(ids[1])).status).toBe("preparo");
  // Cozinha consulta pronto; garçom consulta fila. Enter não burla permissões.
  const readyKitchen = kitchen.locator(`[data-ticket-id="${ids[16]}"]`);
  await readyKitchen.click();
  await kitchen.keyboard.press("Enter");
  expect((await status(ids[16])).status).toBe("pronto");
  await expect(readyKitchen.getByRole("button")).toHaveCount(0);
  const queuedWaiter = waiter.locator(`[data-ticket-id="${ids[2]}"]`);
  await queuedWaiter.click();
  await waiter.keyboard.press("Enter");
  expect((await status(ids[2])).status).toBe("fila");
  await expect(queuedWaiter.getByRole("button")).toHaveCount(0);
  // Concorrência: intenção da versão antiga não vira uma segunda etapa.
  await page.locator(`[data-ticket-id="${ids[2]}"]`).click();
  let releaseConflict = () => {};
  const conflictGate = new Promise<void>((resolve) => {
    releaseConflict = resolve;
  });
  await page.route(
    "**/v1/commands",
    async (route) => {
      await conflictGate;
      await route.continue();
    },
    { times: 1 },
  );
  await page.keyboard.press("Enter");
  await kitchen
    .locator(`[data-ticket-id="${ids[2]}"]`)
    .getByRole("button", { name: "Iniciar preparo", exact: true })
    .click();
  await expect
    .poll(() => status(ids[2]))
    .toEqual({ status: "preparo", version: 2 });
  releaseConflict();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.locator(".kds-feedback")).toContainText(
    "Etapa não confirmada",
  );
  expect((await status(ids[2])).version).toBe(2);
  // Entrega remota não seleciona outro cartão implicitamente.
  await page.locator(`[data-ticket-id="${ids[16]}"]`).click();
  await waiter
    .locator(`[data-ticket-id="${ids[16]}"]`)
    .getByRole("button", { name: "Confirmar entrega", exact: true })
    .click();
  await expect(selected).toHaveCount(0);
  await expect(entry).toBeFocused();
  // Resposta perdida: o comando pendente é conferido com a mesma identidade.
  await page.locator(`[data-ticket-id="${ids[3]}"]`).click();
  await page.route(
    "**/v1/commands",
    async (route) => {
      await route.fetch();
      await route.abort("failed");
    },
    { times: 1 },
  );
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("Confirmação pendente: Etapa da cozinha"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Conferir pedido pendente" }),
  ).toBeEnabled({ timeout: 10000 });
  await page.getByRole("button", { name: "Conferir pedido pendente" }).click();
  await expect(
    page.getByText("Confirmação pendente: Etapa da cozinha"),
  ).toHaveCount(0);
  await expect(selected.getByRole("button")).toBeEnabled();
  await expect
    .poll(() => status(ids[3]))
    .toEqual({ status: "preparo", version: 2 });
  // A última etapa observada também é preservada sem foco no quadro.
  await page.locator(`[data-ticket-id="${ids[5]}"]`).click();
  const nav = page.getByRole("tab", { name: "Cozinha", exact: true });
  await nav.focus();
  await kitchen
    .locator(`[data-ticket-id="${ids[5]}"]`)
    .getByRole("button", { name: "Iniciar preparo", exact: true })
    .click();
  await expect(
    selected.getByRole("button", { name: "Marcar pronto", exact: true }),
  ).toBeVisible();
  await expect(nav).toBeFocused();
  await kitchen
    .locator(`[data-ticket-id="${ids[5]}"]`)
    .getByRole("button", { name: "Marcar pronto", exact: true })
    .click();
  await expect(
    selected.getByRole("button", { name: "Confirmar entrega", exact: true }),
  ).toBeVisible();
  await waiter
    .locator(`[data-ticket-id="${ids[5]}"]`)
    .getByRole("button", { name: "Confirmar entrega", exact: true })
    .click();
  await expect(selected).toHaveCount(0);
  await expect(entry).toContainText("Pronto para servir");
  await expect(nav).toBeFocused();
  await page.screenshot({ path: ".validation/kds-keyboard-remote-return.png" });
  // Quadro vazio continua navegável; Enter não cria comandos.
  await f.reset();
  await login(page, "user0");
  await page.getByRole("tab", { name: "Cozinha", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(entry).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(entry).toContainText("Em preparo");
  await page.keyboard.press("ArrowRight");
  await expect(entry).toContainText("Pronto para servir");
  await page.keyboard.press("Enter");
  expect(
    (await f.db.pool.query("SELECT count(*)::int AS n FROM commands")).rows[0]
      .n,
  ).toBe(0);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.screenshot({
      path: `.validation/kds-keyboard-empty-${width}.png`,
    });
  }
  await writeFile(
    ".validation/kds-keyboard-result.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        checks: [
          "Tab/setas/Home/End",
          "seleção por identidade",
          "rolagem vertical e horizontal",
          "Enter único e auto-repeat bloqueado após mudança",
          "confirmação pendente",
          "permissões por operador",
          "novos pedidos não mudam seleção",
          "movimento/entrega em outro terminal",
          "última etapa preservada sem roubar foco",
          "conflito de versão sem pular etapa",
          "resposta perdida/replay",
          "colunas vazias",
          "1440/390px",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "KDS: teclado, foco, atualização entre terminais, permissões e repetição aprovados.",
  );
} catch (error) {
  for (const [index, target] of browser
    .contexts()
    .flatMap((c) => c.pages())
    .entries())
    await target
      .screenshot({ path: `.validation/kds-keyboard-failure-${index}.png` })
      .catch(() => {});
  await page
    ?.screenshot({ path: ".validation/kds-keyboard-failure.png" })
    .catch(() => {});
  throw error;
} finally {
  await browser.close();
  await f.close();
}
