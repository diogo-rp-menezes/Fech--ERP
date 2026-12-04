import { createHash, createSign, createVerify } from "node:crypto";
import { ensure, lineTotal, type OrderItem, type Payment } from "../../shared/domain.js";
import type { LoadedCertificateA1 } from "./certificateA1.js";

export type NfceIssuer = {
  cnpj: string;
  legalName: string;
  tradeName: string;
  ie: string;
  crt: number;
  street: string;
  streetNumber: string;
  neighborhood: string;
  cityCode: string;
  cityName: string;
  uf: "DF";
  cep: string;
};

export type NfceItemTax = {
  ncm: string;
  cest?: string;
  gtin?: string;
  origin: string;
  cfop?: string;
  csosn?: string;
};

export type NfceBuildInput = {
  environment: "homologacao" | "producao";
  series: number;
  number: number;
  numericCode: string; // 8 digits (cNF)
  issuedAt: Date;
  issuer: NfceIssuer;
  cscId: string;
  cscToken: string;
  items: {
    item: OrderItem;
    unit: "UN" | "KG" | "L";
    tax: NfceItemTax;
  }[];
  discountCents: number;
  serviceCents: number;
  payments: Payment[];
  changeCents: number;
  certificate: LoadedCertificateA1;
};

const xmlEscape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const moneyStr = (cents: number) => (cents / 100).toFixed(2);
const qtyStr = (milli: number) => (milli / 1000).toFixed(4);

function brtIso(date: Date): string {
  const offset = -180; // America/Sao_Paulo (-03:00)
  const local = new Date(date.getTime() + offset * 60_000);
  return local.toISOString().slice(0, 19) + "-03:00";
}

