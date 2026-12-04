import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { Command } from "../../shared/commands.js";
import { businessDate, ensure, type Actor } from "../../shared/domain.js";
import {
  validGtin,
  type FiscalProductData,
  type FiscalProductSummary,
} from "../../shared/fiscalCatalog.js";
import { ncmSnapshotAt } from "./ncmCatalog.js";

const profileFields = `f.id, f.revision, f.status, f.effective_from AS "effectiveFrom",
  f.data, f.review_reference AS "reviewReference", f.ncm_sha256 AS "ncmReference", u.name AS actor`;

type ProductIdentity = { name: string; kind: string; unit: string };
const identity = (p: ProductIdentity) => ({
  name: p.name,
  kind: p.kind,
  unit: p.unit,
});
export const sameProduct = (current: ProductIdentity, saved: ProductIdentity) =>
  current.name === saved.name &&
  current.kind === saved.kind &&
  current.unit === saved.unit;

export async function fiscalProductList(c: PoolClient) {
  const date = businessDate(new Date());
  const catalog = await ncmSnapshotAt(c, date);
  const codes = new Set(catalog?.entries.map(({ code }) => code));
  const { rows } = await c.query(
    `SELECT p.id, lpad(p.product_number::text, greatest(4,length(p.product_number::text)), '0') AS code,
            p.name,p.unit,p.kind,p.active,to_jsonb(latest) AS latest,
            to_jsonb(effective)-'identity' AS effective,effective.identity AS identity
     FROM products p
     LEFT JOIN LATERAL (
       SELECT ${profileFields} FROM fiscal_product_profiles f JOIN users u ON u.id=f.actor_id
       WHERE f.product_id=p.id ORDER BY f.revision DESC LIMIT 1
     ) latest ON true
     LEFT JOIN LATERAL (
       SELECT ${profileFields}, f.product_identity AS identity FROM fiscal_product_profiles f JOIN users u ON u.id=f.actor_id
       WHERE f.product_id=p.id AND f.status='approved' AND f.effective_from<=$1
       ORDER BY f.effective_from DESC,f.revision DESC LIMIT 1
     ) effective ON true
     WHERE p.kind<>'servico' ORDER BY p.name,p.id`,
    [date],
  );
  const products: FiscalProductSummary[] = rows.map(
    ({ kind, identity: saved, ...row }) => ({
      ...row,
      kind,
      requiresReview: Boolean(
        row.effective &&
          (!row.active ||
            !sameProduct({ ...row, kind }, saved) ||
            !codes.has(row.effective.data.ncm)),
      ),
    }),
  );
  return {
    date,
    products,
    reference: catalog
      ? {
          date: catalog.reference_date,
          act: catalog.legal_act,
          sha256: catalog.sha256,
        }
      : null,
  };
}

export async function fiscalProductHistory(pool: Pool, productId: string) {
  const { rows } = await pool.query(
    `SELECT ${profileFields} FROM fiscal_product_profiles f JOIN users u ON u.id=f.actor_id
     WHERE f.product_id=$1 ORDER BY f.revision DESC`,
    [productId],
  );
  return rows;
}

type ProfileCommand = Extract<
  Command,
  { type: "fiscal.productDraft" | "fiscal.productApprove" }
>;

export async function saveFiscalProduct(
  c: PoolClient,
  actor: Actor,
  command: ProfileCommand,
) {
  const product = (
    await c.query("SELECT id,name,kind,unit,active FROM products WHERE id=$1", [
      command.productId,
    ])
  ).rows[0];
  ensure(
    product?.active && product.kind !== "servico",
    "Selecione uma mercadoria ativa.",
    422,
  );
  const latest = (
    await c.query(
      "SELECT * FROM fiscal_product_profiles WHERE product_id=$1 ORDER BY revision DESC LIMIT 1",
      [product.id],
    )
  ).rows[0];
  ensure(
    (latest?.revision ?? 0) === command.expectedRevision,
    "O cadastro fiscal mudou. Reabra a ficha para atualizar.",
    409,
  );
  const id = randomUUID();
  const revision = command.expectedRevision + 1;
  if (command.type === "fiscal.productDraft") {
    ensure(
      sameProduct(product, command.expectedProduct),
      "Os dados comerciais mudaram. Reabra a ficha fiscal.",
      409,
    );
    const data = command.data;
    ensure(!data.gtin || validGtin(data.gtin), "GTIN comercial inválido.");
    ensure(
      (data.cestStatus === "informed") === Boolean(data.cest),
      "Confira a situação e o código CEST.",
    );
    ensure(
      !data.taxFactor || /[1-9]/.test(data.taxFactor),
      "O fator de conversão precisa ser positivo.",
    );
    await c.query(
      `INSERT INTO fiscal_product_profiles(id,product_id,revision,status,effective_from,product_identity,data,actor_id)
       VALUES($1,$2,$3,'draft',$4,$5,$6,$7)`,
      [
        id,
        product.id,
        revision,
        command.effectiveFrom,
        JSON.stringify(identity(product)),
        JSON.stringify(data),
        actor.id,
      ],
    );
    return { id, revision };
  }
  ensure(
    latest?.status === "draft" && sameProduct(product, latest.product_identity),
    "Salve um rascunho com os dados atuais do produto antes de aprovar.",
    409,
  );
  const data = latest.data as FiscalProductData;
  ensure(
    data.ncm &&
      data.origin !== undefined &&
      data.cestStatus !== "pending" &&
      data.taxUnit &&
      data.taxFactor,
    "Complete NCM, CEST, origem, unidade tributável e fator de conversão.",
  );
  ensure(
    latest.effective_from >= businessDate(new Date()),
    "A vigência do cadastro aprovado deve começar hoje ou no futuro.",
  );
  const previous = (
    await c.query(
      "SELECT max(effective_from) AS date FROM fiscal_product_profiles WHERE product_id=$1 AND status='approved'",
      [product.id],
    )
  ).rows[0].date;
  ensure(
    !previous || latest.effective_from >= previous,
    "A data precisa respeitar as vigências já aprovadas.",
  );
  const catalog = await ncmSnapshotAt(c, businessDate(new Date()));
  ensure(
    catalog?.entries.some(({ code }) => code === data.ncm),
    "Importe o Classif e confira o NCM na tabela de referência.",
  );
  await c.query(
    `INSERT INTO fiscal_product_profiles
       (id,product_id,revision,status,effective_from,product_identity,data,ncm_sha256,actor_id,review_reference)
     VALUES($1,$2,$3,'approved',$4,$5,$6,$7,$8,$9)`,
    [
      id,
      product.id,
      revision,
      latest.effective_from,
      JSON.stringify(identity(product)),
      JSON.stringify(data),
      catalog.sha256,
      actor.id,
      command.reviewReference,
    ],
  );
  return { id, revision };
}
