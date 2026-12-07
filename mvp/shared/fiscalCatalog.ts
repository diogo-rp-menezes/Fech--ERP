import { z } from "zod";

export const fiscalProductData = z.strictObject({
  gtin: z
    .string()
    .regex(/^(?:\d{8}|\d{12,14})$/)
    .optional(),
  ncm: z
    .string()
    .regex(/^\d{8}$/)
    .optional(),
  cestStatus: z.enum(["pending", "notApplicable", "informed"]),
  cest: z
    .string()
    .regex(/^\d{7}$/)
    .optional(),
  origin: z.enum(["0", "1", "2", "3", "4", "5", "6", "7", "8"]).optional(),
  taxUnit: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{1,6}$/)
    .optional(),
  taxFactor: z
    .string()
    .regex(/^\d{1,8}(?:\.\d{1,8})?$/)
    .optional(),
});

export type FiscalProductData = z.infer<typeof fiscalProductData>;
export type FiscalProfile = {
  id: string;
  revision: number;
  status: "draft" | "approved";
  effectiveFrom: string;
  data: FiscalProductData;
  actor: string;
  reviewReference: string | null;
  ncmReference: string | null;
};
export type FiscalProductSummary = {
  id: string;
  code: string;
  name: string;
  unit: "UN" | "KG" | "L";
  kind: "revenda" | "preparado" | "insumo";
  active: boolean;
  latest: FiscalProfile | null;
  effective: FiscalProfile | null;
  requiresReview: boolean;
};
export type FiscalReference = { date: string; act: string; sha256: string };

export type FiscalPurchase = {
  id: string;
  key: string;
  supplier: string;
  issuer: string;
  issuedDate: string;
  count: number;
  pending: number;
  awaitingReceipt?: number;
};
export type FiscalPurchaseReceipt = {
  id: string;
  commercialQuantity: string;
  conversionFactor: string;
  stockQuantityMilli: number;
  unitCostCents: number | null;
  reason: string;
  actor: string;
  receivedAt: string;
};
export type FiscalPurchaseLine = {
  number: number;
  supplierCode: string;
  description: string;
  ncm: string;
  cest: string | null;
  gtin: string | null;
  unit: string;
  quantity: string;
  unitValue?: string | null;
  suggestedProductId: string | null;
  review: {
    revision: number;
    productId: string | null;
    productName: string | null;
    reason: string;
    actor: string;
    differences: string[];
  } | null;
  receivedCommercial: string;
  remainingCommercial: string;
  receipts: FiscalPurchaseReceipt[];
};

export function validGtin(value: string) {
  if (!/^(?:\d{8}|\d{12,14})$/.test(value) || !/[1-9]/.test(value))
    return false;
  const sum = [...value.slice(0, -1)]
    .reverse()
    .reduce(
      (total, digit, index) => total + Number(digit) * (index % 2 ? 1 : 3),
      0,
    );
  return (10 - (sum % 10)) % 10 === Number(value.at(-1));
}
