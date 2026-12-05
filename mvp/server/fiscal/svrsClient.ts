import { readFileSync } from "node:fs";
import https from "node:https";
import tls from "node:tls";
import { XMLParser } from "fast-xml-parser";
import type { LoadedCertificateA1 } from "./certificateA1.js";

export type SvrsResponse = {
  cStat: string;
  xMotivo: string;
  protocol: string | null;
  rawXml: string;
};

export interface SvrsGateway {
  authorize(
    environment: "homologacao" | "producao",
    lotId: string,
    signedXml: string,
    cert: LoadedCertificateA1,
  ): Promise<SvrsResponse>;
  consult(
    environment: "homologacao" | "producao",
    accessKey: string,
    cert: LoadedCertificateA1,
  ): Promise<SvrsResponse>;
  cancelEvent(
    environment: "homologacao" | "producao",
    lotId: string,
    signedEventXml: string,
    cert: LoadedCertificateA1,
  ): Promise<SvrsResponse>;
}

const endpoints = {
  homologacao: {
    authorize:
      "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx",
    consult:
      "https://nfce-homologacao.svrs.rs.gov.br/ws/NfeConsulta/NFeConsulta4.asmx",
    event:
      "https://nfce-homologacao.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx",
  },
  producao: {
    authorize:
      "https://nfce.svrs.rs.gov.br/ws/NfeAutorizacao/NFeAutorizacao4.asmx",
    consult: "https://nfce.svrs.rs.gov.br/ws/NfeConsulta/NFeConsulta4.asmx",
    event:
      "https://nfce.svrs.rs.gov.br/ws/recepcaoevento/recepcaoevento4.asmx",
  },
} as const;

const parser = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: true,
  parseTagValue: false,
});

const icpBrasilCa = readFileSync(
  new URL("./ca/icp-brasil-svrs.pem", import.meta.url),
  "utf8",
);

function trustedCaBundle(): string[] {
  const getCa = (
    tls as unknown as {
      getCACertificates?: (type: "default" | "system") => string[];
    }
  ).getCACertificates;
  return [
    ...(getCa ? [...getCa("default"), ...getCa("system")] : []),
    icpBrasilCa,
  ];
}

function postSoap(
  url: string,
  soapBody: string,
  cert: LoadedCertificateA1,
  timeoutMs = 15_000,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: "POST",
        key: cert.privateKeyPem,
        cert: cert.certificatePem,
        ca: trustedCaBundle(),
        timeout: timeoutMs,
        headers: {
          "Content-Type": "application/soap+xml; charset=utf-8",
          "Content-Length": Buffer.byteLength(soapBody, "utf8"),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`SVRS HTTP ${res.statusCode}: ${text.slice(0, 200)}`));
            return;
          }
          resolve(text);
        });
      },
    );
    req.on("timeout", () => {
      req.destroy(new Error("Timeout na comunicação com a SVRS."));
    });
    req.on("error", reject);
    req.write(soapBody, "utf8");
    req.end();
  });
}

function parseAuthorization(rawXml: string): SvrsResponse {
  const parsed = parser.parse(rawXml);
  const body = parsed?.Envelope?.Body;
  const ret =
    body?.nfeResultMsg?.retEnviNFe ??
    body?.nfeAutorizacaoLoteResult?.retEnviNFe ??
    body?.retEnviNFe;
  const prot = ret?.protNFe?.infProt;
  const cStat = String(prot?.cStat ?? ret?.cStat ?? "");
  const xMotivo = String(prot?.xMotivo ?? ret?.xMotivo ?? "Resposta sem detalhe");
  const protocol = prot?.nProt ? String(prot.nProt) : null;
  return { cStat, xMotivo, protocol, rawXml };
}

function parseConsultation(rawXml: string): SvrsResponse {
  const parsed = parser.parse(rawXml);
  const body = parsed?.Envelope?.Body;
  const ret =
    body?.nfeResultMsg?.retConsSitNFe ??
    body?.nfeConsultaNFResult?.retConsSitNFe ??
    body?.retConsSitNFe;
  const prot = ret?.protNFe?.infProt;
  const cStat = String(prot?.cStat ?? ret?.cStat ?? "");
  const xMotivo = String(prot?.xMotivo ?? ret?.xMotivo ?? "Consulta sem detalhe");
  const protocol = prot?.nProt ? String(prot.nProt) : null;
  return { cStat, xMotivo, protocol, rawXml };
}

function parseEvent(rawXml: string): SvrsResponse {
  const parsed = parser.parse(rawXml);
  const body = parsed?.Envelope?.Body;
  const ret =
    body?.nfeResultMsg?.retEnvEvento ??
    body?.nfeRecepcaoEventoResult?.retEnvEvento ??
    body?.retEnvEvento;
  const firstEvent = Array.isArray(ret?.retEvento)
    ? ret.retEvento[0]
    : ret?.retEvento;
  const inf = firstEvent?.infEvento;
  const cStat = String(inf?.cStat ?? ret?.cStat ?? "");
  const xMotivo = String(inf?.xMotivo ?? ret?.xMotivo ?? "Evento sem detalhe");
  const protocol = inf?.nProt ? String(inf.nProt) : null;
  return { cStat, xMotivo, protocol, rawXml };
}

export const svrsClient: SvrsGateway = {
  async authorize(environment, lotId, signedXml, cert) {
    const soap =
      `<?xml version="1.0" encoding="utf-8"?>` +
      `<soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope">` +
      `<soap12:Body>` +
      `<nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeAutorizacao4">` +
      `<enviNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">` +
      `<idLote>${lotId}</idLote>` +
      `<indSinc>1</indSinc>` +
      signedXml +
      `</enviNFe>` +
      `</nfeDadosMsg>` +
      `</soap12:Body>` +
      `</soap12:Envelope>`;
    const raw = await postSoap(endpoints[environment].authorize, soap, cert);
    return parseAuthorization(raw);
  },

  async consult(environment, accessKey, cert) {
    const tpAmb = environment === "producao" ? "1" : "2";
    const soap =
      `<?xml version="1.0" encoding="utf-8"?>` +
      `<soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope">` +
      `<soap12:Body>` +
      `<nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeConsultaProtocolo4">` +
      `<consSitNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">` +
      `<tpAmb>${tpAmb}</tpAmb>` +
      `<xServ>CONSULTAR</xServ>` +
      `<chNFe>${accessKey}</chNFe>` +
      `</consSitNFe>` +
      `</nfeDadosMsg>` +
      `</soap12:Body>` +
      `</soap12:Envelope>`;
    const raw = await postSoap(endpoints[environment].consult, soap, cert);
    return parseConsultation(raw);
  },

  async cancelEvent(environment, lotId, signedEventXml, cert) {
    const soap =
      `<?xml version="1.0" encoding="utf-8"?>` +
      `<soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope">` +
      `<soap12:Body>` +
      `<nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4">` +
      `<envEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00">` +
      `<idLote>${lotId}</idLote>` +
      signedEventXml +
      `</envEvento>` +
      `</nfeDadosMsg>` +
      `</soap12:Body>` +
      `</soap12:Envelope>`;
    const raw = await postSoap(endpoints[environment].event, soap, cert);
    return parseEvent(raw);
  },
};
