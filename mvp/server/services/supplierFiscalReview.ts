import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { ensure, type Actor } from "../../shared/domain.js";
import type { Command } from "../../shared/commands.js";
import { ncmSnapshotAt, sampleNcmReference } from "./ncmCatalog.js";

export const cestReference = "confaz-142-sample-2026-11-08";

const supplierKey = z.object({
  issuerCnpj: z.string().regex(/^\d{14}$/),
  supplierCode: z.string().trim().min(1).max(60),
  gtin: z.string().regex(/^(?:\d{8}|\d{12,14})$/),
  testDocument: z.literal(true),
});
const supplierIdentity = supplierKey.extend({
  unit: z.string().trim().min(1).max(6),
  description: z.string().trim().min(1).max(120),
  issuedDate: z.iso.date(),
  ncm: z.string().regex(/^\d{8}$/),
  cest: z.string().regex(/^\d{7}$/),
});
type SupplierIdentity = z.infer<typeof supplierIdentity>;
type FiscalProduct = {
  name: string;
  unit: string;
  kind: string;
  active: boolean;
};

export function sameFiscalProduct(
  current: FiscalProduct,
  reviewed: FiscalProduct,
) {
  return (
    current.active &&
    reviewed.active &&
    current.name === reviewed.name &&
    current.unit === reviewed.unit &&
    current.kind === reviewed.kind
  );
}

export function reviewableSupplier(value: unknown) {
  const parsed = supplierIdentity.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export function supplierReviewKey(value: unknown) {
  const parsed = supplierKey.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export async function openSupplierReview(
  c: PoolClient,
  productId: string,
  supplier: z.infer<typeof supplierKey>,
) {
  const { rows } = await c.query<{
    id: string;
    product: FiscalProduct;
    validFrom: string;
    validUntil: string;
    reference: string;
    evidence: SupplierIdentity;
    references: { ncm: string; cest: string };
  }>(
    `SELECT r.id, t.snapshot->'product' AS product, r.valid_from AS "validFrom",
            r.valid_until AS "validUntil", r.review_reference AS reference,
            t.snapshot->'evidence' AS evidence, t.snapshot->'references' AS "references"
     FROM fiscal_supplier_item_reviews r JOIN fiscal_classification_trials t ON t.id=r.trial_id
     WHERE r.product_id=$1 AND r.supplier_cnpj=$2 AND r.supplier_code=$3
       AND r.gtin=$4 AND r.ended_at IS NULL`,
    [productId, supplier.issuerCnpj, supplier.supplierCode, supplier.gtin],
  );
  return rows[0];
}

type ReviewCommand = Extract<
  Command,
  { type: "fiscal.supplierReviewRecord" | "fiscal.supplierReviewEnd" }
>;

export async function handleSupplierReview(
  c: PoolClient,
  actor: Actor,
  command: ReviewCommand,
) {
  if (command.type === "fiscal.supplierReviewEnd") {
    const updated = await c.query(
      "UPDATE fiscal_supplier_item_reviews SET ended_at=now() WHERE id=$1 AND ended_at IS NULL",
      [command.reviewId],
    );
    ensure(updated.rowCount, "A revisão já foi encerrada ou não existe.", 409);
    return { id: command.reviewId };
  }

  const {
    rows: [trial],
  } = await c.query(
    `SELECT t.product_id, t.reference_date, t.snapshot,
            p.name, p.unit, p.active, p.kind
     FROM fiscal_classification_trials t JOIN products p ON p.id=t.product_id
     WHERE t.id=$1`,
    [command.trialId],
  );
  ensure(trial, "Ensaio não encontrado.", 404);
  const snapshot = trial.snapshot;
  ensure(
    trial.kind === "revenda" && sameFiscalProduct(trial, snapshot.product),
    "Refaça o ensaio com um produto ativo de revenda e seus dados atuais.",
    409,
  );
  const supplier = reviewableSupplier(snapshot.evidence);
  ensure(
    supplier &&
      supplier.issuedDate <= trial.reference_date &&
      supplier.ncm === snapshot.classification.ncm &&
      supplier.cest === snapshot.classification.cest,
    "A revisão exige NCM e CEST coerentes com uma linha identificada do XML de ensaio.",
  );
  ensure(
    command.validUntil >= trial.reference_date,
    "A vigência final deve ser igual ou posterior à data do ensaio.",
  );
  const catalog = await ncmSnapshotAt(c, trial.reference_date);
  ensure(
    snapshot.references.ncm === (catalog?.sha256 ?? sampleNcmReference) &&
      snapshot.references.cest === cestReference,
    "A referência fiscal mudou. Salve um novo ensaio antes de revisar.",
    409,
  );

  const open = await openSupplierReview(c, trial.product_id, supplier);
  ensure(
    !open,
    "Já existe uma revisão para essa apresentação. Encerre-a antes de registrar outra.",
    409,
  );
  const used = await c.query(
    "SELECT 1 FROM fiscal_supplier_item_reviews WHERE trial_id=$1",
    [command.trialId],
  );
  ensure(
    !used.rowCount,
    "Este ensaio já sustentou uma revisão. Salve um novo ensaio para revisar novamente.",
    409,
  );
  const id = randomUUID();
  await c.query(
    `INSERT INTO fiscal_supplier_item_reviews
      (id,trial_id,product_id,supplier_cnpj,supplier_code,gtin,valid_from,valid_until,recorded_by,review_reference)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      id,
      command.trialId,
      trial.product_id,
      supplier.issuerCnpj,
      supplier.supplierCode,
      supplier.gtin,
      trial.reference_date,
      command.validUntil,
      actor.id,
      command.reviewReference,
    ],
  );
  return { id };
}
