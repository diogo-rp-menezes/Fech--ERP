import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import forge from "node-forge";
import { ensure } from "../../shared/domain.js";

export type NfceSecrets = {
  pfxPath: string;
  pfxPassword: string;
  cscId: string;
  cscToken: string;
};

export type LoadedCertificateA1 = {
  privateKeyPem: string;
  certificatePem: string;
  certificateBase64: string;
  subject: string;
  cnpj: string | null;
  serialNumber: string;
  notBefore: Date;
  notAfter: Date;
};

function resolveLocalRoot(): string {
  const candidates = [
    fileURLToPath(new URL("../../.local/", import.meta.url)),
    fileURLToPath(new URL("../../../.local/", import.meta.url)),
    resolve(process.cwd(), ".local"),
  ];
  return (
    candidates.find((dir) => existsSync(resolve(dir, "nfce-secrets.json"))) ??
    candidates[0]
  );
}

export async function loadNfceSecrets(): Promise<NfceSecrets> {
  const envPath = process.env.FECHO_NFCE_PFX_PATH;
  const envPass = process.env.FECHO_NFCE_PFX_PASSWORD;
  const envCscId = process.env.FECHO_NFCE_CSC_ID;
  const envCscToken = process.env.FECHO_NFCE_CSC_TOKEN;
  if (envPath && envPass && envCscId && envCscToken) {
    return {
      pfxPath: envPath,
      pfxPassword: envPass,
      cscId: envCscId,
      cscToken: envCscToken,
    };
  }
  const localRoot = resolveLocalRoot();
  const secretsPath = resolve(localRoot, "nfce-secrets.json");
  ensure(
    existsSync(secretsPath),
    "Credenciais NFC-e não encontradas (.local/nfce-secrets.json ou variáveis FECHO_NFCE_*).",
  );
  const raw = await readFile(secretsPath, "utf8");
  const parsed = JSON.parse(raw) as NfceSecrets;
  ensure(
    parsed.pfxPath && parsed.pfxPassword && parsed.cscId && parsed.cscToken,
    "Configuração local de credenciais NFC-e incompleta.",
  );
  return {
    ...parsed,
    pfxPath: resolve(localRoot, parsed.pfxPath),
  };
}

export function loadCertificateA1(
  pfxBytes: Buffer,
  password: string,
  now = new Date(),
): LoadedCertificateA1 {
  const der = forge.util.createBuffer(pfxBytes.toString("binary"));
  const asn1 = forge.asn1.fromDer(der);
  const p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, password);

  const keyBags =
    p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[
      forge.pki.oids.pkcs8ShroudedKeyBag
    ] ?? [];
  const plainKeyBags =
    p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ??
    [];
  const key = keyBags[0]?.key ?? plainKeyBags[0]?.key;
  ensure(key, "Certificado A1 sem chave privada.");

  const certBags =
    p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ??
    [];
  const cert = certBags[0]?.cert;
  ensure(cert, "Certificado X.509 não encontrado no arquivo PFX.");

  const notBefore = cert.validity.notBefore;
  const notAfter = cert.validity.notAfter;
  ensure(
    now >= notBefore && now <= notAfter,
    `Certificado A1 fora da vigência (${notBefore.toISOString()} até ${notAfter.toISOString()}).`,
  );

  const privateKeyPem = forge.pki.privateKeyToPem(key);
  const certificatePem = forge.pki.certificateToPem(cert);
  const certificateBase64 = certificatePem
    .replace(/-----BEGIN CERTIFICATE-----/g, "")
    .replace(/-----END CERTIFICATE-----/g, "")
    .replace(/\s+/g, "");

  const cn =
    cert.subject.attributes.find((a) => a.shortName === "CN")?.value ?? "";
  const subject = cert.subject.attributes
    .map((a) => `${a.shortName ?? a.name}=${String(a.value)}`)
    .join(", ");
  const cnpjMatch = String(cn).match(/:([0-9A-Z]{14})$/);

  return {
    privateKeyPem,
    certificatePem,
    certificateBase64,
    subject,
    cnpj: cnpjMatch ? cnpjMatch[1] : null,
    serialNumber: cert.serialNumber.toUpperCase(),
    notBefore,
    notAfter,
  };
}
