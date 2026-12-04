import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture } from "./helpers.js";
import { OperationService } from "../server/services/operationService.js";
import { importNcmSnapshot } from "../server/services/ncmCatalog.js";
import type { Command } from "../shared/commands.js";
import type {
  ClassificationInput,
  ClassificationResult,
} from "../shared/fiscalClassification.js";

const f = await fixture(undefined, "training");
after(() => f.close());
const service = new OperationService(f.db);
const headers = { "x-fecho-request": "1" };
const gtin = "7891234567895";
let manager: string, cashier: string, productId: string, preparedId: string;

function xml(
  lines: number,
  ncm = "22011000",
  cest = "0300504",
  options: {
    supplier?: string;
    number?: string;
    code?: string;
    unit?: string;
    description?: string;
    date?: string;
    environment?: string;
  } = {},
) {
  const supplier = options.supplier ?? "11444777000161";
  const digits = `532611${supplier}55001${options.number ?? "000000001"}100000001`;
  const sum = [...digits]
    .reverse()
    .reduce((s, d, i) => s + Number(d) * (2 + (i % 8)), 0);
  const mod = 11 - (sum % 11);
  const key = digits + (mod >= 10 ? 0 : mod);
  const items = Array.from(
    { length: lines },
    (_, i) =>
      `<det nItem="${i + 1}"><prod><cProd>${options.code ?? "AGUA-TESTE"}</cProd><cEAN>${gtin}</cEAN><xProd>${options.description ?? "Água fictícia"}</xProd><NCM>${ncm}</NCM><CEST>${cest}</CEST><uCom>${options.unit ?? "UN"}</uCom></prod><imposto><ICMS><ICMSSN500><CSOSN>500</CSOSN></ICMSSN500></ICMS></imposto></det>`,
  ).join("");
  return `<nfeProc><NFe><infNFe Id="NFe${key}"><ide><mod>55</mod><dhEmi>${options.date ?? "2026-11-08"}T12:00:00-03:00</dhEmi><tpNF>1</tpNF><tpAmb>${options.environment ?? "2"}</tpAmb></ide><emit><CNPJ>${supplier}</CNPJ></emit>${items}<total><ICMSTot><vNF>20.00</vNF></ICMSTot></total></infNFe></NFe><protNFe><infProt><tpAmb>${options.environment ?? "2"}</tpAmb><chNFe>${key}</chNFe><cStat>100</cStat><nProt>123456789012345</nProt></infProt></protNFe></nfeProc>`;
}
const scenario = (): ClassificationInput => ({
  productId,
  productVersion: 1,
  date: "2026-11-08",
  crt: "1",
  icmsTreatment: "unknown",
  rtcRegime: "unknown",
  restaurantSupply: "unknown",
});
const preview = (input: ClassificationInput, cookie = manager) =>
  f.app.inject({
    method: "POST",
    url: "/v1/fiscal/classification/preview",
    headers: { ...headers, cookie },
    payload: input,
  });
const read = async (input: ClassificationInput) => {
  const response = await preview(input);
  assert.equal(response.statusCode, 200, response.body);
  return response.json<ClassificationResult>();
};
const save = (
  input: ClassificationInput,
  fingerprint: string,
  cookie = manager,
) =>
  f.app.inject({
    method: "POST",
    url: "/v1/commands",
    headers: { ...headers, cookie },
    payload: {
      commandId: randomUUID(),
      command: { type: "fiscal.classificationTrial", input, fingerprint },
    },
  });
const command = (
  payload: Command,
  cookie = manager,
  commandId = randomUUID(),
) =>
  f.app.inject({
    method: "POST",
    url: "/v1/commands",
    headers: { ...headers, cookie },
    payload: { commandId, command: payload },
  });

before(async () => {
  const login = async (username: string) => {
    const response = await f.app.inject({
      method: "POST",
      url: "/v1/auth/login",
      headers,
      payload: { username, credential: "test-password-123" },
    });
    assert.equal(response.statusCode, 200, response.body);
    return "fecho=" + response.cookies[0].value;
  };
  manager = await login("user0");
  cashier = await login("user1");
  const create = (name: string, kind: "revenda" | "preparado") =>
    service.execute(f.actors.Gerente, {
      commandId: randomUUID(),
      command: {
        type: "product.create",
        name,
        kind,
        priceCents: 600,
        costCents: 100,
        unit: "UN",
        stockControl: false,
      },
    });
  productId = (await create("Água mineral fictícia", "revenda")).id;
  preparedId = (await create("Lanche fictício", "preparado")).id;
});

test("nome lista NCM sem selecionar, e NCM de água devolve alternativas de CEST sem presumir ST", async () => {
  const initial = await read(scenario());
  assert.equal(initial.ncm, undefined);
  assert.ok(initial.ncmCandidates.some((item) => item.code === "22011000"));
  const water = await read({ ...scenario(), ncm: "22011000" });
  assert.ok(water.cestCandidates.length > 1);
  assert.equal(water.cest, undefined);
  assert.equal(water.csosn, undefined);
  const other = await read({ ...scenario(), ncm: "22019000", cest: "0302400" });
  assert.equal(other.cest, undefined);
  assert.ok(!other.cestCandidates.some((item) => item.code === "0302400"));
});

