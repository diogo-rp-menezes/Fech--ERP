import { chromium, expect } from "playwright/test";
import { fixture, reviewTestCommand } from "../tests/helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
const f = await fixture(),
  service = new OperationService(f.db);
const run = async (
  command: Parameters<OperationService["execute"]>[1]["command"],
) => {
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
const fieldLayouts: unknown[] = [];
try {
  const customer = await run({
    type: "customer.create",
    name: "Diogo Souza",
    phone: "11999999999",
    creditLimitCents: 10000,
  });
  await run({
    type: "customer.create",
    name: "Ana Lima",
    phone: "11888888888",
    creditLimitCents: 5000,
  });
  const product = await run({
    type: "product.create",
    name: "Água de ensaio",
    priceCents: 1000,
    costCents: 200,
    unit: "UN",
    stockControl: false,
  });
  const order = await run({ type: "order.open", tableNumber: 1 });
  await run({
    type: "order.send",
    orderId: order.id,
    expectedVersion: 1,
    items: [{ productId: product.id, quantityMilli: 1000, note: "" }],
  });
  await run({ type: "shift.open", openingCents: 0 });
  await run({
    type: "sale.pay",
    orderId: order.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    customerId: customer.id,
    payments: [{ method: "fiado", amountCents: 1000, reference: "" }],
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
  await page.getByRole("tab", { name: "Fiado", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Selecione um cliente", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Receber fiado", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Valor recebido", { exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByLabel("Nome", { exact: true })).toHaveCount(0);
  const captureFields = async (mode: string) => {
    const editor = page.getByRole("dialog");
    for (const size of [
      { width: 1440, height: 900 },
      { width: 600, height: 760 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await expect(
        editor.getByRole("button", {
          name: mode === "create" ? "Cadastrar cliente" : "Salvar cliente",
          exact: true,
        }),
      ).toBeInViewport();
      expect(
        await editor.evaluate(
          (element) => element.scrollWidth <= element.clientWidth + 1,
        ),
      ).toBe(true);
      const limit = (await editor.locator('[name="limit"]').boundingBox())!;
      const phone = (await editor.locator('[name="phone"]').boundingBox())!;
      const email = (await editor.locator('[name="email"]').boundingBox())!;
      if (size.width === 1440) {
        expect(Math.abs(limit.y - phone.y)).toBeLessThan(1);
        expect(Math.abs(phone.y - email.y)).toBeLessThan(1);
        expect(limit.width).toBeLessThan(phone.width);
        expect(phone.width).toBeLessThan(email.width);
      } else if (size.width === 600) {
        expect(Math.abs(limit.y - phone.y)).toBeLessThan(1);
        expect(email.y).toBeGreaterThan(phone.y);
      } else {
        expect(phone.y).toBeGreaterThan(limit.y);
        expect(email.y).toBeGreaterThan(phone.y);
      }
      fieldLayouts.push({ mode, viewport: size, limit, phone, email });
      await page.screenshot({
        path: `.validation/customer-fields-${mode}-${size.width}.png`,
      });
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await editor.locator('[name="name"]').focus();
    for (const name of [
      "limit",
      "phone",
      "email",
      "notes",
      ...(mode === "edit" ? ["active"] : []),
    ]) {
      await page.keyboard.press("Tab");
      await expect(editor.locator(`[name="${name}"]`)).toBeFocused();
    }
  };
  await page.getByRole("button", { name: "Novo cliente", exact: true }).click();
  await captureFields("create");
  const createPhone = page.getByLabel("Telefone com DDD", { exact: true });
  const limit = page.getByLabel("Limite (R$)", { exact: true });
  await expect(limit).toHaveValue("0,00");
  await createPhone.pressSequentially("61981490156");
  await expect(createPhone).toHaveValue("(61) 98149-0156");
  await createPhone.press("Backspace");
  await expect(createPhone).toHaveValue("(61) 9814-9015");
  await createPhone.pressSequentially("6");
  await expect(createPhone).toHaveValue("(61) 98149-0156");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const paste = async (text: string) => {
    await page.evaluate((text) => navigator.clipboard.writeText(text), text);
    await page.keyboard.press("Control+V");
  };
  await createPhone.focus();
  await createPhone.press("Control+A");
  await paste("+55 (61) 3222-1234");
  await expect(createPhone).toHaveValue("(61) 3222-1234");
  await createPhone.press("Control+A");
  await paste("619814901567");
  await expect(createPhone).toHaveValue("619814901567");
  await limit.fill("100");
  await limit.press("Tab");
  await expect(limit).toHaveValue("100,00");
  await expect(createPhone).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Nome", { exact: true }).fill("Ensaio inválido");
  await page
    .getByRole("button", { name: "Cadastrar cliente", exact: true })
    .click();
  expect(
    (await f.db.pool.query("SELECT count(*)::int AS n FROM customers")).rows[0]
      .n,
  ).toBe(2);
  await limit.fill("100,001");
  await createPhone.fill("61");
  await createPhone.press("Tab");
  await expect(limit).toHaveAttribute("aria-invalid", "true");
  await expect(createPhone).toHaveAttribute("aria-invalid", "true");
  await page
    .getByRole("button", { name: "Cadastrar cliente", exact: true })
    .click();
  expect(
    (await f.db.pool.query("SELECT count(*)::int AS n FROM customers")).rows[0]
      .n,
  ).toBe(2);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      page.getByRole("button", { name: "Cadastrar cliente", exact: true }),
    ).toBeInViewport();
    await page.screenshot({
      path: `.validation/customer-masks-invalid-${width}.png`,
    });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel("Nome", { exact: true }).fill("Cliente telefone fixo");
  await createPhone.fill("6132221234");
  await limit.fill("100");
  await limit.press("Tab");
  await expect(createPhone).toHaveValue("(61) 3222-1234");
  await expect(limit).toHaveValue("100,00");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({
      path: `.validation/customer-masks-corrected-${width}.png`,
    });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole("button", { name: "Cadastrar cliente", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(
    (
      await f.db.pool.query(
        "SELECT phone,credit_limit_cents FROM customers WHERE name='Cliente telefone fixo'",
      )
    ).rows[0],
  ).toEqual({ phone: "6132221234", credit_limit_cents: 10000 });
  await page.getByLabel("Buscar clientes").fill("Diogo");
  await page
    .getByRole("button", { name: /Selecionar cliente Diogo Souza/ })
    .click();
  await page
    .getByRole("button", { name: "Editar cliente", exact: true })
    .click();
  await captureFields("edit");
  const phone = page.getByLabel("Telefone do cliente", { exact: true });
  await expect(phone).toHaveValue("(11) 99999-9999");
  // Apagar a pontuação remove o dígito vizinho, mantendo a janela protegida.
  await phone.focus();
  await phone.evaluate((el: HTMLInputElement) => el.setSelectionRange(5, 5));
  await phone.press("Backspace");
  await expect(phone).toHaveValue("(19) 9999-9999");
  await page.keyboard.press("Escape");
  await expect(
    page.getByText("Descartar alterações desta janela?", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Continuar editando", exact: true })
    .click();
  await phone.fill("61981490156");
  await phone.evaluate((el: HTMLInputElement) => el.setSelectionRange(10, 10));
  await phone.press("Delete");
  await expect(phone).toHaveValue("(61) 9814-9156");
  await phone.fill("61981490156");
  await phone.evaluate((el: HTMLInputElement) => el.setSelectionRange(5, 10));
  await phone.pressSequentially("3222");
  await expect(phone).toHaveValue("(61) 3222-0156");
  await limit.fill("100");
  await limit.press("Tab");
  await expect(limit).toHaveValue("100,00");
  await limit.focus();
  await limit.press("Control+A");
  await paste("R$ 1.234,56");
  await limit.press("Tab");
  await expect(limit).toHaveValue("1.234,56");
  await limit.focus();
  await expect(limit).toHaveValue("1.234,56");
  await limit.evaluate((el: HTMLInputElement) => el.setSelectionRange(2, 3));
  await limit.pressSequentially("9");
  await limit.press("Tab");
  await expect(limit).toHaveValue("1.934,56");
  await limit.fill("1.234,56");
  await page.getByLabel("Nome do cliente", { exact: true }).fill("Diogo Silva");
  await page
    .getByLabel("Telefone do cliente", { exact: true })
    .fill("(11) 98888-7777");
  await page
    .getByLabel("E-mail do cliente", { exact: true })
    .fill("diogo@example.test");
  await page
    .getByLabel("Observações do cliente", { exact: true })
    .fill("Contato pela manhã.\nPreferência de mesa: varanda.");
  await page
    .getByRole("button", { name: "Salvar cliente", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Diogo Silva", exact: true }),
  ).toBeVisible();
  const edited = (
    await f.db.pool.query(
      "SELECT phone,email,notes,credit_limit_cents FROM customers WHERE id=$1",
      [customer.id],
    )
  ).rows[0];
  expect(edited.phone).toBe("11988887777");
  expect(edited.credit_limit_cents).toBe(123456);
  expect(edited.email).toBe("diogo@example.test");
  expect(edited.notes.replaceAll("\r\n", "\n")).toBe(
    "Contato pela manhã.\nPreferência de mesa: varanda.",
  );
  for (const query of [
    "11988887777",
    "(11) 98888-7777",
    "98888-7777",
    "Diogo",
    "diogo@example.test",
  ]) {
    await page.getByLabel("Buscar clientes").fill(query);
    await expect(
      page.getByRole("button", { name: /Selecionar cliente Diogo Silva/ }),
    ).toBeVisible();
  }
  await expect(
    page.getByRole("button", { name: /Selecionar cliente Diogo Silva/ }),
  ).toContainText("(11) 98888-7777");
  await page.getByLabel("Buscar clientes").fill("Diogo");
  await mkdir(".validation", { recursive: true });
  await page.screenshot({
    path: ".validation/customers-selection-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Receber fiado", exact: true })
    .click();
  await page.getByRole("button", { name: /Receber de Diogo Silva/ }).click();
  await expect(
    page.getByRole("heading", { name: "Receber de Diogo Silva", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Nome do cliente", { exact: true })).toHaveCount(
    0,
  );
  await page.getByLabel("Valor recebido", { exact: true }).fill("4");
  await page.screenshot({
    path: ".validation/customers-receipt-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: ".validation/customers-receipt-mobile.png",
    fullPage: true,
  });
  await page.evaluate(async () => {
    const state = await (await fetch("/v1/state")).json();
    const customer = state.customers.find(
      (c: { name: string }) => c.name === "Diogo Silva",
    );
    const r = await fetch("/v1/commands", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Fecho-Request": "1" },
      body: JSON.stringify({
        commandId: crypto.randomUUID(),
        command: {
          type: "credit.receive",
          shiftId: state.shifts.find(
            (s: { closed_at: string | null }) => !s.closed_at,
          ).id,
          expectedShiftVersion: state.shifts.find(
            (s: { closed_at: string | null }) => !s.closed_at,
          ).version,
          customerId: customer.id,
          expectedVersion: customer.version,
          amountCents: 200,
          method: "dinheiro",
          reference: "",
        },
      }),
    });
    if (!r.ok) throw Error("Recebimento concorrente falhou.");
  });
  await expect(
    page.getByText(
      "O saldo ou o cadastro mudou em outro terminal. Confira novamente antes de receber.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Confirmar recebimento", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Conferir saldo atualizado", exact: true })
    .click();
  await expect(page.getByLabel("Valor recebido", { exact: true })).toHaveValue(
    "4",
  );
  await page
    .getByRole("button", { name: "Conferir caixa atualizado", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirmar recebimento", exact: true })
    .click();
  await expect
    .poll(
      async () =>
        (
          await f.db.pool.query(
            "SELECT debt_cents FROM customers WHERE id=$1",
            [customer.id],
          )
        ).rows[0].debt_cents,
    )
    .toBe(400);
  await expect(page.getByLabel("Valor recebido", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: /Receber de Diogo Silva/ }).click();
  await page.evaluate(async () => {
    const state = await (await fetch("/v1/state")).json();
    const shift = state.shifts.find(
      (s: { closed_at: string | null }) => !s.closed_at,
    );
    const r = await fetch("/v1/commands", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Fecho-Request": "1" },
      body: JSON.stringify({
        commandId: crypto.randomUUID(),
        command: {
          type: "shift.close",
          shiftId: shift.id,
          expectedVersion: shift.version,
          countedCents: 600,
          retainedCents: 0,
          reason: "",
          handover: "",
        },
      }),
    });
    if (!r.ok) throw Error("Fechamento do caixa do ensaio falhou.");
  });
  await expect(
    page.getByText(
      "Abra um turno na seção Caixa antes de registrar o recebimento.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Confirmar recebimento", exact: true }),
  ).toBeDisabled();
  await writeFile(
    ".validation/customer-ui-result.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        explicitCustomerSelection: true,
        editingSeparateFromReceiving: true,
        receiptAlwaysDiscoverable: true,
        partialReceiptCents: 400,
        remainingDebtCents: 400,
        concurrentReceiptCents: 200,
        staleReceiptBlocked: true,
        closedShiftBlocked: true,
        mobileOverflow: false,
        proportionalFieldLayouts: fieldLayouts,
        tabOrderPreserved: true,
        multilineNotesPersisted: true,
        phoneMasks: {
          landline: true,
          mobile: true,
          actualClipboardPaste: true,
          excessDigitsPreserved: true,
          midStringEdit: true,
          punctuationDeletionDirtyGuard: true,
          canonicalSaved: "11988887777",
          formattedSearch: true,
        },
        limitMask: {
          integerMeansReais: true,
          groupedPaste: true,
          midStringEdit: true,
          invalidPrecisionBlocked: true,
          savedCents: 123456,
        },
      },
      null,
      2,
    ),
  );
  console.log(
    "Clientes: seleção, edição separada, recebimento parcial e largura móvel aprovados.",
  );
} finally {
  await browser.close();
  await f.close();
}
