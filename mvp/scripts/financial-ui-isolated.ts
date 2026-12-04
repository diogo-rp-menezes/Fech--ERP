// Ensaio renderizado isolado: verifica a interface real com respostas controladas.
// Não substitui financial-phase-browser.ts, que usa API e PostgreSQL reais.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname } from "node:path";
import { chromium, expect } from "playwright/test";
import { randomUUID } from "node:crypto";
import type { State, Report, Sale } from "../shared/views.js";
const shiftId = randomUUID(),
  customerId = randomUUID(),
  orderId = randomUUID(),
  productId = randomUUID();
const state: State = {
  actor: { id: randomUUID(), name: "Gerente de ensaio", role: "Gerente" },
  site: { name: "Loja de ensaio", issuer_cnpj: null },
  products: [],
  orders: [],
  tickets: [],
  customers: [
    {
      id: customerId,
      name: "Diogo Financeiro",
      phone: "11999999999",
      email: "",
      notes: "",
      active: true,
      debt_cents: 5000,
      credit_limit_cents: 100000,
      version: 1,
    },
  ],
  shifts: [
    {
      id: shiftId,
      operator_name: "Gerente de ensaio",
      business_date: "2026-10-29",
      opening_cents: 10000,
      version: 1,
      closed_at: null,
      counted_cents: null,
      expected_cents: null,
      difference_cents: null,
      reason: null,
      handover: null,
      retained_cents: null,
      remitted_cents: null,
      previous_shift_id: null,
      expected_opening_cents: null,
      opening_difference_cents: null,
      opening_reason: null,
    },
  ],
  revision: 1,
  recipes: [],
};
state.products = [
  {
    id: productId,
    code: "0001",
    name: "Conta de conferência",
    price_cents: 10000,
    cost_cents: 2000,
    quantity: "0",
    unit: "UN",
    active: true,
    stock_control: false,
    version: 1,
    kind: "revenda",
    route: "cozinha",
    minimum_quantity: "0",
  },
];
state.orders = [
  {
    id: orderId,
    order_number: 23,
    customer_id: customerId,
    customer_name: "Cliente de conferência",
    guest_name: "",
    table_number: 9,
    version: 2,
    items: [
      {
        productId,
        name: "Conta de conferência",
        unitCents: 10000,
        costCents: 2000,
        quantityMilli: 1000,
        note: "",
      },
    ],
  },
];
const sale: Sale = {
  id: randomUUID(),
  order_id: orderId,
  shift_id: shiftId,
  total_cents: 10000,
  cash_cents: 2000,
  change_cents: 1000,
  credit_cents: 5000,
  credit_remaining_cents: 5000,
  created_at: new Date().toISOString(),
  reversed_at: null,
  snapshot: {
    items: state.orders[0].items,
    grossCents: 10000,
    discountCents: 0,
    serviceCents: 0,
    totalCents: 10000,
    tableNumber: 9,
    orderNumber: 23,
    customerId,
  },
  payments: [
    { method: "dinheiro", amountCents: 3000 },
    { method: "cartao", amountCents: 2000, reference: "NSU-CARD" },
    { method: "pix", amountCents: 1000, reference: "E2E-PIX" },
    { method: "fiado", amountCents: 5000 },
  ],
  access_key: null,
  document_id: null,
  fiscal_status: null,
};
const report: Report = {
  date: "2026-10-29",
  sales: [sale],
  closedShifts: [],
  adjustments: [],
  receipts: [
    {
      id: randomUUID(),
      customer_id: customerId,
      customer_name: "Diogo Financeiro",
      shift_id: shiftId,
      amount_cents: 1500,
      method: "dinheiro",
      reference: "",
      created_at: new Date().toISOString(),
      allocations: [{ saleId: sale.id, amountCents: 1500 }],
    },
  ],
  summary: {
    salesCount: 1,
    totalCents: 10000,
    goodsNetCents: 10000,
    serviceCents: 0,
    fiscalPending: 1,
    salesByMethod: { dinheiro: 2000, cartao: 2000, pix: 1000, fiado: 5000 },
    receiptsByMethod: { dinheiro: 1500, cartao: 0, pix: 0 },
    receivedByMethod: { dinheiro: 3500, cartao: 2000, pix: 1000 },
    receivedCents: 6500,
    newCreditCents: 5000,
    creditReceiptsCents: 1500,
  },
};
const root = resolve("dist"),
  origin = "http://127.0.0.1:43210";