export function mod11CheckDigit(key43: string): string {
  let weight = 2;
  let sum = 0;
  for (let i = key43.length - 1; i >= 0; i--) {
    const code = key43.charCodeAt(i) - 48;
    sum += code * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rem = sum % 11;
  return String(rem < 2 ? 0 : 11 - rem);
}

export function buildAccessKey(params: {
  ufCode?: string;
  issuedAt: Date;
  cnpj: string;
  model?: "65";
  series: number;
  number: number;
  tpEmis?: "1" | "9";
  numericCode: string;
}): { accessKey: string; dv: string } {
  const ufCode = params.ufCode ?? "53";
  const iso = brtIso(params.issuedAt);
  const aamm = iso.slice(2, 4) + iso.slice(5, 7);
  const serie = String(params.series).padStart(3, "0");
  const nNF = String(params.number).padStart(9, "0");
  const tpEmis = params.tpEmis ?? "1";
  const cNF = params.numericCode.padStart(8, "0").slice(-8);
  const key43 = `${ufCode}${aamm}${params.cnpj}${params.model ?? "65"}${serie}${nNF}${tpEmis}${cNF}`;
  ensure(key43.length === 43, "Chave de acesso NFC-e inválida.");
  const dv = mod11CheckDigit(key43);
  return { accessKey: key43 + dv, dv };
}

export function buildQrCodeUrl(params: {
  accessKey: string;
  environment: "homologacao" | "producao";
  cscId: string;
  cscToken: string;
}): { qrUrl: string; urlChave: string } {
  const tpAmb = params.environment === "producao" ? "1" : "2";
  const idCscNum = String(Number(params.cscId));
  const payload = `${params.accessKey}|2|${tpAmb}|${idCscNum}`;
  const hash = createHash("sha1")
    .update(payload + params.cscToken)
    .digest("hex")
    .toUpperCase();
  const base = "http://www.fazenda.df.gov.br/nfce/qrcode";
  return {
    qrUrl: `${base}?p=${payload}|${hash}`,
    urlChave: "www.fazenda.df.gov.br/nfce/consulta",
  };
}

const paymentCode: Record<Payment["method"], string> = {
  dinheiro: "01",
  cartao: "03",
  pix: "17",
  fiado: "05",
};

export function signInfNFe(
  infNFeXml: string,
  infNFeId: string,
  qrUrl: string,
  urlChave: string,
  cert: LoadedCertificateA1,
): string {
  // C14N inclusivo exige o namespace padrão declarado no elemento canônico <infNFe>.
  const canonicalInfNFe = infNFeXml.replace(
    `<infNFe Id="${infNFeId}" versao="4.00">`,
    `<infNFe xmlns="http://www.portalfiscal.inf.br/nfe" Id="${infNFeId}" versao="4.00">`,
  );
  const digestValue = createHash("sha1")
    .update(canonicalInfNFe, "utf8")
    .digest("base64");

  const signedInfoCanonical =
    `<SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#">` +
    `<CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"></CanonicalizationMethod>` +
    `<SignatureMethod Algorithm="http://www.w3.org/2000/09/xmldsig#rsa-sha1"></SignatureMethod>` +
    `<Reference URI="#${infNFeId}">` +
    `<Transforms>` +
    `<Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"></Transform>` +
    `<Transform Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"></Transform>` +
    `</Transforms>` +
    `<DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1"></DigestMethod>` +
    `<DigestValue>${digestValue}</DigestValue>` +
    `</Reference>` +
    `</SignedInfo>`;

  const signer = createSign("RSA-SHA1");
  signer.update(signedInfoCanonical, "utf8");
  const signatureValue = signer.sign(cert.privateKeyPem, "base64");

  const signedInfoInner = signedInfoCanonical.replace(
    `<SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#">`,
    `<SignedInfo>`,
  );

  const signatureBlock =
    `<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">` +
    signedInfoInner +
    `<SignatureValue>${signatureValue}</SignatureValue>` +
    `<KeyInfo><X509Data><X509Certificate>${cert.certificateBase64}</X509Certificate></X509Data></KeyInfo>` +
    `</Signature>`;

  const suplBlock =
    `<infNFeSupl>` +
    `<qrCode><![CDATA[${qrUrl}]]></qrCode>` +
    `<urlChave>${xmlEscape(urlChave)}</urlChave>` +
    `</infNFeSupl>`;

  return `<NFe xmlns="http://www.portalfiscal.inf.br/nfe">${infNFeXml}${suplBlock}${signatureBlock}</NFe>`;
}

export function verifySignedNfceXml(signedXml: string): boolean {
  const infMatch = signedXml.match(/<infNFe Id="(NFe[^"]+)" versao="4\.00">[\s\S]*?<\/infNFe>/);
  const digestMatch = signedXml.match(/<DigestValue>([^<]+)<\/DigestValue>/);
  const sigValMatch = signedXml.match(/<SignatureValue>([^<]+)<\/SignatureValue>/);
  const certMatch = signedXml.match(/<X509Certificate>([^<]+)<\/X509Certificate>/);
  const signedInfoMatch = signedXml.match(/<SignedInfo>[\s\S]*?<\/SignedInfo>/);
  if (!infMatch || !digestMatch || !sigValMatch || !certMatch || !signedInfoMatch)
    return false;

  const canonicalInf = infMatch[0].replace(
    `<infNFe Id="${infMatch[1]}" versao="4.00">`,
    `<infNFe xmlns="http://www.portalfiscal.inf.br/nfe" Id="${infMatch[1]}" versao="4.00">`,
  );
  const computedDigest = createHash("sha1")
    .update(canonicalInf, "utf8")
    .digest("base64");
  if (computedDigest !== digestMatch[1]) return false;

  const canonicalSignedInfo = signedInfoMatch[0].replace(
    "<SignedInfo>",
    `<SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#">`,
  );
  const pem =
    "-----BEGIN CERTIFICATE-----\n" +
    certMatch[1].replace(/(.{64})/g, "$1\n") +
    "\n-----END CERTIFICATE-----";
  const verifier = createVerify("RSA-SHA1");
  verifier.update(canonicalSignedInfo, "utf8");
  return verifier.verify(pem, sigValMatch[1], "base64");
}

