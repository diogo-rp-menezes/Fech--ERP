import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Command } from "../shared/commands.js";
import { OperationService } from "../server/services/operationService.js";
import {
  extractPurchaseInstallmentsFromXml,
  getPayableDetail,
  listPayables,
  listSuppliers,
} from "../server/services/payables.js";
import { ReportPhase2Service } from "../server/services/reportPhase2Service.js";
import { addDaysIso, buildInstallments } from "../shared/payables.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const ops = new OperationService(f.db);
const run = (actor: (typeof f.actors)["Gerente"], command: Command) =>
  ops.execute(actor, { commandId: randomUUID(), command });

test("buildInstallments distribui centavos corretamente e preserva soma exata", () => {
  const parts = buildInstallments(10000, 3, "2026-12-10", 30);
  assert.equal(parts.length, 3);
  assert.equal(
    parts.reduce((s, p) => s + p.amountCents, 0),
    10000,
  );
  assert.equal(parts[0].amountCents, 3334);
  assert.equal(parts[1].amountCents, 3333);
  assert.equal(parts[2].amountCents, 3333);
  assert.equal(parts[0].dueDate, "2026-12-10");
  assert.equal(parts[1].dueDate, "2027-01-09");
});

test("extractPurchaseInstallmentsFromXml lê duplicatas <cobr><dup> ou cai no valor total vNF", () => {
  const xmlWithDup = `<?xml version="1.0"?>
    <nfeProc><NFe><infNFe>
      <ide><nNF>1234</nNF><serie>1</serie></ide>
      <total><ICMSTot><vNF>300.00</vNF></ICMSTot></total>
      <cobr>
        <dup><nDup>001</nDup><dVenc>2026-12-20</dVenc><vDup>150.00</vDup></dup>
        <dup><nDup>002</nDup><dVenc>2027-01-20</dVenc><vDup>150.00</vDup></dup>
      </cobr>
    </infNFe></NFe></nfeProc>`;
  const r1 = extractPurchaseInstallmentsFromXml(xmlWithDup, "2026-12-10");
  assert.equal(r1.documentNumber, "NF 1234/1");
  assert.equal(r1.totalCents, 30000);
  assert.equal(r1.installments.length, 2);
  assert.equal(r1.installments[0].dueDate, "2026-12-20");
  assert.equal(r1.installments[0].amountCents, 15000);

  const xmlNoDup = `<?xml version="1.0"?>
    <nfeProc><NFe><infNFe>
      <ide><nNF>555</nNF><serie>2</serie></ide>
      <total><ICMSTot><vNF>450.50</vNF></ICMSTot></total>
    </infNFe></NFe></nfeProc>`;
  const r2 = extractPurchaseInstallmentsFromXml(xmlNoDup, "2026-12-10", 15);
  assert.equal(r2.installments.length, 1);
  assert.equal(r2.installments[0].amountCents, 45050);
  assert.equal(r2.installments[0].dueDate, "2026-12-25");
});

