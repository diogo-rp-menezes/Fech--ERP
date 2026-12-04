export const phoneDigits = (text: string) => text.replace(/\D/g, "");
function phoneContent(text: string) {
  const raw = text.trim();
  if (/^\+55[\d\s().-]+$/.test(raw)) {
    const local = phoneDigits(raw).slice(2);
    if (local.length === 10 || local.length === 11) return local;
  }
  return raw;
}
export function parseCustomerPhone(text: string): string {
  const raw = phoneContent(text);
  if (!raw) return "";
  if (!/^[\d\s().-]+$/.test(raw))
    throw Error(
      "Use um telefone com DDD, somente números e pontuação de telefone.",
    );
  const digits = phoneDigits(raw);
  if (digits.length !== 10 && digits.length !== 11)
    throw Error("Informe o telefone completo com DDD: 10 ou 11 dígitos.");
  return digits;
}
// A apresentação nunca corta dígitos nem transforma conteúdo inválido em válido.
export function formatCustomerPhone(text: string): string {
  const raw = phoneContent(text);
  if (!/^[\d\s().-]*$/.test(raw)) return text;
  const digits = phoneDigits(raw);
  if (digits.length > 11) return text;
  if (!digits) return "";
  if (digits.length <= 2)
    return "(" + digits + (digits.length === 2 ? ")" : "");
  const number = digits.slice(2),
    split = digits.length === 11 ? 5 : 4;
  return `(${digits.slice(0, 2)}) ${number.slice(0, split)}${number.length > split ? "-" + number.slice(split) : ""}`;
}
export function caretAfterDigits(text: string, count: number) {
  if (count <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i++)
    if (/\d/.test(text[i]) && ++seen === count) return i + 1;
  return text.length;
}
export function parseCustomerLimit(text: string): number {
  const raw = text.trim().replace(/^R\$\s*/i, "");
  let canonical: string;
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(raw))
    canonical = raw.replaceAll(".", "").replace(",", ".");
  else if (/^\d+(?:[.,]\d{1,2})?$/.test(raw)) canonical = raw.replace(",", ".");
  else
    throw Error(
      "Informe um valor válido, como 100,00 ou 1.234,56, com até duas casas decimais.",
    );
  const [whole, fraction = ""] = canonical.split(".");
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (cents > 1_000_000_000n)
    throw Error("O limite máximo é R$ 10.000.000,00.");
  return Number(cents);
}
export function formatCustomerLimit(cents: number, useGrouping = true): string {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping,
  }).format(cents / 100);
}
export function matchesCustomerPhone(phone: string, query: string) {
  if (!/^[\d\s()+.-]+$/.test(query.trim())) return false;
  let digits = phoneDigits(query);
  if (query.trim().startsWith("+55")) digits = digits.slice(2);
  return !!digits && phoneDigits(phone).includes(digits);
}
