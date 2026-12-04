import { _electron as electron, expect } from "playwright/test";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createRequire } from "node:module";
import { openDesktop } from "../../scripts/fecho-launcher.mjs";
const id = randomUUID().replaceAll("-", ""),
  root = resolve(".."),
  origin = "http://127.0.0.1:4311";
const base = join(root, "mvp", ".training", "runs", id),
  output = resolve(".validation");
await mkdir(output, { recursive: true });
let identity = id;
const server = createServer((req, res) => {
  if (req.url === "/health") {
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        status: "ok",
        mode: "local-authority",
        environment: "training",
        trainingId: identity,
      }),
    );
  } else {
    res.setHeader("Content-Type", "text/html");
    res.end(
      "<!doctype html><title>Server title</title><h1>Training fixture</h1>",
    );
  }
});
await new Promise<void>((done, reject) => {
  server.once("error", reject);
  server.listen(4311, "127.0.0.1", done);
});
const apps: Awaited<ReturnType<typeof electron.launch>>[] = [];
const binary = createRequire(import.meta.url)("electron"),
  entry = resolve("build/main.js");
const envFor = (role: string) => ({
  ...process.env,
  FECHO_DESKTOP_TEST: undefined,
  FECHO_DESKTOP_PROFILE: undefined,
  FECHO_TRAINING_ID: id,
  FECHO_TRAINING_ROLE: role,
  FECHO_TRAINING_ORIGIN: origin,
  FECHO_TRAINING_PROFILE: join(base, "profiles", role),
});
try {
  const processes = [];
  for (const role of ["salao", "cozinha", "caixa"]) {
    const app = await electron.launch({
      executablePath: binary,
      args: [entry],
      env: envFor(role),
    });
    apps.push(app);
    processes.push(app.process());
    const page = await app.firstWindow();
    await expect(page.locator("h1")).toHaveText("Training fixture");
    expect(await app.evaluate(({ app }) => app.getPath("userData"))).toBe(
      join(base, "profiles", role),
    );
    await page.evaluate((role) => {
      localStorage.setItem("operator", role);
      document.title = "Malicious changed title";
    }, role);
    expect(
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].getTitle(),
      ),
    ).toMatch(/^TREINAMENTO — dados fictícios · /);
  }
  for (let n = 0; n < apps.length; n++)
    expect(
      await (
        await apps[n].firstWindow()
      ).evaluate(() => localStorage.getItem("operator")),
    ).toBe(["salao", "cozinha", "caixa"][n]);
  for (const role of ["salao", "cozinha", "caixa"]) {
    const directory = join(base, "profiles", role);
    await mkdir(directory, { recursive: true });
    await openDesktop({
      binary,
      args: [entry, "--fecho-training-stop"],
      cwd: resolve("."),
      stateDirectory: directory,
      env: envFor(role),
    });
  }
  for (const process of processes)
    await expect.poll(() => process.exitCode).not.toBeNull();
  // Stopping a role that is already closed acknowledges without opening a window.
  await openDesktop({
    binary,
    args: [entry, "--fecho-training-stop"],
    cwd: resolve("."),
    stateDirectory: join(base, "profiles", "salao"),
    env: envFor("salao"),
  });
  identity = "f".repeat(32);
  await expect(
    openDesktop({
      binary,
      args: [entry],
      cwd: resolve("."),
      stateDirectory: join(base, "profiles", "salao"),
      env: envFor("salao"),
    }),
  ).rejects.toThrow(/treinamento/);
  await writeFile(
    join(output, "training-electron-result.json"),
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        threeIndependentProfiles: true,
        isolatedStorage: true,
        permanentTitles: true,
        gracefulStop: true,
        alreadyStoppedAcknowledges: true,
        wrongIdentityRefused: true,
      },
      null,
      2,
    ),
  );
  console.log(
    "Training Electron: three isolated sessions, titles, identity and graceful stop passed.",
  );
} finally {
  for (const app of apps) await app.close().catch(() => {});
  await new Promise<void>((done) => server.close(() => done()));
}
