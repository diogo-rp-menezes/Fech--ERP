import { createHash, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { businessDate, ensure, type Actor } from "../../shared/domain.js";
import { validCnpj } from "../../shared/fiscalIdentity.js";
import {
  validGtin,
  type FiscalProductData,
  type FiscalPurchaseLine,
} from "../../shared/fiscalCatalog.js";
import type { Command } from "../../shared/commands.js";
import { readProcessedNfe } from "./fiscalService.js";
import { sameProduct } from "./fiscalProductProfiles.js";
import { ncmSnapshotAt } from "./ncmCatalog.js";

const lineSchema = z.object({
  number: z.number().int().min(1).max(990),
  supplierCode: z.string().min(1).max(60),
  description: z.string().min(1).max(120),
  ncm: z.string().regex(/^(?:00|\d{8})$/),
  cest: z
    .string()
    .regex(/^\d{7}$/)
    .nullable(),
  gtin: z
    .string()
    .regex(/^(?:\d{8}|\d{12,14})$/)
    .nullable(),
  unit: z.string().min(1).max(6),
  quantity: z.string().regex(/^\d{1,11}(?:\.\d{1,4})?$/),
});
type Evidence = z.infer<typeof lineSchema>;
type Candidate = {
  id: string;
  name: string;
  unit: string;
  kind: string;
  profileId: string | null;
  identity: { name: string; kind: string; unit: string } | null;
  data: FiscalProductData | null;
};

async function candidates(
  c: PoolClient,
  date: string,
  id: string | null = null,
) {
  const { rows } = await c.query<Candidate>(
    `SELECT p.id,p.name,p.unit,p.kind,f.id AS "profileId", f.product_identity AS identity,f.data
     FROM products p LEFT JOIN LATERAL (
       SELECT id,product_identity,data FROM fiscal_product_profiles
       WHERE product_id=p.id AND status='approved' AND effective_from<=$1
       ORDER BY effective_from DESC,revision DESC LIMIT 1
     ) f ON true WHERE p.active AND p.kind<>'servico' AND ($2::uuid IS NULL OR p.id=$2)`,
    [date, id],
  );
  return rows;
}

function differences(
  line: Evidence,
  product: Candidate,
  ncmCodes: Set<string>,
) {
  const data = product.data;
  if (!data || !product.identity || !sameProduct(product, product.identity))
    return [
      "Cadastro fiscal vigente indisponível para o produto na data da nota.",
    ];
  const issues: string[] = [];
  if (!data.ncm || !ncmCodes.has(data.ncm))
    issues.push("NCM sem referência Classif disponível para a data da nota.");
  if (line.ncm !== data.ncm) issues.push("NCM diferente do cadastro fiscal.");
  if (line.cest !== (data.cest ?? null))
    issues.push("CEST diferente do cadastro fiscal.");
  if (!line.gtin || line.gtin !== data.gtin)
    issues.push("GTIN ausente ou diferente do cadastro fiscal.");
  if (line.unit.toUpperCase() !== product.unit)
    issues.push("Unidade comercial diferente da unidade do produto.");
  return issues;
}

export async function fiscalPurchaseList(pool: Pool) {
  return (
    await pool.query(
      `SELECT p.id, p.access_key AS key,p.supplier_name AS supplier,p.issuer_cnpj AS issuer,
      p.issued_date AS "issuedDate", count(l.line_number)::int AS count,
      count(l.line_number) FILTER (WHERE r.line_number IS NULL)::int AS pending
     FROM fiscal_purchases p JOIN fiscal_purchase_lines l ON l.purchase_id=p.id
     LEFT JOIN (SELECT DISTINCT purchase_id,line_number FROM fiscal_purchase_line_reviews) r
       ON r.purchase_id=p.id AND r.line_number=l.line_number
     GROUP BY p.id ORDER BY pending DESC,p.issued_date DESC,p.id`,
    )
  ).rows;
}

export async function fiscalPurchaseDetail(c: PoolClient, id: string) {
  const purchase = (
    await c.query(
      `SELECT id,access_key AS key,supplier_name AS supplier,issued_date AS "issuedDate"
     FROM fiscal_purchases WHERE id=$1`,
      [id],
    )
  ).rows[0];
  ensure(purchase, "Nota de compra não encontrada.", 404);
  const products = await candidates(c, purchase.issuedDate);
  const catalog = await ncmSnapshotAt(c, purchase.issuedDate);
  const codes = new Set(catalog?.entries.map(({ code }) => code));
  const byGtin = new Map<string, Candidate[]>();
  for (const product of products) {
    const gtin = product.data?.gtin;
    if (gtin) byGtin.set(gtin, [...(byGtin.get(gtin) ?? []), product]);
  }
  const { rows } = await c.query<{
    evidence: Evidence;
    review: FiscalPurchaseLine["review"];
  }>(
    `SELECT l.evidence, to_jsonb(r) AS review
     FROM fiscal_purchase_lines l LEFT JOIN LATERAL (
       SELECT r.revision, r.product_id AS "productId", r.product_name AS "productName",
              r.reason,r.differences,u.name AS actor
       FROM fiscal_purchase_line_reviews r JOIN users u ON u.id=r.actor_id
       WHERE r.purchase_id=l.purchase_id AND r.line_number=l.line_number ORDER BY r.revision DESC LIMIT 1
     ) r ON true
     WHERE l.purchase_id=$1 ORDER BY l.line_number`,
    [id],
  );
  const lines: FiscalPurchaseLine[] = rows.map(({ evidence, review }) => {
    const matches = (byGtin.get(evidence.gtin ?? "") ?? []).filter(
      (product) => !differences(evidence, product, codes).length,
    );
    return {
      ...evidence,
      review,
      suggestedProductId: matches.length === 1 ? matches[0].id : null,
    };
  });
  return {
    ...purchase,
    lines,
    products: products.map(({ id, name, unit, profileId }) => ({
      id,
      name,
      unit,
      profileId,
    })),
  };
}

type PurchaseCommand = Extract<
  Command,
  { type: "fiscal.purchaseImport" | "fiscal.purchaseReview" }
>;

export async function handleFiscalPurchase(
  c: PoolClient,
  actor: Actor,
  command: PurchaseCommand,
) {
  if (command.type === "fiscal.purchaseImport") {
    const { key, issuerCnpj, protocol, info, productionDocument } =
      readProcessedNfe(command.xml);
    ensure(
      productionDocument && info.ide.mod === "55" && info.ide.finNFe === "1",
      "Selecione o XML processado de uma NF-e normal de produção (modelo 55).",
    );
    const recipient = String(info.dest?.CNPJ ?? "");
    const site = (await c.query("SELECT issuer_cnpj FROM site WHERE id=1"))
      .rows[0];
    ensure(
      validCnpj(recipient) && recipient === site.issuer_cnpj,
      "O CNPJ destinatário da nota precisa corresponder à identificação da loja.",
    );
    ensure(
      validCnpj(issuerCnpj) && issuerCnpj !== recipient,
      "Confira o CNPJ do fornecedor da nota.",
    );
    const issuedDate = z.iso
      .date()
      .safeParse(String(info.ide.dhEmi ?? "").slice(0, 10));
    ensure(
      issuedDate.success && issuedDate.data <= businessDate(new Date()),
      "Confira a data de emissão da nota.",
    );
    const sha = createHash("sha256").update(command.xml).digest("hex");
    const existing = (
      await c.query(
        "SELECT id,sha256 FROM fiscal_purchases WHERE access_key=$1",
        [key],
      )
    ).rows[0];
    if (existing) {
      ensure(
        existing.sha256 === sha,
        "Já existe um XML diferente para a mesma chave. Confira a origem da nota.",
        409,
      );
      return { id: existing.id, key, alreadyImported: true };
    }
    const items: { "@_nItem"?: string; prod?: Record<string, unknown> }[] =
      Array.isArray(info.det) ? info.det : [info.det];
    ensure(
      items.length > 0 && items.length <= 990,
      "Confira a quantidade de itens da NF-e.",
    );
    const lines = items.map((item) => {
      const p = item?.prod;
      const rawGtin = p?.cEAN;
      const parsed = lineSchema.safeParse({
        number: Number(item?.["@_nItem"]),
        supplierCode: p?.cProd,
        description: p?.xProd,
        ncm: p?.NCM,
        cest: p?.CEST ?? null,
        gtin: rawGtin === "SEM GTIN" || !rawGtin ? null : rawGtin,
        unit: p?.uCom,
        quantity: p?.qCom,
      });
      ensure(
        parsed.success &&
          (!parsed.data.gtin || validGtin(parsed.data.gtin)) &&
          /[1-9]/.test(parsed.data.quantity),
        "Há um item com identificação, quantidade ou códigos fiscais inválidos no XML.",
      );
      return parsed.data;
    });
    ensure(
      new Set(lines.map(({ number }) => number)).size === lines.length,
      "A NF-e contém números de item repetidos.",
    );
    const id = randomUUID();
    await c.query(
      `INSERT INTO fiscal_purchases(id,access_key,sha256,issuer_cnpj,recipient_cnpj,supplier_name,issued_date,protocol,xml,actor_id)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        id,
        key,
        sha,
        issuerCnpj,
        recipient,
        String(info.emit?.xNome ?? issuerCnpj).slice(0, 120),
        issuedDate.data,
        protocol,
        command.xml,
        actor.id,
      ],
    );
    await c.query(
      `INSERT INTO fiscal_purchase_lines(purchase_id,line_number,evidence)
       SELECT $1,(entry->>'number')::int,entry FROM jsonb_array_elements($2::jsonb) AS entry`,
      [id, JSON.stringify(lines)],
    );
    return { id, key, lineCount: lines.length };
  }

  const row = (
    await c.query(
      `SELECT p.issued_date,l.evidence,
       COALESCE((SELECT max(r.revision) FROM fiscal_purchase_line_reviews r
         WHERE r.purchase_id=l.purchase_id AND r.line_number=l.line_number),0) AS revision
     FROM fiscal_purchase_lines l JOIN fiscal_purchases p ON p.id=l.purchase_id
     WHERE l.purchase_id=$1 AND l.line_number=$2`,
      [command.purchaseId, command.line],
    )
  ).rows[0];
  ensure(row, "Item da nota não encontrado.", 404);
  ensure(
    row.revision === command.expectedReviewRevision,
    "A conferência do item mudou. Atualize a nota.",
    409,
  );
  const [product] = command.productId
    ? await candidates(c, row.issued_date, command.productId)
    : [];
  ensure(!command.productId || product, "Selecione uma mercadoria ativa.");
  ensure(
    (product?.profileId ?? null) === command.expectedProfileId,
    "O cadastro fiscal mudou. Atualize a nota.",
    409,
  );
  const catalog = product && (await ncmSnapshotAt(c, row.issued_date));
  const issues = product
    ? differences(
        row.evidence,
        product,
        new Set(catalog?.entries.map(({ code }) => code)),
      )
    : ["Item conferido sem vínculo com o catálogo."];
  await c.query(
    `INSERT INTO fiscal_purchase_line_reviews
      (purchase_id,line_number,revision,product_id,product_name,profile_id,differences,reason,actor_id)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      command.purchaseId,
      command.line,
      row.revision + 1,
      product?.id ?? null,
      product?.name ?? null,
      product?.profileId ?? null,
      JSON.stringify(issues),
      command.reason,
      actor.id,
    ],
  );
  return { id: command.purchaseId, differences: issues };
}
