import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Command } from "../shared/commands.js";
import {
  parseCsvStatement,
  parseOfxStatement,
} from "../shared/ofxParser.js";
import { OperationService } from "../server/services/operationService.js";
import {
  getReconciliationView,
  importBankStatement,
} from "../server/services/bankReconciliation.js";
import { listPaymentMethods } from "../server/services/paymentMethods.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const ops = new OperationService(f.db);
const run = (actor: (typeof f.actors)["Gerente"], command: Command) =>
  ops.execute(actor, { commandId: randomUUID(), command });

test("parsers OFX (SGML) e CSV (C6 Bank PJ) interpretam datas, valores e saldos corretamente", () => {
  const sampleOfx = `
OFXHEADER:100
DATA:OFXSGML
<OFX>
  <BANKMSGSRSV1>
    <STMTTRNRS>
      <STMTRS>
        <BANKTRANLIST>
          <DTSTART>20261201
          <DTEND>20261210
          <STMTTRN>
            <TRNTYPE>CREDIT
            <DTPOSTED>20261210120000[-3:BRT]
            <TRNAMT>150.00
            <FITID>C6-001
            <MEMO>PIX RECEBIDO CLIENTE
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20261210140000[-3:BRT]
            <TRNAMT>-12.50
            <FITID>C6-002
            <MEMO>TARIFA TED
          </STMTTRN>
        </BANKTRANLIST>
        <LEDGERBAL>
          <BALAMT>137.50
        </LEDGERBAL>
      </STMTRS>
    </STMTTRNRS>
  </BANKMSGSRSV1>
</OFX>`;
  const parsedOfx = parseOfxStatement(sampleOfx);
  assert.equal(parsedOfx.lines.length, 2);
  assert.equal(parsedOfx.lines[0].postedDate, "2026-12-10");
  assert.equal(parsedOfx.lines[0].amountCents, 15_000);
  assert.equal(parsedOfx.lines[1].amountCents, -1_250);
  assert.equal(parsedOfx.bankBalanceCents, 13_750);

  const c6Csv = [
    "Extrato C6 Bank PJ",
    "Data Lançamento;Data Contábil;Título;Descrição;Entrada(R$);Saída(R$);Saldo do Dia(R$)",
    "10/12/2026;10/12/2026;PIX;PIX RECEBIDO LOJA;250,00;0,00;1.250,00",
    "10/12/2026;10/12/2026;Pagamento;BOLETO DISTRIBUIDORA;0,00;100,50;1.149,50",
  ].join("\n");
  const parsedCsv = parseCsvStatement(c6Csv);
  assert.equal(parsedCsv.lines.length, 2);
  assert.equal(parsedCsv.lines[0].amountCents, 25_000);
  assert.equal(parsedCsv.lines[1].amountCents, -10_050);
  assert.equal(parsedCsv.bankBalanceCents, 114_950);
});

