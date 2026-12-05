import { chromium, expect } from "playwright/test";
import { pickProduct } from "./product-picker.js";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { fixture, reviewTestCommand } from "../tests/helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { randomUUID } from "node:crypto";
const f = await fixture();
const browser = await chromium.launch(
  process.env.FECHO_BROWSER_CHANNEL
    ? { channel: process.env.FECHO_BROWSER_CHANNEL }
    : {},
);
const service = new OperationService(f.db);
const command = async (
  c: Parameters<OperationService["execute"]>[1]["command"],
) => {
  const commandId = randomUUID();
  return service.execute(f.actors.Gerente, {
    commandId,
    command: await reviewTestCommand(f.db, c, commandId),
  });
};
const output = fileURLToPath(new URL("../.validation/", import.meta.url));
await mkdir(output, { recursive: true });
try {
  const p = await command({
    type: "product.create",
    name: "Água da casa",
    priceCents: 1000,
    costCents: 200,
    unit: "UN",
    stockControl: true,
  });
  await command({
    type: "stock.adjust",
    productId: p.id,
    expectedVersion: 1,
    kind: "entrada",
    quantityMilli: 10000,
    reason: "Estoque de ensaio",
  });
  const address = await f.app.listen({ host: "127.0.0.1", port: 0 });
  f.config.APP_ORIGIN = address;
  const front = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const kitchen = await browser.newContext({
    viewport: { width: 768, height: 1024 },
  });
  const externalRequests: string[] = [];
  const errors: string[] = [];
  for (const context of [front, kitchen]) {
    // WAN indisponível: apenas o endereço local continua acessível.
    await context.route("**/*", async (route) => {
      if (!route.request().url().startsWith(address)) {
        externalRequests.push(route.request().url());
        await route.abort();
      } else await route.continue();
    });
    context.on("page", (page) =>
      page.on("pageerror", (e) => errors.push(e.message)),
    );
  }
  const pos = await front.newPage();
  const kds = await kitchen.newPage();
  async function login(page: typeof pos, username: string) {
    await page.goto(address);
    await page.getByLabel("Usuário", { exact: true }).fill(username);
    await page.getByLabel("Senha ou PIN").fill("test-password-123");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Trocar operador" }),
    ).toBeVisible();
  }
  await login(pos, "user0");
  await login(kds, "user3");
  await pos.getByRole("tab", { name: "Caixa", exact: true }).click();
  await pos.getByRole("button", { name: "Abrir caixa", exact: true }).click();
  await pos.getByLabel("Fundo contado em reais").fill("100");
  await pos
    .getByRole("dialog")
    .getByRole("button", { name: "Abrir caixa", exact: true })
    .click();
  await expect(pos.getByText("Turno aberto", { exact: true })).toBeVisible();
  await pos.getByRole("tab", { name: "Salão", exact: true }).click();
  await pos.getByLabel("Número da mesa").fill("3");
  await pos.getByRole("button", { name: "Abrir comanda" }).click();
  await pos.getByRole("button", { name: /Mesa 3/ }).click();
  await pickProduct(pos, "Água da casa", "2", "Sem gelo");
  // O servidor confirma, mas a resposta se perde. Repetição usa a mesma identidade.
  await pos.route(
    "**/v1/commands",
    async (route) => {
      await route.fetch();
      await route.abort("failed");
    },
    { times: 1 },
  );
  const sentAt = Date.now();
  await pos.getByRole("button", { name: "Enviar pedido à cozinha" }).click();
  await expect(kds.getByText("2 × Água da casa")).toBeVisible({
    timeout: 2000,
  });
  const kdsElapsedMs = Date.now() - sentAt;
  if (kdsElapsedMs > 2000) throw Error("KDS ultrapassou 2 segundos no ensaio.");
  await expect(
    pos.getByText("Confirmação pendente: Envio do pedido"),
  ).toBeVisible();
  await expect(
    pos.getByRole("button", { name: "Conferir pedido pendente" }),
  ).toBeEnabled({ timeout: 10000 });
  await pos.getByRole("button", { name: "Conferir pedido pendente" }).click();
  await expect(pos.getByText("Rascunho · ainda não enviado")).toHaveCount(0);
  await expect(kds.getByText("2 × Água da casa")).toBeVisible({
    timeout: 2500,
  });
  await kds.getByRole("button", { name: "Iniciar preparo" }).click();
  await kds.getByRole("button", { name: "Marcar pronto" }).click();
  await pos.getByRole("tab", { name: "Cozinha", exact: true }).click();
  await pos.getByRole("button", { name: "Confirmar entrega" }).click();
  await pos.getByRole("tab", { name: "Salão", exact: true }).click();
  await pos.getByText("Receber e encerrar comanda", { exact: true }).click();
  await pos.getByLabel("Dinheiro recebido (R$)", { exact: true }).fill("25");
  await pos.getByRole("button", { name: "Confirmar recebimento" }).click();
  await expect(pos.getByRole("button", { name: /Mesa 3/ })).toHaveCount(0);
  await pos.getByRole("tab", { name: "Caixa", exact: true }).click();
  await pos
    .getByRole("button", { name: "Conferir e fechar caixa", exact: true })
    .click();
  await pos.getByLabel("Dinheiro contado em reais").fill("120");
  await command({
    type: "cash.move",
    kind: "suprimento",
    amountCents: 100,
    reason: "Movimento durante contagem",
  });
  await expect
    .poll(
      async () =>
        await pos.evaluate(async () => {
          const r = await fetch("/v1/state");
          return (await r.json()).shifts[0].version;
        }),
    )
    .toBe(3);
  // Aguarda a visão da interface atualizar também; ela não pode validar a contagem antiga com a nova versão.
  await pos.waitForTimeout(700);
  await pos.getByRole("button", { name: "Confirmar fechamento" }).click();
  await expect(pos.getByRole("dialog").getByRole("alert")).toContainText(
    "registro mudou",
  );
  await expect(pos.getByLabel("Dinheiro contado em reais")).toHaveValue("120");
  await pos.getByRole("button", { name: "Iniciar nova contagem" }).click();
  await pos.getByLabel("Dinheiro contado em reais").fill("121");
  await pos.getByRole("button", { name: "Confirmar fechamento" }).click();
  await expect(pos.getByRole("dialog")).toHaveCount(0);
  await pos.getByRole("tab", { name: "Conferência", exact: true }).click();
  await expect(pos.getByText(/Contado R\$\s?121,00/)).toBeVisible();
  await pos.getByRole("button", { name: "Abrir conferência" }).first().click();
  await expect(pos.getByRole("dialog").getByText(/Fechamento original/)).toBeVisible();
  await pos.getByRole("dialog").getByRole("button", { name: "Fechar" }).click();
  await pos.getByRole("tab", { name: "Cadastros", exact: true }).click();
  await pos.getByRole("button", { name: "Editar produto", exact: true }).first().click();
  const edit = pos.getByRole("dialog");
  await edit.getByLabel("Preço em reais", { exact: true }).fill("12");
  let product = (
    await f.db.pool.query("SELECT * FROM products WHERE id=$1", [p.id])
  ).rows[0];
  await command({
    type: "product.update",
    productId: p.id,
    expectedVersion: product.version,
    name: product.name,
    priceCents: 2400,
    costCents: product.cost_cents,
    unit: "UN",
    stockControl: true,
    active: true,
  });
  await pos.waitForTimeout(700);
  await edit.getByRole("button", { name: "Salvar produto" }).click();
  await expect(pos.getByRole("dialog").getByRole("alert")).toContainText(
    "registro mudou",
  );
  await expect(edit.getByLabel("Preço em reais", { exact: true })).toHaveValue(
    "12",
  );
  await expect
    .poll(
      async () =>
        (
          await f.db.pool.query(
            "SELECT price_cents FROM products WHERE id=$1",
            [p.id],
          )
        ).rows[0].price_cents,
    )
    .toBe(2400);
  await pos
    .getByRole("dialog")
    .getByRole("button", { name: "Cancelar", exact: true })
    .click();
  await pos
    .getByRole("button", { name: "Descartar alterações", exact: true })
    .click();
  await pos
    .getByRole("button", { name: "Entrada, contagem ou perda", exact: true })
    .first()
    .click();
  const adjustment = pos.getByRole("dialog");
  await adjustment.getByRole("combobox").selectOption("contagem");
  await adjustment.getByLabel("Quantidade em UN", { exact: true }).fill("0");
  await adjustment
    .getByLabel("Motivo ou documento de origem")
    .fill("Contagem de ensaio");
  product = (
    await f.db.pool.query("SELECT * FROM products WHERE id=$1", [p.id])
  ).rows[0];
  await command({
    type: "stock.adjust",
    productId: p.id,
    expectedVersion: product.version,
    kind: "entrada",
    quantityMilli: 1000,
    reason: "Entrada durante contagem",
  });
  await pos.waitForTimeout(700);
  await adjustment.getByRole("button", { name: "Confirmar ajuste" }).click();
  await expect(pos.getByRole("dialog").getByRole("alert")).toContainText(
    "registro mudou",
  );
  await expect(
    adjustment.getByLabel("Quantidade em UN", { exact: true }),
  ).toHaveValue("0");
  product = (
    await f.db.pool.query("SELECT * FROM products WHERE id=$1", [p.id])
  ).rows[0];
  if (product.quantity !== "9.000")
    throw Error("Contagem obsoleta alterou saldo.");
  await command({
    type: "stock.adjust",
    productId: p.id,
    expectedVersion: product.version,
    kind: "perda",
    quantityMilli: 1000,
    reason: "Retirada da unidade de ensaio",
  });
  await pos
    .getByRole("dialog")
    .getByRole("button", { name: "Cancelar", exact: true })
    .click();
  await pos
    .getByRole("button", { name: "Descartar alterações", exact: true })
    .click();
  await pos.getByRole("tab", { name: "Gestão", exact: true }).click();
  await expect(
    pos.getByRole("heading", { name: "Conferência dos recebimentos" }),
  ).toBeVisible();
  await pos.getByRole("tab", { name: "Vendas", exact: true }).click();
  await expect(
    pos.getByRole("heading", { name: "Vendas e documentos externos" }),
  ).toBeVisible();
  await pos.screenshot({
    path: output + "/gestao-desktop.png",
    fullPage: true,
  });
  await pos.setViewportSize({ width: 390, height: 844 });
  await pos.screenshot({ path: output + "/gestao-mobile.png", fullPage: true });
  const overflow = await pos.evaluate(
    () => document.documentElement.scrollWidth > innerWidth,
  );
  if (overflow) throw Error("Overflow horizontal na página móvel.");
  if (errors.length) throw Error(errors.join("\n"));
  if (externalRequests.length)
    throw Error("Dependências externas: " + externalRequests.join(","));
  const counts = (
    await f.db.pool.query(
      "SELECT (SELECT count(*)::int FROM sales) AS sales,(SELECT count(*)::int FROM tickets) AS tickets,(SELECT quantity FROM products LIMIT 1) AS stock",
    )
  ).rows[0];
  if (counts.sales !== 1 || counts.tickets !== 1 || counts.stock !== "8.000")
    throw Error("Reenvio duplicou efeitos: " + JSON.stringify(counts));
  await writeFile(
    output + "/browser-result.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        contexts: 2,
        wanRequests: externalRequests.length,
        responseLostRetry: true,
        kdsElapsedMs,
        staleFormsRejected: ["shift.close", "product.update", "stock.adjust"],
        counts,
        mobileOverflow: overflow,
        errors,
      },
      null,
      2,
    ),
  );
  process.stdout.write(
    "Navegador: dois contextos, WAN bloqueada, perda de resposta/reenvio, KDS, venda, caixa e reflow aprovados.\n",
  );
} finally {
  await browser.close();
  await f.close();
}
