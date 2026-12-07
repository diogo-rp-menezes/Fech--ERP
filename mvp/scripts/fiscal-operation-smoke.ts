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
      page.getByRole("button", { name: "Compras fiscais" }),
    ).toHaveCount(0);

    await page.getByRole("button", { name: "Tabela NCM" }).click();
    let dialog = page.getByRole("dialog", { name: "Carregar tabela NCM" });
    await dialog.getByLabel("JSON do Classif").setInputFiles({
      name: "referencia-teste.json",
      mimeType: "application/json",
      buffer: Buffer.from(classifFile(date)),
    });
    await dialog
      .getByRole("button", { name: "Carregar referência NCM" })
      .click();
    await expect(dialog).toBeHidden();

    await page
      .getByRole("button", { name: "Editar produto", exact: true })
      .click();
    let editDialog = page.getByRole("dialog", { name: /Editar ·/ });
    await editDialog.getByRole("tab", { name: "Dados fiscais" }).click();
    await editDialog.getByLabel("Buscar no Classif").fill("agua");
    await editDialog.getByRole("button", { name: "Consultar NCM" }).click();
    const ncmDialog = page.getByRole("dialog", {
      name: "Consultar NCM no Classif",
    });
    await ncmDialog
      .getByRole("button", { name: /22011000 · Águas minerais/ })
      .click();
    await editDialog.getByLabel("GTIN comercial").fill(testGtin);
    await editDialog.getByLabel("Situação do CEST").selectOption("informed");
    await editDialog.getByLabel("CEST", { exact: true }).fill("0300504");
    await editDialog.getByLabel("Origem da mercadoria").selectOption("0");
    await editDialog.getByLabel("Unidade tributável").fill("UN");
    await editDialog
      .getByLabel("Quantidade tributável por unidade comercial")
      .fill("1");
    await editDialog
      .getByRole("button", { name: "Salvar rascunho fiscal" })
      .click();
    await expect(editDialog).toBeHidden();

    await page
      .getByRole("button", { name: "Editar produto", exact: true })
      .click();
    editDialog = page.getByRole("dialog", { name: /Editar ·/ });
    await editDialog.getByRole("tab", { name: "Dados fiscais" }).click();
    await editDialog
      .getByRole("button", { name: "Aprovar rascunho v1" })
      .click();
    const approveDialog = page.getByRole("dialog", {
      name: "Aprovar cadastro fiscal",
    });
    await approveDialog
      .getByLabel("Referência da revisão fiscal")
      .fill("Revisão de teste");
    await approveDialog
      .getByRole("button", { name: "Confirmar aprovação" })
      .click();
    await expect(approveDialog).toBeHidden();
    await expect(
      editDialog.getByText(/Cadastro aprovado em vigor/),
    ).toBeVisible();
    await editDialog.getByRole("button", { name: "Fechar" }).click();

    await page.getByRole("tab", { name: "Entradas", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Entrada de mercadorias" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Importar XML de compra" }).click();
    dialog = page.getByRole("dialog", { name: "Importar XML de compra" });
    await dialog.getByLabel("XML da nota de compra").setInputFiles({
      name: "compra-teste.xml",
      mimeType: "text/xml",
      buffer: Buffer.from(purchaseXml(date)),
    });
    await dialog.getByRole("button", { name: "Importar nota" }).click();
    await expect(dialog).toBeHidden();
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
    const reviewDialog = page.getByRole("dialog", { name: /Conferir item/ });
    await reviewDialog.getByLabel("Produto da loja").selectOption(product.id);
    await reviewDialog
      .getByLabel("Justificativa da conferência")
      .fill("Caixa verificada manualmente");
    await reviewDialog
      .getByRole("button", { name: "Salvar conferência" })
      .click();
    await expect(reviewDialog).toBeHidden();
    await expect(page.getByText("Nenhum item neste filtro.")).toBeVisible();
    await page.getByLabel("Exibir itens").selectOption("all");
    await expect(
      page.getByText("Unidade comercial diferente da unidade do produto."),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "+ Cadastrar produto novo" })
      .click();
    const createDialog = page.getByRole("dialog", {
      name: /Cadastrar produto · Item/,
    });
    await createDialog
      .getByLabel("Nome do produto na loja")
      .fill("Água mineral entrada XML");
    await createDialog
      .getByLabel("Preço de venda (R$)")
      .fill("5,00");
    await createDialog
      .getByRole("button", { name: "Cadastrar e vincular à nota" })
      .click();
    await expect(createDialog).toBeHidden();

    await page.getByRole("button", { name: "Receber no estoque" }).click();
    const receiveDialog = page.getByRole("dialog", {
      name: /Receber item .* no estoque/,
    });
    await receiveDialog
      .getByRole("button", { name: "Confirmar recebimento" })
      .click();
    await expect(receiveDialog).toBeHidden();
    await expect(page.getByText(/Entrada concluída 100%!/)).toBeVisible();

    await page
      .getByRole("button", { name: "Entrada avulsa (sem XML)" })
      .click();
    const manualDialog = page.getByRole("dialog", {
      name: "Entrada avulsa no estoque",
    });
    await manualDialog.getByLabel(/Quantidade recebida/).fill("5");
    await manualDialog
      .getByLabel("Custo unitário da entrada em R$ (opcional)")
      .fill("2,10");
    await manualDialog
      .getByLabel("Motivo ou documento de origem")
      .fill("Reposição avulsa balcão");
    await manualDialog
      .getByRole("button", { name: "Confirmar entrada no estoque" })
      .click();
    await expect(manualDialog).toBeHidden();

    process.stdout.write(
      "Cadastro fiscal, aba Entradas (XML + cadastro novo + recebimento 100% + entrada avulsa) validados no Chromium.\n",
    );
  } finally {
    await browser.close();
  }
} finally {
  await f.close();
}
