import { useEffect, useState } from "react";
import { api } from "./api.js";
import { field, type FormHandler } from "./components.js";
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
  cert_valid_until: string | null;
};

export function NfceIssuerForm({
  locked,
  form,
}: {
  locked: boolean;
  form: FormHandler;
}) {
  const [config, setConfig] = useState<IssuerConfig | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api<{ config: IssuerConfig | null }>("fiscal/issuer")
      .then((res) => {
        if (active) {
          setConfig(res.config);
          setLoaded(true);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message);
          setLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (!loaded) return <p className="muted">Carregando dados do emitente…</p>;

  return (
    <WorkspaceForm
      onSubmit={form(async (d) => {
        setError("");
        setSaved(false);
        const res = await api<IssuerConfig>("fiscal/issuer", {
          legalName: String(d.get("legalName")),
          tradeName: String(d.get("tradeName")),
          ie: String(d.get("ie")).replace(/\D/g, ""),
          crt: Number(d.get("crt")),
          street: String(d.get("street")),
          streetNumber: String(d.get("streetNumber")),
          neighborhood: String(d.get("neighborhood")),
          cityCode: String(d.get("cityCode")).replace(/\D/g, ""),
          cityName: String(d.get("cityName")),
          cep: String(d.get("cep")).replace(/\D/g, ""),
          environment: String(d.get("environment")) as
            | "homologacao"
            | "producao",
          series: Number(d.get("series")),
          nextNumber: Number(d.get("nextNumber")),
        });
        setConfig(res);
        setSaved(true);
      })}
    >
      {error && <p role="alert">{error}</p>}
      {saved && (
        <p role="status" className="ok">
          Emitente NFC-e DF salvo e certificado A1 validado.
        </p>
      )}
      {config?.cert_subject && (
        <p className="muted">
          Certificado A1: {config.cert_subject} · Validade até{" "}
          {config.cert_valid_until
            ? new Date(config.cert_valid_until).toLocaleDateString("pt-BR")
            : "—"}
        </p>
      )}
      {field("Razão social", "legalName", "text", config?.legal_name ?? "")}
      {field("Nome fantasia", "tradeName", "text", config?.trade_name ?? "")}
      <div className="row">
        {field("CF/DF (Inscrição Estadual)", "ie", "text", config?.ie ?? "")}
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
      <div className="row">
        {field("Logradouro", "street", "text", config?.street ?? "")}
        {field("Número / Loja", "streetNumber", "text", config?.street_number ?? "S/N")}
      </div>
      <div className="row">
        {field("Bairro", "neighborhood", "text", config?.neighborhood ?? "")}
        {field("CEP (8 dígitos)", "cep", "text", config?.cep ?? "")}
      </div>
      <div className="row">
        {field("Código IBGE DF", "cityCode", "text", config?.city_code ?? "5300108")}
        {field("Município", "cityName", "text", config?.city_name ?? "BRASILIA")}
      </div>
      <div className="row">
        <label>
          Ambiente SVRS-DF
          <select
            name="environment"
            defaultValue={config?.environment ?? "homologacao"}
          >
            <option value="homologacao">Homologação (testes)</option>
            <option value="producao">Produção</option>
          </select>
        </label>
        {field("Série", "series", "number", String(config?.series ?? 1))}
        {field("Próximo nº", "nextNumber", "number", String(config?.next_number ?? 1))}
      </div>
      <button disabled={locked}>Salvar emitente NFC-e</button>
    </WorkspaceForm>
  );
}
