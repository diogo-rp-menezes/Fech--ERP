import { mkdir, readFile, writeFile, open, unlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  startLocal,
  openDesktop,
  trainingDatabaseUrl,
  localDatabaseUrl,
} from "./fecho-launcher.mjs";
const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const directory = join(root, "mvp", ".training");
const roles = ["salao", "cozinha", "caixa"];
const origin = "http://127.0.0.1:4311";
async function read(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}
export function validateManifest(m) {
  if (
    !m ||
    !/^[a-f0-9]{32}$/.test(m.id ?? "") ||
    m.databaseName !== "fecho_training_" + m.id
  )
    throw Error(
      "Manifesto de treinamento inválido. Nenhum banco foi alterado.",
    );
  trainingDatabaseUrl(m.databaseUrl, m.id);
  return m;
}
function settings(m) {
  return {
    root,
    port: 4311,
    stateDirectory: m
      ? join(directory, "runs", m.id, "server")
      : join(directory, "preparation"),
    ...(m ? { databaseUrl: m.databaseUrl, trainingId: m.id } : {}),
  };
}
function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
async function cli(action) {
  return new Promise((resolveResult, reject) => {
    const child = spawn(
      process.execPath,
      [
        join(root, "mvp", "build", "scripts", "training.js"),
        action,
        "--directory",
        directory,
      ],
      {
        cwd: join(root, "mvp"),
        env: process.env,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let stdout = "",
      stderr = "";
    child.stdout.on("data", (b) => (stdout += b));
    child.stderr.on("data", (b) => (stderr += b));
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code !== 0)
        return reject(Error(stderr || "Falha na preparação do treinamento."));
      try {
        resolveResult(JSON.parse(stdout));
      } catch {
        reject(Error("Resposta inválida da preparação de treinamento."));
      }
    });
  });
}
async function desktop(m, role, { stop = false, reload = false } = {}) {
  const profile = join(directory, "runs", m.id, "profiles", role);
  if (stop && !existsSync(profile)) return;
  await mkdir(profile, { recursive: true });
  const result = await openDesktop({
    binary: createRequire(import.meta.url)(
      join(root, "desktop", "node_modules", "electron"),
    ),
    args: [
      join(root, "desktop", "build", "main.js"),
      ...(stop ? ["--fecho-training-stop"] : reload ? ["--fecho-reload"] : []),
    ],
    cwd: join(root, "desktop"),
    stateDirectory: profile,
    env: {
      ...process.env,
      FECHO_DESKTOP_TEST: "0",
      FECHO_TRAINING_ID: m.id,
      FECHO_TRAINING_ROLE: role,
      FECHO_TRAINING_PROFILE: profile,
      FECHO_TRAINING_ORIGIN: origin,
      FECHO_DESKTOP_ALLOW_LOOPBACK_HTTP: "1",
    },
  });
  if (stop) {
    const deadline = Date.now() + 15000;
    while (alive(result.pid) && Date.now() < deadline)
      await new Promise((r) => setTimeout(r, 100));
    if (alive(result.pid))
      throw Error(
        "A janela de treinamento não encerrou. Feche-a e tente novamente.",
      );
  }
}
async function stop(m) {
  if (!m) return;
  for (const role of roles) await desktop(m, role, { stop: true });
  await startLocal({ ...settings(m), stop: true, serverOnly: true });
}
export async function trainingMain(action = "start") {
  if (!["start", "new", "stop", "report"].includes(action))
    throw Error("Ação de treinamento inválida.");
  await mkdir(directory, { recursive: true });
  const lockPath = join(directory, "launcher.lock"),
    token = randomUUID();
  let lock;
  try {
    lock = await open(lockPath, "wx");
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    const previous = await read(lockPath);
    if (!previous || alive(previous.pid))
      throw Error("Outro comando de treinamento está em andamento. Aguarde.");
    await unlink(lockPath);
    lock = await open(lockPath, "wx");
  }
  await lock.writeFile(JSON.stringify({ pid: process.pid, token }));
  await lock.close();
  try {
    let current = await read(join(directory, "current.json"));
    if (current) validateManifest(current);
    if (action === "stop") {
      await stop(current);
      console.log("Treinamento encerrado. Dados e PostgreSQL preservados.");
      return;
    }
    if (action === "report") {
      if (!current)
        throw Error(
          "Nenhum treinamento iniciado. Abra Iniciar treinamento Fecho.cmd.",
        );
      const report = await cli("report");
      console.log(
        report.passed
          ? "Turno aprovado."
          : "Turno incompleto ou com diferenças.",
      );
      for (const check of report.checks.filter((check) => !check.passed)) {
        console.log(
          `${check.label}: esperado ${check.displayExpected}, encontrado ${check.displayActual}`,
        );
      }
      console.log("Relatório: " + report.textPath);
      return report;
    }
    // Check configuration before Compose can recreate the shared development container.
    if (
      current &&
      new URL(current.databaseUrl).port !== new URL(localDatabaseUrl()).port
    )
      throw Error(
        "A porta do PostgreSQL difere da rodada salva. Use a porta original para abrir o treinamento.",
      );
    // Preflight checks the port before provisioning or rotating any database.
    await startLocal({ ...settings(current), prepareOnly: true });
    if (action === "new") await stop(current);
    current = validateManifest(await cli(action === "new" ? "new" : "prepare"));
    const server = await startLocal({ ...settings(current), serverOnly: true });
    const health = await (await fetch(origin + "/health")).json();
    if (health.environment !== "training" || health.trainingId !== current.id)
      throw Error("O servidor não confirmou a identidade deste treinamento.");
    const instructions = [
      "TREINAMENTO — dados fictícios",
      "Ensaio: " + current.id,
      "Servidor: " + origin,
      "",
      ...current.credentials.map(
        (c) => `${c.label} — usuário: ${c.username} — senha: ${c.password}`,
      ),
      "",
      "Roteiro: " + join(root, "docs", "treinamento-local.md"),
      "Conferir: Conferir treinamento Fecho.cmd",
      "Novo ensaio: Novo treinamento Fecho.cmd (preserva histórico)",
      "Parar: Parar treinamento Fecho.cmd",
    ].join("\n");
    const accessPath = join(directory, "runs", current.id, "ACESSO.txt");
    await writeFile(accessPath, instructions, { mode: 0o600 });
    console.log(instructions);
    console.log("\nCredenciais também disponíveis em: " + accessPath);
    for (const role of roles)
      await desktop(current, role, { reload: server.action !== "reuse" });
    return { id: current.id, origin };
  } finally {
    if ((await read(lockPath))?.token === token) await unlink(lockPath);
  }
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  trainingMain(process.argv[2] ?? "start").catch((e) => {
    console.error("Não foi possível concluir o treinamento: " + e.message);
    process.exitCode = 1;
  });
