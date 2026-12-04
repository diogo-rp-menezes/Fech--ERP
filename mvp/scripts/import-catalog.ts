import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { commandSchema } from "../shared/commands.js";
const file = process.argv[2];
if (!file) throw Error("Uso: pnpm import:catalog arquivo.json [--apply]");
const command = commandSchema.parse({
  ...JSON.parse(await readFile(file, "utf8")),
  type: "catalog.import",
});
if (command.type !== "catalog.import")
  throw Error("Arquivo de importação inválido.");
process.stdout.write(
  `Prévia: ${command.items.length} produtos; ${command.items.filter((i) => i.quantityMilli > 0).length} saldos iniciais.\n`,
);
if (process.argv.includes("--apply")) {
  const origin = process.env.APP_ORIGIN ?? "http://127.0.0.1:4310";
  if (!process.env.FECHO_USER || !process.env.FECHO_PASSWORD)
    throw Error("Defina FECHO_USER e FECHO_PASSWORD do gerente.");
  const login = await fetch(origin + "/v1/auth/login", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-fecho-request": "1",
      origin,
    },
    body: JSON.stringify({
      username: process.env.FECHO_USER,
      credential: process.env.FECHO_PASSWORD,
    }),
  });
  if (!login.ok) throw Error("Não foi possível autenticar o gerente.");
  const cookie = login.headers.getSetCookie()[0].split(";")[0];
  const bytes = createHash("sha256")
    .update(JSON.stringify(command))
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString("hex");
  const commandId = [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
  try {
    const response = await fetch(origin + "/v1/commands", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-fecho-request": "1",
        origin,
        cookie,
      },
      body: JSON.stringify({ commandId, command }),
    });
    if (!response.ok) throw Error((await response.json()).error);
    process.stdout.write(
      "Importação confirmada. Identificador: " + commandId + "\n",
    );
  } finally {
    await fetch(origin + "/v1/auth/logout", {
      method: "POST",
      headers: { "x-fecho-request": "1", origin, cookie },
    });
  }
} else
  process.stdout.write(
    "Nenhum dado alterado. Confira a prévia antes de usar --apply.\n",
  );
