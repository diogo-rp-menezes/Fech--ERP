import { createHash, randomUUID } from "node:crypto";
import {
  readFile,
  readdir,
  stat,
  mkdir,
  writeFile,
  rename,
  open,
  unlink,
} from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, execFileSync } from "node:child_process";
import { createConnection } from "node:net";
import { createRequire } from "node:module";
const rootDefault = fileURLToPath(new URL("../", import.meta.url));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (message) => process.stdout.write(message + "\n");
export async function openDesktop({
  binary,
  args,
  cwd,
  env,
  stateDirectory,
  timeout = 30000,
}) {
  const token = randomUUID(),
    readyFile = join(stateDirectory, "desktop-ready-" + token + ".json"),
    logPath = join(stateDirectory, "desktop.log");
  const output = await open(logPath, "a");
  const child = spawn(
    binary,
    [
      ...args,
      "--fecho-start-token=" + token,
      "--fecho-ready-file=" + readyFile,
    ],
    {
      cwd,
      env,
      detached: true,
      stdio: ["ignore", output.fd, output.fd],
      windowsHide: true,
    },
  );
  let startupError = null,
    exitCode = null;
  child.once("error", (error) => {
    startupError = error;
  });
  child.once("exit", (code) => {
    exitCode = code;
  });
  try {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
      const result = await readJSON(readyFile);
      if (result?.startupToken === token) {
        if (!result.ready)
          throw Error(
            "Electron não abriu a janela: " +
              (result.error ?? "falha na inicialização") +
              ". Log: " +
              logPath,
          );
        child.unref();
        return result;
      }
      if (startupError || (exitCode !== null && exitCode !== 0))
        throw Error(
          "O cliente Electron encerrou durante a inicialização. Log: " +
            logPath,
        );
      await pause(100);
    }
    throw Error(
      "O cliente não confirmou a abertura da janela. Feche uma versão antiga do aplicativo e tente novamente. Log: " +
        logPath,
    );
  } catch (error) {
    if (child.exitCode === null && !startupError) child.kill();
    throw error;
  } finally {
    await output.close();
    await unlink(readyFile).catch(() => {});
  }
}
async function readJSON(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return null;
  }
}
async function writeJSON(path, value) {
  const temporary = path + "." + randomUUID() + ".tmp";
  await writeFile(temporary, JSON.stringify(value, null, 2));
  await rename(temporary, path);
}
export async function sourceFingerprint(root, paths) {
  const hash = createHash("sha256");
  hash.update(process.versions.node);
  async function visit(relative) {
    const absolute = join(root, relative);
    let info;
    try {
      info = await stat(absolute);
    } catch {
      hash.update(relative + "\0missing\0");
      return;
    }
    if (info.isDirectory()) {
      for (const name of (await readdir(absolute)).sort())
        await visit(join(relative, name));
    } else {
      hash.update(relative + "\0");
      hash.update(await readFile(absolute));
      hash.update("\0");
    }
  }
  for (const path of paths) await visit(path);
  return hash.digest("hex");
}
export function chooseAction({ busy, owned, previous, current }) {
  if (busy && !owned) return "refuse";
  if (owned) return previous === current ? "reuse" : "restart";
  return "start";
}
async function health(origin) {
  try {
    const response = await fetch(origin + "/health", {
      signal: AbortSignal.timeout(1000),
      redirect: "error",
    });
    const data = await response.json();
    return (
      response.ok && data.status === "ok" && data.mode === "local-authority"
    );
  } catch {
    return false;
  }
}
export async function waitForHealth(origin, timeout = 20000) {
  const deadline = Date.now() + timeout;
  do {
    if (await health(origin)) return;
    await pause(Math.min(250, Math.max(0, deadline - Date.now())));
  } while (Date.now() < deadline);
  throw Error(
    "O servidor não ficou pronto dentro do tempo esperado. Consulte o log do iniciador.",
  );
}
async function portBusy(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    socket.setTimeout(800);
    const done = (value) => {
      socket.destroy();
      resolve(value);
    };
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
    socket.once("timeout", () => done(true));
  });
}
function commandLine(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return "";
  try {
    if (process.platform === "win32")
      return execFileSync(
        process.env.FECHO_POWERSHELL_EXE || "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false); (Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}').CommandLine`,
        ],
        { encoding: "utf8", windowsHide: true },
      ).trim();
    return readFileSync(`/proc/${pid}/cmdline`, "utf8").replaceAll("\0", " ");
  } catch {
    return "";
  }
}
export function ownsBackend(record, entry) {
  if (
    !record ||
    typeof record.token !== "string" ||
    !/^[a-f0-9-]{36}$/.test(record.token)
  )
    return false;
  const line = commandLine(record.pid);
  return (
    line.includes(entry) && line.includes("--fecho-instance=" + record.token)
  );
}
export async function stopBackend(record, entry) {
  if (!ownsBackend(record, entry)) return false;
  process.kill(record.pid, "SIGTERM");
  const deadline = Date.now() + 10000;
  while (ownsBackend(record, entry) && Date.now() < deadline) await pause(200);
  if (ownsBackend(record, entry))
    throw Error(
      "O servidor anterior ainda está encerrando. Tente novamente em alguns segundos.",
    );
  return true;
}
function run(command, args, { cwd, env = process.env, timeout = 300000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: "inherit",
      windowsHide: true,
    });
    const timer = setTimeout(() => {
      child.kill();
      reject(Error("Tempo excedido na preparação."));
    }, timeout);
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      code === 0
        ? resolve()
        : reject(Error("Etapa falhou (" + code + "): " + args.join(" ")));
    });
  });
}
async function pnpm(path, args, cwd) {
  if (process.platform === "win32" && /\.(cmd|ps1)$/i.test(path))
    return run(
      process.env.FECHO_POWERSHELL_EXE || "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        join(rootDefault, "scripts", "Invoke-FechoPnpm.ps1"),
        ...args,
      ],
      { cwd, env: { ...process.env, FECHO_PNPM_PATH: path } },
    );
  return run(path, args, { cwd });
}
async function ensureDocker(dockerPath) {
  const available = () => {
    try {
      execFileSync(dockerPath, ["info", "--format", "{{.ServerVersion}}"], {
        stdio: "ignore",
        timeout: 4000,
        windowsHide: true,
      });
      return true;
    } catch {
      return false;
    }
  };
  if (available()) return;
  const executable = join(
    process.env.ProgramFiles || "C:\\Program Files",
    "Docker",
    "Docker",
    "Docker Desktop.exe",
  );
  if (process.platform !== "win32" || !existsSync(executable))
    throw Error("Abra o Docker Desktop e tente novamente.");
  log("Iniciando Docker Desktop; aguardando o motor ficar disponível…");
  execFileSync(
    process.env.FECHO_POWERSHELL_EXE || "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "Start-Process -FilePath $env:FECHO_DOCKER_DESKTOP -WindowStyle Hidden",
    ],
    {
      env: { ...process.env, FECHO_DOCKER_DESKTOP: executable },
      windowsHide: true,
    },
  );
  const until = Date.now() + 120000;
  while (Date.now() < until) {
    if (available()) return;
    await pause(1500);
  }
  throw Error(
    "Docker ainda não está pronto. Aguarde e abra o Fechô novamente.",
  );
}
async function startBackend({ entry, cwd, env, origin, logPath }) {
  const token = randomUUID(),
    output = await open(logPath, "a");
  const child = spawn(process.execPath, [entry, "--fecho-instance=" + token], {
    cwd,
    env,
    detached: true,
    stdio: ["ignore", output.fd, output.fd, "ipc"],
    windowsHide: true,
  });
  const record = { pid: child.pid, token };
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () =>
          reject(
            Error(
              "O servidor não sinalizou inicialização. Consulte " + logPath,
            ),
          ),
        25000,
      );
      const fail = (error) => {
        clearTimeout(timer);
        reject(error);
      };
      child.once("error", fail);
      child.once("exit", (code) =>
        fail(
          Error(
            "O servidor encerrou durante a inicialização (" +
              code +
              "). Consulte " +
              logPath,
          ),
        ),
      );
      child.on("message", (message) => {
        if (message?.type === "fecho.ready") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    await waitForHealth(origin, 5000);
    if (child.exitCode !== null)
      throw Error("O servidor encerrou antes de abrir o aplicativo.");
    child.disconnect();
    child.unref();
    return record;
  } catch (error) {
    if (ownsBackend(record, entry)) child.kill();
    if (child.connected) child.disconnect();
    throw error;
  } finally {
    await output.close();
  }
}
export function localDatabaseUrl(explicit, env = process.env) {
  const port = env.FECHO_DEV_DB_PORT ?? "15432";
  if (
    !explicit &&
    (!/^\d+$/.test(port) || Number(port) < 1024 || Number(port) > 65535)
  )
    throw Error("Porta do PostgreSQL local inválida.");
  const value =
    explicit ??
    `postgres://fecho:fecho-development-only@127.0.0.1:${port}/fecho`;
  const url = new URL(value);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    url.search ||
    url.hash ||
    url.hostname !== "127.0.0.1" ||
    Number(url.port) < 1024 ||
    Number(url.port) > 65535 ||
    !url.port ||
    !/^\/(fecho|fecho_test_[a-f0-9]{32})$/.test(url.pathname)
  )
    throw Error(
      "Este iniciador é exclusivo do ambiente local de desenvolvimento.",
    );
  return value;
}
export function trainingDatabaseUrl(value, id) {
  if (!/^[a-f0-9]{32}$/.test(id ?? ""))
    throw Error("Identidade de treinamento inválida.");
  const url = new URL(value);
  if (url.pathname !== "/fecho_training_" + id)
    throw Error("Banco não pertence a este treinamento.");
  const check = new URL(url);
  check.pathname = "/fecho";
  localDatabaseUrl(check.toString());
  return value;
}
export function backendEnvironment(base, databaseUrl, port, trainingId) {
  const env = {
    ...base,
    DATABASE_URL: databaseUrl,
    NODE_ENV: "development",
    HOST: "127.0.0.1",
    PORT: String(port),
    APP_ORIGIN: "http://127.0.0.1:" + port,
    FECHO_ENVIRONMENT: trainingId ? "training" : "operation",
  };
  delete env.FECHO_TRAINING_ID;
  delete env.TLS_CERT_FILE;
  delete env.TLS_KEY_FILE;
  if (trainingId) env.FECHO_TRAINING_ID = trainingId;
  return env;
}
export async function startLocal(options = {}) {
  const root = resolve(options.root ?? rootDefault),
    port = options.port ?? 4310,
    stateDirectory = resolve(
      options.stateDirectory ?? join(root, "mvp", ".local"),
    );
  if (!Number.isSafeInteger(port) || port < 1024 || port > 65535)
    throw Error("Porta local inválida.");
  const pnpmPath = options.pnpmPath ?? process.env.FECHO_PNPM_PATH,
    dockerPath =
      options.dockerPath ?? process.env.FECHO_DOCKER_PATH ?? "docker";
  const databaseUrl = options.trainingId
    ? trainingDatabaseUrl(options.databaseUrl, options.trainingId)
    : localDatabaseUrl(options.databaseUrl);
  const url = new URL(databaseUrl);
  const origin = "http://127.0.0.1:" + port,
    entry = join(root, "mvp", "build", "server", "main.js");
  await mkdir(stateDirectory, { recursive: true });
  const statePath = join(stateDirectory, "server.json"),
    buildPath = join(stateDirectory, "build.json"),
    lockPath = join(stateDirectory, "launcher.lock");
  const lockToken = randomUUID();
  let lock;
  try {
    lock = await open(lockPath, "wx");
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    const previous = await readJSON(lockPath);
    if (
      !previous ||
      commandLine(previous.pid).includes(fileURLToPath(import.meta.url))
    )
      throw Error(
        "Outro iniciador está em execução. Aguarde e tente novamente.",
      );
    await unlink(lockPath);
    lock = await open(lockPath, "wx");
  }
  await lock.writeFile(JSON.stringify({ pid: process.pid, token: lockToken }));
  await lock.close();
  try {
    const state = await readJSON(statePath),
      owned = ownsBackend(state, entry);
    if (options.stop) {
      if (owned) {
        await stopBackend(state, entry);
        await unlink(statePath);
        log("Servidor do iniciador encerrado. Docker permanece disponível.");
      } else log("Nenhum servidor deste iniciador está em execução.");
      return { stopped: owned };
    }
    if (!pnpmPath)
      throw Error(
        "pnpm não encontrado. Use Iniciar Fecho.cmd para localizar as ferramentas.",
      );
    const busy = await portBusy(port),
      build = (await readJSON(buildPath)) ?? {};
    const backendHash = await sourceFingerprint(join(root, "mvp"), [
      "server",
      "shared",
      "web",
      "scripts/package-build.mjs",
      "scripts/training.ts",
      "package.json",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      "tsconfig.json",
      "tsconfig.server.json",
      "vite.config.ts",
    ]);
    const desktopHash = await sourceFingerprint(join(root, "desktop"), [
      "src",
      "ui",
      "package.json",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      "tsconfig.json",
    ]);
    const configuration = createHash("sha256")
      .update(databaseUrl + "|" + port)
      .digest("hex");
    const desired = backendHash + ":" + configuration;
    const action = chooseAction({
      busy,
      owned,
      previous: state?.fingerprint,
      current: options.rebuild ? "force:" + desired : desired,
    });
    if (action === "refuse")
      throw Error(
        `A porta ${port} já está em uso por um servidor iniciado fora deste iniciador. Feche uma vez o terminal antigo com Ctrl+C e tente novamente. Nenhum processo foi encerrado.`,
      );
    if (action === "restart" && !options.prepareOnly) {
      log("Atualizando o servidor iniciado por este atalho…");
      await stopBackend(state, entry);
    }
    await ensureDocker(dockerPath);
    log("Conferindo PostgreSQL local…");
    const compose = ["compose", "-f", "infra/compose.dev.yml"];
    const dockerOptions = {
      cwd: join(root, "mvp"),
      env: { ...process.env, FECHO_DEV_DB_PORT: url.port },
    };
    const trainingPreparation = options.prepareOnly || options.trainingId;
    if (trainingPreparation) {
      const capture = {
        ...dockerOptions,
        encoding: "utf8",
        windowsHide: true,
        timeout: 10000,
      };
      const container = execFileSync(
        dockerPath,
        [...compose, "ps", "-a", "-q", "postgres"],
        capture,
      ).trim();
      if (container) {
        const ports = JSON.parse(
          execFileSync(
            dockerPath,
            [
              "inspect",
              "--format",
              "{{json .HostConfig.PortBindings}}",
              container,
            ],
            capture,
          ),
        );
        if (ports?.["5432/tcp"]?.[0]?.HostPort !== url.port)
          throw Error(
            "O PostgreSQL existente usa outra porta. Configure FECHO_DEV_DB_PORT com a porta existente para abrir o treinamento.",
          );
      }
    }
    await run(
      dockerPath,
      [
        ...compose,
        "up",
        "-d",
        "--wait",
        ...(trainingPreparation ? ["--no-recreate"] : []),
      ],
      {
        ...dockerOptions,
        timeout: 120000,
      },
    );
    for (const project of ["mvp", "desktop"]) {
      if (options.serverOnly && project === "desktop") continue;
      const directory = join(root, project),
        dependencyHash = await sourceFingerprint(directory, [
          "package.json",
          "pnpm-lock.yaml",
          "pnpm-workspace.yaml",
        ]);
      if (
        build[project + "Dependencies"] !== dependencyHash ||
        !existsSync(
          join(
            directory,
            "node_modules",
            project === "mvp" ? "fastify" : "electron",
          ),
        )
      ) {
        log("Conferindo dependências de " + project + "…");
        await pnpm(
          pnpmPath,
          ["install", "--frozen-lockfile", "--prefer-offline"],
          directory,
        );
        build[project + "Dependencies"] = dependencyHash;
      }
      const fingerprint = project === "mvp" ? backendHash : desktopHash,
        output = join(
          directory,
          "build",
          project === "mvp" ? "server/main.js" : "main.js",
        );
      if (
        options.rebuild ||
        build[project] !== fingerprint ||
        !existsSync(output) ||
        (project === "mvp" &&
          !existsSync(join(directory, "dist", "index.html")))
      ) {
        log("Preparando build de " + project + "…");
        await writeJSON(buildPath, { ...build, [project]: null });
        await pnpm(pnpmPath, ["build"], directory);
        build[project] = fingerprint;
      }
    }
    await writeJSON(buildPath, build);
    if (options.prepareOnly) return { prepared: true };
    let running = state;
    if (action !== "reuse") {
      log("Iniciando servidor e aplicando migrações pendentes…");
      const env = backendEnvironment(
        process.env,
        databaseUrl,
        port,
        options.trainingId,
      );
      running = {
        ...(await startBackend({
          entry,
          cwd: join(root, "mvp"),
          env,
          origin,
          logPath: join(stateDirectory, "server.log"),
        })),
        fingerprint: desired,
        port,
        origin,
        startedAt: new Date().toISOString(),
      };
      try {
        await writeJSON(statePath, running);
      } catch (error) {
        await stopBackend(running, entry);
        throw error;
      }
    } else log("Servidor já está atualizado; reutilizando a instância.");
    await waitForHealth(origin);
    if (!options.serverOnly) {
      let binary;
      try {
        binary = createRequire(import.meta.url)(
          join(root, "desktop", "node_modules", "electron"),
        );
      } catch {
        throw Error(
          "Electron ainda não foi instalado corretamente. Confira a conexão e tente novamente.",
        );
      }
      if (!existsSync(binary)) {
        log("Baixando o runtime Electron para o primeiro uso…");
        await pnpm(
          pnpmPath,
          ["exec", "install-electron"],
          join(root, "desktop"),
        );
      }
      log("Abrindo Fechô…");
      await openDesktop({
        binary,
        args: [
          join(root, "desktop", "build", "main.js"),
          ...(action === "reuse" ? [] : ["--fecho-reload"]),
        ],
        cwd: join(root, "desktop"),
        env: { ...process.env, FECHO_DESKTOP_ALLOW_LOOPBACK_HTTP: "1" },
        stateDirectory,
      });
    }
    log(
      "Fechô disponível em " +
        origin +
        ". Logs: " +
        join(stateDirectory, "server.log"),
    );
    return { ...running, action };
  } finally {
    const current = await readJSON(lockPath);
    if (current?.token === lockToken) await unlink(lockPath);
  }
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    if (process.argv.includes("--check")) {
      log("Node " + process.versions.node);
      log(
        "PATH do processo: " +
          (process.env.Path ?? process.env.PATH ?? "").length +
          " caracteres.",
      );
      for (const [name, path] of [
        ["pnpm", process.env.FECHO_PNPM_PATH],
        ["Docker", process.env.FECHO_DOCKER_PATH],
      ]) {
        if (!path) throw Error(name + " não encontrado.");
        log(name + ": " + path);
      }
      log("Ferramentas localizadas. Nenhum serviço foi iniciado.");
    } else
      await startLocal({
        stop: process.argv.includes("--stop"),
        rebuild: process.argv.includes("--rebuild"),
        serverOnly: process.argv.includes("--server-only"),
      });
  } catch (error) {
    process.stderr.write(
      "Não foi possível abrir o Fechô: " + error.message + "\n",
    );
    process.exitCode = 1;
  }
}
