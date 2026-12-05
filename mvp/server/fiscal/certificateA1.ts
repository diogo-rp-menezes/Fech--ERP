import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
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

export type NfceCredentialsStatus = {
  hasCertificate: boolean;
  hasCscToken: boolean;
  cscId: string | null;
  certSubject: string | null;
  certCnpj: string | null;
  certSerial: string | null;
  certValidUntil: string | null;
  certDaysRemaining: number | null;
  error: string | null;
};

export async function getNfceCredentialsStatus(): Promise<NfceCredentialsStatus> {
  try {
    const secrets = await loadNfceSecrets();
    const pfxBytes = await readFile(secrets.pfxPath);
    const cert = loadCertificateA1(pfxBytes, secrets.pfxPassword);
    const days = Math.ceil(
      (cert.notAfter.getTime() - Date.now()) / (24 * 60 * 60 * 1000),
    );
    return {
      hasCertificate: true,
      hasCscToken: Boolean(secrets.cscToken),
      cscId: secrets.cscId,
      certSubject: cert.subject,
      certCnpj: cert.cnpj,
      certSerial: cert.serialNumber,
      certValidUntil: cert.notAfter.toISOString(),
      certDaysRemaining: days,
      error: null,
    };
  } catch (err) {
    const localRoot = resolveLocalRoot();
    const secretsPath = resolve(localRoot, "nfce-secrets.json");
    let partial: Partial<NfceSecrets> = {};
    if (existsSync(secretsPath)) {
      try {
        partial = JSON.parse(await readFile(secretsPath, "utf8")) as Partial<NfceSecrets>;
      } catch {
        // ignore invalid json
      }
    }
    return {
      hasCertificate: Boolean(
        partial.pfxPath && existsSync(resolve(localRoot, partial.pfxPath)),
      ),
      hasCscToken: Boolean(partial.cscToken),
      cscId: partial.cscId ?? null,
      certSubject: null,
      certCnpj: null,
      certSerial: null,
      certValidUntil: null,
      certDaysRemaining: null,
      error: err instanceof Error ? err.message : null,
    };
  }
}

export async function saveNfceCredentials(input: {
  pfxBase64?: string;
  pfxPassword?: string;
  cscId?: string;
  cscToken?: string;
  expectedCnpj?: string | null;
}): Promise<{ cert: LoadedCertificateA1 | null; cscId: string; hasCscToken: boolean }> {
  const localRoot = resolveLocalRoot();
  const certsDir = resolve(localRoot, "certs");
  const secretsPath = resolve(localRoot, "nfce-secrets.json");
  await mkdir(certsDir, { recursive: true });

  let existing: Partial<NfceSecrets> = {};
  if (existsSync(secretsPath)) {
    try {
      existing = JSON.parse(await readFile(secretsPath, "utf8")) as Partial<NfceSecrets>;
    } catch {
      existing = {};
    }
  }

  const nextPfxRelPath = "certs/emitente-a1.pfx";
  const nextPfxAbsPath = resolve(localRoot, nextPfxRelPath);
  const nextPassword = input.pfxPassword?.trim() || existing.pfxPassword || "";
  let cert: LoadedCertificateA1 | null = null;

  if (input.pfxBase64) {
    const pfxBytes = Buffer.from(input.pfxBase64, "base64");
    ensure(
      pfxBytes.length > 0 && pfxBytes.length <= 1_000_000,
      "Arquivo de certificado A1 (.pfx) inválido ou acima de 1 MB.",
    );
    ensure(nextPassword.length > 0, "Informe a senha do certificado A1.");
    try {
      cert = loadCertificateA1(pfxBytes, nextPassword);
    } catch (err) {
      ensure(
        false,
        `Não foi possível abrir o certificado A1: ${err instanceof Error ? err.message : "verifique o arquivo e a senha."}`,
      );
    }
    if (input.expectedCnpj && cert.cnpj && cert.cnpj !== input.expectedCnpj) {
      ensure(
        false,
        `CNPJ do certificado A1 (${cert.cnpj}) difere do CNPJ da loja (${input.expectedCnpj}).`,
      );
    }
    await writeFile(nextPfxAbsPath, pfxBytes);
  } else if (input.pfxPassword?.trim()) {
    const currentPath = existing.pfxPath
      ? resolve(localRoot, existing.pfxPath)
      : nextPfxAbsPath;
    ensure(
      existsSync(currentPath),
      "Envie o arquivo do certificado A1 (.pfx) antes de definir a senha.",
    );
    const pfxBytes = await readFile(currentPath);
    try {
      cert = loadCertificateA1(pfxBytes, nextPassword);
    } catch (err) {
      ensure(
        false,
        `Senha incorreta para o certificado A1 atual: ${err instanceof Error ? err.message : "verifique a senha."}`,
      );
    }
  } else if (existing.pfxPath && existing.pfxPassword) {
    const currentPath = resolve(localRoot, existing.pfxPath);
    if (existsSync(currentPath)) {
      try {
        cert = loadCertificateA1(await readFile(currentPath), existing.pfxPassword);
      } catch {
        cert = null;
      }
    }
  }

  const rawCscId = (input.cscId?.trim() || existing.cscId || "").replace(/\D/g, "");
  const nextCscId = rawCscId ? rawCscId.padStart(6, "0").slice(-6) : "";
  const nextCscToken = input.cscToken?.trim() || existing.cscToken || "";

  const nextSecrets: NfceSecrets = {
    pfxPath: existsSync(nextPfxAbsPath)
      ? nextPfxRelPath
      : (existing.pfxPath ?? nextPfxRelPath),
    pfxPassword: nextPassword,
    cscId: nextCscId,
    cscToken: nextCscToken,
  };
  await writeFile(secretsPath, JSON.stringify(nextSecrets, null, 2), "utf8");

  return {
    cert,
    cscId: nextCscId,
    hasCscToken: Boolean(nextCscToken),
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
