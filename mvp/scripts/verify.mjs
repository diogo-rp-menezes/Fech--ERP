import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
const runner = process.env.npm_execpath;
if (!runner) throw Error("Execute por pnpm verify:local.");
const checks = [
  "build",
  "test",
  "test:browser",
  "test:feedback",
  "test:customers-ui",
  "test:desktop-ui",
  "test:order-entry",
  "test:kds-keyboard",
  "test:order-search",
  "test:order-guest",
  "test:financial",
  "test:financial-ui",
  "test:fiscal-ui",
  "test:fiscal-operation-ui",
  "test:training-browser",
  "test:inventory-ui",
];
if (!process.argv.includes("--ci")) checks.push("test:recovery");
if (process.argv.includes("--with-pitr")) checks.push("test:pitr");
await mkdir(".validation", { recursive: true });
const results = [];
async function recordResults() {
  await writeFile(
    ".validation/check-results.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed:
          results.length === checks.length &&
          results.every((r) => r.status === 0),
        planned: checks,
        results,
      },
      null,
      2,
    ),
  );
}
await recordResults();
for (const check of checks) {
  const started = Date.now();
  const isJS = /\.[cm]?js$/.test(runner);
  const args = isJS ? [runner, "run", check] : ["run", check];
  let log = "";
  const status = await new Promise((resolve, reject) => {
    const child = spawn(isJS ? process.execPath : runner, args, {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.on("error", reject);
    child.stdout.on("data", (data) => {
      log += data;
      process.stdout.write(data);
    });
    child.stderr.on("data", (data) => {
      log += data;
      process.stderr.write(data);
    });
    child.on("exit", (code) => resolve(code));
  });
  await writeFile(".validation/" + check.replaceAll(":", "-") + ".log", log);
  results.push({ check, status, elapsedMs: Date.now() - started });
  await recordResults();
  if (status !== 0) process.exit(1);
}
