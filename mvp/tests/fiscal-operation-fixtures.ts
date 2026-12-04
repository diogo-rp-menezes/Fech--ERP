import { fiscalCheckDigit } from "../shared/fiscalIdentity.js";

export const buyer = "11444777000161";
export const supplier = "12ABC34501DE35";
export const testGtin = "7891234567895";

export function classifFile(date: string) {
  const entry = { Data_Inicio: "01/04/2022", Data_Fim: "31/12/9999" };
  return JSON.stringify({
    Data_Ultima_Atualizacao_NCM:
      "Vigente em " + date.split("-").reverse().join("/"),
    Ato: "Referência fictícia de teste",
    Nomenclaturas: [
      { ...entry, Codigo: "2201.10.00", Descricao: "Águas minerais" },
      ...Array.from({ length: 1000 }, (_, n) => ({
        ...entry,
        Codigo: String(10000000 + n),
        Descricao: "Item de teste",
      })),
    ],
  });
}

export function purchaseXml(
  date: string,
  recipient = buyer,
  environment = "1",
) {
  const body =
    "53" +
    date.slice(2, 7).replace("-", "") +
    supplier +
    "55001000000001100000001";
  const key = body + fiscalCheckDigit(body);
  const rows = ["UN", "CX"]
    .map(
      (unit, index) =>
        `<det nItem="${index + 1}"><prod><cProd>AGUA-${unit}</cProd><cEAN>${testGtin}</cEAN><xProd>Água de teste ${unit}</xProd><NCM>22011000</NCM><CEST>0300504</CEST><uCom>${unit}</uCom><qCom>2.0000</qCom></prod></det>`,
    )
    .join("");
  return `<nfeProc><NFe><infNFe Id="NFe${key}"><ide><mod>55</mod><tpNF>1</tpNF><finNFe>1</finNFe><tpAmb>${environment}</tpAmb><dhEmi>${date}T12:00:00-03:00</dhEmi></ide><emit><CNPJ>${supplier}</CNPJ><xNome>Fornecedor de teste</xNome></emit><dest><CNPJ>${recipient}</CNPJ></dest>${rows}<total><ICMSTot><vNF>20.00</vNF></ICMSTot></total></infNFe></NFe><protNFe><infProt><tpAmb>${environment}</tpAmb><cStat>100</cStat><chNFe>${key}</chNFe><nProt>123456789012345</nProt></infProt></protNFe></nfeProc>`;
}
