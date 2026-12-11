import {
  existsSync,
  mkdirSync,
  rmSync,
  readdirSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  realpathSync,
  statSync,
  createReadStream,
  createWriteStream,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..", "..");
const installerRoot = resolve(repoRoot, "installer");
const mvpDir = resolve(repoRoot, "mvp");
const desktopDir = resolve(repoRoot, "desktop");
const stagingDir = resolve(installerRoot, "staging");
const binDir = resolve(installerRoot, "bin");
const outDir = resolve(installerRoot, "out");

const CSC_PATH = "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe";
const SFX_MAGIC = "FECHO_SFX_V1____";

function log(msg) {
  process.stdout.write(`[build-installer] ${msg}\n`);
}

function run(cmd, args, opts = {}) {
  log(`> ${cmd} ${args.join(" ")}`);
  execFileSync(cmd, args, { stdio: "inherit", ...opts });
}

function copyTree(src, dest, filterFn) {
  const st = statSync(src);
  if (st.isDirectory()) {
    mkdirSync(dest, { recursive: true });
    for (const entry of readdirSync(src)) {
      const sPath = join(src, entry);
      if (filterFn && !filterFn(sPath)) continue;
      copyTree(sPath, join(dest, entry), filterFn);
    }
  } else {
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(src, dest);
  }
}

function resolvePackageDir(pkgName, startDir) {
  let dir = startDir;
  while (true) {
    const candidate = join(dir, "node_modules", pkgName);
    if (existsSync(candidate)) {
      return realpathSync(candidate);
    }
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function copyProdNodeModules(mvpPath, targetServerDir) {
  const pkgJson = JSON.parse(readFileSync(join(mvpPath, "package.json"), "utf8"));
  const rootDeps = Object.keys(pkgJson.dependencies || {}).filter(
    (name) => name !== "react" && name !== "react-dom",
  );

  const destModules = join(targetServerDir, "node_modules");
  mkdirSync(destModules, { recursive: true });

  // Map top-level package name -> realPath copied there
  const topLevelReal = new Map();
  // Avoid infinite cycles (realPath + destPath)
  const visited = new Set();

  const queue = rootDeps.map((name) => ({
    name,
    fromDir: mvpPath,
    parentDestDir: targetServerDir,
  }));

  let copiedCount = 0;

  while (queue.length > 0) {
    const item = queue.shift();
    const realDir = resolvePackageDir(item.name, item.fromDir);
    if (!realDir) continue;

    let destDir;
    const existingTop = topLevelReal.get(item.name);
    if (!existingTop) {
      destDir = join(destModules, item.name);
      topLevelReal.set(item.name, realDir);
    } else if (existingTop === realDir) {
      // Already hoisted at top-level with exact same version
      continue;
    } else {
      // Different version needed by a nested parent
      destDir = join(item.parentDestDir, "node_modules", item.name);
    }

    const visitKey = `${realDir}=>${destDir}`;
    if (visited.has(visitKey)) continue;
    visited.add(visitKey);

    mkdirSync(dirname(destDir), { recursive: true });
    copyTree(realDir, destDir, (src) => {
      const rel = src.slice(realDir.length).replace(/\\/g, "/");
      if (rel === "/node_modules" || rel.startsWith("/node_modules/")) return false;
      return true;
    });
    copiedCount++;

    const subPkgPath = join(realDir, "package.json");
    if (existsSync(subPkgPath)) {
      const subPkg = JSON.parse(readFileSync(subPkgPath, "utf8"));
      const subDeps = new Set([
        ...Object.keys(subPkg.dependencies || {}),
        ...Object.keys(subPkg.optionalDependencies || {}),
      ]);
      for (const depName of subDeps) {
        queue.push({
          name: depName,
          fromDir: realDir,
          parentDestDir: destDir,
        });
      }
    }
  }

  log(`Copiados ${copiedCount} pacotes de produção (sem symlinks pnpm).`);
}

function compileCSharpBinaries() {
  if (!existsSync(CSC_PATH)) {
    throw new Error(`Compilador C# (.NET Framework 4.x) não encontrado em ${CSC_PATH}`);
  }

  mkdirSync(binDir, { recursive: true });

  // 1. FechoServerService.exe
  const serviceExe = join(binDir, "FechoServerService.exe");
  run(CSC_PATH, [
    "/nologo",
    "/target:exe",
    "/platform:x64",
    "/optimize+",
    `/out:${serviceExe}`,
    "/r:System.ServiceProcess.dll",
    join(installerRoot, "service", "FechoServerService.cs"),
  ]);

  // 2. FechoERP-Uninstall.exe
  const uninstallExe = join(binDir, "FechoERP-Uninstall.exe");
  run(CSC_PATH, [
    "/nologo",
    "/target:winexe",
    "/platform:x64",
    "/optimize+",
    `/win32manifest:${join(installerRoot, "wizard", "app.manifest")}`,
    `/out:${uninstallExe}`,
    "/r:System.Windows.Forms.dll",
    "/r:System.Drawing.dll",
    "/r:System.ServiceProcess.dll",
    join(installerRoot, "uninstaller", "FechoUninstaller.cs"),
  ]);

  // 3. FechoERP-Setup-Stub.exe
  const stubExe = join(binDir, "FechoERP-Setup-Stub.exe");
  run(CSC_PATH, [
    "/nologo",
    "/target:winexe",
    "/platform:x64",
    "/optimize+",
    `/win32manifest:${join(installerRoot, "wizard", "app.manifest")}`,
    `/out:${stubExe}`,
    "/r:System.Windows.Forms.dll",
    "/r:System.Drawing.dll",
    "/r:System.ServiceProcess.dll",
    "/r:System.IO.Compression.dll",
    "/r:System.IO.Compression.FileSystem.dll",
    join(installerRoot, "wizard", "InstallConfig.cs"),
    join(installerRoot, "wizard", "PayloadExtractor.cs"),
    join(installerRoot, "wizard", "PostgresHelper.cs"),
    join(installerRoot, "wizard", "WindowsIntegration.cs"),
    join(installerRoot, "wizard", "InstallerEngine.cs"),
    join(installerRoot, "wizard", "WizardForm.cs"),
    join(installerRoot, "wizard", "Program.cs"),
  ]);

  return { serviceExe, uninstallExe, stubExe };
}

function verifyStagedServer(stagedRuntimeNode, stagedServerDir) {
  log("Verificando módulos do servidor no pacote staging...");
  run(
    stagedRuntimeNode,
    [
      "-e",
      [
        "import('fastify').then(()=>import('pg')).then(()=>import('argon2'))",
        ".then(()=>import('node-forge')).then(()=>import('zod'))",
        ".then(()=>import('@fastify/static')).then(()=>import('@fastify/websocket'))",
        ".then(()=>console.log('OK: todos os módulos nativos e JS carregaram corretamente.'))",
      ].join(""),
    ],
    { cwd: stagedServerDir },
  );
}

function createPayloadZip(sourceDir, zipPath) {
  if (existsSync(zipPath)) rmSync(zipPath, { force: true });
  log(`Compactando payload em ${zipPath} (streaming ZIP64)...`);
  const pyCode = [
    "import os, sys, zipfile",
    "src, dst = sys.argv[1], sys.argv[2]",
    "with zipfile.ZipFile(dst, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6, allowZip64=True) as zf:",
    "    for root, dirs, files in os.walk(src):",
    "        for f in files:",
    "            full = os.path.join(root, f)",
    "            rel = os.path.relpath(full, src).replace('\\\\', '/')",
    "            zf.write(full, rel)",
  ].join("\n");
  run("python", ["-c", pyCode, sourceDir, zipPath]);
}

async function assembleSingleExe(stubExe, zipPath, finalExe) {
  mkdirSync(dirname(finalExe), { recursive: true });
  if (existsSync(finalExe)) rmSync(finalExe, { force: true });

  const stubStat = statSync(stubExe);
  const zipStat = statSync(zipPath);

  log(`Montando executável único: ${finalExe}`);
  const out = createWriteStream(finalExe);

  const pipeFile = (src) =>
    new Promise((resolvePromise, rejectPromise) => {
      const rs = createReadStream(src);
      rs.on("error", rejectPromise);
      rs.on("end", resolvePromise);
      rs.pipe(out, { end: false });
    });

  await pipeFile(stubExe);
  await pipeFile(zipPath);

  const footer = Buffer.alloc(32);
  footer.write(SFX_MAGIC, 0, 16, "ascii");
  footer.writeBigInt64LE(BigInt(stubStat.size), 16);
  footer.writeBigInt64LE(BigInt(zipStat.size), 24);
  out.write(footer);

  await new Promise((resolvePromise, rejectPromise) => {
    out.on("error", rejectPromise);
    out.on("finish", resolvePromise);
    out.end();
  });

  const finalStat = statSync(finalExe);
  const hash = createHash("sha256");
  await new Promise((resolvePromise, rejectPromise) => {
    const rs = createReadStream(finalExe);
    rs.on("data", (chunk) => hash.update(chunk));
    rs.on("error", rejectPromise);
    rs.on("end", resolvePromise);
  });
  const sha256 = hash.digest("hex");
  writeFileSync(`${finalExe}.sha256`, `${sha256}  FechoERP-Setup.exe\n`, "utf8");

  const mb = (finalStat.size / (1024 * 1024)).toFixed(1);
  log(`SUCESSO! Instalador único gerado: ${finalExe} (${mb} MB)`);
  log(`SHA256: ${sha256}`);
}

async function reassembleWithNewStub(stubExe, existingFinalExe) {
  const st = statSync(existingFinalExe);
  const { openSync, readSync, closeSync } = await import("node:fs");
  const fd = openSync(existingFinalExe, "r");
  let oldOffset = 0n;
  let oldLength = 0n;
  try {
    const footer = Buffer.alloc(32);
    readSync(fd, footer, 0, 32, st.size - 32);
    if (footer.toString("ascii", 0, 16) !== SFX_MAGIC) {
      throw new Error("FechoERP-Setup.exe existente não possui trailer SFX válido.");
    }
    oldOffset = footer.readBigInt64LE(16);
    oldLength = footer.readBigInt64LE(24);
  } finally {
    closeSync(fd);
  }

  const tmpOut = `${existingFinalExe}.new`;
  const stubStat = statSync(stubExe);
  const out = createWriteStream(tmpOut);

  await new Promise((resolvePromise, rejectPromise) => {
    const rs = createReadStream(stubExe);
    rs.on("error", rejectPromise);
    rs.on("end", resolvePromise);
    rs.pipe(out, { end: false });
  });

  await new Promise((resolvePromise, rejectPromise) => {
    const rs = createReadStream(existingFinalExe, {
      start: Number(oldOffset),
      end: Number(oldOffset + oldLength) - 1,
    });
    rs.on("error", rejectPromise);
    rs.on("end", resolvePromise);
    rs.pipe(out, { end: false });
  });

  const newFooter = Buffer.alloc(32);
  newFooter.write(SFX_MAGIC, 0, 16, "ascii");
  newFooter.writeBigInt64LE(BigInt(stubStat.size), 16);
  newFooter.writeBigInt64LE(oldLength, 24);
  out.write(newFooter);

  await new Promise((resolvePromise, rejectPromise) => {
    out.on("error", rejectPromise);
    out.on("finish", resolvePromise);
    out.end();
  });

  const { renameSync } = await import("node:fs");
  rmSync(existingFinalExe, { force: true });
  renameSync(tmpOut, existingFinalExe);

  const hash = createHash("sha256");
  await new Promise((resolvePromise, rejectPromise) => {
    const rs = createReadStream(existingFinalExe);
    rs.on("data", (chunk) => hash.update(chunk));
    rs.on("error", rejectPromise);
    rs.on("end", resolvePromise);
  });
  const sha256 = hash.digest("hex");
  writeFileSync(`${existingFinalExe}.sha256`, `${sha256}  FechoERP-Setup.exe\n`, "utf8");
  const finalStat = statSync(existingFinalExe);
  log(`SUCESSO (--update-stub)! Atualizado: ${existingFinalExe} (${(finalStat.size / (1024 * 1024)).toFixed(1)} MB)`);
  log(`SHA256: ${sha256}`);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const compileOnly = args.has("--compile-only");
  const updateStub = args.has("--update-stub");

  log("Compilando binários nativos Windows (.NET Framework 4.x)...");
  const { serviceExe, uninstallExe, stubExe } = compileCSharpBinaries();

  if (compileOnly) {
    log("Modo --compile-only concluído.");
    return;
  }

  if (updateStub) {
    const finalExe = join(outDir, "FechoERP-Setup.exe");
    if (!existsSync(finalExe)) {
      throw new Error("FechoERP-Setup.exe ainda não existe. Execute o build completo primeiro.");
    }
    await reassembleWithNewStub(stubExe, finalExe);
    return;
  }

  const mvpMainJs = join(mvpDir, "build", "server", "main.js");
  const desktopClientDir = join(desktopDir, "out", "Fecho ERP-win32-x64");
  const desktopClientExe = join(desktopClientDir, "Fecho ERP.exe");

  if (!existsSync(mvpMainJs)) {
    throw new Error("Build do servidor não encontrado em mvp/build/server/main.js. Execute 'pnpm build' em mvp/.");
  }
  if (!existsSync(desktopClientExe)) {
    throw new Error("Pacote do cliente Electron não encontrado em desktop/out/Fecho ERP-win32-x64/. Execute 'pnpm package' em desktop/.");
  }

  log("Preparando diretório de staging...");
  if (existsSync(stagingDir)) rmSync(stagingDir, { recursive: true, force: true });
  mkdirSync(stagingDir, { recursive: true });

  // 1. Runtime (bundled node.exe)
  const stagedRuntime = join(stagingDir, "runtime");
  mkdirSync(stagedRuntime, { recursive: true });
  copyFileSync(process.execPath, join(stagedRuntime, "node.exe"));

  // 2. Server (build + package.json + prod node_modules)
  const stagedServer = join(stagingDir, "server");
  mkdirSync(stagedServer, { recursive: true });
  copyTree(join(mvpDir, "build"), join(stagedServer, "build"));
  copyFileSync(join(mvpDir, "package.json"), join(stagedServer, "package.json"));
  copyProdNodeModules(mvpDir, stagedServer);

  // Verify staged server works standalone with bundled node.exe
  verifyStagedServer(join(stagedRuntime, "node.exe"), stagedServer);

  // 3. Service & Tools & Uninstaller
  const stagedService = join(stagingDir, "service");
  mkdirSync(stagedService, { recursive: true });
  copyFileSync(serviceExe, join(stagedService, "FechoServerService.exe"));

  const stagedTools = join(stagingDir, "tools");
  mkdirSync(stagedTools, { recursive: true });
  copyFileSync(join(installerRoot, "tools", "cert-gen.mjs"), join(stagedTools, "cert-gen.mjs"));
  copyFileSync(join(installerRoot, "tools", "pg-setup.mjs"), join(stagedTools, "pg-setup.mjs"));

  const stagedUninstaller = join(stagingDir, "uninstaller");
  mkdirSync(stagedUninstaller, { recursive: true });
  copyFileSync(uninstallExe, join(stagedUninstaller, "FechoERP-Uninstall.exe"));

  // 4. Desktop Client (packaged Electron app)
  const stagedClient = join(stagingDir, "client");
  log("Copiando cliente desktop Electron...");
  copyTree(desktopClientDir, stagedClient);

  // 5. Zip staging & assemble single SFX executable
  mkdirSync(outDir, { recursive: true });
  const payloadZip = join(outDir, "payload.zip");
  createPayloadZip(stagingDir, payloadZip);

  const finalExe = join(outDir, "FechoERP-Setup.exe");
  await assembleSingleExe(stubExe, payloadZip, finalExe);

  // Remove intermediate payload.zip to keep out/ clean
  rmSync(payloadZip, { force: true });
}

main().catch((err) => {
  console.error("[build-installer] FALHA:", err instanceof Error ? err.message : err);
  process.exit(1);
});
