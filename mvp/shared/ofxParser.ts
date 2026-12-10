export type ParsedBankLine = {
  fitid: string;
  postedDate: string; // YYYY-MM-DD
  amountCents: number; // positivo = entrada, negativo = saída
  memo: string;
  trnType: string;
};

export type ParsedBankStatement = {
  format: "ofx" | "csv";
  periodStart: string | null;
  periodEnd: string | null;
  bankBalanceCents: number | null;
  lines: ParsedBankLine[];
};

function parseAmountToCents(raw: string): number {
  let s = raw
    .trim()
    .replace(/^R\$\s*/i, "")
    .replace(/\s+/g, "");
  if (!s) return 0;
  const negative = s.startsWith("-") || (s.startsWith("(") && s.endsWith(")"));
  s = s.replace(/^[+-]/, "").replace(/^\(|\)$/g, "");

  // Detecta formato brasileiro (1.234,56) vs americano (1,234.56)
  if (s.includes(",") && s.includes(".")) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      s = s.replaceAll(".", "").replace(",", ".");
    } else {
      s = s.replaceAll(",", "");
    }
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }

  const num = Number(s);
  if (!Number.isFinite(num)) return 0;
  const cents = Math.round(num * 100);
  return negative ? -Math.abs(cents) : cents;
}

function parseOfxDate(raw: string): string | null {
  const m = /(\d{4})(\d{2})(\d{2})/.exec(raw.trim());
  if (!m) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function parseFlexibleDate(raw: string): string | null {
  const s = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return null;
}

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function extractOfxTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}>([^<\\r\\n]+)`, "i");
  const m = re.exec(block);
  return m ? m[1].trim() : "";
}

/**
 * Parser puro para extratos OFX 1.x (SGML) e 2.x (XML) — compatível com
 * C6 Bank, Itaú, Bradesco, Banco do Brasil, Santander, Inter, Sicredi e Nubank.
 */
export function parseOfxStatement(raw: string): ParsedBankStatement {
  const clean = raw.replace(/^\uFEFF/, "");
  const trnRegex = /<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi;
  const lines: ParsedBankLine[] = [];
  const seenFitids = new Map<string, number>();

  let match: RegExpExecArray | null;
  while ((match = trnRegex.exec(clean)) !== null) {
    const block = match[1];
    const postedDate = parseOfxDate(extractOfxTag(block, "DTPOSTED"));
    const amountCents = parseAmountToCents(extractOfxTag(block, "TRNAMT"));
    if (!postedDate || amountCents === 0) continue;

    const memoParts = [
      extractOfxTag(block, "NAME"),
      extractOfxTag(block, "MEMO"),
    ].filter(Boolean);
    const memo =
      [...new Set(memoParts)].join(" — ").slice(0, 240) || "Movimento bancário";
    const trnType = extractOfxTag(block, "TRNTYPE").toUpperCase();
    let fitid = extractOfxTag(block, "FITID");
    if (!fitid) {
      fitid = `ofx-${postedDate}-${amountCents}-${simpleHash(memo)}`;
    }
    const count = seenFitids.get(fitid) ?? 0;
    seenFitids.set(fitid, count + 1);
    if (count > 0) fitid = `${fitid}#${count}`;

    lines.push({ fitid, postedDate, amountCents, memo, trnType });
  }

  const ledgerBlock = /<LEDGERBAL>([\s\S]*?)<\/LEDGERBAL>/i.exec(clean)?.[1];
  const balRaw = ledgerBlock ? extractOfxTag(ledgerBlock, "BALAMT") : "";
  const bankBalanceCents = balRaw ? parseAmountToCents(balRaw) : null;

  const dtStart = parseOfxDate(extractOfxTag(clean, "DTSTART"));
  const dtEnd = parseOfxDate(extractOfxTag(clean, "DTEND"));
  const dates = lines.map((l) => l.postedDate).sort();

  return {
    format: "ofx",
    periodStart: dtStart ?? dates[0] ?? null,
    periodEnd: dtEnd ?? dates[dates.length - 1] ?? null,
    bankBalanceCents,
    lines,
  };
}

