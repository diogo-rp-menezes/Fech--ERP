import { fixture } from "../tests/helpers.js";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "node:net";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
// @ts-expect-error Iniciador operacional JavaScript sem emissão TypeScript.
import { startLocal } from "../../scripts/fecho-launcher.mjs";
const f = await fixture();
const stateDirectory = resolve(".validation", "launcher-" + randomUUID());
const temporary = createServer();
await new Promise<void>((r) => temporary.listen(0, "127.0.0.1", r));
const port = (temporary.address() as { port: number }).port;
await new Promise<void>((r) => temporary.close(() => r()));
const root = resolve("..");
const pnpmPath = execFileSync(
  "powershell.exe",
  ["-NoProfile", "-Command", "(Get-Command pnpm).Source"],
  { encoding: "utf8", windowsHide: true },
).trim();
const dockerPath = execFileSync(
  "powershell.exe",
  ["-NoProfile", "-Command", "(Get-Command docker).Source"],
  { encoding: "utf8", windowsHide: true },
).trim();
const options = {
  root,
  stateDirectory,
  port,
  databaseUrl: f.url,
  pnpmPath,
  dockerPath,
  serverOnly: true,
};
try {
  const first = await startLocal(options);
  assert.equal(first.action, "start");
  assert.equal((await fetch(first.origin + "/health")).ok, true);
  const second = await startLocal(options);
  assert.equal(second.pid, first.pid);
  assert.equal(second.action, "reuse");
  const rebuilt = await startLocal({ ...options, rebuild: true });
  assert.notEqual(rebuilt.pid, first.pid);
  assert.equal(rebuilt.action, "restart");
  assert.equal((await startLocal({ ...options, stop: true })).stopped, true);
  const foreign = createServer();
  await new Promise<void>((r) => foreign.listen(port, "127.0.0.1", r));
  try {
    await assert.rejects(startLocal(options), /fora deste iniciador/);
    assert.equal(foreign.listening, true);
  } finally {
    await new Promise<void>((r) => foreign.close(() => r()));
  }
  await mkdir(".validation", { recursive: true });
  await writeFile(
    ".validation/launcher-result.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        started: true,
        reused: true,
        rebuiltAndRestarted: true,
        foreignProcessPreserved: true,
        stoppedOnlyOwned: true,
        isolatedDatabase: true,
      },
      null,
      2,
    ),
  );
  console.log(
    "Iniciador aprovado: banco isolado, build, início, reutilização, reinício e proteção de processo alheio.",
  );
} finally {
  await startLocal({ ...options, stop: true }).catch(() => {});
  await f.close();
}
