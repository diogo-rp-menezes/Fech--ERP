import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { businessDate } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import {
  loadCertificateA1,
  loadNfceSecrets,
} from "../server/fiscal/certificateA1.js";
import {
  buildAccessKey,
  buildQrCodeUrl,
  verifySignedNfceXml,
} from "../server/fiscal/nfceXml.js";
import {
  cancelNfceForSale,
  emitNfceForSale,
  flushPendingContingency,
  getNfceHealth,
  getNfceXmlForSale,
} from "../server/fiscal/nfceService.js";
import type { SvrsGateway } from "../server/fiscal/svrsClient.js";
import { fixture, reviewTestCommand } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const localPfxUrl = new URL("../.local/certs/emitente-a1.pfx", import.meta.url);
const hasLocalCert = existsSync(fileURLToPath(localPfxUrl));

test("chave de acesso NFC-e DF (mod 65) e QR Code v2.00 com CSC calculam DV e SHA-1 oficiais", () => {
  const issuedAt = new Date("2026-12-04T19:00:00-03:00");
  const { accessKey, dv } = buildAccessKey({
    issuedAt,
    cnpj: "41238799000136",
    series: 1,
    number: 1,
    numericCode: "12345678",
  });
  assert.equal(accessKey.length, 44);
  assert.ok(accessKey.startsWith("5326124123879900013665001000000001112345678"));
  assert.equal(accessKey.at(-1), dv);

  const cscToken = "BBDB938C-4DEF-4CBD-B377-97E3B5565AE6";
  const { qrUrl } = buildQrCodeUrl({
    accessKey,
    environment: "homologacao",
    cscId: "000001",
    cscToken,
  });
  const p = qrUrl.split("?p=")[1];
  const parts = p.split("|");
  assert.equal(parts.length, 5);
  assert.equal(parts[0], accessKey);
  assert.equal(parts[1], "2");
  assert.equal(parts[2], "2");
  assert.equal(parts[3], "1");
  const expectedSha1 = createHash("sha1")
    .update(`${accessKey}|2|2|1${cscToken}`)
    .digest("hex")
    .toUpperCase();
  assert.equal(parts[4], expectedSha1);
});