test("ciclo completo de fornecedores, contas a pagar, baixa em dinheiro pela gaveta, estorno e relatório", async () => {
  // 1. Validação de CNPJ inválido no cadastro de fornecedor
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "supplier.create",
        name: "Fornecedor Inválido",
        cnpj: "11111111111111",
      }),
    /CNPJ inválido/,
  );

  // 2. Cadastro de fornecedor com CNPJ válido (11.222.333/0001-81)
  const sup = await run(f.actors.Gerente, {
    type: "supplier.create",
    name: "Distribuidora Cerrado Ltda",
    tradeName: "Cerrado Bebidas",
    cnpj: "11222333000181",
    defaultTermDays: 14,
  });

  // CNPJ duplicado retorna erro
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "supplier.create",
        name: "Outro Nome",
        cnpj: "11222333000181",
      }),
    /Já existe um fornecedor/,
  );

  // 3. Lançamento parcelado (2x de R$ 500,00)
  const refDate = "2026-12-10";
  const created = await run(f.actors.Gerente, {
    type: "payable.create",
    supplierId: sup.id,
    supplierName: "Distribuidora Cerrado Ltda",
    documentNumber: "NF 9001",
    description: "Reposição de bebidas",
    category: "fornecedores",
    issueDate: "2026-12-01",
    dueDate: "2026-12-05", // vencida em relação a refDate
    amountCents: 100000,
    installments: 2,
    intervalDays: 10, // 2ª parcela em 2026-12-15 (dentro dos próximos 7 dias)
  });
  const ids = created.ids as string[];
  assert.equal(ids.length, 2);

  // 4. Lançamento avulso para testar cancelamento
  const toCancel = await run(f.actors.Gerente, {
    type: "payable.create",
    supplierName: "Energia Elétrica",
    description: "Conta duplicada",
    category: "energia_agua",
    issueDate: "2026-12-01",
    dueDate: "2026-12-20",
    amountCents: 25000,
  });

  // 5. Abre turno de caixa com R$ 300,00 para testar baixa pela gaveta
  const shift = await run(f.actors.Caixa, {
    type: "shift.open",
    openingCents: 30000,
  });

  // Caixa tenta pagar R$ 400,00 pela gaveta (insuficiente)
  await assert.rejects(
    () =>
      run(f.actors.Caixa, {
        type: "payable.pay",
        payableId: ids[0],
        expectedVersion: 1,
        amountCents: 40000,
        method: "dinheiro",
        paidDate: refDate,
        fromCashDrawer: true,
        shiftId: shift.id,
        expectedShiftVersion: 1,
      }),
    /Gaveta insuficiente/,
  );

  // Caixa realiza pagamento parcial de R$ 200,00 retirando da gaveta
  const pay1 = await run(f.actors.Caixa, {
    type: "payable.pay",
    payableId: ids[0],
    expectedVersion: 1,
    amountCents: 20000,
    method: "dinheiro",
    paidDate: refDate,
    reference: "REC-01",
    fromCashDrawer: true,
    shiftId: shift.id,
    expectedShiftVersion: 1,
  });
  assert.equal(pay1.status, "parcial");
  assert.equal(pay1.paidCents, 20000);
  assert.equal(pay1.remainingCents, 30000);
  assert.ok(pay1.cashMovementId);

  // Verifica movimento negativo na gaveta
  const cashRow = (
    await f.db.pool.query(
      "SELECT amount_cents, kind FROM cash_movements WHERE id=$1",
      [pay1.cashMovementId],
    )
  ).rows[0];
  assert.equal(Number(cashRow.amount_cents), -20000);
  assert.equal(cashRow.kind, "pagamento_fornecedor");

  // Não pode editar nem cancelar título com pagamento parcial
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "payable.cancel",
        payableId: ids[0],
        expectedVersion: 2,
        reason: "Tentativa de cancelar título já pago parcialmente",
      }),
    /já possui pagamentos/,
  );

  // Não pode pagar valor acima do saldo restante (R$ 300,00)
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "payable.pay",
        payableId: ids[0],
        expectedVersion: 2,
        amountCents: 35000,
        method: "pix",
        paidDate: refDate,
      }),
    /excede o saldo em aberto/,
  );

  // Gerente quita o restante (R$ 300,00) via PIX
  const pay2 = await run(f.actors.Gerente, {
    type: "payable.pay",
    payableId: ids[0],
    expectedVersion: 2,
    amountCents: 30000,
    method: "pix",
    paidDate: refDate,
    reference: "E2E-PIX-99",
  });
  assert.equal(pay2.status, "pago");
  assert.equal(pay2.remainingCents, 0);

  // Caixa não pode estornar pagamento
  await assert.rejects(
    () =>
      run(f.actors.Caixa, {
        type: "payable.reversePayment",
        payableId: ids[0],
        paymentId: String(pay1.paymentId),
        expectedVersion: 3,
        reason: "Sem permissão de estorno",
      }),
    /Perfil sem permissão/,
  );

  // Gerente estorna o pagamento em dinheiro devolvendo à gaveta (versão do turno agora é 2)
  const rev = await run(f.actors.Gerente, {
    type: "payable.reversePayment",
    payableId: ids[0],
    paymentId: String(pay1.paymentId),
    expectedVersion: 3,
    reason: "Pagamento em dinheiro foi duplicado no lançamento",
    returnToCashDrawer: true,
    shiftId: shift.id,
    expectedShiftVersion: 2,
  });
  assert.equal(rev.status, "parcial");
  assert.equal(rev.paidCents, 30000);
  assert.ok(rev.reversalCashMovementId);

  // Cancela título em aberto sem pagamentos
  await run(f.actors.Gerente, {
    type: "payable.cancel",
    payableId: toCancel.id,
    expectedVersion: 1,
    reason: "Lançamento em duplicidade",
  });

  // Consulta carteira com KPIs e alertas
  const list = await listPayables(f.db.pool, {
    status: "em_aberto",
    referenceDate: refDate,
  });
  assert.equal(list.summary.openCount, 2);
  assert.equal(list.summary.overdueCount, 1);
  assert.equal(list.summary.overdueTotalCents, 20000); // saldo da 1ª parcela
  assert.equal(list.summary.dueNext7DaysCount, 1);
  assert.equal(list.summary.dueNext7DaysTotalCents, 50000); // 2ª parcela vence em 5 dias

  // Consulta detalhe e trilha de pagamentos
  const detail = await getPayableDetail(f.db.pool, ids[0], refDate);
  assert.equal(detail.payments.length, 2);
  assert.ok(detail.payments.some((p) => p.reversed_at !== null));

  // Consulta fornecedores com saldo agregado
  const sups = await listSuppliers(f.db.pool, {});
  assert.equal(sups.length, 1);
  assert.equal(sups[0].open_payables_count, 2);
  assert.equal(sups[0].open_balance_cents, 70000);

  // Relatório gerencial Contas a Pagar por Vencimento (Gerente e Contador)
  const reportService = new ReportPhase2Service(f.db);
  const aging = await reportService.payablesAgingReport(
    f.actors.Contador,
    refDate,
  );
  assert.equal(aging.summary.openCount, 2);
  assert.equal(aging.summary.overdueCents, 20000);
  assert.equal(aging.summary.due7DaysCents, 50000);
  assert.equal(aging.summary.totalRemainingCents, 70000);

  const spec = reportService.payablesAgingToSpec(aging);
  assert.equal(spec.sheets.length, 2);
  assert.equal(spec.sheets[0].rows.length, 2);

  // Garçom não tem acesso ao relatório
  await assert.rejects(
    () => reportService.payablesAgingReport(f.actors.Garçom, refDate),
    /Sem permissão/,
  );

  // Proteção de imutabilidade no banco (DELETE bloqueado por trigger)
  await assert.rejects(
    () => f.db.pool.query("DELETE FROM payables WHERE id=$1", [ids[0]]),
    /Histórico imutável/,
  );
  await assert.rejects(
    () =>
      f.db.pool.query("DELETE FROM payable_payments WHERE id=$1", [
        pay1.paymentId,
      ]),
    /Histórico imutável/,
  );

  // addDaysIso sanity check
  assert.equal(addDaysIso("2026-12-10", 7), "2026-12-17");
});
