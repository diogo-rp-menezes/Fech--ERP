import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import {
  sourceFingerprint,
  chooseAction,
  waitForHealth,
  openDesktop,
  localDatabaseUrl,
} from "./fecho-launcher.mjs";
import { createServer } from "node:http";

test(
  "bootstrap Windows sem profile remove PATH duplicado antes de iniciar Node/pnpm",
  { skip: process.platform !== "win32" },
  () => {
    const env = { ...process.env },
      base = process.env.Path ?? process.env.PATH ?? "";
    for (const key of Object.keys(env))
      if (key.toLowerCase() === "path") delete env[key];
    env.Path = Array.from(
      { length: Math.max(3, Math.ceil(10000 / base.length)) },
      () => base,
    ).join(";");
    const pwsh = join(
      process.env.ProgramFiles ?? "C:/Program Files",
      "PowerShell",
      "7",
      "pwsh.exe",
    );
    const shell = existsSync(pwsh)
      ? pwsh
      : join(
          process.env.SystemRoot ?? "C:/Windows",
          "System32",
          "WindowsPowerShell",
          "v1.0",
          "powershell.exe",
        );
    const output = execFileSync(
      shell,
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        join(dirname(fileURLToPath(import.meta.url)), "Start-Fecho.ps1"),
        "-Check",
      ],
      {
        cwd: tmpdir(),
        env,
        encoding: "utf8",
        windowsHide: true,
        timeout: 30000,
      },
    );
    const length = Number(
      output.match(/PATH do processo: (\d+) caracteres/)?.[1],
    );
    assert.ok(
      Number.isFinite(length) && length > 0 && length < 8191,
      `PATH de abertura excedeu limite do cmd: ${length}`,
    );
    assert.match(output, /Ferramentas localizadas/);
  },
);

test("banco local usa porta estável fora da reserva dinâmica e permite porta explícita de ensaio", () => {
  assert.equal(new URL(localDatabaseUrl(undefined, {})).port, "15432");
  assert.equal(
    new URL(localDatabaseUrl(undefined, { FECHO_DEV_DB_PORT: "16432" })).port,
    "16432",
  );
  const explicit =
    "postgres://fecho:secret@127.0.0.1:16432/fecho_test_" + "a".repeat(32);
  assert.equal(localDatabaseUrl(explicit, {}), explicit);
  for (const env of ["0", "543", "70000", "invalid"])
    assert.throws(
      () => localDatabaseUrl(undefined, { FECHO_DEV_DB_PORT: env }),
      /Porta|ambiente local/,
    );
  for (const value of [
    "postgres://fecho:secret@remote:15432/fecho",
    "https://127.0.0.1:15432/fecho",
    "postgres://fecho:secret@127.0.0.1:15432/other",
    "postgres://fecho:secret@127.0.0.1:15432/fecho?host=192.0.2.1&port=5432",
    "postgres://fecho:secret@127.0.0.1:15432/fecho?dbname=other",
    "postgres://fecho:secret@127.0.0.1:15432/fecho#fragment",
  ])
    assert.throws(() => localDatabaseUrl(value, {}), /ambiente local/);
});
test("abrir cliente exige confirmação de janela; erro imediato fica no log e saída zero sem janela também falha", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fecho-desktop-"));
  try {
    const bad = join(dir, "bad.mjs");
    await writeFile(
      bad,
      "process.stderr.write('falha de inicializacao');process.exit(7);",
    );
    const base = {
      binary: process.execPath,
      stateDirectory: dir,
      cwd: dir,
      env: process.env,
      timeout: 500,
    };
    await assert.rejects(
      openDesktop({ ...base, args: [bad] }),
      /cliente|Electron/i,
    );
    assert.match(
      await readFile(join(dir, "desktop.log"), "utf8"),
      /falha de inicializacao/,
    );
    await writeFile(bad, "process.exit(0)");
    await assert.rejects(
      openDesktop({ ...base, args: [bad] }),
      /janela|confirmação|tempo/i,
    );
    await writeFile(
      bad,
      "import{writeFileSync}from'node:fs';const token=process.argv.find(a=>a.startsWith('--fecho-start-token=')).split('=')[1];const path=process.argv.find(a=>a.startsWith('--fecho-ready-file=')).slice('--fecho-ready-file='.length);writeFileSync(path,JSON.stringify({ready:true,startupToken:token,pid:process.pid}));",
    );
    assert.equal((await openDesktop({ ...base, args: [bad] })).ready, true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("build é invalidado pelo conteúdo, inclusive arquivo novo; saída gerada não altera fingerprint", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fecho-fingerprint-"));
  try {
    await mkdir(join(dir, "web"));
    await writeFile(join(dir, "web", "app.ts"), "a");
    const a = await sourceFingerprint(dir, ["web"]);
    await writeFile(join(dir, "out.js"), "generated");
    assert.equal(await sourceFingerprint(dir, ["web"]), a);
    await writeFile(join(dir, "web", "app.ts"), "b");
    assert.notEqual(await sourceFingerprint(dir, ["web"]), a);
    const b = await sourceFingerprint(dir, ["web"]);
    await writeFile(join(dir, "web", "new.css"), "p{}");
    assert.notEqual(await sourceFingerprint(dir, ["web"]), b);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("porta de terceiros impede alteração; servidor próprio atualizado é reutilizado e obsoleto reiniciado", () => {
  assert.equal(
    chooseAction({ busy: true, owned: false, previous: "a", current: "b" }),
    "refuse",
  );
  assert.equal(
    chooseAction({ busy: true, owned: true, previous: "a", current: "a" }),
    "reuse",
  );
  assert.equal(
    chooseAction({ busy: true, owned: true, previous: "a", current: "b" }),
    "restart",
  );
  assert.equal(
    chooseAction({ busy: false, owned: false, previous: "a", current: "a" }),
    "start",
  );
});
test("prontidão só aceita servidor Fechô saudável, não qualquer resposta HTTP", async () => {
  let ready = false;
  const server = createServer((_req, res) => {
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify(
        ready
          ? { status: "ok", mode: "local-authority" }
          : { status: "ok", mode: "other" },
      ),
    );
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + server.address().port;
  try {
    await assert.rejects(waitForHealth(url, 150), /servidor|tempo/i);
    ready = true;
    await waitForHealth(url, 1500);
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
});
