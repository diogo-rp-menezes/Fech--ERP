import test from "node:test";
import assert from "node:assert/strict";
import { openSync, readSync, closeSync, statSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const installerRoot = resolve(__dirname, "..");
const setupExe = join(installerRoot, "out", "FechoERP-Setup.exe");
const stagedNode = join(installerRoot, "staging", "runtime", "node.exe");
const stagedServer = join(installerRoot, "staging", "server");
const certGenScript = join(installerRoot, "staging", "tools", "cert-gen.mjs");

test("FechoERP-Setup.exe possui cabeçalho PE e trailer SFX válidos", () => {
  assert.ok(existsSync(setupExe), "FechoERP-Setup.exe deve existir em installer/out/");
  const st = statSync(setupExe);
  assert.ok(st.size > 50 * 1024 * 1024, "Executável único deve conter o payload completo");

  const fd = openSync(setupExe, "r");
  try {
    const mz = Buffer.alloc(2);
    readSync(fd, mz, 0, 2, 0);
    assert.equal(mz.toString("ascii"), "MZ", "Deve começar com assinatura PE 'MZ'");

    const footer = Buffer.alloc(32);
    readSync(fd, footer, 0, 32, st.size - 32);
    assert.equal(footer.toString("ascii", 0, 16), "FECHO_SFX_V1____", "Magic SFX deve conferir");

    const offset = Number(footer.readBigInt64LE(16));
    const length = Number(footer.readBigInt64LE(24));
    assert.equal(offset + length + 32, st.size, "offset + length + 32 deve ser igual ao tamanho do .exe");

    const zipSig = Buffer.alloc(4);
    readSync(fd, zipSig, 0, 4, offset);
    assert.equal(zipSig.toString("hex"), "504b0304", "Payload no offset deve iniciar com assinatura ZIP PK\\x03\\x04");
  } finally {
    closeSync(fd);
  }
});

test("Payload ZIP embutido contém servidor, serviço, utilitários, runtime, desinstalador e cliente", () => {
  const pyCheck = [
    "import struct, sys, zipfile, io",
    "path = sys.argv[1]",
    "with open(path, 'rb') as f:",
    "    f.seek(-32, 2)",
    "    magic, offset, length = struct.unpack('<16sqq', f.read(32))",
    "    assert magic == b'FECHO_SFX_V1____'",
    "    f.seek(offset)",
    "    # Wrap file slice",
    "    class SliceIO(io.RawIOBase):",
    "        def __init__(self, fp, off, ln): self.fp, self.off, self.ln, self.pos = fp, off, ln, 0",
    "        def readable(self): return True",
    "        def seekable(self): return True",
    "        def seek(self, p, w=0):",
    "            if w == 0: self.pos = p",
    "            elif w == 1: self.pos += p",
    "            else: self.pos = self.ln + p",
    "            return self.pos",
    "        def tell(self): return self.pos",
    "        def readinto(self, b):",
    "            rem = self.ln - self.pos",
    "            if rem <= 0: return 0",
    "            self.fp.seek(self.off + self.pos)",
    "            data = self.fp.read(min(len(b), rem))",
    "            b[:len(data)] = data",
    "            self.pos += len(data)",
    "            return len(data)",
    "    with zipfile.ZipFile(io.BufferedReader(SliceIO(f, offset, length)), 'r') as zf:",
    "        names = set(zf.namelist())",
    "        required = [",
    "            'runtime/node.exe',",
    "            'server/build/server/main.js',",
    "            'server/build/scripts/admin.js',",
    "            'service/FechoServerService.exe',",
    "            'tools/cert-gen.mjs',",
    "            'tools/pg-setup.mjs',",
    "            'uninstaller/FechoERP-Uninstall.exe',",
    "            'client/Fecho ERP.exe',",
    "        ]",
    "        missing = [r for r in required if r not in names]",
    "        assert not missing, f'Arquivos ausentes no payload: {missing}'",
    "        print(f'OK: {len(names)} arquivos verificados no payload ZIP embutido.')",
  ].join("\n");

  const out = execFileSync("python", ["-c", pyCheck, setupExe], { encoding: "utf8" });
  assert.match(out, /OK: \d+ arquivos verificados/);
});

test("cert-gen.mjs gera CA + certificado TLS e valida com sucesso usando Node embutido", () => {
  const tempTls = mkdtempSync(join(tmpdir(), "fecho-cert-test-"));
  try {
    const genOut = execFileSync(
      stagedNode,
      [certGenScript, "--out-dir", tempTls, "--host", "fecho-loja.local", "--extra-ips", "192.168.1.50"],
      { cwd: stagedServer, encoding: "utf8" },
    );
    const parsed = JSON.parse(genOut);
    assert.equal(parsed.ok, true);
    assert.ok(existsSync(parsed.caCerPath), "fecho-ca.cer deve ser criado");
    assert.ok(existsSync(parsed.certPath), "server.pem deve ser criado");
    assert.ok(existsSync(parsed.keyPath), "server.key deve ser criado");
    assert.ok(parsed.dnsNames.includes("fecho-loja.local"));
    assert.ok(parsed.ips.includes("192.168.1.50"));

    const valOut = execFileSync(
      stagedNode,
      [certGenScript, "--validate", "--cert", parsed.certPath, "--key", parsed.keyPath],
      { cwd: stagedServer, encoding: "utf8" },
    );
    const valParsed = JSON.parse(valOut);
    assert.equal(valParsed.ok, true);
  } finally {
    rmSync(tempTls, { recursive: true, force: true });
  }
});

test("pg-setup.mjs carrega driver pg sem erro usando Node embutido", () => {
  const pgSetupScript = join(installerRoot, "staging", "tools", "pg-setup.mjs");
  let stderr = "";
  try {
    execFileSync(
      stagedNode,
      [pgSetupScript, "--action", "test", "--host", "127.0.0.1", "--port", "1"],
      { cwd: stagedServer, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
  } catch (err) {
    stderr = String(err.stderr || err.message);
  }
  assert.doesNotMatch(stderr, /ERR_MODULE_NOT_FOUND|Cannot find module/);
});
