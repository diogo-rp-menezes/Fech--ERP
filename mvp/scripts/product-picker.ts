import { type Page } from "playwright/test";
// Jornada compartilhada pelos ensaios: abrir tarefa, selecionar e adicionar.
export async function pickProduct(
  page: Page,
  name: string,
  quantity = "1",
  note = "",
) {
  await page
    .getByRole("button", { name: "Adicionar produto F2", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Buscar produto por código ou nome").fill(name);
  await dialog
    .getByRole("group", { name: "Produtos disponíveis" })
    .getByRole("button")
    .filter({ hasText: name })
    .click();
  await dialog.getByLabel("Quantidade", { exact: true }).fill(quantity);
  await dialog.getByLabel("Observação para cozinha").fill(note);
  await dialog
    .getByRole("button", { name: "Adicionar ao rascunho", exact: true })
    .click();
}