export function buildNfceXml(input: NfceBuildInput): {
  accessKey: string;
  qrUrl: string;
  signedXml: string;
} {
  const { accessKey, dv } = buildAccessKey({
    issuedAt: input.issuedAt,
    cnpj: input.issuer.cnpj,
    series: input.series,
    number: input.number,
    numericCode: input.numericCode,
  });
  const { qrUrl, urlChave } = buildQrCodeUrl({
    accessKey,
    environment: input.environment,
    cscId: input.cscId,
    cscToken: input.cscToken,
  });
  const tpAmb = input.environment === "producao" ? "1" : "2";
  const xNome =
    input.environment === "homologacao"
      ? "NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL"
      : input.issuer.legalName;

  let totalProdCents = 0;
  let totalBcIcmsCents = 0;
  let totalIbsUfCents = 0;
  let totalCbsCents = 0;
  const isSimples = input.issuer.crt === 1 || input.issuer.crt === 2;
  const detXml = input.items
    .map((entry, idx) => {
      const nItem = idx + 1;
      const vProdCents = lineTotal(
        entry.item.unitCents,
        entry.item.quantityMilli,
      );
      totalProdCents += vProdCents;
      let ibsCbsItemXml = "";
      if (!isSimples) {
        totalBcIcmsCents += vProdCents;
        const vIbsUf = Math.round(vProdCents * 0.001); // 0.10% IBS UF (2026)
        const vCbs = Math.round(vProdCents * 0.009); // 0.90% CBS (2026)
        totalIbsUfCents += vIbsUf;
        totalCbsCents += vCbs;
        ibsCbsItemXml =
          `<IBSCBS>` +
          `<CST>000</CST>` +
          `<cClassTrib>000001</cClassTrib>` +
          `<gIBSCBS>` +
          `<vBC>${moneyStr(vProdCents)}</vBC>` +
          `<gIBSUF><pIBSUF>0.1000</pIBSUF><vIBSUF>${moneyStr(vIbsUf)}</vIBSUF></gIBSUF>` +
          `<gIBSMun><pIBSMun>0.0000</pIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun>` +
          `<vIBS>${moneyStr(vIbsUf)}</vIBS>` +
          `<gCBS><pCBS>0.9000</pCBS><vCBS>${moneyStr(vCbs)}</vCBS></gCBS>` +
          `</gIBSCBS>` +
          `</IBSCBS>`;
      }
      const xProd =
        input.environment === "homologacao" && nItem === 1
          ? "NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL"
          : entry.item.name;
      const gtin = entry.tax.gtin ?? "SEM GTIN";
      const cfop = entry.tax.cfop ?? "5102";
      const csosn = entry.tax.csosn ?? "102";
      const cestTag = entry.tax.cest ? `<CEST>${entry.tax.cest}</CEST>` : "";
      const icmsXml = isSimples
        ? `<ICMS><ICMSSN102><orig>${entry.tax.origin}</orig><CSOSN>${csosn}</CSOSN></ICMSSN102></ICMS>`
        : `<ICMS><ICMS00><orig>${entry.tax.origin}</orig><CST>00</CST><modBC>3</modBC><vBC>${moneyStr(vProdCents)}</vBC><pICMS>0.00</pICMS><vICMS>0.00</vICMS></ICMS00></ICMS>`;

      return (
        `<det nItem="${nItem}">` +
        `<prod>` +
        `<cProd>${xmlEscape(entry.item.productId.slice(0, 16))}</cProd>` +
        `<cEAN>${gtin}</cEAN>` +
        `<xProd>${xmlEscape(xProd.slice(0, 120))}</xProd>` +
        `<NCM>${entry.tax.ncm}</NCM>` +
        cestTag +
        `<CFOP>${cfop}</CFOP>` +
        `<uCom>${entry.unit}</uCom>` +
        `<qCom>${qtyStr(entry.item.quantityMilli)}</qCom>` +
        `<vUnCom>${moneyStr(entry.item.unitCents)}</vUnCom>` +
        `<vProd>${moneyStr(vProdCents)}</vProd>` +
        `<cEANTrib>${gtin}</cEANTrib>` +
        `<uTrib>${entry.unit}</uTrib>` +
        `<qTrib>${qtyStr(entry.item.quantityMilli)}</qTrib>` +
        `<vUnTrib>${moneyStr(entry.item.unitCents)}</vUnTrib>` +
        `<indTot>1</indTot>` +
        `</prod>` +
        `<imposto>` +
        icmsXml +
        `<PIS><PISOutr><CST>49</CST><vBC>0.00</vBC><pPIS>0.00</pPIS><vPIS>0.00</vPIS></PISOutr></PIS>` +
        `<COFINS><COFINSOutr><CST>49</CST><vBC>0.00</vBC><pCOFINS>0.00</pCOFINS><vCOFINS>0.00</vCOFINS></COFINSOutr></COFINS>` +
        ibsCbsItemXml +
        `</imposto>` +
        `</det>`
      );
    })
    .join("");

  const ibsCbsTotXml = isSimples
    ? ""
    : `<IBSCBSTot>` +
      `<vBCIBSCBS>${moneyStr(totalBcIcmsCents)}</vBCIBSCBS>` +
      `<gIBS>` +
      `<gIBSUF><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSUF>${moneyStr(totalIbsUfCents)}</vIBSUF></gIBSUF>` +
      `<gIBSMun><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSMun>0.00</vIBSMun></gIBSMun>` +
      `<vIBS>${moneyStr(totalIbsUfCents)}</vIBS>` +
      `<vCredPres>0.00</vCredPres>` +
      `<vCredPresCondSus>0.00</vCredPresCondSus>` +
      `</gIBS>` +
      `<gCBS>` +
      `<vDif>0.00</vDif>` +
      `<vDevTrib>0.00</vDevTrib>` +
      `<vCBS>${moneyStr(totalCbsCents)}</vCBS>` +
      `<vCredPres>0.00</vCredPres>` +
      `<vCredPresCondSus>0.00</vCredPresCondSus>` +
      `</gCBS>` +
      `</IBSCBSTot>`;

  const totalNfCents = totalProdCents - input.discountCents + input.serviceCents;
  const detPagXml = input.payments
    .map(
      (p) =>
        `<detPag><tPag>${paymentCode[p.method]}</tPag><vPag>${moneyStr(p.amountCents)}</vPag></detPag>`,
    )
    .join("");
  const trocoXml =
    input.changeCents > 0 ? `<vTroco>${moneyStr(input.changeCents)}</vTroco>` : "";

  const infNFeId = `NFe${accessKey}`;
  const infNFeXml =
    `<infNFe Id="${infNFeId}" versao="4.00">` +
    `<ide>` +
    `<cUF>53</cUF>` +
    `<cNF>${input.numericCode.padStart(8, "0").slice(-8)}</cNF>` +
    `<natOp>VENDA DE MERCADORIA</natOp>` +
    `<mod>65</mod>` +
    `<serie>${input.series}</serie>` +
    `<nNF>${input.number}</nNF>` +
    `<dhEmi>${brtIso(input.issuedAt)}</dhEmi>` +
    `<tpNF>1</tpNF>` +
    `<idDest>1</idDest>` +
    `<cMunFG>${input.issuer.cityCode}</cMunFG>` +
    `<tpImp>4</tpImp>` +
    `<tpEmis>1</tpEmis>` +
    `<cDV>${dv}</cDV>` +
    `<tpAmb>${tpAmb}</tpAmb>` +
    `<finNFe>1</finNFe>` +
    `<indFinal>1</indFinal>` +
    `<indPres>1</indPres>` +
    `<procEmi>0</procEmi>` +
    `<verProc>Fecho-ERP-0.1</verProc>` +
    `</ide>` +
    `<emit>` +
    `<CNPJ>${input.issuer.cnpj}</CNPJ>` +
    `<xNome>${xmlEscape(xNome.slice(0, 60))}</xNome>` +
    `<xFant>${xmlEscape(input.issuer.tradeName.slice(0, 60))}</xFant>` +
    `<enderEmit>` +
    `<xLgr>${xmlEscape(input.issuer.street.slice(0, 60))}</xLgr>` +
    `<nro>${xmlEscape(input.issuer.streetNumber.slice(0, 60))}</nro>` +
    `<xBairro>${xmlEscape(input.issuer.neighborhood.slice(0, 60))}</xBairro>` +
    `<cMun>${input.issuer.cityCode}</cMun>` +
    `<xMun>${xmlEscape(input.issuer.cityName.slice(0, 60))}</xMun>` +
    `<UF>DF</UF>` +
    `<CEP>${input.issuer.cep}</CEP>` +
    `<cPais>1058</cPais>` +
    `<xPais>BRASIL</xPais>` +
    `</enderEmit>` +
    `<IE>${input.issuer.ie}</IE>` +
    `<CRT>${input.issuer.crt}</CRT>` +
    `</emit>` +
    detXml +
    `<total><ICMSTot>` +
    `<vBC>${moneyStr(totalBcIcmsCents)}</vBC><vICMS>0.00</vICMS><vICMSDeson>0.00</vICMSDeson>` +
    `<vFCP>0.00</vFCP><vBCST>0.00</vBCST><vST>0.00</vST><vFCPST>0.00</vFCPST><vFCPSTRet>0.00</vFCPSTRet>` +
    `<vProd>${moneyStr(totalProdCents)}</vProd><vFrete>0.00</vFrete><vSeg>0.00</vSeg>` +
    `<vDesc>${moneyStr(input.discountCents)}</vDesc><vII>0.00</vII><vIPI>0.00</vIPI><vIPIDevol>0.00</vIPIDevol>` +
    `<vPIS>0.00</vPIS><vCOFINS>0.00</vCOFINS>` +
    `<vOutro>${moneyStr(input.serviceCents)}</vOutro>` +
    `<vNF>${moneyStr(totalNfCents)}</vNF>` +
    `</ICMSTot>${ibsCbsTotXml}</total>` +
    `<transp><modFrete>9</modFrete></transp>` +
    `<pag>${detPagXml}${trocoXml}</pag>` +
    `</infNFe>`;

  return {
    accessKey,
    qrUrl,
    signedXml: signInfNFe(infNFeXml, infNFeId, qrUrl, urlChave, input.certificate),
  };
}