test(
  "certificado A1 real assina XML NFC-e 4.00 com XMLDSig verificável e fluxo transacional SVRS é idempotente",
  { skip: !hasLocalCert },
  async () => {
    const secrets = await loadNfceSecrets();
    const cert = loadCertificateA1(
      await readFile(secrets.pfxPath),
      secrets.pfxPassword,
      new Date("2026-12-04T19:00:00-03:00"),
    );
    assert.ok(cert.cnpj && /^\d{14}$/.test(cert.cnpj));
    assert.ok(cert.subject.length > 0);
    const certCnpj = cert.cnpj;

    const run = async (command: Command) => {
      const commandId = randomUUID();
      const { OperationService } = await import(
        "../server/services/operationService.js"
      );
      return new OperationService(f.db).execute(f.actors.Gerente, {
        commandId,
        command: await reviewTestCommand(f.db, command, commandId),
      });
    };

    // Configurar loja com CNPJ do certificado e emitente DF
    await run({
      type: "site.configure",
      name: "Emitente Homologação DF",
      issuerCnpj: certCnpj,
    });

    await f.db.pool.query(
      `INSERT INTO fiscal_issuer_config
        (site_id,legal_name,trade_name,ie,crt,street,street_number,neighborhood,city_code,city_name,uf,cep,environment,csc_id,series,next_number,cert_subject,cert_serial,cert_valid_until)
       VALUES(1,'EMITENTE HOMOLOGACAO DF LTDA','EMITENTE DF','0745600200196',3,'CLSW 300A BLOCO 01','LOJA 01','SETOR SUDOESTE','5300108','BRASILIA','DF','70673000','homologacao',$1,1,1,$2,$3,$4)`,
      [secrets.cscId, cert.subject, cert.serialNumber, cert.notAfter],
    );

    // Criar produto e aprovar NCM
    const today = businessDate(new Date());
    const { storeNcmSnapshot } = await import("../server/services/ncmCatalog.js");
    await f.db.transaction((c) =>
      storeNcmSnapshot(c, {
        referenceDate: today,
        legalAct: "Ato teste",
        sha256: "a".repeat(64),
        entries: [{ code: "22011000", description: "Águas minerais" }],
      }),
    );

    const prod = await run({
      type: "product.create",
      name: "Água Mineral DF",
      priceCents: 600,
      costCents: 200,
      unit: "UN",
      stockControl: false,
    });
    await run({
      type: "fiscal.productDraft",
      productId: prod.id,
      expectedProduct: { name: "Água Mineral DF", unit: "UN", kind: "revenda" },
      expectedRevision: 0,
      effectiveFrom: today,
      data: {
        ncm: "22011000",
        cestStatus: "notApplicable",
        origin: "0",
        taxUnit: "UN",
        taxFactor: "1",
      },
    });
    await run({
      type: "fiscal.productApprove",
      productId: prod.id,
      expectedRevision: 1,
      reviewReference: "OK DF",
    });

    // Abrir turno, vender e emitir NFC-e com gateway simulando timeout na 1a tentativa e consulta na 2a
    const shift = await run({ type: "shift.open", openingCents: 5000 });
    const order = await run({ type: "order.open", tableNumber: 1 });
    await run({
      type: "order.send",
      orderId: order.id,
      expectedVersion: 1,
      items: [{ productId: prod.id, quantityMilli: 1000, note: "" }],
    });
    const sale = await run({
      type: "sale.pay",
      orderId: order.id,
      expectedVersion: 2,
      shiftId: shift.id,
      expectedShiftVersion: 1,
      discountCents: 0,
      service: false,
      payments: [{ method: "dinheiro", amountCents: 600, reference: "" }],
    });

    let authorizeCalls = 0;
    const contingencyThenAuthorizeGateway: SvrsGateway = {
      async authorize(_env, _lot, signedXml) {
        authorizeCalls += 1;
        assert.equal(verifySignedNfceXml(signedXml), true);
        const tampered = signedXml.replace("6.00", "9.00");
        assert.equal(verifySignedNfceXml(tampered), false);
        if (authorizeCalls === 1) {
          throw new Error("Timeout simulado na SVRS");
        }
        assert.match(signedXml, /<tpEmis>9<\/tpEmis>/);
        assert.match(signedXml, /<dhCont>/);
        return {
          cStat: "100",
          xMotivo: "Autorizado o uso da NF-e",
          protocol: "353260000000001",
          rawXml:
            '<retEnviNFe><protNFe versao="4.00"><infProt><cStat>100</cStat><nProt>353260000000001</nProt></infProt></protNFe></retEnviNFe>',
        };
      },
      async consult() {
        return {
          cStat: "100",
          xMotivo: "Autorizado o uso da NF-e",
          protocol: "353260000000001",
          rawXml: "<retConsSitNFe/>",
        };
      },
      async cancelEvent(_env, _lot, signedEventXml) {
        assert.match(signedEventXml, /<tpEvento>110111<\/tpEvento>/);
        assert.match(signedEventXml, /<SignatureValue>/);
        return {
          cStat: "135",
          xMotivo: "Evento registrado e vinculado a NF-e",
          protocol: "353260000000099",
          rawXml:
            '<retEnvEvento><retEvento versao="1.00"><infEvento><cStat>135</cStat><nProt>353260000000099</nProt></infEvento></retEvento></retEnvEvento>',
        };
      },
    };

    // 1ª tentativa cai na rede -> fallback automático para contingência offline (tpEmis=9)
    const firstTry = await emitNfceForSale(
      f.db,
      f.actors.Gerente,
      sale.id,
      contingencyThenAuthorizeGateway,
      { cert, cscId: secrets.cscId, cscToken: secrets.cscToken },
    );
    assert.equal(firstTry.status, "contingency");
    assert.equal(firstTry.tp_emis, 9);
    assert.equal(firstTry.number, 1);
    assert.equal(verifySignedNfceXml(firstTry.signed_xml), true);

    const healthPending = await getNfceHealth(f.db.pool);
    assert.equal(healthPending.pendingContingencyCount, 1);

    // Retransmissão da contingência autoriza sem gastar número 2 e grava nfeProc
    const flushed = await flushPendingContingency(
      f.db,
      contingencyThenAuthorizeGateway,
      { cert, cscId: secrets.cscId, cscToken: secrets.cscToken },
    );
    assert.equal(flushed.authorized, 1);
    assert.equal(flushed.remaining, 0);

    const xmlExport = await getNfceXmlForSale(f.db.pool, sale.id);
    assert.match(xmlExport.xml, /<nfeProc /);
    assert.match(xmlExport.xml, /<protNFe /);
    assert.match(xmlExport.filename, /^nfce-\d{44}\.xml$/);

    const nextNumber = (
      await f.db.pool.query(
        "SELECT next_number FROM fiscal_issuer_config WHERE site_id=1",
      )
    ).rows[0].next_number;
    assert.equal(nextNumber, 2);

    const { renderDanfeNfceHtml } = await import(
      "../server/fiscal/danfeNfce.js"
    );
    const danfeHtml = await renderDanfeNfceHtml(f.db.pool, sale.id);
    assert.match(danfeHtml, /<svg /);
    assert.match(danfeHtml, /353260000000001/);
    assert.match(danfeHtml, /HOMOLOGAÇÃO/);

    // Cancelamento oficial evento 110111 -> cStat 135
    const cancelled = await cancelNfceForSale(
      f.db,
      f.actors.Gerente,
      sale.id,
      "Cancelamento de teste em homologacao DF",
      contingencyThenAuthorizeGateway,
      { cert, cscId: secrets.cscId, cscToken: secrets.cscToken },
    );
    assert.equal(cancelled.status, "cancelled");
    assert.equal(cancelled.cancel_protocol, "353260000000099");

    const healthAfter = await getNfceHealth(f.db.pool);
    assert.equal(healthAfter.pendingContingencyCount, 0);
  },
);
