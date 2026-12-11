import { writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { X509Certificate } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const serverPkg = existsSync(join(process.cwd(), "package.json"))
  ? join(process.cwd(), "package.json")
  : resolve(__dirname, "..", "server", "package.json");
const requireFromServer = createRequire(serverPkg);
const forge = requireFromServer("node-forge");

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

function randomSerialHex() {
  const bytes = forge.random.getBytesSync(16);
  const first = bytes.charCodeAt(0) & 0x7f;
  return first.toString(16).padStart(2, "0") + forge.util.bytesToHex(bytes.slice(1));
}

function generateLocalCertificates(options) {
  const outDir = options["out-dir"];
  const host = (options.host || "localhost").trim();
  const extraHosts = (options["extra-hosts"] || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const extraIps = (options["extra-ips"] || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!outDir) {
    throw new Error("Informe --out-dir para gravar os certificados.");
  }

  mkdirSync(outDir, { recursive: true });

  const now = new Date();
  const caNotBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const caNotAfter = new Date(now.getTime() + 10 * 365 * 24 * 60 * 60 * 1000);

  // 1. Root CA
  const caKeys = forge.pki.rsa.generateKeyPair(2048);
  const caCert = forge.pki.createCertificate();
  caCert.publicKey = caKeys.publicKey;
  caCert.serialNumber = randomSerialHex();
  caCert.validity.notBefore = caNotBefore;
  caCert.validity.notAfter = caNotAfter;

  const caAttrs = [
    { name: "commonName", value: "Fecho ERP Local Root CA" },
    { name: "organizationName", value: "Fecho ERP" },
    { name: "countryName", value: "BR" },
  ];
  caCert.setSubject(caAttrs);
  caCert.setIssuer(caAttrs);
  caCert.setExtensions([
    { name: "basicConstraints", cA: true, critical: true },
    { name: "keyUsage", keyCertSign: true, cRLSign: true, digitalSignature: true, critical: true },
    { name: "subjectKeyIdentifier" },
  ]);
  caCert.sign(caKeys.privateKey, forge.md.sha256.create());

  // 2. Server Leaf Certificate
  const serverKeys = forge.pki.rsa.generateKeyPair(2048);
  const serverCert = forge.pki.createCertificate();
  serverCert.publicKey = serverKeys.publicKey;
  serverCert.serialNumber = randomSerialHex();
  serverCert.validity.notBefore = caNotBefore;
  serverCert.validity.notAfter = new Date(now.getTime() + 5 * 365 * 24 * 60 * 60 * 1000);

  const serverAttrs = [
    { name: "commonName", value: host },
    { name: "organizationName", value: "Fecho ERP Servidor Local" },
    { name: "countryName", value: "BR" },
  ];
  serverCert.setSubject(serverAttrs);
  serverCert.setIssuer(caCert.subject.attributes);

  const dnsSet = new Set(["localhost", ...extraHosts]);
  const ipSet = new Set(["127.0.0.1", ...extraIps]);

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    ipSet.add(host);
  } else if (host) {
    dnsSet.add(host);
  }

  const altNames = [
    ...Array.from(dnsSet).map((value) => ({ type: 2, value })),
    ...Array.from(ipSet).map((ip) => ({ type: 7, ip })),
  ];

  serverCert.setExtensions([
    { name: "basicConstraints", cA: false, critical: true },
    { name: "keyUsage", digitalSignature: true, keyEncipherment: true, critical: true },
    { name: "extKeyUsage", serverAuth: true },
    { name: "subjectAltName", altNames },
    { name: "subjectKeyIdentifier" },
    { name: "authorityKeyIdentifier", keyIdentifier: true, authorityCertIssuer: true, serialNumber: true },
  ]);
  serverCert.sign(caKeys.privateKey, forge.md.sha256.create());

  const caPem = forge.pki.certificateToPem(caCert);
  const caKeyPem = forge.pki.privateKeyToPem(caKeys.privateKey);
  const serverPem = forge.pki.certificateToPem(serverCert);
  const serverKeyPem = forge.pki.privateKeyToPem(serverKeys.privateKey);
  const caDer = forge.asn1.toDer(forge.pki.certificateToAsn1(caCert)).getBytes();

  const caCerPath = join(outDir, "fecho-ca.cer");
  const caPemPath = join(outDir, "fecho-ca.pem");
  const caKeyPath = join(outDir, "fecho-ca.key");
  const certPath = join(outDir, "server.pem");
  const keyPath = join(outDir, "server.key");

  writeFileSync(caCerPath, Buffer.from(caDer, "binary"));
  writeFileSync(caPemPath, caPem, "utf8");
  writeFileSync(caKeyPath, caKeyPem, "utf8");
  writeFileSync(certPath, serverPem + "\n" + caPem, "utf8");
  writeFileSync(keyPath, serverKeyPem, "utf8");

  process.stdout.write(
    JSON.stringify({
      ok: true,
      caCerPath,
      caPemPath,
      certPath,
      keyPath,
      dnsNames: Array.from(dnsSet),
      ips: Array.from(ipSet),
      validTo: serverCert.validity.notAfter.toISOString(),
    }) + "\n",
  );
}

function validateCustomCertificate(options) {
  const certPath = options.cert;
  const keyPath = options.key;
  if (!certPath || !keyPath) {
    throw new Error("Informe --cert e --key para validar o certificado.");
  }
  const certBuf = readFileSync(certPath);
  const keyBuf = readFileSync(keyPath, "utf8");
  const x509 = new X509Certificate(certBuf);
  if (Date.parse(x509.validTo) <= Date.now()) {
    throw new Error("O certificado informado está expirado (" + x509.validTo + ").");
  }
  if (!keyBuf.includes("PRIVATE KEY")) {
    throw new Error("O arquivo de chave não parece ser uma chave privada PEM válida.");
  }
  process.stdout.write(
    JSON.stringify({
      ok: true,
      subject: x509.subject,
      validTo: x509.validTo,
    }) + "\n",
  );
}

const args = parseArgs(process.argv.slice(2));
try {
  if (args.validate) {
    validateCustomCertificate(args);
  } else {
    generateLocalCertificates(args);
  }
} catch (error) {
  process.stderr.write((error instanceof Error ? error.message : String(error)) + "\n");
  process.exit(1);
}

