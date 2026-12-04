import { z } from "zod";

export const classificationInput = z.strictObject({
  productId: z.uuid(),
  productVersion: z.number().int().positive(),
  date: z.iso.date(),
  crt: z.enum(["1", "2", "3", "4"]),
  gtin: z
    .string()
    .trim()
    .regex(/^(?:\d{8}|\d{12,14})$/)
    .optional(),
  search: z.string().trim().min(1).max(100).optional(),
  xml: z.string().max(200_000).optional(),
  ncm: z
    .string()
    .trim()
    .regex(/^\d{8}$/)
    .optional(),
  cest: z
    .string()
    .trim()
    .regex(/^\d{7}$/)
    .optional(),
  icmsTreatment: z.enum([
    "unknown",
    "simplesWithoutCredit",
    "previouslyCollected",
  ]),
  cClassTrib: z
    .string()
    .trim()
    .regex(/^\d{6}$/)
    .optional(),
  rtcRegime: z.enum(["unknown", "regular"]),
  restaurantSupply: z.enum([
    "unknown",
    "preparedFood",
    "preparedNonAlcoholic",
    "resale",
    "alcoholic",
    "contractedFood",
  ]),
});

export type ClassificationInput = z.infer<typeof classificationInput>;
export type FiscalCode = { code: string; description: string };
export type SupplierReview = {
  status: "pending" | "matched" | "exception";
  message: string;
  canRecord: boolean;
  active?: { id: string; validUntil: string; reference: string };
};
export type ClassificationResult = {
  fingerprint: string;
  reference: string;
  ncm?: string;
  cest?: string;
  ncmCandidates: FiscalCode[];
  cestCandidates: FiscalCode[];
  rtcCandidates: (FiscalCode & { cst: string })[];
  cstIbsCbs?: string;
  csosn?: string;
  supplier?: {
    line: number;
    description: string;
    ncm: string;
    cest?: string;
    supplierCode?: string;
    unit?: string;
  };
  supplierReview?: SupplierReview;
  issues: string[];
};
