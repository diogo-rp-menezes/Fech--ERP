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
import type { OperationRepository } from "../repositories/OperationRepository.js";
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
  unitValue: z
    .string()
    .regex(/^\d{1,11}(?:\.\d{1,10})?$/)
    .nullable()
    .optional(),
});
type Evidence = z.infer<typeof lineSchema>;
function scaleDecimal(value: string, decimals: number): bigint {
  const [whole, frac = ""] = value.split(".");
  ensure(
    frac.length <= decimals,
    `Informe no máximo ${decimals} casas decimais.`,
  );
  return BigInt(whole + frac.padEnd(decimals, "0"));
}

function formatScaled(value: bigint, decimals: number): string {
  const factor = 10n ** BigInt(decimals);
  const whole = value / factor;
  const frac = (value % factor).toString().padStart(decimals, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

type Candidate = {
  id: string;
  name: string;
  unit: string;
  kind: string;
  stockControl: boolean;
  profileId: string | null;
  identity: { name: string; kind: string; unit: string } | null;
  data: FiscalProductData | null;
  barcodes: string[];
};

async function candidates(
  c: PoolClient,
  date: string,
  id: string | null = null,
) {
  const { rows } = await c.query<Candidate>(
    `SELECT p.id,p.name,p.unit,p.kind,p.stock_control AS "stockControl",f.id AS "profileId", f.product_identity AS identity,f.data,
       COALESCE((SELECT array_agg(pb.barcode ORDER BY pb.created_at) FROM product_barcodes pb WHERE pb.product_id=p.id), ARRAY[]::text[]) AS barcodes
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
      `SELECT p.id, p.access_key AS key, p.supplier_name AS supplier, p.issuer_cnpj AS issuer,
        p.issued_date AS "issuedDate",
        count(l.line_number)::int AS count,
        count(l.line_number) FILTER (WHERE lr.revision IS NULL)::int AS pending,
        count(l.line_number) FILTER (
          WHERE lr.revision IS NOT NULL
            AND lr.product_id IS NOT NULL
            AND COALESCE(prod.stock_control, false)
            AND COALESCE(rc.received_qty, 0) < (l.evidence->>'quantity')::numeric
        )::int AS "awaitingReceipt"
       FROM fiscal_purchases p
       JOIN fiscal_purchase_lines l ON l.purchase_id = p.id
       LEFT JOIN LATERAL (
         SELECT r.revision, r.product_id
         FROM fiscal_purchase_line_reviews r
         WHERE r.purchase_id = l.purchase_id AND r.line_number = l.line_number
         ORDER BY r.revision DESC LIMIT 1
       ) lr ON true
       LEFT JOIN products prod ON prod.id = lr.product_id
       LEFT JOIN LATERAL (
         SELECT SUM(pr.commercial_quantity) AS received_qty
         FROM fiscal_purchase_receipts pr
         WHERE pr.purchase_id = l.purchase_id AND pr.line_number = l.line_number
       ) rc ON true
       WHERE p.cancelled_at IS NULL
       GROUP BY p.id
       ORDER BY (
         count(l.line_number) FILTER (WHERE lr.revision IS NULL) +
         count(l.line_number) FILTER (
           WHERE lr.revision IS NOT NULL
             AND lr.product_id IS NOT NULL
             AND COALESCE(prod.stock_control, false)
             AND COALESCE(rc.received_qty, 0) < (l.evidence->>'quantity')::numeric
         )
       ) DESC, p.issued_date DESC, p.id`,
    )
  ).rows;
}

export async function fiscalPurchaseDetail(c: PoolClient, id: string) {
  const purchase = (
    await c.query(
      `SELECT id,access_key AS key,supplier_name AS supplier,issued_date AS "issuedDate"
     FROM fiscal_purchases WHERE id=$1 AND cancelled_at IS NULL`,
      [id],
    )
  ).rows[0];
  ensure(purchase, "Nota de compra não encontrada.", 404);
  const products = await candidates(c, purchase.issuedDate);
  const catalog = await ncmSnapshotAt(c, purchase.issuedDate);
  const codes = new Set(catalog?.entries.map(({ code }) => code));
  const byGtin = new Map<string, Candidate[]>();
  const byBarcode = new Map<string, Candidate[]>();
  for (const product of products) {
    const gtin = product.data?.gtin;
    if (gtin) byGtin.set(gtin, [...(byGtin.get(gtin) ?? []), product]);
    for (const bc of product.barcodes ?? []) {
      const key = bc.toLowerCase();
      byBarcode.set(key, [...(byBarcode.get(key) ?? []), product]);
    }
  }
  const { rows } = await c.query<{
    evidence: Evidence;
    review: FiscalPurchaseLine["review"];
    receipts: FiscalPurchaseLine["receipts"];
  }>(
    `SELECT l.evidence, to_jsonb(r) AS review,
       COALESCE((
         SELECT jsonb_agg(
           jsonb_build_object(
             'id', pr.id,
             'commercialQuantity', pr.commercial_quantity::text,
             'conversionFactor', pr.conversion_factor::text,
             'stockQuantityMilli', pr.stock_quantity_milli::int,
             'unitCostCents', pr.unit_cost_cents::int,
             'reason', pr.reason,
             'actor', u.name,
             'receivedAt', pr.received_at
           ) ORDER BY pr.received_at, pr.id
         )
         FROM fiscal_purchase_receipts pr JOIN users u ON u.id=pr.actor_id
         WHERE pr.purchase_id=l.purchase_id AND pr.line_number=l.line_number
       ), '[]'::jsonb) AS receipts
     FROM fiscal_purchase_lines l LEFT JOIN LATERAL (
       SELECT r.revision, r.product_id AS "productId", r.product_name AS "productName",
              r.reason,r.differences,u.name AS actor
       FROM fiscal_purchase_line_reviews r JOIN users u ON u.id=r.actor_id
       WHERE r.purchase_id=l.purchase_id AND r.line_number=l.line_number ORDER BY r.revision DESC LIMIT 1
     ) r ON true
     WHERE l.purchase_id=$1 ORDER BY l.line_number`,
    [id],
  );
  const lines: FiscalPurchaseLine[] = rows.map(
    ({ evidence, review, receipts }) => {
      const matches = (byGtin.get(evidence.gtin ?? "") ?? []).filter(
        (product) => !differences(evidence, product, codes).length,
      );
      const barcodeMatches = evidence.gtin
        ? (byBarcode.get(evidence.gtin.toLowerCase()) ?? [])
        : [];
      const suggestedProductId =
        matches.length === 1
          ? matches[0].id
          : matches.length === 0 && barcodeMatches.length === 1
            ? barcodeMatches[0].id
            : null;
      const invoiceScaled = scaleDecimal(evidence.quantity, 4);
      const receivedScaled = receipts.reduce(
        (sum, item) => sum + scaleDecimal(item.commercialQuantity, 4),
        0n,
      );
      const remainingScaled =
        invoiceScaled > receivedScaled ? invoiceScaled - receivedScaled : 0n;
      return {
        ...evidence,
        review,
        receivedCommercial: formatScaled(receivedScaled, 4),
        remainingCommercial: formatScaled(remainingScaled, 4),
        receipts,
        suggestedProductId,
      };
    },
  );
  return {
    ...purchase,
    lines,
    products: products.map(({ id, name, unit, stockControl, profileId }) => ({
      id,
      name,
      unit,
      stockControl,
      profileId,
    })),
  };
}

type PurchaseCommand = Extract<
  Command,
  {
    type:
      | "fiscal.purchaseImport"
      | "fiscal.purchaseReview"
      | "fiscal.purchaseReceive"
      | "fiscal.purchaseCancel";
  }
>;

export async function handleFiscalPurchase(
  c: PoolClient,
  actor: Actor,
  command: PurchaseCommand,
  repo?: OperationRepository,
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
        "SELECT id,sha256 FROM fiscal_purchases WHERE access_key=$1 AND cancelled_at IS NULL",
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
        unitValue:
          typeof p?.vUnCom === "string" && /^\d{1,11}(?:\.\d{1,10})?$/.test(p.vUnCom)
            ? p.vUnCom
            : null,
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

  if (command.type === "fiscal.purchaseCancel") {
    ensure(repo, "Repositório operacional obrigatório para estorno de NF-e.");
    const purchase = (
      await c.query<{
        id: string;
        access_key: string;
        supplier_name: string;
        cancelled_at: string | null;
      }>(
        "SELECT id, access_key, supplier_name, cancelled_at FROM fiscal_purchases WHERE id=$1 FOR UPDATE",
        [command.purchaseId],
      )
    ).rows[0];
    ensure(purchase, "Nota de compra não encontrada.", 404);
    ensure(!purchase.cancelled_at, "Esta NF-e já foi cancelada.", 409);

    // 1. Verifica e cancela contas a pagar vinculadas (bloqueia se houver baixa)
    const linkedPayables = (
      await c.query<{ id: string; status: string; paid_cents: string }>(
        "SELECT id, status, paid_cents FROM payables WHERE purchase_id=$1 AND status<>'cancelado' FOR UPDATE",
        [purchase.id],
      )
    ).rows;
    const hasPayments = linkedPayables.some(
      (p) => p.status !== "aberto" || Number(p.paid_cents) > 0,
    );
    ensure(
      !hasPayments,
      "Esta NF-e possui contas a pagar com pagamento registrado. Estorne os pagamentos no Contas a Pagar antes de cancelar a entrada.",
      422,
    );
    const payableCancelReason =
      `NF-e ${purchase.access_key.slice(-9)} estornada: ${command.reason}`.slice(
        0,
        500,
      );
    for (const payable of linkedPayables) {
      await c.query(
        `UPDATE payables
            SET status='cancelado', cancelled_at=now(), cancel_reason=$2, version=version+1
          WHERE id=$1`,
        [payable.id, payableCancelReason],
      );
    }

    // 2. Estorna recebimentos de estoque com movimentos compensatórios negativos
    const receipts = (
      await c.query<{
        id: string;
        line_number: number;
        product_id: string;
        stock_quantity_milli: string;
      }>(
        `SELECT id, line_number, product_id, stock_quantity_milli
           FROM fiscal_purchase_receipts
          WHERE purchase_id=$1
          ORDER BY received_at DESC, id DESC`,
        [purchase.id],
      )
    ).rows;
    for (const receipt of receipts) {
      const qtyMilli = Number(receipt.stock_quantity_milli);
      const stockReason =
        `Estorno NF-e ${purchase.access_key.slice(-9)} item ${receipt.line_number}: ${command.reason}`.slice(
          0,
          240,
        );
      await repo.stock(
        receipt.product_id,
        -qtyMilli,
        "estorno_entrada",
        stockReason,
      );
    }

    // 3. Marca NF-e como cancelada (liberando access_key para reimportação)
    await c.query(
      "UPDATE fiscal_purchases SET cancelled_at=now(), cancel_reason=$2, cancelled_by=$3 WHERE id=$1",
      [purchase.id, command.reason, actor.id],
    );

    return {
      id: purchase.id,
      accessKey: purchase.access_key,
      reversedReceiptsCount: receipts.length,
      cancelledPayablesCount: linkedPayables.length,
    };
  }

  if (command.type === "fiscal.purchaseReview") {
    const row = (
      await c.query(
        `SELECT p.issued_date,p.cancelled_at,l.evidence,
         COALESCE((SELECT max(r.revision) FROM fiscal_purchase_line_reviews r
           WHERE r.purchase_id=l.purchase_id AND r.line_number=l.line_number),0) AS revision
       FROM fiscal_purchase_lines l JOIN fiscal_purchases p ON p.id=l.purchase_id
       WHERE l.purchase_id=$1 AND l.line_number=$2`,
        [command.purchaseId, command.line],
      )
    ).rows[0];
    ensure(row, "Item da nota não encontrado.", 404);
    ensure(!row.cancelled_at, "Esta NF-e foi cancelada e não pode ser alterada.", 409);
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

  ensure(repo, "Repositório operacional obrigatório para recebimento.");
  const lineRow = (
    await c.query<{
      evidence: Evidence;
      access_key: string;
      cancelled_at: string | null;
      review_revision: number | null;
      product_id: string | null;
    }>(
      `SELECT l.evidence, p.access_key, p.cancelled_at,
        r.revision AS review_revision, r.product_id
       FROM fiscal_purchase_lines l
       JOIN fiscal_purchases p ON p.id=l.purchase_id
       LEFT JOIN LATERAL (
         SELECT revision, product_id FROM fiscal_purchase_line_reviews
         WHERE purchase_id=l.purchase_id AND line_number=l.line_number
         ORDER BY revision DESC LIMIT 1
       ) r ON true
       WHERE l.purchase_id=$1 AND l.line_number=$2
       FOR UPDATE OF l`,
      [command.purchaseId, command.line],
    )
  ).rows[0];
  ensure(lineRow, "Item da nota não encontrado.", 404);
  ensure(!lineRow.cancelled_at, "Esta NF-e foi cancelada e não pode receber estoque.", 409);
  ensure(
    lineRow.review_revision === command.expectedReviewRevision,
    "A conferência do item mudou. Atualize a nota.",
    409,
  );
  ensure(
    lineRow.product_id,
    "Vincule um produto na conferência do item antes de receber no estoque.",
  );
  const product = await repo.one("products", lineRow.product_id);
  ensure(product.active, "Produto inativo não pode receber entrada.");
  ensure(product.stock_control, "Produto sem controle direto de estoque.");

  const alreadyRow = (
    await c.query<{ total: string | null }>(
      `SELECT COALESCE(SUM(commercial_quantity), 0)::text AS total
       FROM fiscal_purchase_receipts
       WHERE purchase_id=$1 AND line_number=$2`,
      [command.purchaseId, command.line],
    )
  ).rows[0];
  const alreadyScaled = scaleDecimal(alreadyRow.total ?? "0", 4);
  const expectedAlreadyScaled = scaleDecimal(
    command.expectedReceivedCommercial,
    4,
  );
  ensure(
    alreadyScaled === expectedAlreadyScaled,
    "O recebimento deste item foi atualizado. Recarregue a nota.",
    409,
  );

  const invoiceScaled = scaleDecimal(lineRow.evidence.quantity, 4);
  const qtyScaled = scaleDecimal(command.commercialQuantity, 4);
  ensure(qtyScaled > 0n, "Informe uma quantidade recebida maior que zero.");
  ensure(
    alreadyScaled + qtyScaled <= invoiceScaled,
    "Quantidade recebida excede o saldo disponível na nota fiscal.",
  );

  const factorScaled = scaleDecimal(command.conversionFactor, 6);
  ensure(factorScaled > 0n, "Informe um fator de conversão maior que zero.");
  const productScaled = qtyScaled * factorScaled;
  ensure(
    productScaled % 10_000_000n === 0n,
    "A quantidade convertida para o estoque excede a precisão de milésimos.",
  );
  const stockQuantityMilli = Number(productScaled / 10_000_000n);
  ensure(
    Number.isSafeInteger(stockQuantityMilli) && stockQuantityMilli > 0,
    "Quantidade de estoque fora do limite seguro.",
  );
  ensure(
    product.unit !== "UN" || stockQuantityMilli % 1000 === 0,
    "Produto UN exige quantidade inteira na entrada de estoque.",
  );

  const currentMilli = Math.round(Number(product.quantity) * 1000);
  if (command.unitCostCents !== undefined) {
    const weighted = Number(
      (BigInt(currentMilli) * BigInt(product.cost_cents) +
        BigInt(stockQuantityMilli) * BigInt(command.unitCostCents) +
        BigInt(Math.floor((currentMilli + stockQuantityMilli) / 2))) /
        BigInt(currentMilli + stockQuantityMilli),
    );
    await c.query("UPDATE products SET cost_cents=$2 WHERE id=$1", [
      product.id,
      weighted,
    ]);
  }
  const stockReason = `NF-e ${lineRow.access_key.slice(-9)} item ${command.line}: ${command.reason}`;
  const movementId = await repo.stock(
    product.id,
    stockQuantityMilli,
    "entrada",
    stockReason,
  );
  const receiptId = randomUUID();
  await c.query(
    `INSERT INTO fiscal_purchase_receipts
      (id,purchase_id,line_number,review_revision,product_id,commercial_quantity,conversion_factor,stock_quantity_milli,unit_cost_cents,stock_movement_id,reason,actor_id,command_id)
     VALUES($1,$2,$3,$4,$5,$6::numeric,$7::numeric,$8,$9,$10,$11,$12,NULLIF(current_setting('fecho.command_id',true),'')::uuid)`,
    [
      receiptId,
      command.purchaseId,
      command.line,
      lineRow.review_revision,
      product.id,
      command.commercialQuantity,
      command.conversionFactor,
      stockQuantityMilli,
      command.unitCostCents ?? null,
      movementId,
      command.reason,
      actor.id,
    ],
  );
  return {
    id: command.purchaseId,
    receiptId,
    stockMovementId: movementId,
    stockQuantityMilli,
  };
}
