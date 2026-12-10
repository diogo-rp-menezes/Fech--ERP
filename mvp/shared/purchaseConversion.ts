const BULK_UNITS = new Set([
  "CX",
  "CXA",
  "CAIXA",
  "FD",
  "FARDO",
  "PCT",
  "PACOTE",
  "DP",
  "DISP",
  "DISPLAY",
  "PACK",
  "PK",
  "EMB",
  "KIT",
  "ENG",
  "ENGRADADO",
  "BD",
  "BALDE",
  "SC",
  "SACO",
  "FRD",
]);

export function isDifferentUnit(nfeUnit: string, targetUnit: string): boolean {
  return nfeUnit.trim().toUpperCase() !== targetUnit.trim().toUpperCase();
}

export function isBulkUnit(nfeUnit: string): boolean {
  return BULK_UNITS.has(nfeUnit.trim().toUpperCase());
}

/**
 * Sugere o tipo operacional na loja ao cadastrar produto a partir de NF-e:
 * itens em KG/G ou cuja descrição indica explicitamente insumo iniciam como "insumo".
 */
export function inferStoreProductKind(
  nfeUnit: string,
  description: string,
): "revenda" | "insumo" {
  const u = nfeUnit.trim().toUpperCase();
  if (u === "KG" || u === "G" || u === "GR") return "insumo";
  if (/\bINSUMO\b/i.test(description)) return "insumo";
  return "revenda";
}

/**
 * Infere o fator de conversão (quantas unidades da loja vêm em 1 unidade da NF-e).
 * Evita falsos positivos com volumes/pesos como "350ML", "500G", "2L".
 */
export function inferPurchaseConversionFactor(
  nfeUnit: string,
  description: string,
  targetUnit: string,
): string {
  const uNfe = nfeUnit.trim().toUpperCase();
  const uTarget = targetUnit.trim().toUpperCase();
  if (uNfe === uTarget) return "1";

  // Padrões explícitos de embalagem coletiva -> UN
  if (uTarget === "UN") {
    // 1. "C/12", "C/ 12", "COM 12", "C/12UN", "C/ 12 LATAS"
    const mCom = description.match(
      /\b(?:C\/\s*|COM\s+)(\d{1,4})(?:\s*(?:UN|UNID|PC|PÇ|LT|LATA|LATAS|GF|GARRAFA|GARRAFAS)\b|\b)/i,
    );
    if (mCom && Number(mCom[1]) > 0) return String(Number(mCom[1]));

    // 2. "12X350ML", "6X2L", "12 X 350 ML" (pega a quantidade ANTES do X, não o volume depois!)
    const mPackVol = description.match(
      /\b(\d{1,4})\s*[xX×]\s*\d+(?:[.,]\d+)?\s*(?:ML|L|LT|G|GR|KG)\b/i,
    );
    if (mPackVol && Number(mPackVol[1]) > 0) return String(Number(mPackVol[1]));

    // 3. "CX 12", "FD 6", "PACK 12", "PCT 10", "DP 24"
    const mBulkNum = description.match(
      /\b(?:CX|CXA|CAIXA|FD|FARDO|FRD|PACK|PK|PCT|PACOTE|DP|DISPLAY)\s*[-:]?\s*(\d{1,4})(?:\s*(?:UN|UNID|PC|PÇ)\b|\b)(?!\s*(?:ML|L|LT|G|GR|KG)\b)/i,
    );
    if (mBulkNum && Number(mBulkNum[1]) > 0) return String(Number(mBulkNum[1]));
  }

  return "";
}

/**
 * Sugere nome limpo para venda na loja quando a entrada vem em embalagem coletiva
 * (ex.: "CERVEJA PILSEN LATA 350ML CX C/12" -> "CERVEJA PILSEN LATA 350ML").
 */
export function suggestStoreProductName(
  nfeUnit: string,
  description: string,
  targetUnit: string,
): string {
  const clean = description.trim();
  if (!isDifferentUnit(nfeUnit, targetUnit)) return clean;
  if (targetUnit.trim().toUpperCase() !== "UN") return clean;

  const stripped = clean
    // Remove padrões como "CX C/12", "CX C/ 12 UN", "FD COM 6", "PACK 12", "CAIXA 24UN"
    .replace(
      /\b(?:CX|CXA|CAIXA|FD|FARDO|FRD|PACK|PK|PCT|PACOTE|DP|DISPLAY)\s*(?:C\/\s*|COM\s+)?\d{1,4}(?:\s*(?:UN|UNID|PC|PÇ|LATAS?|GARRAFAS?))?\b/gi,
      "",
    )
    // Remove "C/12", "C/ 12UN", "COM 12 UN" solto no fim
    .replace(
      /\b(?:C\/\s*|COM\s+)\d{1,4}(?:\s*(?:UN|UNID|PC|PÇ|LATAS?|GARRAFAS?))?\b/gi,
      "",
    )
    // Remove "12X" antes de volume (ex.: "12X350ML" -> "350ML")
    .replace(/\b\d{1,4}\s*[xX×]\s*(?=\d+(?:[.,]\d+)?\s*(?:ML|L|LT|G|GR|KG)\b)/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/[\s\-/.,]+$/, "")
    .trim();

  return stripped.length >= 3 ? stripped : clean;
}

/**
 * Calcula o custo unitário na unidade da loja (ex.: R$/UN) a partir do vUnCom da NF-e.
 * Se a unidade da NF-e difere da unidade da loja e o fator não é válido, retorna null
 * para evitar preencher erroneamente o custo da caixa inteira como custo unitário.
 */
export function calculateConvertedUnitCost(
  nfeUnitPrice: number,
  nfeUnit: string,
  targetUnit: string,
  factor: number,
): number | null {
  if (!Number.isFinite(nfeUnitPrice) || nfeUnitPrice <= 0) return null;
  if (!isDifferentUnit(nfeUnit, targetUnit)) {
    return factor > 0 && Number.isFinite(factor)
      ? nfeUnitPrice / factor
      : nfeUnitPrice;
  }
  if (!Number.isFinite(factor) || factor <= 0) return null;
  return nfeUnitPrice / factor;
}
