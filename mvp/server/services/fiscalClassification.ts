import { createHash, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import type {
  ClassificationInput,
  ClassificationResult,
  FiscalCode,
  SupplierReview,
} from "../../shared/fiscalClassification.js";
import { ensure, type Actor } from "../../shared/domain.js";
import { readProcessedNfe } from "./fiscalService.js";
import { ncmSnapshotAt, sampleNcmReference } from "./ncmCatalog.js";
import {
  cestReference,
  openSupplierReview,
  reviewableSupplier,
  sameFiscalProduct,
  supplierReviewKey,
} from "./supplierFiscalReview.js";

const referenceDate = "2026-11-08";
const sampleNcm: FiscalCode[] = [
  { code: "22011000", description: "Águas minerais e águas gaseificadas" },
  { code: "22019000", description: "Outras águas da posição 2201" },
  {
    code: "22021000",
    description: "Águas com açúcar, edulcorantes ou aromatizadas",
  },
  { code: "22030000", description: "Cervejas de malte" },
];

// Recorte de laboratório do Anexo IV do Convênio ICMS 142/18.
const waterCest = [
  {
    code: "0300300",
    description: "Água mineral ou potável em vidro descartável",
  },
  {
    code: "0300301",
    description: "Água com sais adicionados em vidro descartável",
  },
  {
    code: "0300500",
    description: "Água mineral ou potável em copo plástico descartável",
  },
  {
    code: "0300501",
    description: "Água com sais adicionados em copo plástico descartável",
  },
  {
    code: "0300502",
    description: "Água mineral ou potável em jarra descartável",
  },
  {
    code: "0300503",
    description: "Água com sais adicionados em jarra descartável",
  },
  {
    code: "0300504",
    description: "Água mineral ou potável nas demais embalagens descartáveis",
  },
  {
    code: "0300505",
    description: "Água com sais adicionados nas demais embalagens descartáveis",
  },
  {
    code: "0300600",
    description:
      "Outras águas minerais ou potáveis, observadas as exceções do Anexo IV",
  },
  {
    code: "0302400",
    description: "Água mineral em embalagem retornável de 10 a menos de 20 L",
    ncm: "22011000",
  },
  {
    code: "0302500",
    description: "Água mineral em embalagem retornável de 20 L ou mais",
    ncm: "22011000",
  },
];
const rtcSample = [
  {
    code: "000001",
    cst: "000",
    description: "Tributação integral, quando aplicável",
  },
  {
    code: "200047",
    cst: "200",
    description: "Regime de bares e restaurantes, quando aplicável",
  },
];

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");

function validGtin(value: string) {
  const sum = [...value.slice(0, -1)]
    .reverse()
    .reduce(
      (total, digit, index) => total + Number(digit) * (index % 2 ? 1 : 3),
      0,
    );
  return /[1-9]/.test(value) && (10 - (sum % 10)) % 10 === Number(value.at(-1));
}

function supplierEvidence(input: ClassificationInput, issues: string[]) {
  if (!input.xml) return;
  if (!input.gtin) {
    issues.push(
      "Informe o GTIN da embalagem para cruzar com a NF-e do fornecedor.",
    );
    return;
  }
  const { info, key, issuerCnpj, testDocument } = readProcessedNfe(input.xml);
  ensure(
    info.ide.mod === "55",
    "Use uma NF-e modelo 55 para a evidência de fornecedor.",
  );
  const lines: { "@_nItem"?: string; prod?: Record<string, string> }[] =
    Array.isArray(info.det) ? info.det : [info.det];
  const matches = lines.filter((line) => line?.prod?.cEAN === input.gtin);
  if (matches.length !== 1) {
    issues.push(
      matches.length
        ? "O GTIN aparece em várias linhas do XML. Revise as linhas antes de aproveitar o cadastro."
        : "O XML não contém uma linha com esse GTIN comercial.",
    );
    return;
  }
  const row = matches[0];
  const line = Number(row["@_nItem"]);
  const { NCM: ncm, CEST: cest, xProd: description, cProd, uCom } = row.prod!;
  if (
    !Number.isInteger(line) ||
    line < 1 ||
    line > 990 ||
    typeof description !== "string" ||
    !description ||
    description.length > 120 ||
    typeof ncm !== "string" ||
    !/^\d{8}$/.test(ncm) ||
    (cest !== undefined && !/^\d{7}$/.test(cest))
  ) {
    issues.push(
      "A linha encontrada traz identificação ou códigos fiscais inválidos.",
    );
    return;
  }
  return {
    key,
    issuerCnpj,
    line,
    description,
    ncm,
    cest,
    testDocument,
    gtin: input.gtin,
    supplierCode:
      typeof cProd === "string" && cProd.length <= 60 ? cProd : undefined,
    unit: typeof uCom === "string" && uCom.length <= 6 ? uCom : undefined,
    issuedDate:
      typeof info.ide.dhEmi === "string"
        ? info.ide.dhEmi.slice(0, 10)
        : undefined,
  };
}

export async function classifyProduct(
  c: PoolClient,
  input: ClassificationInput,
) {
  const product = (
    await c.query(
      "SELECT id, name, kind, unit, version, active FROM products WHERE id=$1",
      [input.productId],
    )
  ).rows[0];
  ensure(product, "Produto não encontrado.", 404);
  ensure(
    product.version === input.productVersion,
    "O produto mudou. Atualize o cadastro e refaça a simulação.",
    409,
  );
  ensure(
    product.kind !== "servico",
    "O laboratório NFC-e atende mercadorias. Serviços usam classificação própria.",
  );
  if (input.gtin)
    ensure(
      validGtin(input.gtin),
      "O dígito verificador do GTIN está incorreto.",
    );
  const catalog = await ncmSnapshotAt(c, input.date);
  const references = {
    ncm: catalog?.sha256 ?? sampleNcmReference,
    cest: cestReference,
    rtc: "it-2025.002-1.70-sample",
  };
  const entries: FiscalCode[] =
    catalog?.entries ?? (input.date >= referenceDate ? sampleNcm : []);
  const issues: string[] = [];
  if (!catalog)
    issues.push(
      "NCM consultado no recorte de ensaio. Importe uma tabela Classif para ampliar a consulta.",
    );
  if (catalog && catalog.reference_date !== input.date)
    issues.push(
      "O Classif consultado é de outra data. Confira a vigência na data simulada.",
    );
  if (input.date !== referenceDate)
    issues.push(
      "O recorte CEST e IBS/CBS foi conferido em 08/11/2026. Revise as regras da data simulada.",
    );
  const evidence = supplierEvidence(input, issues);
  const supplierKey = supplierReviewKey(evidence);
  const supplierIdentity = reviewableSupplier(evidence);
  const openReview =
    supplierKey && (await openSupplierReview(c, product.id, supplierKey));
  let reviewConflict: string | undefined;
  if (openReview) {
    if (!sameFiscalProduct(product, openReview.product))
      reviewConflict =
        "O nome, a unidade, o tipo ou a situação do produto mudou desde a revisão.";
    else if (
      !supplierIdentity ||
      supplierIdentity.description !== openReview.evidence.description ||
      supplierIdentity.unit !== openReview.evidence.unit
    )
      reviewConflict =
        "A descrição ou a unidade comercial mudou, ou faltam dados da linha.";
    else if (
      input.date < openReview.validFrom ||
      input.date > openReview.validUntil ||
      supplierIdentity.issuedDate < openReview.validFrom ||
      supplierIdentity.issuedDate > input.date
    )
      reviewConflict =
        "A data da NF-e ou do ensaio está fora da vigência da revisão.";
    else if (
      references.ncm !== openReview.references.ncm ||
      references.cest !== openReview.references.cest
    )
      reviewConflict = "A tabela fiscal mudou desde a revisão.";
    else if (
      evidence?.ncm !== openReview.evidence.ncm ||
      evidence?.cest !== openReview.evidence.cest ||
      (input.ncm && input.ncm !== openReview.evidence.ncm) ||
      (input.cest && input.cest !== openReview.evidence.cest)
    )
      reviewConflict = "NCM ou CEST diverge da classificação registrada.";
  }
  const suggested = reviewConflict
    ? undefined
    : (openReview?.evidence ?? evidence);
  const proposedNcm = input.ncm ?? suggested?.ncm;
  const ncm = entries.find((item) => item.code === proposedNcm)?.code;
  if (proposedNcm && !ncm)
    issues.push(
      "NCM informado ausente na tabela de referência disponível para a data.",
    );
  if (input.ncm && evidence && input.ncm !== evidence.ncm)
    issues.push("O NCM selecionado diverge do XML do fornecedor.");
  const words = normalize(input.search ?? product.name)
    .split(" ")
    .filter(
      (word) =>
        word.length >= 3 &&
        !["ensaio", "para", "com", "sem", "dos", "das"].includes(word),
    );
  const ncmCandidates = entries
    .map((item) => {
      const label = new Set(normalize(item.description).split(" "));
      const score = words.filter(
        (word) =>
          label.has(word) ||
          label.has(word + "s") ||
          (word.endsWith("s") && label.has(word.slice(0, -1))),
      ).length;
      return {
        item,
        score: item.code === ncm ? Number.MAX_SAFE_INTEGER : score,
      };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.item.code.localeCompare(b.item.code))
    .slice(0, 8)
    .map(({ item }) => item);
  if (!ncm)
    issues.push(
      "Revise composição e apresentação antes de selecionar o NCM. O nome serve para localizar candidatos.",
    );

  const cestCandidates =
    ["22011000", "22019000"].includes(ncm ?? "") && input.date >= referenceDate
      ? waterCest
          .filter((row) => !row.ncm || row.ncm === ncm)
          .map(({ code, description }) => ({ code, description }))
      : [];
  const proposedCest =
    input.cest ?? (ncm && suggested?.ncm === ncm ? suggested.cest : undefined);
  const cest = cestCandidates.find((item) => item.code === proposedCest)?.code;
  if (input.cest && evidence?.cest && input.cest !== evidence.cest)
    issues.push("O CEST selecionado diverge do XML do fornecedor.");
  if (proposedCest && !cest)
    issues.push("CEST ainda sem confirmação no recorte disponível para o NCM.");
  if (cestCandidates.length && !cest)
    issues.push(
      "Compare embalagem, capacidade e composição para escolher o CEST.",
    );
  if (ncm && !cestCandidates.length)
    issues.push("O recorte não determina se o produto tem CEST.");

  const preparedHere = ["preparedFood", "preparedNonAlcoholic"].includes(
    input.restaurantSupply,
  );
  const restaurantScenario = preparedHere && product.kind === "preparado";
  const rtcCandidates =
    input.date < referenceDate || input.rtcRegime !== "regular"
      ? []
      : rtcSample.filter(
          (row) =>
            row.code ===
            (restaurantScenario
              ? "200047"
              : ["resale", "alcoholic", "contractedFood"].includes(
                    input.restaurantSupply,
                  )
                ? "000001"
                : ""),
        );
  if (!rtcCandidates.length)
    issues.push(
      "Confira o tipo de fornecimento, o cadastro do produto e a aplicação do IBS/CBS no período.",
    );
  const rtc = rtcCandidates.find((row) => row.code === input.cClassTrib);
  if (input.cClassTrib && !rtc)
    issues.push("cClassTrib fora do cenário coberto pelo ensaio.");
  if (input.crt !== "1" && input.icmsTreatment !== "unknown")
    issues.push(
      "Este ensaio de CSOSN cobre apenas CRT 1. Revise o regime informado.",
    );
  const csosn =
    input.crt === "1"
      ? {
          unknown: undefined,
          simplesWithoutCredit: "102",
          previouslyCollected: "500",
        }[input.icmsTreatment]
      : undefined;
  if (!csosn)
    issues.push("Situação do ICMS sem CSOSN definido no recorte de ensaio.");
  issues.push(
    "Confirme o tratamento do ICMS no DF e a aplicação do IBS/CBS com a contabilidade.",
  );

  const { xml, search: _search, ...parameters } = input;
  const supplier = evidence && {
    line: evidence.line,
    description: evidence.description,
    ncm: evidence.ncm,
    cest: evidence.cest,
    supplierCode: evidence.supplierCode,
    unit: evidence.unit,
  };
  let supplierReview: SupplierReview | undefined;
  if (openReview) {
    supplierReview = {
      status: reviewConflict ? "exception" : "matched",
      message:
        reviewConflict ??
        "NCM e CEST reaproveitados da revisão registrada para esta apresentação.",
      canRecord: false,
      active: {
        id: openReview.id,
        validUntil: openReview.validUntil,
        reference: openReview.reference,
      },
    };
  } else if (input.xml) {
    const canRecord = Boolean(
      supplierIdentity &&
        product.active &&
        product.kind === "revenda" &&
        supplierIdentity.issuedDate <= input.date &&
        supplierIdentity.ncm === ncm &&
        supplierIdentity.cest === cest,
    );
    supplierReview = {
      status: "pending",
      canRecord,
      message: canRecord
        ? "Este fornecedor e esta apresentação ainda aguardam revisão."
        : "Sem revisão reutilizável. O registro exige uma linha completa de NF-e de ensaio com NCM e CEST coerentes.",
    };
  }
  const snapshot = {
    environment: "simulation",
    product,
    parameters,
    references,
    evidence: evidence && { ...evidence, sha256: hash(xml!) },
    supplierReview,
    classification: {
      ncm,
      cest,
      csosn,
      cClassTrib: rtc?.code,
      cstIbsCbs: rtc?.cst,
    },
    issues,
  };
  const result: ClassificationResult = {
    fingerprint: hash(JSON.stringify(snapshot)),
    reference: catalog
      ? `Classif ${catalog.reference_date} · ${catalog.legal_act}`
      : "NCM de ensaio",
    ncm,
    cest,
    ncmCandidates,
    cestCandidates,
    rtcCandidates,
    cstIbsCbs: rtc?.cst,
    csosn,
    supplier,
    supplierReview,
    issues,
  };
  return { result, snapshot };
}

export async function saveClassificationTrial(
  c: PoolClient,
  actor: Actor,
  input: ClassificationInput,
  fingerprint: string,
) {
  const { result, snapshot } = await classifyProduct(c, input);
  ensure(
    result.fingerprint === fingerprint,
    "As referências mudaram. Confira uma nova simulação.",
    409,
  );
  const id = randomUUID();
  const existing = (
    await c.query(
      "SELECT id FROM fiscal_classification_trials WHERE actor_id=$1 AND fingerprint=$2",
      [actor.id, fingerprint],
    )
  ).rows[0];
  if (existing) return { id: existing.id as string };
  await c.query(
    `INSERT INTO fiscal_classification_trials(id,product_id,product_version,actor_id,reference_date,snapshot,fingerprint)
     VALUES($1,$2,$3,$4,$5,$6,$7)`,
    [
      id,
      input.productId,
      input.productVersion,
      actor.id,
      input.date,
      JSON.stringify(snapshot),
      fingerprint,
    ],
  );
  return { id };
}