const browser = await chromium.launch(
  process.env.FECHO_BROWSER_CHANNEL
    ? { channel: process.env.FECHO_BROWSER_CHANNEL }
    : {},
);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  // Todos os recursos são respondidos em memória: este ensaio não abre sockets.
  await page.route(origin + "/**", async (route) => {
    const url = new URL(route.request().url());
    const path = resolve(
      root,
      "." +
        (url.pathname === "/"
          ? "/index.html"
          : decodeURIComponent(url.pathname)),
    );
    if (!path.startsWith(root + "/") && !path.startsWith(root + "\\"))
      return route.fulfill({ status: 404, body: "" });
    try {
      await route.fulfill({
        status: 200,
        body: await readFile(path),
        contentType:
          (
            {
              ".js": "text/javascript",
              ".css": "text/css",
              ".html": "text/html",
            } as Record<string, string>
          )[extname(path)] ?? "application/octet-stream",
      });
    } catch {
      await route.fulfill({ status: 404, body: "" });
    }
  });
  await page.routeWebSocket("**/v1/events", () => {});
  let authenticated = false;
  const commands: Record<string, unknown>[] = [];
  await page.route("**/v1/**", async (route) => {
    const url = new URL(route.request().url());
    let body: unknown = {};
    let status = 200;
    if (url.pathname === "/v1/auth/login") authenticated = true;
    else if (!authenticated) status = 401;
    else if (url.pathname === "/v1/state") body = state;
    else if (url.pathname === "/v1/reports/daily")
      body = { ...report, date: url.searchParams.get("date") };
    else if (url.pathname === "/v1/commands") {
      const { command } = route.request().postDataJSON();
      commands.push(command);
      if (command.type === "shift.close") {
        await route.fulfill({
          status: 409,
          json: { error: "O turno contado foi substituído." },
        });
        return;
      }
      if (
        command.shiftId !== state.shifts[0].id ||
        command.expectedShiftVersion !== state.shifts[0].version
      )
        throw Error(
          "Interface enviou contexto financeiro diferente do conferido",
        );
      if (command.type === "sale.pay") state.orders = [];
      if (command.type === "credit.receive") {
        state.customers[0].debt_cents -= command.amountCents;
        state.customers[0].version++;
      }
      state.shifts[0].version++;
      state.revision++;
      body = { id: randomUUID() };
    }
    await route.fulfill({ status, json: body });
  });
  await page.goto(origin);
  await page.getByLabel("Usuário", { exact: true }).fill("gerente");
  await page.getByLabel("Senha ou PIN").fill("ensaio");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByRole("button", { name: /Mesa 9/ }).click();
  await page.getByText("Receber e encerrar comanda", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  for (const [label, value] of [
    ["Dinheiro recebido (R$)", "30"],
    ["Cartão externo (R$)", "20"],
    ["PIX externo (R$)", "10"],
    ["Fiado (R$)", "50"],
    ["Referência externa do cartão", "NSU-CARD"],
    ["Referência externa do PIX", "E2E-PIX"],
  ])
    await dialog.getByLabel(label, { exact: true }).fill(value);
  await dialog.getByLabel("Cliente para fiado").selectOption(customerId);
  await dialog
    .getByLabel("Confirmei o pagamento no equipamento externo")
    .check();
  state.shifts[0].version++;
  state.revision++;
  await expect(
    dialog.getByRole("button", {
      name: "Conferir caixa atualizado",
      exact: true,
    }),
  ).toBeVisible({ timeout: 10000 });
  await expect(
    dialog.getByRole("button", { name: "Confirmar recebimento", exact: true }),
  ).toBeDisabled();
  await expect(dialog.getByLabel("Referência externa do PIX")).toHaveValue(
    "E2E-PIX",
  );
  await dialog
    .getByRole("button", { name: "Conferir caixa atualizado", exact: true })
    .click();
  state.shifts[0] = { ...state.shifts[0], id: randomUUID(), version: 1 };
  state.revision++;
  await expect(
    dialog.getByRole("button", {
      name: "Conferir caixa atualizado",
      exact: true,
    }),
  ).toBeVisible({ timeout: 10000 });
  await dialog
    .getByRole("button", { name: "Conferir caixa atualizado", exact: true })
    .click();
  await expect(
    dialog.getByLabel("Confirmei o pagamento no equipamento externo"),
  ).toBeChecked();
  await dialog
    .getByRole("button", { name: "Confirmar recebimento", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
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
    .fill("E2E-REC");
  await page.getByLabel("Confirmei o pagamento no equipamento externo").check();
  state.customers[0].debt_cents = 4000;
  state.customers[0].version++;
  state.shifts[0].version++;
  state.revision++;
  await expect(
    page.getByRole("button", {
      name: "Conferir saldo atualizado",
      exact: true,
    }),
  ).toBeVisible({ timeout: 10000 });
  await page
    .getByRole("button", { name: "Conferir saldo atualizado", exact: true })
    .click();
  await expect(page.getByLabel("Valor recebido", { exact: true })).toHaveValue(
    "15",
  );
  await expect(
    page.getByLabel("Referência externa (cartão/PIX)", { exact: true }),
  ).toHaveValue("E2E-REC");
  await expect(
    page.getByLabel("Confirmei o pagamento no equipamento externo"),
  ).toBeChecked();
  await page
    .getByRole("button", { name: "Conferir caixa atualizado", exact: true })
    .click();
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
  state.shifts[0].closed_at = new Date().toISOString();
  state.revision++;
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { name: "Registrar movimento", exact: true }),
  ).toBeDisabled({ timeout: 10000 });
  await expect(page.getByLabel("Motivo", { exact: true })).toHaveValue(
    "Retirada de ensaio",
  );
  state.shifts[0] = {
    ...state.shifts[0],
    id: randomUUID(),
    closed_at: null,
    version: 1,
  };
  state.revision++;
  await expect(
    page.getByRole("button", {
      name: "Conferir caixa atualizado",
      exact: true,
    }),
  ).toBeVisible({ timeout: 10000 });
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
  await expect(page.getByRole("table").locator("tfoot")).toContainText("65,00");
  await expect(page.getByText("Fiado novo nas vendas: R$ 50,00")).toBeVisible();
  await mkdir(".validation", { recursive: true });
  await page.screenshot({
    path: ".validation/financial-ui-isolated-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  if (
    !(await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ))
  )
    throw Error("Overflow mobile");
  await page.screenshot({
    path: ".validation/financial-ui-isolated-mobile.png",
    fullPage: true,
  });
  await page.getByRole("tab", { name: "Caixa", exact: true }).click();
  await page
    .getByRole("button", { name: "Conferir e fechar caixa", exact: true })
    .click();
  await page.getByLabel("Dinheiro contado em reais").fill("120");
  const countedShift = {
    id: state.shifts[0].id,
    version: state.shifts[0].version,
  };
  state.shifts[0] = {
    ...state.shifts[0],
    id: randomUUID(),
    operator_name: "Operador sucessor",
  };
  state.revision++;
  await expect(
    page.getByText("Operador sucessor", { exact: true }),
  ).toBeVisible({ timeout: 10000 });
  await page
    .getByRole("button", { name: "Confirmar fechamento", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "O turno contado foi substituído.",
  );
  const closure = commands.at(-1);
  if (
    closure?.type !== "shift.close" ||
    closure.shiftId !== countedShift.id ||
    closure.expectedVersion !== countedShift.version
  )
    throw Error("A contagem antiga mudou de identidade para o turno sucessor");
  await expect(page.getByLabel("Dinheiro contado em reais")).toHaveValue("120");
  await writeFile(
    ".validation/financial-ui-isolated.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        mode: "respostas controladas; não valida PostgreSQL",
        commands,
      },
      null,
      2,
    ),
  );
  console.log("Interface financeira isolada: aprovada.");
} catch (error) {
  await mkdir(".validation", { recursive: true });
  const page = browser.contexts()[0]?.pages()[0];
  if (page)
    await page
      .screenshot({
        path: ".validation/financial-ui-isolated-failure.png",
        fullPage: true,
      })
      .catch(() => {});
  throw error;
} finally {
  await browser.close();
}