test("GTIN exato antecipa NCM/CEST, mas divergência e repetição ficam para revisão", async () => {
  const exact = await read({ ...scenario(), gtin, xml: xml(1) });
  assert.equal(exact.ncm, "22011000");
  assert.equal(exact.cest, "0300504");
  assert.equal(exact.csosn, undefined);
  assert.equal(exact.supplier?.line, 1);
  const duplicate = await read({ ...scenario(), gtin, xml: xml(2) });
  assert.equal(duplicate.ncm, undefined);
  assert.match(duplicate.issues.join(" "), /várias linhas/);
  const conflict = await read({
    ...scenario(),
    gtin,
    xml: xml(1),
    ncm: "22021000",
  });
  assert.equal(conflict.cest, undefined);
  assert.match(conflict.issues.join(" "), /diverge do XML/);
  assert.equal(
    (await preview({ ...scenario(), gtin: "7891234567890", xml: xml(1) }))
      .statusCode,
    422,
  );
});

test("IBS/CBS separa o fornecimento preparado da revenda e CSOSN só deriva do cenário explícito", async () => {
  const candidate = {
    ...scenario(),
    rtcRegime: "regular",
    restaurantSupply: "preparedFood",
    cClassTrib: "200047",
    icmsTreatment: "simplesWithoutCredit",
  } as const;
  const prepared = await read({ ...candidate, productId: preparedId });
  assert.equal(prepared.cstIbsCbs, "200");
  assert.equal(prepared.csosn, "102");
  const resale = await read({
    ...candidate,
    restaurantSupply: "resale",
    crt: "3",
  });
  assert.equal(resale.cstIbsCbs, undefined);
  assert.equal(resale.csosn, undefined);
  assert.ok(!resale.rtcCandidates.some(({ code }) => code === "200047"));
  const noRegime = await read({
    ...candidate,
    productId: preparedId,
    rtcRegime: "unknown",
  });
  assert.equal(noRegime.cstIbsCbs, undefined);
});

test("salva rascunho idempotente, sem XML bruto ou efeito fiscal, e exige gerente e prévia atual", async () => {
  const input = { ...scenario(), gtin, xml: xml(1) };
  const result = await read(input);
  assert.equal((await preview(input, cashier)).statusCode, 403);
  assert.equal(
    (await save(input, result.fingerprint, cashier)).statusCode,
    403,
  );
  assert.equal((await save(input, "a".repeat(64))).statusCode, 409);
  const first = await save(input, result.fingerprint);
  const replay = await save(input, result.fingerprint);
  assert.equal(first.statusCode, 200, first.body);
  assert.equal(replay.json().id, first.json().id);
  const latest = await f.app.inject({
    url: `/v1/fiscal/classification/latest?productId=${productId}`,
    headers: { cookie: manager },
  });
  assert.equal(latest.json().classification.ncm, "22011000");
  const rows = (
    await f.db.pool.query("SELECT snapshot FROM fiscal_classification_trials")
  ).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].snapshot.environment, "simulation");
  assert.match(rows[0].snapshot.evidence.sha256, /^[a-f0-9]{64}$/);
  assert.equal(rows[0].snapshot.parameters.xml, undefined);
  const audit = (
    await f.db.pool.query(
      "SELECT detail FROM audit WHERE action='fiscal.classificationTrial'",
    )
  ).rows;
  assert.ok(audit.every(({ detail }) => detail.input === undefined));
  assert.equal(
    (await f.db.pool.query("SELECT count(*) AS n FROM fiscal_documents"))
      .rows[0].n,
    0,
  );
  assert.equal(
    (await preview({ ...input, productVersion: 2 })).statusCode,
    409,
  );
});

