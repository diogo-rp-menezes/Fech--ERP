import { randomUUID } from "node:crypto";
import { chromium, expect } from "playwright/test";
import { fixture } from "../tests/helpers.js";
import {
  buyer,
  classifFile,
  purchaseXml,
  testGtin,
} from "../tests/fiscal-operation-fixtures.js";
import { businessDate } from "../shared/domain.js";
import { OperationService } from "../server/services/operationService.js";

const f = await fixture();
try {
  const service = new OperationService(f.db);
  await service.execute(f.actors.Gerente, {
    commandId: randomUUID(),
    command: {
      type: "site.configure",
      name: "Loja de teste",
      issuerCnpj: buyer,
    },
  });
  const product = await service.execute(f.actors.Gerente, {
    commandId: randomUUID(),
    command: {
      type: "product.create",
      name: "Água fiscal",
      unit: "UN",
      kind: "revenda",
      priceCents: 600,
      costCents: 100,
      stockControl: false,
    },
  });
  const address = await f.app.listen({ host: "127.0.0.1", port: 0 });
  f.config.APP_ORIGIN = address;
  const browser = await chromium.launch(
    process.env.FECHO_BROWSER_CHANNEL
      ? { channel: process.env.FECHO_BROWSER_CHANNEL }
      : {},
  );
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 768 },
    });
    const date = businessDate(new Date());
    await page.goto(address);
    await page.getByLabel("Usuário", { exact: true }).fill("user0");
    await page.getByLabel("Senha ou PIN").fill("test-password-123");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.getByRole("tab", { name: "Cadastros", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Laboratório" })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Simular classificação fiscal" }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Dados fiscais", exact: true })
      .click();
    await expect(
      page.getByRole("combobox", { name: "Mercadoria", exact: true }),
    ).toHaveValue(product.id);
    await page.getByRole("button", { name: "Carregar tabela NCM" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("JSON do Classif").setInputFiles({
      name: "referencia-teste.json",
      mimeType: "application/json",
      buffer: Buffer.from(classifFile(date)),
    });
    await dialog
      .getByRole("button", { name: "Carregar referência NCM" })
      .click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByText(/Classif de .*Referência fictícia de teste/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Editar dados fiscais" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Buscar no Classif").fill("agua");
    await dialog.getByRole("button", { name: "Consultar NCM" }).click();
    await dialog
      .getByRole("button", { name: "22011000 · Águas minerais" })
      .click();
    await dialog.getByLabel("GTIN comercial").fill(testGtin);
    await dialog.getByLabel("Situação do CEST").selectOption("informed");
    await dialog.getByLabel("CEST", { exact: true }).fill("0300504");
    await dialog.getByLabel("Origem da mercadoria").selectOption("0");
    await dialog.getByLabel("Unidade tributável").fill("UN");
    await dialog
      .getByLabel("Quantidade tributável por unidade comercial")
      .fill("1");
    await dialog
      .getByRole("button", { name: "Salvar rascunho fiscal" })
      .click();
    await page.getByRole("button", { name: "Aprovar cadastro fiscal" }).click();
    await dialog
      .getByLabel("Referência da revisão fiscal")
      .fill("Revisão de teste");
    await dialog.getByRole("button", { name: "Confirmar aprovação" }).click();
    await expect(page.getByText(/Cadastro aprovado em vigor/)).toBeVisible();
    await expect(page.getByText("22011000", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Compras fiscais" }).click();
    await page.getByRole("button", { name: "Importar XML de compra" }).click();
    await dialog.getByLabel("XML da nota de compra").setInputFiles({
      name: "compra-teste.xml",
      mimeType: "text/xml",
      buffer: Buffer.from(purchaseXml(date)),
    });
    await dialog.getByRole("button", { name: "Importar nota" }).click();
    await expect(
      page.getByText("Correspondência encontrada no cadastro vigente."),
    ).toBeVisible();
    await expect(page.getByText("Requer conferência manual.")).toBeVisible();
    await page.getByLabel("Exibir itens").selectOption("exceptions");
    await expect(
      page.getByText("Correspondência encontrada no cadastro vigente."),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Conferir item", exact: true })
      .click();
    await dialog.getByLabel("Produto da loja").selectOption(product.id);
    await dialog
      .getByLabel("Justificativa da conferência")
      .fill("Caixa verificada manualmente");
    await dialog.getByRole("button", { name: "Salvar conferência" }).click();
    await expect(page.getByText("Nenhum item neste filtro.")).toBeVisible();
    await page.getByLabel("Exibir itens").selectOption("all");
    await expect(
      page.getByText("Unidade comercial diferente da unidade do produto."),
    ).toBeVisible();
    process.stdout.write(
      "Cadastro fiscal, compra com dois itens e revisão de exceção validados no Chromium.\n",
    );
  } finally {
    await browser.close();
  }
} finally {
  await f.close();
}
