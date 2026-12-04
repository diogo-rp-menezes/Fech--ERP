import { chromium, expect, type Page } from "playwright/test";
import { fixture } from "../tests/helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { QueryService } from "../server/services/queryService.js";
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
  const water = await run({
    type: "product.create",
    name: "Água mineral",
    priceCents: 600,
    costCents: 200,
    unit: "UN",
    stockControl: true,
  });
  await run({
    type: "stock.adjust",
    productId: water.id,
    expectedVersion: 1,
    kind: "entrada",
    quantityMilli: 100000,
    reason: "Inventário de ensaio",
  });
  for (let i = 0; i < 18; i++)
    await run({
      type: "product.create",
      name: `Produto ${String(i).padStart(2, "0")}`,
      priceCents: 100,
      costCents: 0,
      unit: "KG",
      stockControl: false,
    });
  const orders = [
    await run({ type: "order.open", tableNumber: 1 }),
    await run({ type: "order.open", tableNumber: 2 }),
  ];
  const code = (
    await new QueryService(f.db).state(f.actors.Gerente)
  ).products.find((p) => p.id === water.id)!.code;
  const address = await f.app.listen({ host: "127.0.0.1", port: 0 });
  f.config.APP_ORIGIN = address;
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const login = async (target: Page, user: string) => {
    await target.goto(address);
    await target.getByLabel("Usuário", { exact: true }).fill(user);
    await target.getByLabel("Senha ou PIN").fill("test-password-123");
    await target.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(
      target.getByRole("button", { name: "Trocar operador", exact: true }),
    ).toBeVisible();
  };
  await login(page, "user0");
  const kitchen = await browser.newPage();
  await login(kitchen, "user3");
  await page.getByRole("button", { name: /Mesa 1 · Comanda #/ }).click();
  for (const size of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await page.screenshot({
      path: `.validation/order-entry-default-${size.width}.png`,
    });
    await page.keyboard.press("F2");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const search = dialog.getByLabel("Buscar produto por código ou nome");
    await expect(search).toBeFocused();
    await page.screenshot({
      path: `.validation/order-entry-picker-${size.width}.png`,
    });
    const y = (await search.boundingBox())!.y;
    await dialog.locator(".product-picker-results").evaluate((e) => {
      e.scrollTop = e.scrollHeight;
    });
    expect((await search.boundingBox())!.y).toBe(y);
    await page.screenshot({
      path: `.validation/order-entry-picker-scroll-${size.width}.png`,
    });
    await search.fill("Nada encontrado");
    await expect(dialog.getByText("Nenhum produto encontrado.")).toBeVisible();
    await page.keyboard.press("F3");
    await expect(search).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(search).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollHeight <= innerHeight + 1 &&
          document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page
    .getByRole("button", { name: "Adicionar produto F2", exact: true })
    .focus();
  await page.keyboard.press("F2");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Buscar produto por código ou nome").fill(code);
  await dialog.getByRole("button", { name: /Água mineral/ }).click();
  await expect(dialog.getByLabel("Quantidade", { exact: true })).toBeFocused();
  await dialog.getByLabel("Quantidade", { exact: true }).fill("2");
  await dialog.getByLabel("Observação para cozinha").fill("Sem gelo");
  await page.keyboard.press("Escape");
  await dialog
    .getByRole("button", { name: "Continuar editando", exact: true })
    .click();
  await expect(dialog.getByLabel("Observação para cozinha")).toHaveValue(
    "Sem gelo",
  );
  await page.screenshot({
    path: ".validation/order-entry-picker-selected.png",
  });
  await dialog
    .getByRole("button", { name: "Adicionar ao rascunho", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Adicionar produto F2", exact: true }),
  ).toBeFocused();
  const quick = page.getByLabel("Lançamento rápido F3", { exact: true });
  await page.keyboard.press("F3");
  await expect(quick).toBeFocused();
  await quick.fill(`2 * ${code}`);
  await page.keyboard.down("Enter");
  await expect(quick).toHaveValue("");
  await page.keyboard.down("Enter"); // auto-repeat de uma tecla ainda pressionada
  await page.keyboard.up("Enter");
  expect(
    (await f.db.pool.query("SELECT count(*)::int AS n FROM tickets")).rows[0].n,
  ).toBe(0);
  await expect(
    page.getByText(
      /Enter novamente para enviar todo o rascunho \(2 lançamentos\)/,
    ),
  ).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await expect(
      page.getByText("Rascunho · ainda não enviado", { exact: true }),
    ).toBeInViewport();
    await expect(
      page.locator(".draft-row").first().getByText("Sem gelo", { exact: true }),
    ).toBeInViewport();
    await page.screenshot({
      path: `.validation/order-entry-quick-draft-${width}.png`,
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let sends = 0;
  await page.route("**/v1/commands", async (route) => {
    if (route.request().postDataJSON().command.type === "order.send") {
      sends++;
      await gate;
    }
    await route.continue();
  });
  await quick.press("Enter");
  await expect(quick).toBeDisabled();
  await page.keyboard.press("Enter");
  expect(sends).toBe(1);
  release();
  await expect(
    page.getByText("Rascunho · ainda não enviado", { exact: true }),
  ).toHaveCount(0);
  await expect(quick).toBeEnabled();
  await page.unroute("**/v1/commands");
  await expect
    .poll(async () =>
      Number(
        (await f.db.pool.query("SELECT count(*) FROM tickets")).rows[0].count,
      ),
    )
    .toBe(1);
  const persisted = (
    await f.db.pool.query("SELECT items FROM orders WHERE id=$1", [
      orders[0].id,
    ])
  ).rows[0].items;
  expect(
    persisted.map((i: { quantityMilli: number }) => i.quantityMilli),
  ).toEqual([2000, 2000]);
  expect(persisted[0].note).toBe("Sem gelo");
  expect(
    (
      await f.db.pool.query("SELECT quantity FROM products WHERE id=$1", [
        water.id,
      ])
    ).rows[0].quantity,
  ).toBe("96.000");
  await expect(
    kitchen.getByText("2 × Água mineral", { exact: true }),
  ).toHaveCount(2);
  await quick.press("Enter");
  expect(
    (await f.db.pool.query("SELECT count(*)::int AS n FROM tickets")).rows[0].n,
  ).toBe(1);
  await quick.fill(`1 * ${code}`);
  await quick.press("Enter");
  await quick.fill("2 * 999999");
  await quick.press("Enter");
  await expect(page.getByText(/Produto 999999 não encontrado/)).toBeVisible();
  await quick.fill("");
  await quick.press("Enter");
  expect(
    (await f.db.pool.query("SELECT count(*)::int AS n FROM tickets")).rows[0].n,
  ).toBe(1);
  await page.getByRole("button", { name: /Mesa 2 · Comanda #/ }).click();
  await quick.press("Enter");
  expect(
    (
      await f.db.pool.query("SELECT items FROM orders WHERE id=$1", [
        orders[1].id,
      ])
    ).rows[0].items,
  ).toEqual([]);
  await page.getByRole("tab", { name: "Cadastros", exact: true }).click();
  await page.keyboard.press("F2");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByLabel("Buscar produtos").fill(code);
  await expect(page.locator(".module-cadastros .list-row")).toHaveCount(1);
  await expect(page.locator(".module-cadastros .product-code")).toHaveText(
    code,
  );
  await page.getByRole("tab", { name: "Salão", exact: true }).click();
  await page.keyboard.press("F3");
  await quick.fill(`1 * ${code}`);
  await quick.press("Enter");
  await page.route(
    "**/v1/commands",
    async (route) => {
      await route.fetch();
      await route.abort("failed");
    },
    { times: 1 },
  );
  await quick.press("Enter");
  await expect(
    page.getByText("Confirmação pendente: Envio do pedido"),
  ).toBeVisible();
  await expect(quick).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Conferir pedido pendente" }),
  ).toBeEnabled({ timeout: 10000 });
  await page.getByRole("button", { name: "Conferir pedido pendente" }).click();
  await expect(
    page.getByText("Rascunho · ainda não enviado", { exact: true }),
  ).toHaveCount(0);
  expect(
    (
      await f.db.pool.query(
        "SELECT count(*)::int AS n FROM tickets WHERE order_id=$1",
        [orders[1].id],
      )
    ).rows[0].n,
  ).toBe(1);
  await writeFile(
    ".validation/order-entry-result.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        code,
        checks: [
          "F2/F3 e isolamento entre abas/comandas",
          "modal com busca fixa e observação",
          "rascunho antes de segundo Enter",
          "auto-repeat bloqueado",
          "um envio sob repetição",
          "código inválido não arma envio",
          "resposta perdida recuperada sem duplicação",
          "baixa única e KDS",
          "1440/390px",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "Lançamento: modal, atalhos, duplo Enter deliberado, estoque/KDS e recuperação aprovados.",
  );
} catch (error) {
  await page
    ?.screenshot({ path: ".validation/order-entry-failure.png" })
    .catch(() => {});
  throw error;
} finally {
  await browser.close();
  await f.close();
}
