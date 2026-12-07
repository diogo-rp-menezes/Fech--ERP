import { chromium, expect } from "playwright/test";
import { pickProduct } from "./product-picker.js";
import { fixture, reviewTestCommand } from "../tests/helpers.js";
import { OperationService } from "../server/services/operationService.js";
import type { Command } from "../shared/commands.js";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
const f = await fixture(),
  service = new OperationService(f.db);
const run = async (command: Command) => {
  const commandId = randomUUID();
  return service.execute(f.actors.Gerente, {
    commandId,
    command: await reviewTestCommand(f.db, command, commandId),
  });
};
const browser = await chromium.launch(
  process.env.FECHO_BROWSER_CHANNEL
    ? { channel: process.env.FECHO_BROWSER_CHANNEL }
    : {},
);
await mkdir(".validation", { recursive: true });
try {
  const product = await run({
    type: "product.create",
    name: "Água da casa",
    priceCents: 1000,
    costCents: 200,
    unit: "UN",
    stockControl: false,
  });
  for (let i = 0; i < 22; i++)
    await run({
      type: "customer.create",
      name: i === 0 ? "Diogo Souza" : "Cliente " + String(i).padStart(2, "0"),
      creditLimitCents: 10000,
    });
  const order = await run({ type: "order.open", tableNumber: 7 });
  await run({ type: "shift.open", openingCents: 10000 });
  const address = await f.app.listen({ host: "127.0.0.1", port: 0 });
  f.config.APP_ORIGIN = address;
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  await page.goto(address);
  await page.getByLabel("Usuário", { exact: true }).fill("user0");
  await page.getByLabel("Senha ou PIN").fill("test-password-123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Trocar operador", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: ".validation/desktop-workspace-initial-wide.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: ".validation/desktop-workspace-initial-narrow.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(
    page.getByRole("tablist", { name: "Áreas de trabalho" }),
  ).toBeVisible();
  const fixed = async () => {
    expect(
      await page.evaluate(() => ({
        x: document.documentElement.scrollWidth <= innerWidth + 1,
        y: document.documentElement.scrollHeight <= innerHeight + 1,
      })),
    ).toEqual({ x: true, y: true });
  };
  await fixed();
  await page.getByRole("button", { name: /Mesa 7/ }).click();
  await page
    .getByLabel("Lançamento rápido F3", { exact: true })
    .fill("2 * 0001");
  await page.getByRole("tab", { name: "Fiado", exact: true }).click();
  const clientList = page
    .getByRole("tabpanel", { name: "Fiado", exact: true })
    .locator(".panel")
    .filter({
      has: page.getByRole("heading", {
        name: "Selecione um cliente",
        exact: true,
      }),
    })
    .locator(".panel-body");
  await clientList.evaluate((element) => {
    element.scrollTop = 200;
  });
  const scroll = await clientList.evaluate((element) => element.scrollTop);
  expect(scroll).toBeGreaterThan(0);
  await page.getByRole("tab", { name: "Salão", exact: true }).click();
  await page.getByRole("tab", { name: "Fiado", exact: true }).click();
  expect(await clientList.evaluate((element) => element.scrollTop)).toBe(
    scroll,
  );
  await page.getByLabel("Buscar clientes").fill("Diogo");
  await page
    .getByRole("button", { name: /Selecionar cliente Diogo Souza/ })
    .click();
  await page.getByRole("tab", { name: "Salão", exact: true }).click();
  await expect(
    page.getByLabel("Lançamento rápido F3", { exact: true }),
  ).toHaveValue("2 * 0001");
  await page.getByRole("tab", { name: "Fiado", exact: true }).click();
  await expect(page.getByLabel("Buscar clientes")).toHaveValue("Diogo");
  await expect(
    page.getByRole("heading", { name: "Diogo Souza", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Novo cliente", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: "Novo cliente", exact: true }),
  ).toBeVisible();
  await dialog
    .getByLabel("Nome", { exact: true })
    .fill("Não perder sem decisão");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText("Descartar alterações desta janela?"),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Continuar editando", exact: true })
    .click();
  await expect(dialog.getByLabel("Nome", { exact: true })).toHaveValue(
    "Não perder sem decisão",
  );
  await page.screenshot({
    path: ".validation/desktop-workspace-client-task-wide.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await fixed();
  await page.screenshot({
    path: ".validation/desktop-workspace-client-task-narrow.png",
    fullPage: true,
  });
  await dialog
    .getByRole("button", { name: "Cancelar edição", exact: true })
    .click();
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole("button", { name: "Descartar alterações", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Novo cliente", exact: true }),
  ).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("tab", { name: "Salão", exact: true }).click();
  await pickProduct(page, "Água da casa");
  await page
    .getByRole("button", { name: "Enviar pedido à cozinha", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Receber e encerrar comanda", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("dialog")
    .getByLabel("Dinheiro recebido (R$)", { exact: true })
    .fill("10");
  await page.screenshot({
    path: ".validation/desktop-workspace-payment-wide.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await fixed();
  await expect(
    page.getByRole("button", { name: "Confirmar recebimento", exact: true }),
  ).toBeInViewport();
  await page.screenshot({
    path: ".validation/desktop-workspace-payment-narrow.png",
    fullPage: true,
  });
  const payment = page.getByRole("dialog");
  await payment
    .getByRole("button", { name: "Voltar à comanda", exact: true })
    .click();
  await expect(
    payment.getByText("Descartar os dados deste recebimento?"),
  ).toBeVisible();
  await expect(
    payment.locator('button[type="submit"],.payment-actions button').last(),
  ).toBeDisabled();
  await expect(payment.locator("form")).toHaveAttribute("inert", "");
  await page.screenshot({
    path: ".validation/desktop-workspace-payment-exit-review.png",
    fullPage: true,
  });
  await payment
    .getByRole("button", { name: "Continuar recebimento", exact: true })
    .click();
  await expect(
    payment.getByLabel("Dinheiro recebido (R$)", { exact: true }),
  ).toHaveValue("10");
  await page.keyboard.press("Escape");
  await expect(
    payment.getByText("Descartar os dados deste recebimento?"),
  ).toBeVisible();
  await payment
    .getByRole("button", { name: "Continuar recebimento", exact: true })
    .click();
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/v1/commands", async (route) => {
    if (route.request().postDataJSON().command.type === "sale.pay") await gate;
    await route.continue();
  });
  await page
    .getByRole("button", { name: "Confirmar recebimento", exact: true })
    .click();
  try {
    await expect(
      payment.getByText(/Aguarde a confirmação do servidor/),
    ).toBeVisible();
    await page.screenshot({
      path: ".validation/desktop-workspace-payment-pending.png",
      fullPage: true,
    });
  } finally {
    release();
  }
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect
    .poll(async () =>
      Number(
        (
          await f.db.pool.query(
            "SELECT count(*) FROM sales WHERE order_id=$1",
            [order.id],
          )
        ).rows[0].count,
      ),
    )
    .toBe(1);
  for (const size of [
    { width: 1440, height: 900 },
    { width: 900, height: 700 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    for (const name of [
      "Salão",
      "Cozinha",
      "Caixa",
      "Conferência",
      "Vendas",
      "Gestão",
      "Fiado",
      "Entradas",
      "Cadastros",
      "Equipe",
    ]) {
      await page.getByRole("tab", { name, exact: true }).click();
      await fixed();
      await expect(
        page.getByRole("button", { name: "Trocar operador", exact: true }),
      ).toBeInViewport();
    }
    await page.screenshot({
      path: `.validation/desktop-workspace-shell-${size.width}.png`,
      fullPage: true,
    });
  }
  await page.getByRole("tab", { name: "Salão", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "Cozinha", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("End");
  await expect(
    page.getByRole("tab", { name: "Equipe", exact: true }),
  ).toBeFocused();
  await writeFile(
    ".validation/desktop-workspace-result.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        checks: [
          "moldura fixa",
          "abas acessíveis",
          "busca/seleção/campos preservados",
          "modal e confirmação de descarte",
          "foco restaurado",
          "pagamento transacional",
          "1440/900/390px",
        ],
        productId: product.id,
      },
      null,
      2,
    ),
  );
  console.log("Área desktop: abas, moldura fixa, janelas e jornada aprovadas.");
} catch (error) {
  const page = browser.contexts()[0]?.pages()[0];
  if (page)
    await page
      .screenshot({
        path: ".validation/desktop-workspace-failure.png",
        fullPage: true,
      })
      .catch(() => {});
  throw error;
} finally {
  await browser.close();
  await f.close();
}
