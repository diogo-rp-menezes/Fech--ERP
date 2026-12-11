export const roles = [
  "Gerente",
  "Caixa",
  "Garçom",
  "Cozinha",
  "Contador",
] as const;
export type BuiltinRole = (typeof roles)[number];
export type Role = string;
export type Actor = {
  id: string;
  name: string;
  role: Role;
  terminalId?: string;
  permissions?: string[];
};
export class DomainError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function ensure(
  condition: unknown,
  message: string,
  status = 422,
): asserts condition {
  if (!condition) throw new DomainError(status, message);
}
export function safeInt(value: number): number {
  ensure(
    Number.isSafeInteger(value) && value >= 0,
    "Valor fora do limite seguro.",
  );
  return value;
}
export function lineTotal(unitCents: number, quantityMilli: number): number {
  safeInt(unitCents);
  safeInt(quantityMilli);
  return safeInt(
    Number((BigInt(unitCents) * BigInt(quantityMilli) + 500n) / 1000n),
  );
}
export type OrderItem = {
  productId: string;
  name: string;
  unitCents: number;
  costCents: number;
  quantityMilli: number;
  note: string;
};
export function totals(items: OrderItem[], discountCents = 0, service = false) {
  const grossCents = safeInt(
    items.reduce(
      (s, i) => safeInt(s + lineTotal(i.unitCents, i.quantityMilli)),
      0,
    ),
  );
  safeInt(discountCents);
  ensure(discountCents <= grossCents, "Desconto excede o subtotal.");
  const serviceCents = service ? Math.round(grossCents / 10) : 0;
  return {
    grossCents,
    discountCents,
    serviceCents,
    totalCents: safeInt(grossCents - discountCents + serviceCents),
  };
}
export function businessDate(at: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(at));
}
export type Payment = {
  method: "dinheiro" | "cartao" | "pix" | "fiado";
  amountCents: number;
  reference?: string;
  paymentMethodId?: string;
  paymentMethodName?: string;
  paymentType?:
    | "dinheiro"
    | "pix"
    | "debito"
    | "credito"
    | "vale_alimentacao"
    | "vale_refeicao"
    | "fiado"
    | "outros";
  sefazTpag?: string;
  brand?: string;
  sefazTband?: string;
  installments?: number;
  feeBps?: number;
  feeCents?: number;
  netCents?: number;
  settlementDate?: string;
  destinationAccountId?: string;
  acquirer?: string;
  acquirerCnpj?: string;
  tpIntegra?: "1" | "2";
  authCode?: string;
  tefTransactionId?: string;
};
export function paymentTotals(totalCents: number, payments: Payment[]) {
  ensure(payments.length > 0, "Informe os recebimentos.");
  const cashCount = payments.filter((p) => p.method === "dinheiro").length;
  const fiadoCount = payments.filter((p) => p.method === "fiado").length;
  ensure(cashCount <= 1 && fiadoCount <= 1, "Forma de pagamento repetida.");
  const paid = payments.reduce(
    (s, p) => safeInt(s + safeInt(p.amountCents)),
    0,
  );
  const cash = payments.find((p) => p.method === "dinheiro")?.amountCents ?? 0;
  ensure(paid >= totalCents, "Recebimento insuficiente.");
  const changeCents = paid - totalCents;
  ensure(changeCents <= cash, "Troco só pode sair do dinheiro recebido.");
  for (const p of payments)
    if (["cartao", "pix"].includes(p.method))
      ensure(
        p.reference?.trim(),
        "Informe a referência da confirmação externa.",
      );
  return { changeCents, cashCents: cash - changeCents };
}
