import type { Command, Envelope } from "../shared/commands.js";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch("/v1/" + path, {
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-Fecho-Request": "1" },
    ...(body === undefined
      ? {}
      : { method: "POST", body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json();
  if (!response.ok)
    throw new ApiError(response.status, data.error ?? "Operação recusada.");
  return data;
}
export const envelope = (command: Command): Envelope => ({
  commandId: crypto.randomUUID(),
  command,
});
export function decimal(raw: FormDataEntryValue | null, places = 2) {
  const text = String(raw ?? "")
    .trim()
    .replace(",", ".");
  if (!new RegExp(`^\\d{1,9}(?:\\.\\d{1,${places}})?$`).test(text))
    throw Error(
      "Informe um valor válido com até " + places + " casas decimais.",
    );
  const [whole, fraction = ""] = text.split(".");
  return Number(
    BigInt(whole) * 10n ** BigInt(places) +
      BigInt(fraction.padEnd(places, "0")),
  );
}
export const brl = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    n / 100,
  );
export function formatDateBr(isoDate: string): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return isoDate;
  return `${m[3]}/${m[2]}/${m[1]}`;
}
