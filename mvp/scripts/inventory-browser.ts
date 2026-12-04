import { randomUUID } from "node:crypto";
import { chromium, expect } from "playwright/test";
import { fixture } from "../tests/helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { commandSchema } from "../shared/commands.js";
import { mkdir, writeFile } from "node:fs/promises";

const f = await fixture();
const service = new OperationService(f.db);
const exec = (command: unknown) =>
  service.execute(f.actors.Gerente, {
    commandId: randomUUID(),
    command: commandSchema.parse(command),
  });
try {
  const p = await exec({
    type: "product.create",
    name: "Água do inventário",
    unit: "UN",
    stockControl: true,
    priceCents: 600,
    costCents: 200,
  });
  await exec({
    type: "stock.adjust",
    productId: p.id,
    expectedVersion: 1,
    kind: "entrada",
    quantityMilli: 40000,
    reason: "Estoque de teste",
  });
  const address = await f.app.listen({ host: "127.0.0.1", port: 0 });
  f.config.APP_ORIGIN = address;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(address);
    await page.getByLabel("Usuário", { exact: true }).fill("user0");
    await page.getByLabel("Senha ou PIN").fill("test-password-123");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.getByRole("tab", { name: "Cadastros", exact: true }).click();
    await page
      .getByRole("button", { name: "Estoque e inventário", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Estoque e inventário",
      exact: true,
    });
    await dialog
      .getByRole("button", { name: "Iniciar contagem", exact: true })
      .click();
    await expect(dialog.getByLabel("Quantidade contada")).toBeVisible();
    await context.setOffline(true);
    await dialog.getByLabel("Quantidade contada").fill("38");
    await dialog
      .getByRole("button", {
        name: "Salvar contagem neste coletor",
        exact: true,
      })
      .click();
    await expect(
      dialog.getByText(
        "Contagem salva neste coletor. Aguardando sincronização.",
      ),
    ).toBeVisible();
    await context.setOffline(false);
    await page.reload();
    await page.getByRole("tab", { name: "Cadastros", exact: true }).click();
    await page
      .getByRole("button", { name: "Estoque e inventário", exact: true })
      .click();
    await expect(
      dialog.getByText(
        "Contagem salva neste coletor. Aguardando sincronização.",
      ),
    ).toBeVisible();
    await new Promise((r) => setTimeout(r, 5100));
    const order = await exec({ type: "order.open", tableNumber: 1 });
    await exec({
      type: "order.send",
      orderId: order.id,
      expectedVersion: 1,
      items: [{ productId: p.id, quantityMilli: 5000, note: "" }],
    });
    await dialog
      .getByRole("button", { name: "Sincronizar contagem", exact: true })
      .click();
    await expect(dialog.getByText(/Diferença a ajustar.*-2,000/)).toBeVisible();
    await dialog
      .getByLabel("Justificativa do inventário")
      .fill("Contagem conferida no coletor");
    await dialog
      .getByRole("button", {
        name: "Aplicar diferença ao estoque",
        exact: true,
      })
      .click();
    await expect(dialog.getByText(/Contagem aplicada/)).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await f.db.pool.query("SELECT quantity FROM products WHERE id=$1", [
              p.id,
            ])
          ).rows[0].quantity,
      )
      .toBe("33.000");
    await dialog
      .getByRole("button", { name: "Iniciar contagem", exact: true })
      .click();
    await dialog.getByLabel("Quantidade contada").fill("33");
    await page.evaluate(
      "window.inventoryOriginalNow=Date.now; Date.now=()=>window.inventoryOriginalNow()+60000",
    );
    try {
      await dialog
        .getByRole("button", {
          name: "Salvar contagem neste coletor",
          exact: true,
        })
        .click();
      await expect(dialog.getByRole("alert")).toContainText(/relógio mudou/);
    } finally {
      await page.evaluate("Date.now=window.inventoryOriginalNow");
    }
    const active = (
      await f.db.pool.query(
        "SELECT id,version FROM inventory_counts WHERE status='counting'",
      )
    ).rows[0];
    await exec({
      type: "inventory.cancel",
      countId: active.id,
      expectedVersion: active.version,
      reason: "Outro gerente solicitou recontagem",
    });
    await exec({
      type: "inventory.start",
      countId: randomUUID(),
      productId: p.id,
      expectedVersion: (
        await f.db.pool.query("SELECT version FROM products WHERE id=$1", [
          p.id,
        ])
      ).rows[0].version,
    });
    await expect(
      dialog.getByRole("button", { name: "Retomar coletor", exact: true }),
    ).toBeVisible();
    await expect(dialog.getByLabel("Quantidade contada")).toHaveCount(0);
    await dialog
      .getByRole("button", { name: "Retomar coletor", exact: true })
      .click();
    await expect(dialog.getByLabel("Quantidade contada")).toHaveValue("");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(
      dialog.getByRole("heading", {
        name: "Movimentos do produto",
        exact: true,
      }),
    ).toBeVisible();
    await mkdir(".validation", { recursive: true });
    await page.screenshot({ path: ".validation/inventory-mobile.png" });
    const current = (
      await f.db.pool.query(
        "SELECT id,version FROM inventory_counts WHERE status='counting'",
      )
    ).rows[0];
    await exec({
      type: "inventory.cancel",
      countId: current.id,
      expectedVersion: current.version,
      reason: "Encerrar ensaio do coletor",
    });
    await exec({
      type: "stock.adjust",
      productId: p.id,
      expectedVersion: (
        await f.db.pool.query("SELECT version FROM products WHERE id=$1", [
          p.id,
        ])
      ).rows[0].version,
      kind: "contagem",
      quantityMilli: 0,
      reason: "Zerar estoque para alterar controle",
    });
    await exec({
      type: "product.update",
      productId: p.id,
      expectedVersion: (
        await f.db.pool.query("SELECT version FROM products WHERE id=$1", [
          p.id,
        ])
      ).rows[0].version,
      name: "Água do inventário",
      unit: "UN",
      stockControl: false,
      priceCents: 600,
      costCents: 200,
      active: true,
    });
    await expect(
      dialog.getByText("Cadastre um produto com controle de estoque."),
    ).toBeVisible();
    expect(errors).toEqual([]);
    await writeFile(
      ".validation/inventory-browser-result.json",
      JSON.stringify(
        {
          passed: true,
          offlineCapture: true,
          reloadResumed: true,
          quantity: "33.000",
          errors,
        },
        null,
        2,
      ),
    );
    console.log(
      "Inventário aprovado no Chromium, com captura offline, retomada e saldo 33.",
    );
  } finally {
    await browser.close();
  }
} finally {
  await f.close();
}
