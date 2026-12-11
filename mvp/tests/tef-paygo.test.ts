import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Command } from "../shared/commands.js";
import { OperationService } from "../server/services/operationService.js";
import { TefService } from "../server/services/tefService.js";
import { listPaymentMethods } from "../server/services/paymentMethods.js";
import { listCardReceivables } from "../server/services/cardReceivables.js";
import {
  PayGoFileDriver,
  parseIntPos,
  serializeIntPos,
} from "../server/tef/paygoFileDriver.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const ops = new OperationService(f.db);
const tef = new TefService(f.db);
const run = (actor: (typeof f.actors)["Gerente"], command: Command) =>
  ops.execute(actor, { commandId: randomUUID(), command });

test("PayGoFileDriver: protocolo IntPos.001 / IntPos.sts (ATV, CRT, CNF, NCN) com pastas reais", async () => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "fecho-paygo-"));
  const reqDir = path.join(base, "Req");
  const respDir = path.join(base, "Resp");
  await fs.mkdir(reqDir, { recursive: true });
  await fs.mkdir(respDir, { recursive: true });

  const driver = new PayGoFileDriver({
    reqDir,
    respDir,
    timeoutMs: 5000,
    automationName: "Fecho ERP",
    automationVersion: "0.1.0",
    environment: "homologacao",
  });

  // Mini-responder que emula o executável PayGo Windows monitorando Req/IntPos.001
  const seenCommands: Record<string, string>[] = [];
  let running = true;
  const responder = (async () => {
    while (running) {
      const reqPath = path.join(reqDir, "IntPos.001");
      try {
        const content = await fs.readFile(reqPath, "latin1");
        const req = parseIntPos(content);
        if (req["999-999"] !== undefined) {
          seenCommands.push(req);
          await fs.unlink(reqPath);
          // Sempre responde IntPos.sts primeiro
          await fs.writeFile(
            path.join(respDir, "IntPos.sts"),
            serializeIntPos({
              "000-000": req["000-000"],
              "001-000": req["001-000"],
            }),
            "latin1",
          );
          if (req["000-000"] === "CRT") {
            await fs.writeFile(
              path.join(respDir, "IntPos.001"),
              serializeIntPos({
                "000-000": "CRT",
                "001-000": req["001-000"],
                "003-000": req["003-000"],
                "009-000": "0",
                "010-000": "REDE",
                "012-000": "445566",
                "013-000": "998877",
                "018-000": "2",
                "022-000": "11122026",
                "023-000": "031000",
                "027-000": "PGFIN000123456",
                "029-001": '"PAYGO HOMOLOGACAO"',
                "029-002": '"VISA CREDITO 2X"',
                "030-000": "TRANSACAO AUTORIZADA",
                "731-000": "1",
                "732-000": "2",
                "739-000": "VISA",
                "740-000": "01425787000104",
              }),
              "latin1",
            );
          }
        }
      } catch {
        // Sem arquivo ainda
      }
      await new Promise((r) => setTimeout(r, 30));
    }
  })();

  try {
    const atv = await driver.checkActive(1001);
    assert.equal(atv.online, true);

    const auth = await driver.authorize({
      reqId: 1002,
      amountCents: 15_000,
      preferredType: "credito",
      installments: 2,
    });
    assert.equal(auth.approved, true);
    assert.equal(auth.cardBrand, "visa");
    assert.equal(auth.sefazTband, "01");
    assert.equal(auth.authCode, "998877");
    assert.equal(auth.nsuHost, "445566");
    assert.equal(auth.finalizationKey, "PGFIN000123456");
    assert.equal(auth.acquirerCnpj, "01425787000104");
    assert.ok(auth.receiptCustomer.includes("VISA CREDITO 2X"));

    const cnf = await driver.confirm({
      reqId: 1003,
      finalizationKey: auth.finalizationKey,
      acquirerName: auth.acquirerName,
      nsuHost: auth.nsuHost,
    });
    assert.equal(cnf.ok, true);

    const ncn = await driver.undo({
      reqId: 1004,
      finalizationKey: auth.finalizationKey,
      acquirerName: auth.acquirerName,
      nsuHost: auth.nsuHost,
    });
    assert.equal(ncn.ok, true);

    assert.equal(seenCommands[0]["000-000"], "ATV");
    assert.equal(seenCommands[1]["000-000"], "CRT");
    assert.equal(seenCommands[2]["000-000"], "CNF");
    assert.equal(seenCommands[2]["027-000"], "PGFIN000123456");
    assert.equal(seenCommands[3]["000-000"], "NCN");
    assert.equal(seenCommands[3]["027-000"], "PGFIN000123456");
  } finally {
    running = false;
    await responder;
    await fs.rm(base, { recursive: true, force: true });
  }
});

