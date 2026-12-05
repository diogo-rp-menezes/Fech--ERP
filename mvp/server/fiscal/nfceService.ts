import { randomInt, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Pool } from "pg";
import { z } from "zod";
import { businessDate, ensure, type Actor, type OrderItem, type Payment } from "../../shared/domain.js";
import type { Database } from "../repositories/Database.js";
import {
  getNfceCredentialsStatus,
  loadCertificateA1,
  loadNfceSecrets,
  saveNfceCredentials,
  type LoadedCertificateA1,
} from "./certificateA1.js";
import {
  buildCancelEventXml,
  buildNfceXml,
  buildNfeProcXml,
  type NfceBuildInput,
} from "./nfceXml.js";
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
  const credentials = await getNfceCredentialsStatus();
  const health = await getNfceHealth(pool);
  return { site, config: cfg ?? null, credentials, health };
}

export const credentialsInputSchema = z.strictObject({
  pfxBase64: z.string().min(16).max(1_500_000).optional(),
  pfxPassword: z.string().min(1).max(200).optional(),
  cscId: z.string().trim().regex(/^\d{1,6}$/).optional(),
  cscToken: z.string().trim().min(6).max(120).optional(),
});

export async function saveIssuerCredentials(
  pool: Pool,
  actor: Actor,
  rawInput: unknown,
) {
  const input = credentialsInputSchema.parse(rawInput);
  const site = (
    await pool.query<{ issuer_cnpj: string | null }>(
      "SELECT issuer_cnpj FROM site WHERE id=1",
    )
  ).rows[0];
  const saved = await saveNfceCredentials({
    ...input,
    expectedCnpj: site?.issuer_cnpj ?? null,
  });

  await pool.query(
    `UPDATE fiscal_issuer_config
        SET csc_id = COALESCE(NULLIF($1, ''), csc_id),
            cert_subject = COALESCE($2, cert_subject),
            cert_serial = COALESCE($3, cert_serial),
            cert_valid_until = COALESCE($4, cert_valid_until),
            updated_at = now()
      WHERE site_id = 1`,
    [
      saved.cscId,
      saved.cert?.subject ?? null,
      saved.cert?.serialNumber ?? null,
      saved.cert?.notAfter ?? null,
    ],
  );
  await pool.query(
    "INSERT INTO audit(actor_id,command_id,action,detail) VALUES($1,$2,'fiscal.credentialsConfigure',$3)",
    [
      actor.id,
      randomUUID(),
      JSON.stringify({
        updatedPfx: Boolean(input.pfxBase64),
        updatedCscId: Boolean(input.cscId),
        updatedCscToken: Boolean(input.cscToken),
        certSerial: saved.cert?.serialNumber ?? null,
      }),
    ],
  );
  return getIssuerConfig(pool);
}

