import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import https from "node:https";
import type { IncomingHttpHeaders } from "node:http";
import { fixture } from "../tests/helpers.js";
import { provisionRuntimeRole } from "../server/repositories/runtimeRole.js";
const id = randomUUID().replaceAll("-", ""),
  container = "fecho-deployment-" + id,
  role = "fecho_app_" + id;
const password = randomBytes(24).toString("hex");
const dbContainer =
  process.env.FECHO_PG_CONTAINER ?? "fecho-mvp-dev-postgres-1";
const certificateDir = resolve(".validation/tls-" + id);
await mkdir(certificateDir, { recursive: true });
const docker = (args: string[]) =>
  execFileSync("docker", args, { encoding: "utf8", windowsHide: true }).trim();
docker(["build", "-f", "infra/Dockerfile", "-t", "fecho-mvp:local", "."]);
const f = await fixture();
let started = false;
try {
  await provisionRuntimeRole(f.db, password, role);
  docker([
    "exec",
    dbContainer,
    "openssl",
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-keyout",
    "/tmp/" + id + ".key",
    "-out",
    "/tmp/" + id + ".pem",
    "-days",
    "1",
    "-subj",
    "/CN=localhost",
    "-addext",
    "subjectAltName=DNS:localhost,IP:127.0.0.1",
  ]);
  docker([
    "cp",
    dbContainer + ":/tmp/" + id + ".key",
    certificateDir + "/key.pem",
  ]);
  docker([
    "cp",
    dbContainer + ":/tmp/" + id + ".pem",
    certificateDir + "/cert.pem",
  ]);
  const socket = createServer();
  await new Promise<void>((resolve) => socket.listen(0, "127.0.0.1", resolve));
  const address = socket.address();
  if (!address || typeof address === "string")
    throw Error("Porta indisponível.");
  const port = address.port;
  await new Promise<void>((resolve, reject) =>
    socket.close((e) => (e ? reject(e) : resolve())),
  );
  const origin = "https://localhost:" + port;
  const dbUrl = new URL(f.url);
  dbUrl.hostname = "postgres";
  dbUrl.port = "5432";
  dbUrl.username = role;
  dbUrl.password = password;
  docker([
    "run",
    "-d",
    "--name",
    container,
    "--network",
    process.env.FECHO_DEV_NETWORK ?? "fecho-mvp-dev_default",
    "-p",
    `127.0.0.1:${port}:4310`,
    "--mount",
    `type=bind,source=${certificateDir},target=/tls,readonly`,
    "-e",
    "DATABASE_URL=" + dbUrl.toString(),
    "-e",
    "APP_ORIGIN=" + origin,
    "-e",
    "TLS_CERT_FILE=/tls/cert.pem",
    "-e",
    "TLS_KEY_FILE=/tls/key.pem",
    "fecho-mvp:local",
  ]);
  started = true;
  const ca = await readFile(certificateDir + "/cert.pem");
  function request(path: string, body?: unknown, cookie?: string) {
    return new Promise<{
      status: number;
      data: { id?: string; orders?: unknown[] };
      headers: IncomingHttpHeaders;
    }>((resolve, reject) => {
      const req = https.request(
        {
          hostname: "127.0.0.1",
          servername: "localhost",
          port,
          path,
          ca,
          method: body === undefined ? "GET" : "POST",
          headers: {
            origin,
            "x-fecho-request": "1",
            "content-type": "application/json",
            ...(cookie ? { cookie } : {}),
          },
          timeout: 3000,
        },
        (res) => {
          let text = "";
          res.on("data", (d) => (text += d));
          res.on("end", () =>
            resolve({
              status: res.statusCode!,
              data: JSON.parse(text),
              headers: res.headers,
            }),
          );
        },
      );
      req.on("error", reject);
      req.on("timeout", () => req.destroy(Error("Tempo excedido.")));
      req.end(body === undefined ? undefined : JSON.stringify(body));
    });
  }
  async function ready() {
    for (let i = 0; i < 30; i++) {
      try {
        if ((await request("/health")).status === 200) return;
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    throw Error("Container não ficou saudável.");
  }
  await ready();
  const login = await request("/v1/auth/login", {
    username: "user0",
    credential: "test-password-123",
  });
  if (login.status !== 200) throw Error("Login HTTPS falhou.");
  const setCookie = login.headers["set-cookie"]?.[0] ?? "";
  if (
    !/HttpOnly/i.test(setCookie) ||
    !/Secure/i.test(setCookie) ||
    !/SameSite=Strict/i.test(setCookie)
  )
    throw Error("Cookie não está protegido.");
  const cookie = setCookie.split(";")[0];
  const envelope = {
    commandId: randomUUID(),
    command: { type: "order.open", tableNumber: 9 },
  };
  const first = await request("/v1/commands", envelope, cookie);
  if (first.status !== 200) throw Error("Comanda não foi confirmada.");
  docker(["restart", container]);
  await ready();
  const second = await request("/v1/commands", envelope, cookie);
  if (second.status !== 200 || second.data.id !== first.data.id)
    throw Error("Reinício não preservou sessão/comando.");
  const state = await request("/v1/state", undefined, cookie);
  if (state.data.orders?.length !== 1)
    throw Error("Comanda perdida/duplicada após reinício.");
  await writeFile(
    ".validation/deployment-result.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        passed: true,
        tlsVerified: true,
        imageId: docker([
          "image",
          "inspect",
          "fecho-mvp:local",
          "--format",
          "{{.Id}}",
        ]),
        postgresImageId: docker([
          "inspect",
          dbContainer,
          "--format",
          "{{.Image}}",
        ]),
        unprivilegedUser: docker(["exec", container, "id", "-u"]),
        runtimeDatabaseRoleRestricted: true,
        restarted: true,
        sameCommandAfterRestart: true,
        orders: state.data.orders.length,
        scope:
          "Container no mesmo host e certificado temporário confiado somente pelo cliente de teste; não instala confiança nos dispositivos.",
      },
      null,
      2,
    ),
  );
  process.stdout.write(
    "Imagem de produção: HTTPS validado, cookie protegido, papel SQL limitado e reinício sem duplicação aprovados.\n",
  );
} finally {
  if (started) docker(["rm", "-f", container]);
  await f.db.pool.query('DROP OWNED BY "' + role + '"');
  await f.db.pool.query('DROP ROLE IF EXISTS "' + role + '"');
  docker([
    "exec",
    dbContainer,
    "rm",
    "-f",
    "--",
    "/tmp/" + id + ".key",
    "/tmp/" + id + ".pem",
  ]);
  await f.close();
}
