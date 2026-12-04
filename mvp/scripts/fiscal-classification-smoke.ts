import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "playwright/test";
import { fixture } from "../tests/helpers.js";
import { OperationService } from "../server/services/operationService.js";

const f = await fixture(undefined, "training");
try {
  const service = new OperationService(f.db);
  await service.execute(f.actors.Gerente, {
    commandId: randomUUID(),
    command: {
      type: "product.create",
      name: "Água mineral de ensaio",
      kind: "revenda",
      priceCents: 600,
      costCents: 100,
      unit: "UN",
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
      viewport: { width: 1280, height: 800 },
    });
    await page.goto(address);
    await page.getByLabel("Usuário", { exact: true }).fill("user0");
    await page.getByLabel("Senha ou PIN").fill("test-password-123");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.getByRole("tab", { name: "Laboratório", exact: true }).click();
    const launch = page.getByRole("button", {
      name: "Simular classificação fiscal",
      exact: true,
    });
    await launch.click();
    const dialog = page.getByRole("dialog", {
      name: "Simular classificação fiscal",
    });
    const analyze = dialog.getByRole("button", {
      name: "Analisar classificação",
    });
    await analyze.click();
    await dialog.getByRole("button", { name: /^22011000 ·/ }).click();
    await expect(
      dialog.getByRole("button", { name: "Salvar ensaio" }),
    ).toBeDisabled();
    await dialog.getByLabel("NCM para conferir").fill("");
    await dialog.getByLabel("GTIN comercial").fill("7891234567895");
    await dialog
      .getByLabel("NF-e do fornecedor")
      .setInputFiles(
        fileURLToPath(
          new URL(
            "../tests/fixtures/nfe-fornecedor-ficticia.xml",
            import.meta.url,
          ),
        ),
      );
    await analyze.click();
    await expect(dialog.getByText(/GTIN localizado na linha 1/)).toBeVisible();
    await expect(
      dialog.getByText(/NCM 22011000 · CEST 0300504 · CSOSN a revisar/),
    ).toBeVisible();
    await dialog
      .getByLabel("Tratamento de ICMS")
      .selectOption("previouslyCollected");
    await analyze.click();
    await expect(
      dialog.getByText(/NCM 22011000 · CEST 0300504 · CSOSN 500/),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Salvar ensaio" }).click();
    await expect(
      dialog.getByText("Ensaio salvo no histórico do produto."),
    ).toBeVisible();
    await dialog
      .getByLabel("Referência da revisão contábil simulada")
      .fill("Parecer de ensaio 001");
    await dialog
      .getByRole("button", { name: "Registrar revisão de ensaio" })
      .click();
    await expect(dialog.getByRole("status")).toContainText(
      "Revisão de ensaio registrada",
    );
    await analyze.click();
    await expect(
      dialog.getByText(/NCM e CEST reaproveitados da revisão/),
    ).toBeVisible();
    await dialog.getByLabel("Motivo do encerramento").fill("Fim do ensaio");
    await dialog.getByRole("button", { name: "Encerrar revisão" }).click();
    await expect(dialog.getByRole("status")).toContainText("Revisão encerrada");
    await analyze.click();
    await expect(
      dialog.getByText(/esta apresentação ainda aguardam revisão/),
    ).toBeVisible();
    await page.reload();
    await page.getByRole("tab", { name: "Laboratório", exact: true }).click();
    await launch.click();
    await expect(dialog.getByText(/Último ensaio de 2026-11-08/)).toContainText(
      "cest 0300504",
    );
    const close = dialog.getByRole("button", {
      name: "Fechar Simular classificação fiscal",
    });
    const save = dialog.getByRole("button", { name: "Salvar ensaio" });
    const discard = dialog.getByText("Descartar alterações desta janela?");

    await dialog.getByLabel("NCM para conferir").fill("22011000");
    await analyze.click();
    await save.click();
    await expect(
      dialog.getByText("Ensaio salvo no histórico do produto."),
    ).toBeVisible();
    await close.click();
    await expect(discard).toBeHidden();
    await expect(dialog).toBeHidden();

    await launch.click();
    await analyze.click();
    await dialog.getByRole("button", { name: /^22011000 ·/ }).click();
    await analyze.click();
    await page.keyboard.press("Escape");
    await expect(discard).toBeVisible();
    await dialog.getByRole("button", { name: "Continuar editando" }).click();
    await save.click();
    await expect(
      dialog.getByText("Ensaio salvo no histórico do produto."),
    ).toBeVisible();
    await dialog.getByLabel("NCM para conferir").fill("22019000");
    await close.click();
    await expect(discard).toBeVisible();
    await dialog
      .getByRole("button", { name: "Descartar alterações", exact: true })
      .click();
    await expect(dialog).toBeHidden();
    expect(
      (await f.db.pool.query("SELECT count(*) AS n FROM fiscal_documents"))
        .rows[0].n,
    ).toBe(0);
    process.stdout.write("Laboratório fiscal validado no Chromium.\n");
  } finally {
    await browser.close();
  }
} finally {
  await f.close();
}
