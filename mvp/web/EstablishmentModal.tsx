import { useEffect, useState, type FormEvent } from "react";
import type { State } from "../shared/views.js";
import { api } from "./api.js";
import { field, type FormHandler, type Submit } from "./components.js";
import { WorkspaceForm } from "./Workspace.js";

type IssuerConfig = {
  legal_name: string;
  trade_name: string;
  ie: string;
  crt: number;
  street: string;
  street_number: string;
  neighborhood: string;
  city_code: string;
  city_name: string;
  cep: string;
  environment: "homologacao" | "producao";
  series: number;
  next_number: number;
  cert_subject: string | null;
  cert_serial: string | null;
  cert_valid_until: string | null;
};

type CredentialsStatus = {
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

type IssuerPayload = {
  site: { name: string; issuer_cnpj: string | null };
  config: IssuerConfig | null;
  credentials?: CredentialsStatus;
  health?: {
    configured: boolean;
    environment: string | null;
    pendingContingencyCount: number;
    certValidUntil: string | null;
    certDaysRemaining: number | null;
  };
};

type TabKey = "general" | "credentials" | "sefaz";

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function EstablishmentModal({
  site,
  locked,
  canEditFiscal,
  submit,
  form,
}: {
  site: State["site"];
  locked: boolean;
  canEditFiscal: boolean;
  submit: Submit;
  form: FormHandler;
}) {
  const [tab, setTab] = useState<TabKey>("general");
  const [data, setData] = useState<IssuerPayload | null>(null);
  const [loaded, setLoaded] = useState(!canEditFiscal);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // Credentials tab local form state
  const [pfxFile, setPfxFile] = useState<File | null>(null);
  const [pfxPassword, setPfxPassword] = useState("");
  const [cscId, setCscId] = useState("");
  const [cscToken, setCscToken] = useState("");
  const [showSecrets, setShowSecrets] = useState(false);

  async function loadIssuer() {
    if (!canEditFiscal) return;
    try {
      const res = await api<IssuerPayload>("fiscal/issuer");
      setData(res);
      if (res.credentials?.cscId) setCscId(res.credentials.cscId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Falha ao carregar dados do estabelecimento.",
      );
    } finally {
      setLoaded(true);
    }
  }

  useEffect(() => {
    void loadIssuer();
  }, [canEditFiscal]);

  const config = data?.config ?? null;
  const creds = data?.credentials ?? null;
  const health = data?.health ?? null;

  async function saveCredentials(e: FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    setBusy(true);
    try {
      const payload: Record<string, string> = {};
      if (pfxFile) {
        if (pfxFile.size > 1_000_000) {
          throw Error("O arquivo .pfx deve ter no máximo 1 MB.");
        }
        payload.pfxBase64 = bufferToBase64(await pfxFile.arrayBuffer());
      }
      if (pfxPassword.trim()) payload.pfxPassword = pfxPassword.trim();
      if (cscId.trim()) payload.cscId = cscId.trim().replace(/\D/g, "");
      if (cscToken.trim()) payload.cscToken = cscToken.trim();

      if (!Object.keys(payload).length) {
        throw Error(
          "Envie um certificado A1 (.pfx), senha ou dados do CSC para salvar.",
        );
      }

      const updated = await api<IssuerPayload>(
        "fiscal/issuer/credentials",
        payload,
      );
      setData(updated);
      setPfxFile(null);
      setPfxPassword("");
      setCscToken("");
      if (updated.credentials?.cscId) setCscId(updated.credentials.cscId);
      setStatusMsg(
        "Credenciais validadas e salvas no cofre local da loja com sucesso.",
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o certificado A1 e o CSC.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function flushContingency() {
    setErrorMsg("");
    setStatusMsg("");
    setBusy(true);
    try {
      const res = await api<{
        processed: number;
        authorized: number;
        remaining: number;
      }>("fiscal/nfce/flush-contingency", {});
      setStatusMsg(
        `Retransmissão concluída: ${res.authorized} autorizada(s), ${res.remaining} pendente(s).`,
      );
      await loadIssuer();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Falha ao retransmitir contingências.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) {
    return <p className="muted">Carregando dados do estabelecimento…</p>;
  }

  const readiness = [
    {
      label: "CNPJ da loja",
      ok: Boolean(site.issuer_cnpj),
      detail: site.issuer_cnpj || "Não informado",
    },
    {
      label: "Dados fiscais e endereço",
      ok: Boolean(config),
      detail: config ? `IE ${config.ie} · CRT ${config.crt}` : "Pendente",
    },
    {
      label: "Certificado digital A1",
      ok: Boolean(creds?.hasCertificate && !creds.error && creds.certValidUntil),
      detail: creds?.certValidUntil
        ? `Válido até ${new Date(creds.certValidUntil).toLocaleDateString("pt-BR")}`
        : creds?.error || "Não configurado",
    },
    {
      label: "Código CSC",
      ok: Boolean(creds?.hasCscToken && creds?.cscId),
      detail:
        creds?.hasCscToken && creds?.cscId
          ? `ID ${creds.cscId} · Token salvo`
          : "Pendente",
    },
  ];

  return (
    <div className="establishment-modal">
      {canEditFiscal && (
        <div
          className="modal-tabs"
          role="tablist"
          aria-label="Seções do estabelecimento"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "general"}
            className={tab === "general" ? "" : "secondary"}
            onClick={() => {
              setTab("general");
              setErrorMsg("");
              setStatusMsg("");
            }}
          >
            Dados gerais
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "credentials"}
            className={tab === "credentials" ? "" : "secondary"}
            onClick={() => {
              setTab("credentials");
              setErrorMsg("");
              setStatusMsg("");
            }}
          >
            Certificado A1 &amp; CSC
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "sefaz"}
            className={tab === "sefaz" ? "" : "secondary"}
            onClick={() => {
              setTab("sefaz");
              setErrorMsg("");
              setStatusMsg("");
            }}
          >
            Emissão NFC-e
          </button>
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="error">
          {errorMsg}
        </p>
      )}
      {statusMsg && (
        <p role="status" className="success">
          {statusMsg}
        </p>
      )}

      {tab === "general" && (
        <WorkspaceForm
          onSubmit={form(async (d) => {
            setErrorMsg("");
            setStatusMsg("");
            const name = String(d.get("name") ?? "").trim();
            const cnpj = String(d.get("cnpj") ?? "")
              .toUpperCase()
              .replace(/[.\/\s-]/g, "");
            const ok = await submit({
              type: "site.configure",
              name,
              issuerCnpj: cnpj,
            });
            if (!ok) return;

            if (canEditFiscal) {
              const legalName = String(d.get("legalName") ?? "").trim();
              const ie = String(d.get("ie") ?? "").replace(/\D/g, "");
              if (legalName && ie) {
                const updated = await api<IssuerConfig>("fiscal/issuer", {
                  legalName,
                  tradeName: String(d.get("tradeName") ?? name).trim() || name,
                  ie,
                  crt: Number(d.get("crt") ?? config?.crt ?? 3),
                  street: String(d.get("street") ?? "").trim(),
                  streetNumber:
                    String(d.get("streetNumber") ?? "S/N").trim() || "S/N",
                  neighborhood: String(d.get("neighborhood") ?? "").trim(),
                  cityCode: String(d.get("cityCode") ?? "5300108").replace(
                    /\D/g,
                    "",
                  ),
                  cityName:
                    String(d.get("cityName") ?? "BRASILIA").trim() ||
                    "BRASILIA",
                  cep: String(d.get("cep") ?? "").replace(/\D/g, ""),
                  environment: config?.environment ?? "homologacao",
                  series: config?.series ?? 1,
                  nextNumber: config?.next_number ?? 1,
                });
                setData((prev) =>
                  prev
                    ? { ...prev, config: updated }
                    : { site: { name, issuer_cnpj: cnpj }, config: updated },
                );
              }
            }
            setStatusMsg("Dados gerais do estabelecimento salvos.");
          })}
        >
          <p className="est-section-title">Identificação e dados fiscais</p>
          <div className="est-grid est-grid-wide-narrow">
            {field("Nome da loja", "name", "text", site.name)}
            {field(
              "CNPJ do estabelecimento",
              "cnpj",
              "text",
              site.issuer_cnpj ?? "",
            )}
          </div>
          {canEditFiscal && (
            <>
              <div className="est-grid est-grid-1">
                {field(
                  "Razão social",
                  "legalName",
                  "text",
                  config?.legal_name ?? "",
                  false,
                )}
              </div>
              <div className="est-grid est-grid-1">
                {field(
                  "Nome fantasia",
                  "tradeName",
                  "text",
                  config?.trade_name ?? site.name,
                  false,
                )}
              </div>
              <div className="est-grid est-grid-2">
                {field(
                  "CF/DF (Inscrição Estadual)",
                  "ie",
                  "text",
                  config?.ie ?? "",
                  false,
                )}
                <label>
                  Regime tributário (CRT)
                  <select name="crt" defaultValue={String(config?.crt ?? 3)}>
                    <option value="1">1 · Simples Nacional</option>
                    <option value="2">2 · Simples Nacional (excesso)</option>
                    <option value="3">3 · Regime Normal</option>
                    <option value="4">4 · MEI</option>
                  </select>
                </label>
              </div>
              <p className="est-section-title">Endereço do estabelecimento</p>
              <div className="est-grid est-grid-street">
                {field(
                  "Logradouro",
                  "street",
                  "text",
                  config?.street ?? "",
                  false,
                )}
                {field(
                  "Número / Loja",
                  "streetNumber",
                  "text",
                  config?.street_number ?? "S/N",
                  false,
                )}
              </div>
              <div className="est-grid est-grid-wide-narrow">
                {field(
                  "Bairro",
                  "neighborhood",
                  "text",
                  config?.neighborhood ?? "",
                  false,
                )}
                {field(
                  "CEP (8 dígitos)",
                  "cep",
                  "text",
                  config?.cep ?? "",
                  false,
                )}
              </div>
              <div className="est-grid est-grid-wide-narrow">
                {field(
                  "Município",
                  "cityName",
                  "text",
                  config?.city_name ?? "BRASILIA",
                  false,
                )}
                {field(
                  "Código IBGE DF",
                  "cityCode",
                  "text",
                  config?.city_code ?? "5300108",
                  false,
                )}
              </div>
            </>
          )}
          <button disabled={locked || busy}>Salvar dados gerais</button>
        </WorkspaceForm>
      )}

      {tab === "credentials" && canEditFiscal && (
        <div className="stack">
          <div className="est-status-card">
            <div className="est-status-row">
              <strong>Certificado Digital A1 (.pfx)</strong>
              <span
                className={
                  creds?.certValidUntil && !creds.error
                    ? "nfce-badge-ok"
                    : "stock-warn-badge"
                }
              >
                {creds?.certValidUntil && !creds.error
                  ? `Válido · ${creds.certDaysRemaining ?? 0} dia(s) restante(s)`
                  : "Pendente ou inválido"}
              </span>
            </div>
            {creds?.certSubject ? (
              <p className="muted">
                {creds.certSubject}
                {creds.certSerial ? ` · Série ${creds.certSerial}` : ""}
                {creds.certValidUntil
                  ? ` · Vence em ${new Date(creds.certValidUntil).toLocaleDateString("pt-BR")}`
                  : ""}
              </p>
            ) : (
              <p className="muted">
                {creds?.error ||
                  "Envie o arquivo .pfx e a senha do certificado A1 da loja."}
              </p>
            )}
            <div className="est-status-row">
              <strong>CSC (Código de Segurança do Contribuinte)</strong>
              <span
                className={
                  creds?.hasCscToken && creds.cscId
                    ? "nfce-badge-ok"
                    : "stock-warn-badge"
                }
              >
                {creds?.hasCscToken && creds.cscId
                  ? `ID ${creds.cscId} · Token salvo`
                  : "Não configurado"}
              </span>
            </div>
          </div>

          <form className="stack" onSubmit={(e) => void saveCredentials(e)}>
            <label>
              Arquivo do certificado A1 (.pfx ou .p12)
              <input
                type="file"
                accept=".pfx,.p12,application/x-pkcs12"
                onChange={(e) => setPfxFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <label>
              Senha do certificado A1
              <input
                type={showSecrets ? "text" : "password"}
                value={pfxPassword}
                onChange={(e) => setPfxPassword(e.target.value)}
                placeholder={
                  creds?.hasCertificate
                    ? "Deixe em branco para manter a senha atual"
                    : "Informe a senha do certificado .pfx"
                }
                autoComplete="new-password"
              />
            </label>
            <div className="est-grid est-grid-narrow-wide">
              <label>
                ID do CSC (6 dígitos)
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={cscId}
                  onChange={(e) => setCscId(e.target.value)}
                  placeholder="000001"
                />
              </label>
              <label>
                Código CSC (Token SEFAZ-DF)
                <input
                  type={showSecrets ? "text" : "password"}
                  value={cscToken}
                  onChange={(e) => setCscToken(e.target.value)}
                  placeholder={
                    creds?.hasCscToken
                      ? "Deixe em branco para manter o token salvo"
                      : "Ex.: C1245B9C-3B60-..."
                  }
                  autoComplete="off"
                />
              </label>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={showSecrets}
                onChange={(e) => setShowSecrets(e.target.checked)}
              />{" "}
              Mostrar senha e código CSC digitados
            </label>
            <p className="muted">
              O arquivo .pfx, a senha e o token CSC são armazenados somente no
              cofre local desta loja (fora de backups públicos e Git).
            </p>
            <button type="submit" disabled={locked || busy}>
              {busy ? "Validando…" : "Validar e salvar credenciais"}
            </button>
          </form>
        </div>
      )}

      {tab === "sefaz" && canEditFiscal && (
        <div className="stack">
          <div className="est-readiness-grid">
            {readiness.map((item) => (
              <div
                key={item.label}
                className={`est-readiness-item ${item.ok ? "est-ok" : "est-pending"}`}
              >
                <span>{item.label}</span>
                <strong>{item.detail}</strong>
              </div>
            ))}
          </div>

          {!config ? (
            <p className="notice">
              Preencha primeiro a aba <strong>Dados gerais</strong> (Razão
              social, CF/DF e endereço) para habilitar a configuração de
              ambiente e numeração NFC-e.
            </p>
          ) : (
            <WorkspaceForm
              onSubmit={form(async (d) => {
                setErrorMsg("");
                setStatusMsg("");
                const updated = await api<IssuerConfig>("fiscal/issuer", {
                  legalName: config.legal_name,
                  tradeName: config.trade_name,
                  ie: config.ie,
                  crt: config.crt,
                  street: config.street,
                  streetNumber: config.street_number,
                  neighborhood: config.neighborhood,
                  cityCode: config.city_code,
                  cityName: config.city_name,
                  cep: config.cep,
                  environment: String(d.get("environment")) as
                    | "homologacao"
                    | "producao",
                  series: Number(d.get("series")),
                  nextNumber: Number(d.get("nextNumber")),
                });
                setData((prev) =>
                  prev ? { ...prev, config: updated } : prev,
                );
                setStatusMsg("Parâmetros de emissão NFC-e atualizados.");
              })}
            >
              <div className="est-grid est-grid-sefaz">
                <label>
                  Ambiente SVRS-DF
                  <select
                    name="environment"
                    defaultValue={config.environment}
                  >
                    <option value="homologacao">Homologação (testes)</option>
                    <option value="producao">Produção</option>
                  </select>
                </label>
                {field("Série", "series", "number", String(config.series))}
                {field(
                  "Próximo nº",
                  "nextNumber",
                  "number",
                  String(config.next_number),
                )}
              </div>
              <p className="muted">
                Ao migrar para <strong>Produção</strong>, lembre-se de atualizar
                o <strong>Código CSC de Produção</strong> na aba{" "}
                <em>Certificado A1 &amp; CSC</em>.
              </p>
              <button disabled={locked || busy}>
                Salvar parâmetros de emissão
              </button>
            </WorkspaceForm>
          )}

          {health && health.pendingContingencyCount > 0 && (
            <div className="notice">
              <strong>
                {health.pendingContingencyCount} NFC-e(s) em contingência
                offline pendente(s) de transmissão.
              </strong>
              <button
                type="button"
                className="secondary small"
                disabled={locked || busy}
                onClick={() => void flushContingency()}
              >
                {busy ? "Retransmitindo…" : "Retransmitir contingências agora"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