test("revisão é idempotente, reutiliza uma compra equivalente e sinaliza exceções", async () => {
  const input = { ...scenario(), gtin, xml: xml(1) };
  const initial = await read(input);
  assert.equal(initial.supplierReview?.canRecord, true);
  const saved = await save(input, initial.fingerprint);
  const record = {
    type: "fiscal.supplierReviewRecord",
    trialId: saved.json().id,
    validUntil: "2026-11-10",
    reviewReference: "Parecer fictício 001",
  } as const;
  assert.equal((await command(record, cashier)).statusCode, 403);
  assert.equal(
    (await command({ ...record, validUntil: "2026-11-07" })).statusCode,
    422,
  );
  const commandId = randomUUID();
  const approval = await command(record, manager, commandId);
  assert.equal(approval.statusCode, 200, approval.body);
  assert.equal(
    (await command(record, manager, commandId)).json().id,
    approval.json().id,
  );
  assert.equal((await command(record)).statusCode, 409);

  const next = (overrides = {}, date = "2026-11-09", cest = "0300504") => ({
    ...input,
    date,
    xml: xml(1, "22011000", cest, { number: "000000002", date, ...overrides }),
  });
  const match = await read(next());
  assert.equal(match.supplierReview?.status, "matched");
  assert.equal(match.ncm, "22011000");
  assert.equal(match.cest, "0300504");
  assert.equal(match.csosn, undefined);
  assert.equal(match.cstIbsCbs, undefined);
  for (const input of [
    next({ unit: "CX" }),
    next({ description: "Água em vidro" }),
    next({}, "2026-11-11"),
    next({}, "2026-11-09", "0300300"),
  ]) {
    const exception = await read(input);
    assert.equal(exception.supplierReview?.status, "exception");
    assert.equal(exception.ncm, undefined);
    assert.equal(exception.cest, undefined);
  }
  assert.equal(
    (await read(next({ supplier: "00000000000000" }))).supplierReview?.status,
    "pending",
  );
  assert.equal(
    (await read(next({ code: "OUTRO-CODIGO" }))).supplierReview?.status,
    "pending",
  );
  const productionXml = next({ environment: "1" });
  const production = await read(productionXml);
  assert.equal(production.supplierReview?.canRecord, false);
  const productionTrial = await save(productionXml, production.fingerprint);
  assert.equal(
    (await command({ ...record, trialId: productionTrial.json().id }))
      .statusCode,
    422,
  );

  await f.db.pool.query(
    "UPDATE products SET quantity=quantity+1,version=version+1 WHERE id=$1",
    [productId],
  );
  assert.equal(
    (await read({ ...next(), productVersion: 2 })).supplierReview?.status,
    "matched",
  );
  await f.db.pool.query(
    "UPDATE products SET name='Outra água',version=version+1 WHERE id=$1",
    [productId],
  );
  assert.equal(
    (await read({ ...next(), productVersion: 3 })).supplierReview?.status,
    "exception",
  );
  const stop = {
    type: "fiscal.supplierReviewEnd",
    reviewId: approval.json().id,
    reason: "Mudança de apresentação",
  } as const;
  assert.equal((await command(stop, cashier)).statusCode, 403);
  assert.equal((await command(stop)).statusCode, 200);
  assert.equal((await command(stop)).statusCode, 409);
  assert.equal(
    (await read({ ...next(), productVersion: 3 })).supplierReview?.status,
    "pending",
  );
  const history = (
    await f.db.pool.query(
      "SELECT recorded_by,review_reference,ended_at FROM fiscal_supplier_item_reviews",
    )
  ).rows;
  assert.equal(history.length, 1);
  assert.equal(history[0].recorded_by, f.actors.Gerente.id);
  assert.equal(history[0].review_reference, record.reviewReference);
  assert.ok(history[0].ended_at);
});

test("versão Classif é importada uma vez, consultada offline e invalida a prévia antiga", async () => {
  const input = {
    ...scenario(),
    productVersion: 3,
    ncm: "22011000",
    gtin,
    xml: xml(1),
  };
  const old = await read(input);
  const trial = await save(input, old.fingerprint);
  const review = await command({
    type: "fiscal.supplierReviewRecord",
    trialId: trial.json().id,
    validUntil: "2026-11-08",
    reviewReference: "Nova revisão simulada",
  });
  assert.equal(review.statusCode, 200, review.body);
  const matched = await read(input);
  assert.equal(matched.supplierReview?.status, "matched");
  const entry = {
    Descricao: "Água mineral de ensaio",
    Data_Inicio: "01/04/2022",
    Data_Fim: "31/12/9999",
  };
  const file = JSON.stringify({
    Data_Ultima_Atualizacao_NCM: "Vigente em 08/11/2026",
    Ato: "Referência de teste",
    Nomenclaturas: [
      { ...entry, Codigo: "2201.10.00" },
      ...Array.from({ length: 1000 }, (_, index) => ({
        ...entry,
        Codigo: String(10000000 + index),
      })),
      { ...entry, Codigo: "20000000", Data_Inicio: "09/11/2026" },
    ],
  });
  await importNcmSnapshot(f.db, file);
  await importNcmSnapshot(f.db, file);
  assert.equal(
    (await f.db.pool.query("SELECT count(*) AS n FROM fiscal_ncm_snapshots"))
      .rows[0].n,
    1,
  );
  const current = await read(input);
  assert.match(current.reference, /Referência de teste/);
  assert.equal(current.ncm, "22011000");
  assert.equal(current.supplierReview?.status, "exception");
  assert.match(current.supplierReview!.message, /tabela fiscal mudou/);
  assert.equal((await read({ ...input, ncm: "20000000" })).ncm, undefined);
  assert.equal((await save(input, matched.fingerprint)).statusCode, 409);
});
