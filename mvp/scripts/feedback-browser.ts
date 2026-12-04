import { chromium, expect } from "playwright/test";
import { pickProduct } from "./product-picker.js";
import { fixture, reviewTestCommand } from "../tests/helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
const f = await fixture(undefined, "training"),
  service = new OperationService(f.db, "training");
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
try {
  await run({
    type: "product.create",
    name: "Produto de ensaio",
    priceCents: 1000,
    costCents: 200,
    unit: "UN",
    stockControl: false,
  });
  const initial = await run({ type: "shift.open", openingCents: 50000 });
  await run({
    type: "shift.close",
    shiftId: initial.id,
    expectedVersion: 1,
    countedCents: 50000,
    retainedCents: 15000,
    reason: "",
    handover: "Fundo conferido",
  });
  const address = await f.app.listen({ host: "127.0.0.1", port: 0 });
  f.config.APP_ORIGIN = address;
  const page = await browser.newPage();
  await page.goto(address);
  await page.getByLabel("Usuário", { exact: true }).fill("user0");
  await page.getByLabel("Senha ou PIN").fill("test-password-123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByRole("tab", { name: "Caixa", exact: true }).click();
  await page.getByRole("button", { name: "Abrir caixa", exact: true }).click();
  await expect(page.getByLabel("Fundo contado em reais")).toHaveValue("150,00");
  await page.getByLabel("Conferi o fundo recebido desta passagem").check();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Abrir caixa", exact: true })
    .click();
  await expect(page.getByText("Turno aberto", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Salão", exact: true }).click();
  await page.getByLabel("Número da mesa").fill("1");
  await page
    .getByRole("button", { name: "Abrir comanda", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Nova comanda nesta mesa", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: /Mesa 1 · Comanda #/ }),
  ).toHaveCount(2);
  await page
    .getByRole("button", { name: /Mesa 1 · Comanda #/ })
    .last()
    .click();
  await expect(
    page.getByRole("heading", { name: /Mesa 1 · Comanda #/ }),
  ).toBeVisible();
  await pickProduct(page, "Produto de ensaio");
  await page.getByRole("button", { name: "Enviar pedido à cozinha" }).click();
  await expect(page.getByText("Rascunho · ainda não enviado")).toHaveCount(0);
  await pickProduct(page, "Produto de ensaio");
  await expect(
    page.getByRole("button", {
      name: "Receber e encerrar comanda",
      exact: true,
    }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Remover", exact: true }).click();
  await page
    .getByRole("button", { name: "Receber e encerrar comanda", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Dinheiro recebido (R$)", { exact: true }).fill("20");
  await expect(dialog.getByRole("status")).toContainText(/Troco.*10,00/);
  await page.evaluate(async () => {
    const state = await (await fetch("/v1/state")).json();
    const order = state.orders.find(
      (o: { items: unknown[] }) => o.items.length > 0,
    );
    const response = await fetch("/v1/commands", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Fecho-Request": "1" },
      body: JSON.stringify({
        commandId: crypto.randomUUID(),
        command: {
          type: "order.customer",
          orderId: order.id,
          expectedVersion: order.version,
          customerId: null,
        },
      }),
    });
    if (!response.ok)
      throw Error("Não foi possível simular alteração concorrente.");
  });
  await expect(
    dialog.getByText(
      "A conta mudou em outro terminal. Volte à comanda e confira novamente.",
    ),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Confirmar recebimento", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  if (
    await dialog
      .getByRole("button", { name: "Descartar dados e voltar", exact: true })
      .count()
  )
    await dialog
      .getByRole("button", { name: "Descartar dados e voltar", exact: true })
      .click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("button", { name: "Receber e encerrar comanda", exact: true })
    .click();
  await dialog.getByLabel("Dinheiro recebido (R$)", { exact: true }).fill("20");
  await dialog
    .getByRole("button", { name: "Confirmar recebimento", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Mesa 1 · Comanda #/ }),
  ).toHaveCount(1);
  await page.getByRole("tab", { name: "Fiado", exact: true }).click();
  await page.getByRole("button", { name: "Novo cliente", exact: true }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Maria do ensaio");
  await page.getByLabel("Limite (R$)", { exact: true }).fill("50");
  await page.getByRole("button", { name: "Cadastrar cliente" }).click();
  await page.getByLabel("Buscar clientes").fill("Maria");
  await page
    .getByRole("button", { name: /Selecionar cliente Maria do ensaio/ })
    .click();
  await page.getByText("Editar cliente", { exact: true }).click();
  await page.getByLabel("Limite (R$)", { exact: true }).fill("80");
  await page.evaluate(async () => {
    const state = await (await fetch("/v1/state")).json();
    const customer = state.customers.find(
      (c: { name: string }) => c.name === "Maria do ensaio",
    );
    const r = await fetch("/v1/commands", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Fecho-Request": "1" },
      body: JSON.stringify({
        commandId: crypto.randomUUID(),
        command: {
          type: "customer.update",
          customerId: customer.id,
          expectedVersion: customer.version,
          name: customer.name,
          creditLimitCents: 12000,
          active: true,
        },
      }),
    });
    if (!r.ok) throw Error("Alteração concorrente de cliente não foi aceita.");
  });
  await expect(
    page.getByText(
      "Este cadastro mudou em outro terminal. Recarregue os dados para conferir antes de salvar.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Salvar cliente", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Cancelar edição", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Descartar alterações", exact: true })
    .click();
  await page.getByText("Editar cliente", { exact: true }).click();
  await expect(page.getByLabel("Limite (R$)", { exact: true })).toHaveValue(
    "120,00",
  );
  await page.getByLabel("Limite (R$)", { exact: true }).fill("50");
  await page.getByLabel("Nome do cliente", { exact: true }).fill("Maria Silva");
  await page
    .getByRole("button", { name: "Salvar cliente", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Maria Silva", exact: true }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Laboratório", exact: true }).click();
  await page
    .getByRole("button", { name: "Produtos para ensaio", exact: true })
    .click();
  await page
    .getByLabel(
      "Quero adicionar produtos fictícios para testar esta instalação",
    )
    .check();
  await page
    .getByRole("button", { name: "Carregar produtos de ensaio" })
    .click();
  await page.getByRole("tab", { name: "Cadastros", exact: true }).click();
  await expect(
    page.getByText("ENSAIO · Água mineral", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Novo produto", exact: true }).click();
  const createProduct = page.getByRole("dialog");
  await createProduct.getByLabel("Tipo operacional").selectOption("servico");
  await expect(createProduct.getByLabel("Destino do pedido")).toHaveValue(
    "nenhum",
  );
  await expect(
    createProduct.getByLabel("Controlar saldo direto"),
  ).not.toBeChecked();
  await createProduct
    .getByRole("button", { name: "Cancelar", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Descartar alterações", exact: true })
    .click();
  const kitchen = await browser.newPage();
  await kitchen.goto(address);
  await kitchen.getByLabel("Usuário", { exact: true }).fill("user3");
  await kitchen.getByLabel("Senha ou PIN").fill("test-password-123");
  await kitchen.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByRole("tab", { name: "Salão", exact: true }).click();
  await page.getByRole("button", { name: /Mesa 1 · Comanda #/ }).click();
  await page.route(
    "**/v1/commands",
    async (route) => {
      await route.fetch();
      await route.abort("failed");
    },
    { times: 1 },
  );
  await page
    .getByLabel("Cliente cadastrado (para fiado)")
    .selectOption({ label: "Maria Silva" });
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 3000 });
  await page.getByRole("button", { name: "Conferir pedido pendente" }).click();
  await pickProduct(page, "ENSAIO · Água mineral", "2");
  await pickProduct(page, "ENSAIO · Porção preparada");
  await page.getByRole("button", { name: "Enviar pedido à cozinha" }).click();
  await expect(
    kitchen.getByText("2 × ENSAIO · Água mineral", { exact: true }),
  ).toBeVisible({ timeout: 2000 });
  await expect(
    kitchen.getByText("1 × ENSAIO · Porção preparada", { exact: true }),
  ).toBeVisible({ timeout: 2000 });
  await page
    .getByRole("button", { name: "Receber e encerrar comanda", exact: true })
    .click();
  await dialog.getByLabel("Desconto em reais").fill("2");
  await dialog.getByLabel("Incluir serviço de 10% sobre subtotal").check();
  await dialog.getByLabel("Dinheiro recebido (R$)", { exact: true }).fill("20");
  await dialog.getByLabel("Cartão externo (R$)", { exact: true }).fill("10");
  await dialog.getByLabel("Fiado (R$)", { exact: true }).fill("14,20");
  await dialog.getByLabel("Referência externa do cartão").fill("ENSAIO-NSU-1");
  await dialog
    .getByLabel("Confirmei o pagamento no equipamento externo")
    .check();
  await expect(dialog.getByRole("status")).toContainText(/Total.*44,20/);
  await mkdir(".validation", { recursive: true });
  await page.screenshot({ path: ".validation/feedback-payment-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  const financialBox = await dialog.getByRole("status").boundingBox();
  expect(
    financialBox &&
      financialBox.y >= 0 &&
      financialBox.y + financialBox.height <= 844,
  ).toBe(true);
  expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1)).toBe(
    true,
  );
  await page.screenshot({ path: ".validation/feedback-payment-mobile.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  // Fechar a janela enquanto aguarda, antes que o evento do commit retire a comanda.
  let releasePayment = () => {};
  const paymentGate = new Promise<void>((resolve) => {
    releasePayment = resolve;
  });
  await page.route(
    "**/v1/commands",
    async (route) => {
      await paymentGate;
      await route.fetch();
      await route.abort("failed");
    },
    { times: 1 },
  );
  await dialog
    .getByRole("button", { name: "Confirmar recebimento", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Confirmar recebimento", exact: true }),
  ).toBeDisabled();
  await dialog.getByRole("button", { name: "Voltar à comanda" }).click();
  await dialog
    .getByRole("button", { name: "Descartar dados e voltar", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  releasePayment();
  await expect(
    page.getByRole("button", { name: "Conferir pedido pendente" }),
  ).toBeEnabled({ timeout: 10000 });
  await page.getByRole("button", { name: "Conferir pedido pendente" }).click();
  await expect(
    page.getByRole("button", { name: /Mesa 1 · Comanda #/ }),
  ).toHaveCount(0);
  await page.getByRole("tab", { name: "Fiado", exact: true }).click();
  await page
    .getByRole("button", { name: "Receber fiado", exact: true })
    .click();
  await page.getByRole("button", { name: /Receber de Maria Silva/ }).click();
  await page.getByLabel("Valor recebido").fill("4,20");
  await page
    .getByRole("button", { name: "Confirmar recebimento", exact: true })
    .click();
  await expect
    .poll(
      async () =>
        (
          await f.db.pool.query(
            "SELECT debt_cents FROM customers WHERE name='Maria Silva'",
          )
        ).rows[0].debt_cents,
    )
    .toBe(1000);
  expect(
    (
      await f.db.pool.query(
        "SELECT quantity FROM products WHERE external_id='fecho-demo-v1:agua'",
      )
    ).rows[0].quantity,
  ).toBe("22.000");
  expect(
    (
      await f.db.pool.query(
        "SELECT quantity FROM products WHERE external_id='fecho-demo-v1:ingrediente'",
      )
    ).rows[0].quantity,
  ).toBe("4.750");
  expect(
    (await f.db.pool.query("SELECT count(*)::int n FROM sales")).rows[0].n,
  ).toBe(2);
  await page.getByRole("tab", { name: "Caixa", exact: true }).click();
  await page
    .getByRole("button", { name: "Conferir e fechar caixa", exact: true })
    .click();
  await page.getByLabel("Dinheiro contado em reais").fill("184,20");
  await page
    .getByLabel("Fundo que fica para o próximo turno em reais")
    .fill("150");
  await page.getByRole("button", { name: "Confirmar fechamento" }).click();
  await page.getByRole("button", { name: "Abrir caixa", exact: true }).click();
  await page.screenshot({
    path: ".validation/desktop-cash-reopen.png",
    fullPage: true,
  });
  await writeFile(
    ".validation/desktop-cash-reopen-dom.json",
    JSON.stringify(
      await page.locator('input[name="opening"]').evaluateAll((nodes) =>
        nodes.map((node) => ({
          html: node.outerHTML,
          parent: node.parentElement?.outerHTML,
          dialog: node.closest("dialog")?.outerHTML.slice(0, 300),
        })),
      ),
      null,
      2,
    ),
  );
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(
    page.getByRole("dialog").getByLabel("Fundo contado em reais"),
  ).toHaveValue("150,00");
  await mkdir(".validation", { recursive: true });
  await writeFile(
    ".validation/feedback-browser-result.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        twoOrdersInSameTable: true,
        retainedFundPrefilled: true,
        draftBlocksPayment: true,
        modalChange: true,
        mixedPaymentCents: 4420,
        creditRemainingCents: 1000,
        partialCreditReceipt: true,
        paymentLostResponseRetry: true,
        customerEditSearch: true,
        seedViaUI: true,
        stations: ["balcao", "cozinha"],
        finalCashCountedCents: 18420,
        retainedCents: 15000,
      },
      null,
      2,
    ),
  );
  console.log(
    "Ensaio aprovado: comandas independentes, fundo, modal, conflito, rascunho, clientes, carga, KDS, misto, fiado e repetição de pagamento.",
  );
} finally {
  await browser.close();
  await f.close();
}
