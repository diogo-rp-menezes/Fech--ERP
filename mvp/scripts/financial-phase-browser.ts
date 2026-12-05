import { chromium, expect } from "playwright/test";
import { fixture, reviewTestCommand } from "../tests/helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import type { Command } from "../shared/commands.js";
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
try {
  const product = await run({
    type: "product.create",
    name: "Conta de conferência",
    priceCents: 10000,
    costCents: 2000,
    unit: "UN",
    stockControl: false,
  });
  const customer = await run({
    type: "customer.create",
    name: "Diogo Financeiro",
    creditLimitCents: 100000,
  });
  await run({ type: "shift.open", openingCents: 10000 });
  const order = await run({ type: "order.open", tableNumber: 9 });
  await run({
    type: "order.send",
    orderId: order.id,
    expectedVersion: 1,
    items: [{ productId: product.id, quantityMilli: 1000, note: "" }],
  });
  const address = await f.app.listen({ host: "127.0.0.1", port: 0 });
  f.config.APP_ORIGIN = address;
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  await page.goto(address);
  await page.getByLabel("Usuário", { exact: true }).fill("user0");
  await page.getByLabel("Senha ou PIN").fill("test-password-123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByRole("button", { name: /Mesa 9/ }).click();
  await page.getByText("Receber e encerrar comanda", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  for (const [label, value] of [
    ["Dinheiro recebido (R$)", "30"],
    ["Cartão externo (R$)", "20"],
    ["PIX externo (R$)", "10"],
    ["Fiado (R$)", "50"],
    ["Referência externa do cartão", "NSU-CARD-123"],
    ["Referência externa do PIX", "E2E-PIX-123"],
  ])
    await dialog.getByLabel(label, { exact: true }).fill(value);
  await dialog.getByLabel("Cliente para fiado").selectOption(customer.id);
  await dialog
    .getByLabel("Confirmei o pagamento no equipamento externo")
    .check();
  await run({
    type: "cash.move",
    kind: "suprimento",
    amountCents: 100,
    reason: "Outro terminal movimentou",
  });
  await expect(
    dialog.getByRole("button", { name: "Confirmar recebimento", exact: true }),
  ).toBeDisabled();
  await expect(dialog.getByLabel("Referência externa do PIX")).toHaveValue(
    "E2E-PIX-123",
  );
  await expect(
    dialog.getByLabel("Confirmei o pagamento no equipamento externo"),
  ).toBeChecked();
  await dialog
    .getByRole("button", { name: "Conferir caixa atualizado", exact: true })
    .click();
  const previous = (
    await f.db.pool.query("SELECT * FROM shifts WHERE closed_at IS NULL")
  ).rows[0];
  await run({
    type: "shift.close",
    shiftId: previous.id,
    expectedVersion: previous.version,
    countedCents: 10100,
    retainedCents: 10100,
    reason: "",
    handover: "",
  });
  await run({
    type: "shift.open",
    openingCents: 10100,
    previousShiftId: previous.id,
  });
  await expect(
    dialog.getByRole("button", { name: "Confirmar recebimento", exact: true }),
  ).toBeDisabled();
  await expect(
    dialog.getByLabel("Dinheiro recebido (R$)", { exact: true }),
  ).toHaveValue("30");
  await dialog
    .getByRole("button", { name: "Conferir caixa atualizado", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Confirmar recebimento", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  const sale = (await f.db.pool.query("SELECT * FROM sales")).rows[0];
  if (sale.shift_id === previous.id) throw Error("Venda foi para turno antigo");
  await page.getByRole("tab", { name: "Fiado", exact: true }).click();
  await page
    .getByRole("button", { name: "Receber fiado", exact: true })
    .click();
  await page
    .getByRole("button", { name: /Receber de Diogo Financeiro/ })
    .click();
  await page.getByLabel("Valor recebido", { exact: true }).fill("15");
  await page.getByRole("combobox", { name: /Forma/ }).selectOption("pix");
  await page
    .getByLabel("Referência externa (cartão/PIX)", { exact: true })
    .fill("E2E-DEBT-123");
  await page.getByLabel("Confirmei o pagamento no equipamento externo").check();
  await run({
    type: "cash.move",
    kind: "suprimento",
    amountCents: 100,
    reason: "Outra movimentação externa",
  });
  await expect(
    page.getByRole("button", { name: "Confirmar recebimento", exact: true }),
  ).toBeDisabled();
  await expect(page.getByLabel("Valor recebido", { exact: true })).toHaveValue(
    "15",
  );
  await page
    .getByRole("button", { name: "Conferir caixa atualizado", exact: true })
    .click();
  await expect(
    page.getByLabel("Referência externa (cartão/PIX)", { exact: true }),
  ).toHaveValue("E2E-DEBT-123");
  await expect(
    page.getByLabel("Confirmei o pagamento no equipamento externo"),
  ).toBeChecked();
  await page
    .getByRole("button", { name: "Confirmar recebimento", exact: true })
    .click();
  await expect(page.getByLabel("Valor recebido", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("tab", { name: "Caixa", exact: true }).click();
  await page
    .getByRole("button", { name: "Registrar movimento", exact: true })
    .click();
  await page.getByLabel("Valor em reais", { exact: true }).fill("2");
  await page.getByLabel("Motivo", { exact: true }).fill("Retirada de ensaio");
  const old = (
    await f.db.pool.query("SELECT * FROM shifts WHERE closed_at IS NULL")
  ).rows[0];
  await run({
    type: "shift.close",
    shiftId: old.id,
    expectedVersion: old.version,
    countedCents: 12200,
    retainedCents: 12200,
    reason: "",
    handover: "",
  });
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { name: "Registrar movimento", exact: true }),
  ).toBeDisabled();
  await expect(page.getByLabel("Motivo", { exact: true })).toHaveValue(
    "Retirada de ensaio",
  );
  await run({
    type: "shift.open",
    openingCents: 12200,
    previousShiftId: old.id,
  });
  await page
    .getByRole("button", { name: "Conferir caixa atualizado", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Registrar movimento", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("tab", { name: "Gestão", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "Conferência dos recebimentos",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByText("E2E-DEBT-123", { exact: false })).toBeVisible();
  const table = page.getByRole("table");
  await expect(table.locator("tfoot")).toContainText(/65,00/);
  await mkdir(".validation", { recursive: true });
  await page.screenshot({
    path: ".validation/financial-phase-desktop.png",
    fullPage: true,
  });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Recebimentos (CSV)" }).click();
  const download = await downloadPromise;
  await download.saveAs(".validation/financial-phase-receipts.csv");
  await page.getByRole("tab", { name: "Vendas", exact: true }).click();
  await expect(page.getByText(/Referência: NSU-CARD-123/)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  if (
    !(await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ))
  )
    throw Error("Overflow horizontal");
  await page.screenshot({
    path: ".validation/financial-phase-mobile.png",
    fullPage: true,
  });
  await writeFile(
    ".validation/financial-phase-browser.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        checks: [
          "turno movimentado",
          "turno substituído",
          "misto com troco",
          "referências e aprovação preservadas",
          "recebimento separado",
          "movimento preservado após fechar turno",
          "relatório e CSV",
          "mobile",
        ],
      },
      null,
      2,
    ),
  );
  console.log("Conferência financeira: jornada real aprovada.");
} catch (error) {
  await mkdir(".validation", { recursive: true });
  const page = browser.contexts()[0]?.pages()[0];
  if (page)
    await page
      .screenshot({
        path: ".validation/financial-phase-failure.png",
        fullPage: true,
      })
      .catch(() => {});
  throw error;
} finally {
  await browser.close();
  await f.close();
}
