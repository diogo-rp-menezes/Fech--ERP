import { XMLParser, XMLValidator } from "fast-xml-parser";
import { ensure } from "../../shared/domain.js";
import { cnpjPattern, fiscalCheckDigit } from "../../shared/fiscalIdentity.js";
export function readProcessedNfe(xml: string) {
  ensure(!/<!DOCTYPE|<!ENTITY/i.test(xml), "XML com entidades não é aceito.");
  ensure(XMLValidator.validate(xml) === true, "XML inválido.");
  const root = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    parseTagValue: false,
    trimValues: true,
    processEntities: false,
    maxNestedTags: 64,
  }).parse(xml);
  const doc = root.nfeProc;
  const info = doc?.NFe?.infNFe;
  const protocol = doc?.protNFe?.infProt;
  ensure(
    info && protocol && ["100", "150"].includes(String(protocol.cStat)),
    "Importe o XML processado com protocolo de autorização informado.",
  );
  const key = String(info["@_Id"] ?? "").replace(/^NFe/, "");
  ensure(
    /^\d{6}[A-Z0-9]{12}\d{26}$/.test(key) && key === String(protocol.chNFe),
    "Chave do documento e protocolo divergentes.",
  );
  ensure(
    Number(key[43]) === fiscalCheckDigit(key.slice(0, 43)),
    "Dígito da chave inválido.",
  );
  ensure(
    ["55", "65"].includes(String(info.ide?.mod)),
    "Modelo de documento não suportado.",
  );
  ensure(
    key.slice(20, 22) === String(info.ide.mod),
    "Modelo da chave difere do documento.",
  );
  const issuerCnpj = String(info.emit?.CNPJ ?? "");
  ensure(
    cnpjPattern.test(issuerCnpj) && key.slice(6, 20) === issuerCnpj,
    "Emitente da chave difere do XML.",
  );
  ensure(
    String(info.ide?.tpNF) === "1",
    "Documento precisa representar saída.",
  );
  const rawTotal = String(info.total?.ICMSTot?.vNF ?? "");
  ensure(/^\d{1,10}\.\d{2}$/.test(rawTotal), "Total do XML inválido.");
  const totalCents = Number(rawTotal.replace(".", ""));
  ensure(
    /^\d{15}$/.test(String(protocol.nProt)),
    "Protocolo ausente ou inválido.",
  );
  return {
    key,
    issuerCnpj,
    totalCents,
    protocol: String(protocol.nProt),
    info,
    testDocument: info.ide?.tpAmb === "2" && protocol.tpAmb === "2",
    productionDocument: info.ide?.tpAmb === "1" && protocol.tpAmb === "1",
  };
}

export function readExternalDocument(xml: string) {
  const { key, issuerCnpj, totalCents, protocol } = readProcessedNfe(xml);
  return { key, issuerCnpj, totalCents, protocol };
}