test("TEF PayGo integrado ao PDV: venda com tpIntegra=1, MDR, CNF, queda de energia (NCN), múltiplos cartões, CNC e logs", async () => {
  // 1. Habilita Simulador TEF em homologação
  const cfg = await tef.updateConfig(f.actors.Gerente, {
    provider: "mock",
    environment: "homologacao",
    reqDir: "C:\\PAYGO\\Req",
    respDir: "C:\\PAYGO\\Resp",
    timeoutMs: 60000,
    autoConfirm: true,
    printTwoCopies: true,
    automationName: "Fecho ERP",
    automationVersion: "0.1.0",
    pdcCode: "HOMOLOG01",
  });
  assert.equal(cfg.provider, "mock");

  const health = await tef.checkStatus(f.actors.Gerente);
  assert.equal(health.online, true);

  // 2. Abre turno, cria produto e abre comanda
  const shift = await run(f.actors.Gerente, {
    type: "shift.open",
    openingCents: 10_000,
  });
  const product = await run(f.actors.Gerente, {
    type: "product.create",
    name: "Combo TEF Homologação",
    priceCents: 5_000,
    costCents: 2_000,
    kind: "revenda",
    route: "balcao",
    unit: "UN",
    minimumMilli: 0,
    stockControl: false,
  });
  const order = await run(f.actors.Gerente, {
    type: "order.open",
    tableNumber: 7,
    guestName: "Teste TEF",
  });
  await run(f.actors.Gerente, {
    type: "order.send",
    orderId: order.id,
    expectedVersion: 1,
    items: [{ productId: product.id, quantityMilli: 1000, note: "" }],
  });

  // Seleciona forma de pagamento de Crédito cadastrada
  const methods = await listPaymentMethods(f.db.pool);
  const creditPm = methods.find((m) => m.payment_type === "credito");
  assert.ok(creditPm, "Forma de pagamento crédito padrão deve existir");

  // 3. Autoriza TEF (CRT) -> fica pendente de confirmação
  const tx1 = await tef.authorize(f.actors.Gerente, {
    orderId: order.id,
    shiftId: shift.id,
    paymentMethodId: creditPm.id,
    amountCents: 5_000,
    preferredType: "credito",
    installments: 2,
  });
  assert.equal(tx1.status, "authorized_pending_confirm");
  assert.equal(tx1.card_brand, "mastercard");
  assert.equal(tx1.sefaz_tband, "02");
  assert.ok(tx1.auth_code.length > 0);
  assert.ok(tx1.finalization_key.length > 0);

  // 4. Conclui venda vinculando tefTransactionId -> hidrata tpIntegra=1, bandeira, cAut, MDR
  const sale = await run(f.actors.Gerente, {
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
        amountCents: 5_000,
        reference: "",
        paymentMethodId: creditPm.id,
        tefTransactionId: tx1.id,
      },
    ],
  });
  assert.ok(sale.id);

  // Confere que a venda gravou tpIntegra="1", bandeira e cAut automaticamente
  const saleRow = (
    await f.db.pool.query("SELECT payments FROM sales WHERE id=$1", [sale.id])
  ).rows[0];
  const savedPayment = saleRow.payments[0];
  assert.equal(savedPayment.tpIntegra, "1");
  assert.equal(savedPayment.brand, "mastercard");
  assert.equal(savedPayment.sefazTband, "02");
  assert.equal(savedPayment.authCode, tx1.auth_code);
  assert.equal(savedPayment.installments, 2);

  // Confere recebível de cartão gerado automaticamente
  const { receivables } = await listCardReceivables(f.db.pool, {
    status: "pendente",
  });
  assert.ok(receivables.some((r) => r.sale_id === sale.id));

  // 5. Envia confirmação CNF
  const confirmed = await tef.confirmBatch(f.actors.Gerente, {
    transactionIds: [tx1.id],
  });
  assert.equal(confirmed.confirmed[0].status, "confirmed");

  // 6. Cenário de queda de energia + múltiplos cartões:
  // Cartão A aprovado (sem CNF) + Cartão B negado (,99) -> pendência detectada e desfeita via NCN
  const txDrop = await tef.authorize(f.actors.Gerente, {
    amountCents: 3_000,
    preferredType: "debito",
  });
  assert.equal(txDrop.status, "authorized_pending_confirm");

  const txDenied = await tef.authorize(f.actors.Gerente, {
    amountCents: 2_099, // ,99 simula negada no MockTefDriver
    preferredType: "credito",
  });
  assert.equal(txDenied.status, "denied");

  const pendingList = await tef.listPending(f.actors.Gerente);
  assert.equal(pendingList.length, 1);
  assert.equal(pendingList[0].id, txDrop.id);

  const undone = await tef.undo(f.actors.Gerente, {
    transactionId: txDrop.id,
    reason: "Simulação de queda de energia (Passo 51 PayGo)",
  });
  assert.equal(undone.status, "undone_ncn");
  assert.equal((await tef.listPending(f.actors.Gerente)).length, 0);

  // 7. Cancelamento pós-confirmação (CNC) + Menu Administrativo (ADM) + Log de homologação
  const cancelled = await tef.cancel(f.actors.Gerente, {
    transactionId: tx1.id,
    reason: "Teste roteiro homologação CNC",
  });
  assert.equal(cancelled.status, "cancelled_cnc");

  const adm = await tef.runAdmin(f.actors.Gerente);
  assert.equal(adm.ok, true);

  const logText = await tef.exportHomologationLog(f.actors.Gerente);
  assert.ok(logText.includes("FECHO ERP — LOG DE HOMOLOGACAO TEF PAYGO"));
  assert.ok(logText.includes(tx1.nsu_host));
  assert.ok(logText.includes("HOMOLOG01"));
});
