import { createHash } from "node:crypto";
import { z } from "zod";
import type { Database } from "../repositories/Database.js";
import { ensure } from "../../shared/domain.js";
import type { FiscalCode } from "../../shared/fiscalClassification.js";
import type { PoolClient } from "pg";

export const ncmSource =
  "https://portalunico.siscomex.gov.br/classif/api/publico/nomenclatura/download/json?perfil=PUBLICO";

export async function ncmSnapshotAt(c: PoolClient, date: string) {
  const { rows } = await c.query<{
    sha256: string;
    reference_date: string;
    legal_act: string;
    entries: FiscalCode[];
  }>(
    `SELECT sha256, reference_date, legal_act, entries FROM fiscal_ncm_snapshots
     WHERE reference_date <= $1 ORDER BY reference_date DESC, imported_at DESC, sha256 DESC LIMIT 1`,
    [date],
  );
  return rows[0];
}

export const sampleNcmReference = "sample-2026-11-08";
const officialFile = z.object({
  Data_Ultima_Atualizacao_NCM: z.string().min(1).max(100),
  Ato: z.string().min(1).max(300),
  Nomenclaturas: z
    .array(
      z.object({
        Codigo: z.string(),
        Descricao: z.string(),
        Data_Inicio: z.string(),
        Data_Fim: z.string(),
      }),
    )
    .min(1)
    .max(50_000),
});

const date = (value: string) =>
  z.iso.date().parse(value.split("/").reverse().join("-"));

export function parseNcmSnapshot(raw: string) {
  let json: unknown;
  try {
    json = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch {
    ensure(false, "Selecione um arquivo JSON válido do Classif.");
  }
  const file = officialFile.parse(json);
  const match = file.Data_Ultima_Atualizacao_NCM.match(
    /\b\d{2}\/\d{2}\/\d{4}\b/,
  );
  ensure(match, "Data de referência ausente no arquivo Classif.");
  const referenceDate = date(match[0]);
  const entries = new Map<string, FiscalCode>();
  const headings = new Map<string, string>();
  for (const row of file.Nomenclaturas) {
    const code = row.Codigo.replaceAll(".", "");
    if (!/^\d{2,8}$/.test(code)) continue;
    if (
      date(row.Data_Inicio) > referenceDate ||
      date(row.Data_Fim) < referenceDate
    )
      continue;
    const description = row.Descricao.replace(/^[-\s]+/, "").trim();
    if (code.length < 8) {
      headings.set(code, description);
      continue;
    }
    ensure(
      !entries.has(code),
      "Arquivo Classif com NCM duplicado na data informada.",
    );
    const label = [
      ...[4, 5, 6, 7].map((size) => headings.get(code.slice(0, size))),
      description,
    ]
      .filter(Boolean)
      .join(" › ");
    entries.set(code, { code, description: label });
  }
  ensure(
    entries.size > 1000,
    "O arquivo Classif precisa conter a tabela completa.",
  );
  return {
    sha256: createHash("sha256").update(raw).digest("hex"),
    referenceDate,
    legalAct: file.Ato,
    entries: [...entries.values()],
  };
}

export async function storeNcmSnapshot(
  c: PoolClient | Database["pool"],
  snapshot: ReturnType<typeof parseNcmSnapshot>,
) {
  return c.query(
    `INSERT INTO fiscal_ncm_snapshots(sha256,reference_date,legal_act,entries)
     VALUES($1,$2,$3,$4) ON CONFLICT(sha256) DO NOTHING`,
    [
      snapshot.sha256,
      snapshot.referenceDate,
      snapshot.legalAct,
      JSON.stringify(snapshot.entries),
    ],
  );
}

export async function importNcmSnapshot(db: Database, raw: string) {
  const snapshot = parseNcmSnapshot(raw);
  await storeNcmSnapshot(db.pool, snapshot);
  return snapshot;
}
