import type { Product } from "./views.js";
export type DraftItem = {
  productId: string;
  quantityMilli: number;
  note: string;
};
export function draftItem(
  product: Product,
  quantity: string,
  note = "",
): DraftItem {
  if (!product.active || product.kind === "insumo")
    throw Error("Este produto não está disponível para venda.");
  const text = quantity.trim().replace(",", ".");
  if (!/^\d{1,9}(?:\.\d{1,3})?$/.test(text))
    throw Error("Informe uma quantidade positiva com até três casas decimais.");
  const [whole, fraction = ""] = text.split(".");
  const quantityMilli = Number(
    BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, "0")),
  );
  if (quantityMilli <= 0 || quantityMilli > 1_000_000_000)
    throw Error("A quantidade deve ser maior que zero e no máximo 1.000.000.");
  if (product.unit === "UN" && quantityMilli % 1000 !== 0)
    throw Error("Produto por unidade exige quantidade inteira.");
  return { productId: product.id, quantityMilli, note: note.trim() };
}
export function parseQuickEntry(
  text: string,
  products: Product[],
): { product: Product; item: DraftItem } {
  const match =
    /^\s*(?:(\d{1,9}(?:[.,]\d{1,3})?)\s*\*\s*)?([A-Za-z0-9][A-Za-z0-9._-]{0,63})\s*$/.exec(
      text,
    );
  if (!match)
    throw Error(
      "Use quantidade * código ou código de barras. Exemplo: 2 * 0001.",
    );
  const rawToken = match[2];
  const lowerToken = rawToken.toLowerCase();
  const byBarcode = products.find((p) =>
    (p.barcodes ?? []).some((b) => b.barcode.toLowerCase() === lowerToken),
  );
  if (byBarcode) {
    return { product: byBarcode, item: draftItem(byBarcode, match[1] ?? "1") };
  }
  if (/^\d{1,18}$/.test(rawToken)) {
    const code = BigInt(rawToken).toString().padStart(4, "0");
    const product = products.find((p) => p.code === code);
    if (!product)
      throw Error(`Produto ${code} não encontrado. Use F2 para buscar.`);
    return { product, item: draftItem(product, match[1] ?? "1") };
  }
  throw Error(`Código ${rawToken} não encontrado. Use F2 para buscar.`);
}