test("Fase 4: importação OFX sem duplicidade, pareamento automático (ERP, Contas a Pagar, Recebíveis e Tarifa) e fechamento de saldo", async () => {
  // 1. Cria C6 Bank PJ com saldo inicial R$ 1.000,00
  const c6 = await run(f.actors.Gerente, {
    type: "account.create",
    name: "C6 Bank PJ",
    typeAccount: "conta_corrente",
    bankCode: "336",
    openingBalanceCents: 100_000,
    openingBalanceDate: "2026-12-01",
    isDefault: true,
  });

  // 2. Lança depósito já existente no ERP (+R$ 50,00 em 10/12)
  await run(f.actors.Gerente, {
    type: "account.transaction",
    accountId: c6.id,
    transactionDate: "2026-12-10",
    direction: "entrada",
    amountCents: 5_000,
    kind: "deposito_caixa",
    description: "Depósito caixa turno manhã",
  });

  // 3. Cria Conta a Pagar em aberto de R$ 300,00 (venc. 10/12)
  await run(f.actors.Gerente, {
    type: "payable.create",
    supplierName: "DISTRIBUIDORA BEBIDAS",
    description: "NF 9001",
    category: "fornecedores",
    issueDate: "2026-12-01",
    dueDate: "2026-12-10",
    amountCents: 30_000,
  });

  // 4. Cria venda no Débito (R$ 100,00 com 2,00% -> líquido R$ 98,00 em D+0 para simular crédito no mesmo dia)
  const methods = await listPaymentMethods(f.db.pool);
  const debitPm = methods.find((m) => m.payment_type === "debito")!;
  await run(f.actors.Gerente, {
    type: "paymentMethod.update",
    paymentMethodId: debitPm.id,
    expectedVersion: debitPm.version,
    name: "Cartão de Débito",
    paymentType: "debito",
    sefazTpag: "04",
    acquirer: "C6 Pay",
    destinationAccountId: c6.id,
    integrationMode: "pos",
    requiresReference: true,
    allowsInstallments: false,
    maxInstallments: 1,
    defaultFeeBps: 200,
    defaultFixedFeeCents: 0,
    defaultSettlementDays: 0,
    sortOrder: 30,
    active: true,
  });

  const shift = await run(f.actors.Gerente, {
    type: "shift.open",
    openingCents: 5_000,
  });
  const prod = await run(f.actors.Gerente, {
    type: "product.create",
    name: "ITEM RECON",
    priceCents: 10_000,
    costCents: 4_000,
    unit: "UN",
    stockControl: false,
    kind: "revenda",
    route: "balcao",
  });
  const order = await run(f.actors.Gerente, {
    type: "order.open",
    tableNumber: 1,
    guestName: "Teste",
  });
  await run(f.actors.Gerente, {
    type: "order.send",
    orderId: order.id,
    expectedVersion: 1,
    items: [{ productId: prod.id, quantityMilli: 1000, note: "" }],
  });
  await run(f.actors.Gerente, {
    type: "sale.pay",
    shiftId: shift.id,
    expectedShiftVersion: 1,
    orderId: order.id,
    expectedVersion: 2,
    discountCents: 0,
    service: false,
    payments: [
      {
        method: "cartao",
        amountCents: 10_000,
        reference: "NSU-C6-888",
        paymentMethodId: debitPm.id,
        brand: "visa",
      },
    ],
  });

  // Saldo esperado final: 1000 + 50 (depósito) - 300 (payable) + 98 (cartão) - 10 (tarifa) = R$ 838,00
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(new Date())
    .replaceAll("-", "");

  const ofx = `<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
    <STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261210<TRNAMT>50.00<FITID>F1<MEMO>DEPOSITO CAIXA</STMTTRN>
    <STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261210<TRNAMT>-300.00<FITID>F2<MEMO>PIX DISTRIBUIDORA</STMTTRN>
    <STMTTRN><TRNTYPE>CREDIT<DTPOSTED>${todayStr}<TRNAMT>98.00<FITID>F3<MEMO>LIQUIDACAO C6 PAY</STMTTRN>
    <STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261210<TRNAMT>-10.00<FITID>F4<MEMO>TARIFA PACOTE PJ</STMTTRN>
  </BANKTRANLIST><LEDGERBAL><BALAMT>838.00</BALAMT></LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

  // 5. Importa OFX e reimporta para testar deduplicação por FITID
  const imp1 = await importBankStatement(f.db.pool, f.actors.Gerente, {
    accountId: c6.id,
    filename: "extrato-c6.ofx",
    raw: ofx,
  });
  assert.equal(imp1.importedLines, 4);
  assert.equal(imp1.skippedDuplicates, 0);

  const imp2 = await importBankStatement(f.db.pool, f.actors.Gerente, {
    accountId: c6.id,
    filename: "extrato-c6.ofx",
    raw: ofx,
  });
  assert.equal(imp2.importedLines, 0);
  assert.equal(imp2.skippedDuplicates, 4);

  // 6. Consulta sugestões automáticas e concilia todas as 4 linhas
  const view = await getReconciliationView(f.db.pool, {
    accountId: c6.id,
    status: "pendente",
  });
  assert.equal(view.lines.length, 4);

  const f1 = view.lines.find((l) => l.fitid === "F1")!;
  const txSug = f1.suggestions.find((s) => s.kind === "transaction");
  assert.ok(txSug && txSug.kind === "transaction");
  await run(f.actors.Gerente, {
    type: "reconciliation.matchTransaction",
    statementLineId: f1.id,
    transactionId: txSug.transactionId,
  });

  const f2 = view.lines.find((l) => l.fitid === "F2")!;
  const paySug = f2.suggestions.find((s) => s.kind === "payable");
  assert.ok(paySug && paySug.kind === "payable");
  await run(f.actors.Gerente, {
    type: "reconciliation.settlePayable",
    statementLineId: f2.id,
    payableId: paySug.payableId,
    expectedVersion: paySug.expectedVersion,
    method: "pix",
  });

  const f3 = view.lines.find((l) => l.fitid === "F3")!;
  const recSug = f3.suggestions.find((s) => s.kind === "receivable_batch");
  assert.ok(recSug && recSug.kind === "receivable_batch");
  await run(f.actors.Gerente, {
    type: "reconciliation.settleReceivables",
    statementLineId: f3.id,
    receivableIds: recSug.receivableIds,
  });

  const f4 = view.lines.find((l) => l.fitid === "F4")!;
  await run(f.actors.Gerente, {
    type: "reconciliation.createTransaction",
    statementLineId: f4.id,
    kind: "tarifa_bancaria",
    description: "Tarifa pacote C6 PJ",
  });

  // 7. Verifica fechamento exato: Saldo ERP === Saldo Extrato (R$ 838,00), 0 pendentes, 4 conciliadas
  const finalView = await getReconciliationView(f.db.pool, {
    accountId: c6.id,
    status: "all",
  });
  assert.equal(finalView.summary.pendingCount, 0);
  assert.equal(finalView.summary.reconciledCount, 4);
  assert.equal(finalView.summary.erpBalanceCents, 83_800);
  assert.equal(finalView.summary.lastBankBalanceCents, 83_800);
  assert.equal(finalView.summary.differenceCents, 0);
});