function splitCsvRow(line: string, sep: string): string[] {
  const cols: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      cols.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function normHeader(h: string): string {
  return h
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Parser CSV inteligente com suporte nativo ao extrato CSV do C6 Bank PJ
 * (Entrada/Saída separadas ou coluna Valor única) e demais bancos brasileiros.
 */
export function parseCsvStatement(raw: string): ParsedBankStatement {
  const text = raw.replace(/^\uFEFF/, "");
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Encontra a linha de cabeçalho (C6 Bank às vezes tem linhas de metadados no topo)
  let headerIdx = -1;
  let sep = ";";
  for (let i = 0; i < Math.min(rawLines.length, 15); i++) {
    const candidate = rawLines[i];
    const semiCount = (candidate.match(/;/g) ?? []).length;
    const commaCount = (candidate.match(/,/g) ?? []).length;
    const trialSep = semiCount >= commaCount ? ";" : ",";
    const cols = splitCsvRow(candidate, trialSep).map(normHeader);
    const hasDate = cols.some((c) => c.startsWith("data"));
    const hasAmount = cols.some(
      (c) =>
        c.includes("valor") ||
        c.includes("entrada") ||
        c.includes("saida") ||
        c.includes("credito") ||
        c.includes("debito"),
    );
    if (hasDate && hasAmount) {
      headerIdx = i;
      sep = trialSep;
      break;
    }
  }

  if (headerIdx === -1) {
    return {
      format: "csv",
      periodStart: null,
      periodEnd: null,
      bankBalanceCents: null,
      lines: [],
    };
  }

  const headers = splitCsvRow(rawLines[headerIdx], sep).map(normHeader);
  const dateIdx = headers.findIndex((h) => h.startsWith("data"));
  const titleIdx = headers.findIndex(
    (h) => h === "titulo" || h === "tipo" || h === "historico",
  );
  const descIdx = headers.findIndex(
    (h) =>
      h.includes("descri") ||
      h.includes("lancamento") ||
      h.includes("memo") ||
      h.includes("historico"),
  );
  const inIdx = headers.findIndex(
    (h) => h.includes("entrada") || h.includes("credito"),
  );
  const outIdx = headers.findIndex(
    (h) => h.includes("saida") || h.includes("debito"),
  );
  const valIdx = headers.findIndex((h) => h.includes("valor"));
  const balIdx = headers.findIndex((h) => h.includes("saldo"));

  const lines: ParsedBankLine[] = [];
  let lastBalanceCents: number | null = null;
  const dupCounter = new Map<string, number>();

  for (let i = headerIdx + 1; i < rawLines.length; i++) {
    const cols = splitCsvRow(rawLines[i], sep);
    const postedDate = parseFlexibleDate(cols[dateIdx] ?? "");
    if (!postedDate) continue;

    let amountCents = 0;
    if (inIdx !== -1 && outIdx !== -1) {
      const inCents = Math.abs(parseAmountToCents(cols[inIdx] ?? ""));
      const outCents = Math.abs(parseAmountToCents(cols[outIdx] ?? ""));
      amountCents = inCents > 0 ? inCents : outCents > 0 ? -outCents : 0;
    } else if (valIdx !== -1) {
      amountCents = parseAmountToCents(cols[valIdx] ?? "");
    }
    if (amountCents === 0) continue;

    if (balIdx !== -1 && cols[balIdx]) {
      const parsedBal = parseAmountToCents(cols[balIdx]);
      if (parsedBal !== 0 || cols[balIdx].includes("0")) {
        lastBalanceCents = parsedBal;
      }
    }

    const memoParts = [
      titleIdx !== -1 ? cols[titleIdx] : "",
      descIdx !== -1 && descIdx !== titleIdx ? cols[descIdx] : "",
    ].filter(Boolean);
    const memo =
      memoParts.join(" — ").slice(0, 240) || "Movimento importado via CSV";

    const baseKey = `csv-${postedDate}-${amountCents}-${simpleHash(memo)}`;
    const seen = dupCounter.get(baseKey) ?? 0;
    dupCounter.set(baseKey, seen + 1);
    const fitid = seen > 0 ? `${baseKey}#${seen}` : baseKey;

    lines.push({
      fitid,
      postedDate,
      amountCents,
      memo,
      trnType: amountCents > 0 ? "CREDIT" : "DEBIT",
    });
  }

  const dates = lines.map((l) => l.postedDate).sort();
  return {
    format: "csv",
    periodStart: dates[0] ?? null,
    periodEnd: dates[dates.length - 1] ?? null,
    bankBalanceCents: lastBalanceCents,
    lines,
  };
}

export function parseBankStatementFile(
  filename: string,
  raw: string,
): ParsedBankStatement {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".ofx") || /<OFX>/i.test(raw) || /<STMTTRN>/i.test(raw)) {
    return parseOfxStatement(raw);
  }
  return parseCsvStatement(raw);
}
