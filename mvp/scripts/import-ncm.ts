import { readFile } from "node:fs/promises";
import { readConfig } from "../server/config.js";
import { Database } from "../server/repositories/Database.js";
import { validateEnvironment } from "../server/trainingEnvironment.js";
import { importNcmSnapshot, ncmSource } from "../server/services/ncmCatalog.js";

const path = process.argv.slice(2).filter((arg) => arg !== "--")[0];
let raw: string;
if (path) {
  raw = await readFile(path, "utf8");
} else {
  const response = await fetch(ncmSource, {
    signal: AbortSignal.timeout(20_000),
    redirect: "error",
  });
  if (response.status === 422 || response.status === 429)
    throw Error(
      "O Classif limitou a consulta. Aguarde ou importe o JSON oficial já baixado.",
    );
  if (!response.ok)
    throw Error(
      "Classif indisponível. Tente novamente ou informe o caminho do JSON oficial.",
    );
  raw = await response.text();
}
if (Buffer.byteLength(raw) > 20_000_000)
  throw Error("Arquivo Classif acima do limite de 20 MB.");
const config = readConfig();
const db = new Database(config.DATABASE_URL);
try {
  await validateEnvironment(config, db.pool);
  await db.migrate();
  const snapshot = await importNcmSnapshot(db, raw);
  process.stdout.write(
    `NCM de ${snapshot.referenceDate}: ${snapshot.entries.length} códigos · ${snapshot.legalAct}\nSHA-256 ${snapshot.sha256}\n`,
  );
} finally {
  await db.close();
}
