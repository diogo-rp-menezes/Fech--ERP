import { randomInt, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Pool } from "pg";
import { z } from "zod";
import { businessDate, ensure, type Actor, type OrderItem, type Payment } from "../../shared/domain.js";
import type { Database } from "../repositories/Database.js";
import {
  loadCertificateA1,
  loadNfceSecrets,
  type LoadedCertificateA1,
} from "./certificateA1.js";
import { buildNfceXml } from "./nfceXml.js";
import { svrsClient, type SvrsGateway } from "./svrsClient.js";

export const issuerInputSchema = z.strictObject({
  legalName: z.string().trim().min(2).max(120),
  tradeName: z.string().trim().min(2).max(120),
  ie: z.string().trim().regex(/^[0-9]{9,14}$/),
  crt: z.number().int().min(1).max(4),
  street: z.string().trim().min(2).max(120),
  streetNumber: z.string().trim().min(1).max(20),
  neighborhood: z.string().trim().min(2).max(60),
  cityCode: z.string().trim().regex(/^53\d{5}$/),
  cityName: z.string().trim().min(2).max(60),
  cep: z.string().trim().regex(/^\d{8}$/),
  environment: z.enum(["homologacao", "producao"]),
  series: z.number().int().min(1).max(999),
  nextNumber: z.number().int().min(1).optional(),
});

async function resolveCertAndSecrets(): Promise<{
  cert: LoadedCertificateA1;
  cscId: string;
  cscToken: string;
}> {
  const secrets = await loadNfceSecrets();
  const pfxBytes = await readFile(secrets.pfxPath);
  const cert = loadCertificateA1(pfxBytes, secrets.pfxPassword);
  return { cert, cscId: secrets.cscId, cscToken: secrets.cscToken };
}

export async function getIssuerConfig(pool: Pool) {
  const site = (
    await pool.query<{ name: string; issuer_cnpj: string | null }>(
      "SELECT name, issuer_cnpj FROM site WHERE id=1",
    )
  ).rows[0];
  const cfg = (
    await pool.query("SELECT * FROM fiscal_issuer_config WHERE site_id=1")
  ).rows[0];
  return { site, config: cfg ?? null };
}

export async function saveIssuerConfig(
  pool: Pool,
  actor: Actor,
  rawInput: unknown,
) {
  const input = issuerInputSchema.parse(rawInput);
  const { cert, cscId } = await resolveCertAndSecrets();
  const site = (
    await pool.query<{ issuer_cnpj: string | null }>(
      "SELECT issuer_cnpj FROM site WHERE id=1",
    )
  ).rows[0];
  ensure(
    site?.issuer_cnpj,
    "Configure o CNPJ da loja em Cadastros antes de habilitar o emitente NFC-e.",
  );
  ensure(
    !cert.cnpj || cert.cnpj === site.issuer_cnpj,
    `CNPJ do certificado A1 (${cert.cnpj}) difere do CNPJ da loja (${site.issuer_cnpj}).`,
  );

  const row = (
    await pool.query(
      `INSERT INTO fiscal_issuer_config
        (site_id,legal_name,trade_name,ie,crt,street,street_number,neighborhood,city_code,city_name,uf,cep,environment,csc_id,series,next_number,cert_subject,cert_serial,cert_valid_until,updated_at)
       VALUES(1,$1,$2,$3,$4,$5,$6,$7,$8,$9,'DF',$10,$11,$12,$13,$14,$15,$16,$17,now())
       ON CONFLICT (site_id) DO UPDATE SET
         legal_name=EXCLUDED.legal_name,
         trade_name=EXCLUDED.trade_name,
         ie=EXCLUDED.ie,
         crt=EXCLUDED.crt,
         street=EXCLUDED.street,
         street_number=EXCLUDED.street_number,
         neighborhood=EXCLUDED.neighborhood,
         city_code=EXCLUDED.city_code,
         city_name=EXCLUDED.city_name,
         cep=EXCLUDED.cep,
         environment=EXCLUDED.environment,
         csc_id=EXCLUDED.csc_id,
         series=EXCLUDED.series,
         next_number=COALESCE($14, fiscal_issuer_config.next_number),
         cert_subject=EXCLUDED.cert_subject,
         cert_serial=EXCLUDED.cert_serial,
         cert_valid_until=EXCLUDED.cert_valid_until,
         updated_at=now()
       RETURNING *`,
      [
        input.legalName,
        input.tradeName,
        input.ie,
        input.crt,
        input.street,
        input.streetNumber,
        input.neighborhood,
        input.cityCode,
        input.cityName,
        input.cep,
        input.environment,
        cscId,
        input.series,
        input.nextNumber ?? 1,
        cert.subject,
        cert.serialNumber,
        cert.notAfter,
      ],
    )
  ).rows[0];
  await pool.query(
    "INSERT INTO audit(actor_id,command_id,action,detail) VALUES($1,$2,'fiscal.issuerConfigure',$3)",
    [
      actor.id,
      randomUUID(),
      JSON.stringify({
        environment: input.environment,
        series: input.series,
        certSerial: cert.serialNumber,
      }),
    ],
  );
  return row;
}