export async function saveIssuerConfig(
  pool: Pool,
  actor: Actor,
  rawInput: unknown,
) {
  const input = issuerInputSchema.parse(rawInput);
  let cert: LoadedCertificateA1 | null = null;
  let cscId = "000001";
  try {
    const resolved = await resolveCertAndSecrets();
    cert = resolved.cert;
    cscId = resolved.cscId;
  } catch {
    const status = await getNfceCredentialsStatus();
    if (status.cscId) cscId = status.cscId;
  }
  const site = (
    await pool.query<{ issuer_cnpj: string | null }>(
      "SELECT issuer_cnpj FROM site WHERE id=1",
    )
  ).rows[0];
  ensure(
    site?.issuer_cnpj,
    "Configure o CNPJ da loja antes de salvar o emitente NFC-e.",
  );
  if (cert?.cnpj) {
    ensure(
      cert.cnpj === site.issuer_cnpj,
      `CNPJ do certificado A1 (${cert.cnpj}) difere do CNPJ da loja (${site.issuer_cnpj}).`,
    );
  }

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
         cert_subject=COALESCE(EXCLUDED.cert_subject, fiscal_issuer_config.cert_subject),
         cert_serial=COALESCE(EXCLUDED.cert_serial, fiscal_issuer_config.cert_serial),
         cert_valid_until=COALESCE(EXCLUDED.cert_valid_until, fiscal_issuer_config.cert_valid_until),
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
        cert?.subject ?? null,
        cert?.serialNumber ?? null,
        cert?.notAfter ?? null,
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
        certSerial: cert?.serialNumber ?? null,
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
    const issuedAt = new Date();
    const buildInput: NfceBuildInput = {
      environment: issuerRow.environment,
      series: issuerRow.series,
      number: issuerRow.allocated_number,
      numericCode,
      issuedAt,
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
    };
    const { accessKey, qrUrl, signedXml } = buildNfceXml(buildInput);

    const emissionId = randomUUID();
    const inserted = (
      await c.query(
        `INSERT INTO fiscal_nfce_emissions
          (id,sale_id,environment,series,number,access_key,status,signed_xml,qr_url,actor_id,tp_emis)
         VALUES($1,$2,$3,$4,$5,$6,'pending',$7,$8,$9,1)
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
    return { already: false as const, emission: inserted, buildInput };
  });

  if (prepared.already) {
    if (prepared.emission.status === "pending") {
      try {
        const res = await gateway.consult(
          prepared.emission.environment,
          prepared.emission.access_key,
          cert,
        );
        const authorized = res.cStat === "100" || res.cStat === "150";
        const status = authorized ? "authorized" : "rejected";
        return (
          await db.pool.query(
            `UPDATE fiscal_nfce_emissions
             SET status=$2, protocol=$3, cstat=$4, xmotivo=$5,
                 authorized_xml=COALESCE($6, authorized_xml), updated_at=now()
             WHERE id=$1 RETURNING *`,
            [
              prepared.emission.id,
              status,
              res.protocol,
              res.cStat,
              res.xMotivo,
              authorized
                ? buildNfeProcXml(prepared.emission.signed_xml, res.rawXml)
                : null,
            ],
          )
        ).rows[0];
      } catch {
        return prepared.emission;
      }
    }
    if (prepared.emission.status === "contingency") {
      return retransmitContingencyRow(db, prepared.emission, gateway, cert);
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
    const authorized = res.cStat === "100" || res.cStat === "150";
    const status = authorized ? "authorized" : "rejected";
    return (
      await db.pool.query(
        `UPDATE fiscal_nfce_emissions
         SET status=$2, protocol=$3, cstat=$4, xmotivo=$5, authorized_xml=$6, last_error=NULL, updated_at=now()
         WHERE id=$1 RETURNING *`,
        [
          em.id,
          status,
          res.protocol,
          res.cStat,
          res.xMotivo,
          authorized ? buildNfeProcXml(em.signed_xml, res.rawXml) : null,
        ],
      )
    ).rows[0];
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Falha na transmissão à SVRS.";
    const contingencyAt = new Date();
    const contingencyReason =
      "Contingencia offline por falha de comunicacao com a SEFAZ SVRS";
    const offlineBuilt = buildNfceXml({
      ...prepared.buildInput,
      tpEmis: "9",
      contingencyAt,
      contingencyReason,
    });
    return (
      await db.pool.query(
        `UPDATE fiscal_nfce_emissions
         SET status='contingency', tp_emis=9, access_key=$2, signed_xml=$3, qr_url=$4,
             contingency_at=$5, contingency_reason=$6, xmotivo=$7, last_error=$7, updated_at=now()
         WHERE id=$1 RETURNING *`,
        [
          em.id,
          offlineBuilt.accessKey,
          offlineBuilt.signedXml,
          offlineBuilt.qrUrl,
          contingencyAt,
          contingencyReason,
          message,
        ],
      )
    ).rows[0];
  }
}

async function retransmitContingencyRow(
  db: Database,
  em: {
    id: string;
    environment: "homologacao" | "producao";
    number: number;
    signed_xml: string;
  },
  gateway: SvrsGateway,
  cert: LoadedCertificateA1,
) {
  try {
    const res = await gateway.authorize(
      em.environment,
      String(em.number).padStart(15, "0"),
      em.signed_xml,
      cert,
    );
    const authorized = res.cStat === "100" || res.cStat === "150";
    const status = authorized ? "authorized" : "rejected";
    return (
      await db.pool.query(
        `UPDATE fiscal_nfce_emissions
         SET status=$2, protocol=$3, cstat=$4, xmotivo=$5,
             authorized_xml=COALESCE($6, authorized_xml),
             retry_count=retry_count + 1,
             last_error=$7,
             updated_at=now()
         WHERE id=$1 RETURNING *`,
        [
          em.id,
          status,
          res.protocol,
          res.cStat,
          res.xMotivo,
          authorized ? buildNfeProcXml(em.signed_xml, res.rawXml) : null,
          authorized ? null : res.xMotivo,
        ],
      )
    ).rows[0];
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Falha na retransmissão à SVRS.";
    return (
      await db.pool.query(
        `UPDATE fiscal_nfce_emissions
         SET retry_count=retry_count + 1, last_error=$2, updated_at=now()
         WHERE id=$1 RETURNING *`,
        [em.id, message],
      )
    ).rows[0];
  }
}

export async function flushPendingContingency(
  db: Database,
  gateway: SvrsGateway = svrsClient,
  secretsOverride?: {
    cert: LoadedCertificateA1;
    cscId: string;
    cscToken: string;
  },
) {
  const { cert } = secretsOverride ?? (await resolveCertAndSecrets());
  const rows = (
    await db.pool.query(
      "SELECT id,environment,number,signed_xml FROM fiscal_nfce_emissions WHERE status='contingency' ORDER BY created_at ASC LIMIT 20",
    )
  ).rows;
  let authorized = 0;
  let rejected = 0;
  let remaining = 0;
  for (const row of rows) {
    const updated = await retransmitContingencyRow(db, row, gateway, cert);
    if (updated.status === "authorized") authorized += 1;
    else if (updated.status === "rejected") rejected += 1;
    else remaining += 1;
  }
  return { processed: rows.length, authorized, rejected, remaining };
}

export async function cancelNfceForSale(
  db: Database,
  actor: Actor,
  saleId: string,
  rawReason: string,
  gateway: SvrsGateway = svrsClient,
  secretsOverride?: {
    cert: LoadedCertificateA1;
    cscId: string;
    cscToken: string;
  },
) {
  const reason = rawReason.trim();
  ensure(
    reason.length >= 15 && reason.length <= 255,
    "Justificativa de cancelamento NFC-e exige entre 15 e 255 caracteres.",
  );
  const { cert } = secretsOverride ?? (await resolveCertAndSecrets());

  const em = (
    await db.pool.query(
      `SELECT e.*, (SELECT issuer_cnpj FROM site WHERE id=1) AS cnpj
       FROM fiscal_nfce_emissions e
       WHERE e.sale_id=$1`,
      [saleId],
    )
  ).rows[0];
  ensure(em, "NFC-e não encontrada para esta venda.", 404);
  ensure(
    em.status === "authorized",
    "Somente NFC-e autorizada pode ser cancelada via evento SEFAZ.",
    409,
  );
  ensure(em.protocol, "Protocolo de autorização da NFC-e ausente.", 409);
  ensure(em.cnpj, "CNPJ do emitente não configurado.");

  const signedEventXml = buildCancelEventXml({
    environment: em.environment,
    cnpj: em.cnpj,
    accessKey: em.access_key,
    protocol: em.protocol,
    reason,
    eventAt: new Date(),
    certificate: cert,
  });

  const res = await gateway.cancelEvent(
    em.environment,
    String(em.number).padStart(15, "0"),
    signedEventXml,
    cert,
  );
  const cancelled = res.cStat === "135" || res.cStat === "155";
  ensure(
    cancelled,
    `SEFAZ recusou o cancelamento (${res.cStat}): ${res.xMotivo}`,
    422,
  );

  const updated = (
    await db.pool.query(
      `UPDATE fiscal_nfce_emissions
       SET status='cancelled', cancel_protocol=$2, cancel_xml=$3,
           cancelled_at=now(), xmotivo=$4, updated_at=now()
       WHERE id=$1 RETURNING *`,
      [em.id, res.protocol, res.rawXml, res.xMotivo],
    )
  ).rows[0];

  await db.pool.query(
    "INSERT INTO audit(actor_id,command_id,action,detail) VALUES($1,$2,'fiscal.nfceCancel',$3)",
    [
      actor.id,
      randomUUID(),
      JSON.stringify({
        saleId,
        accessKey: em.access_key,
        cancelProtocol: res.protocol,
        cStat: res.cStat,
        reason,
      }),
    ],
  );
  return updated;
}

export async function getNfceXmlForSale(pool: Pool, saleId: string) {
  const row = (
    await pool.query<{
      access_key: string;
      status: string;
      authorized_xml: string | null;
      signed_xml: string;
    }>(
      "SELECT access_key, status, authorized_xml, signed_xml FROM fiscal_nfce_emissions WHERE sale_id=$1",
      [saleId],
    )
  ).rows[0];
  ensure(row, "NFC-e não encontrada para esta venda.", 404);
  return {
    filename: `nfce-${row.access_key}.xml`,
    xml: row.authorized_xml || row.signed_xml,
    status: row.status,
  };
}

export async function getNfceHealth(pool: Pool) {
  const pending = (
    await pool.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM fiscal_nfce_emissions WHERE status='contingency'",
    )
  ).rows[0]?.count ?? 0;
  const cfg = (
    await pool.query<{ cert_valid_until: Date | null; environment: string }>(
      "SELECT cert_valid_until, environment FROM fiscal_issuer_config WHERE site_id=1",
    )
  ).rows[0];
  let certDaysRemaining: number | null = null;
  if (cfg?.cert_valid_until) {
    const ms = new Date(cfg.cert_valid_until).getTime() - Date.now();
    certDaysRemaining = Math.ceil(ms / (24 * 60 * 60 * 1000));
  }
  return {
    configured: Boolean(cfg),
    environment: cfg?.environment ?? null,
    pendingContingencyCount: pending,
    certValidUntil: cfg?.cert_valid_until ?? null,
    certDaysRemaining,
  };
}