export async function emitNfceForSale(
  db: Database,
  actor: Actor,
  saleId: string,
  gateway: SvrsGateway = svrsClient,
  secretsOverride?: {
    cert: LoadedCertificateA1;
    cscId: string;
    cscToken: string;
  },
) {
  const { cert, cscId, cscToken } =
    secretsOverride ?? (await resolveCertAndSecrets());

  const prepared = await db.transaction(async (c) => {
    const existing = (
      await c.query("SELECT * FROM fiscal_nfce_emissions WHERE sale_id=$1", [
        saleId,
      ])
    ).rows[0];
    if (existing) {
      return { already: true as const, emission: existing };
    }

    const sale = (
      await c.query(
        "SELECT id,total_cents,cash_cents,change_cents,snapshot,payments,reversed_at FROM sales WHERE id=$1 FOR UPDATE",
        [saleId],
      )
    ).rows[0];
    ensure(sale, "Venda não encontrada.", 404);
    ensure(!sale.reversed_at, "Venda estornada não pode receber NFC-e.");

    const externalDoc = (
      await c.query(
        "SELECT 1 FROM fiscal_documents WHERE sale_id=$1 AND status<>'cancelado_no_emissor'",
        [saleId],
      )
    ).rowCount;
    ensure(
      !externalDoc,
      "Venda já possui documento fiscal externo vinculado.",
      409,
    );

    const issuerRow = (
      await c.query(
        `UPDATE fiscal_issuer_config
         SET next_number = next_number + 1, updated_at = now()
         WHERE site_id = 1
         RETURNING *, (next_number - 1) AS allocated_number,
           (SELECT issuer_cnpj FROM site WHERE id=1) AS cnpj`,
      )
    ).rows[0];
    ensure(
      issuerRow,
      "Configure os dados do emitente NFC-e DF antes de emitir.",
    );
    ensure(issuerRow.cnpj, "CNPJ da loja não configurado.");

    const items: OrderItem[] = sale.snapshot.items;
    const today = businessDate(new Date());
    const productIds = [...new Set(items.map((i) => i.productId))];
    const profiles = (
      await c.query<{
        product_id: string;
        unit: "UN" | "KG" | "L";
        data: { ncm?: string; cest?: string; gtin?: string; origin?: string } | null;
      }>(
        `SELECT p.id AS product_id, p.unit, f.data
         FROM products p
         LEFT JOIN LATERAL (
           SELECT data FROM fiscal_product_profiles
           WHERE product_id=p.id AND status='approved' AND effective_from<=$2
           ORDER BY effective_from DESC, revision DESC LIMIT 1
         ) f ON true
         WHERE p.id = ANY($1::uuid[])`,
        [productIds, today],
      )
    ).rows;
    const profileMap = new Map(profiles.map((p) => [p.product_id, p]));

    const builtItems = items.map((item) => {
      const prof = profileMap.get(item.productId);
      ensure(prof, `Produto ${item.name} não encontrado.`);
      const ncm = prof.data?.ncm;
      ensure(
        ncm && /^\d{8}$/.test(ncm),
        `Produto "${item.name}" precisa de NCM aprovado antes de emitir NFC-e.`,
      );
      return {
        item,
        unit: prof.unit,
        tax: {
          ncm,
          cest: prof.data?.cest,
          gtin: prof.data?.gtin,
          origin: prof.data?.origin ?? "0",
        },
      };
    });

    const numericCode = String(randomInt(10_000_000, 99_999_999));
    const { accessKey, qrUrl, signedXml } = buildNfceXml({
      environment: issuerRow.environment,
      series: issuerRow.series,
      number: issuerRow.allocated_number,
      numericCode,
      issuedAt: new Date(),
      issuer: {
        cnpj: issuerRow.cnpj,
        legalName: issuerRow.legal_name,
        tradeName: issuerRow.trade_name,
        ie: issuerRow.ie,
        crt: issuerRow.crt,
        street: issuerRow.street,
        streetNumber: issuerRow.street_number,
        neighborhood: issuerRow.neighborhood,
        cityCode: issuerRow.city_code,
        cityName: issuerRow.city_name,
        uf: "DF",
        cep: issuerRow.cep,
      },
      cscId,
      cscToken,
      items: builtItems,
      discountCents: sale.snapshot.discountCents ?? 0,
      serviceCents: sale.snapshot.serviceCents ?? 0,
      payments: sale.payments as Payment[],
      changeCents: sale.change_cents ?? 0,
      certificate: cert,
    });

    const emissionId = randomUUID();
    const inserted = (
      await c.query(
        `INSERT INTO fiscal_nfce_emissions
          (id,sale_id,environment,series,number,access_key,status,signed_xml,qr_url,actor_id)
         VALUES($1,$2,$3,$4,$5,$6,'pending',$7,$8,$9)
         RETURNING *`,
        [
          emissionId,
          saleId,
          issuerRow.environment,
          issuerRow.series,
          issuerRow.allocated_number,
          accessKey,
          signedXml,
          qrUrl,
          actor.id,
        ],
      )
    ).rows[0];
    return { already: false as const, emission: inserted };
  });

  if (prepared.already) {
    if (prepared.emission.status === "pending") {
      try {
        const res = await gateway.consult(
          prepared.emission.environment,
          prepared.emission.access_key,
          cert,
        );
        const status = res.cStat === "100" ? "authorized" : "rejected";
        return (
          await db.pool.query(
            `UPDATE fiscal_nfce_emissions
             SET status=$2, protocol=$3, cstat=$4, xmotivo=$5, updated_at=now()
             WHERE id=$1 RETURNING *`,
            [prepared.emission.id, status, res.protocol, res.cStat, res.xMotivo],
          )
        ).rows[0];
      } catch {
        return prepared.emission;
      }
    }
    return prepared.emission;
  }

  const em = prepared.emission;
  try {
    const res = await gateway.authorize(
      em.environment,
      String(em.number).padStart(15, "0"),
      em.signed_xml,
      cert,
    );
    const status = res.cStat === "100" ? "authorized" : "rejected";
    return (
      await db.pool.query(
        `UPDATE fiscal_nfce_emissions
         SET status=$2, protocol=$3, cstat=$4, xmotivo=$5, authorized_xml=$6, updated_at=now()
         WHERE id=$1 RETURNING *`,
        [
          em.id,
          status,
          res.protocol,
          res.cStat,
          res.xMotivo,
          status === "authorized" ? res.rawXml : null,
        ],
      )
    ).rows[0];
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Falha na transmissão à SVRS.";
    return (
      await db.pool.query(
        `UPDATE fiscal_nfce_emissions
         SET xmotivo=$2, updated_at=now()
         WHERE id=$1 RETURNING *`,
        [em.id, message],
      )
    ).rows[0];
  }
}
