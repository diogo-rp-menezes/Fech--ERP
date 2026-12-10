import { useEffect, useState } from "react";
import type {
  FiscalProductData,
  FiscalProductSummary,
  FiscalProfile,
} from "../shared/fiscalCatalog.js";
import { api, formatDateBr } from "./api.js";
import { field, type Submit, type FormHandler } from "./components.js";
import { WorkspaceForm, TaskWindow, useWindowEditState } from "./Workspace.js";
import { LookupControl } from "./LookupModal.js";
import { NcmBrowser } from "./NcmBrowserModal.js";

export function FiscalProductForm({
  product,
  date,
  locked,
  form,
  submit,
}: {
  product: FiscalProductSummary;
  date: string;
  locked: boolean;
  form: FormHandler;
  submit: Submit;
}) {
  const current = product.latest?.data;
  const [base] = useState(product.latest?.revision ?? 0);
  const [expectedProduct] = useState({
    name: product.name,
    unit: product.unit,
    kind: product.kind,
  });
  const setEdited = useWindowEditState();
  const [cestStatus, setCestStatus] = useState(
    current?.cestStatus ?? "pending",
  );
  const [ncm, setNcm] = useState(current?.ncm ?? "");
  const [search, setSearch] = useState(product.name);
  const [ncmModalOpen, setNcmModalOpen] = useState(false);

  return (
    <WorkspaceForm
      onSubmit={form(async (data) => {
        const value = (name: string) =>
          String(data.get(name) ?? "").trim() || undefined;
        await submit({
          type: "fiscal.productDraft",
          productId: product.id,
          expectedRevision: base,
          expectedProduct,
          effectiveFrom: String(data.get("effectiveFrom")),
          data: {
            ncm: ncm.trim().replaceAll(".", "") || undefined,
            gtin: value("gtin"),
            cestStatus,
            cest: value("cest")?.replaceAll(".", ""),
            origin: value("origin") as FiscalProductData["origin"],
            taxUnit: value("taxUnit")?.toUpperCase(),
            taxFactor: value("taxFactor")?.replace(",", "."),
          },
        });
      })}
    >
      <p>
        <strong>
          {product.code} · {product.name}
        </strong>{" "}
        · Unidade comercial {product.unit}
      </p>
      <div className="row">
        <label>
          Buscar no Classif
          <input
            type="search"
            value={search}
            maxLength={100}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Código ou descrição"
          />
        </label>
        <button
          type="button"
          className="secondary"
          onClick={() => setNcmModalOpen(true)}
        >
          Consultar NCM
        </button>
      </div>
      {ncmModalOpen && (
        <TaskWindow
          open
          wide
          title="Consultar NCM no Classif"
          onClose={() => setNcmModalOpen(false)}
        >
          <NcmBrowser
            initialQuery={search}
            autoSearch={search.trim().length >= 2}
            onSelect={(code) => {
              setNcm(code);
              setNcmModalOpen(false);
              setEdited?.(true);
            }}
          />
        </TaskWindow>
      )}
      <div className="row">
        <label>
          NCM
          <LookupControl
            title="NCM no Classif"
            onOpen={() => setNcmModalOpen(true)}
          >
            <input
              inputMode="numeric"
              maxLength={10}
              value={ncm}
              onChange={(event) => setNcm(event.target.value)}
            />
          </LookupControl>
        </label>
        {field("GTIN comercial", "gtin", "text", current?.gtin, false)}
      </div>
      <div className="row">
        <label>
          Situação do CEST
          <select
            value={cestStatus}
            onChange={(event) =>
              setCestStatus(
                event.target.value as FiscalProductData["cestStatus"],
              )
            }
          >
            <option value="pending">A revisar</option>
            <option value="notApplicable">Não aplicável</option>
            <option value="informed">Informar código</option>
          </select>
        </label>
        {cestStatus === "informed" &&
          field("CEST", "cest", "text", current?.cest)}
        <label>
          Origem da mercadoria
          <select name="origin" defaultValue={current?.origin ?? ""}>
            <option value="">A revisar</option>
            <option value="0">0 · Nacional</option>
            <option value="1">1 · Estrangeira, importação direta</option>
            <option value="2">
              2 · Estrangeira, adquirida no mercado interno
            </option>
            <option value="3">
              3 · Nacional, conteúdo de importação acima de 40% até 70%
            </option>
            <option value="4">
              4 · Nacional, conforme processo produtivo básico
            </option>
            <option value="5">
              5 · Nacional, conteúdo de importação até 40%
            </option>
            <option value="6">
              6 · Estrangeira, importação direta sem similar nacional ou gás
              natural
            </option>
            <option value="7">
              7 · Estrangeira, adquirida no mercado interno sem similar nacional
              ou gás natural
            </option>
            <option value="8">
              8 · Nacional, conteúdo de importação superior a 70%
            </option>
          </select>
        </label>
      </div>
      <div className="row">
        {field(
          "Unidade tributável",
          "taxUnit",
          "text",
          current?.taxUnit,
          false,
        )}
        {field(
          "Quantidade tributável por unidade comercial",
          "taxFactor",
          "text",
          current?.taxFactor,
          false,
        )}
      </div>
      {field(
        "Início de vigência",
        "effectiveFrom",
        "date",
        [product.latest?.effectiveFrom ?? date, date].sort().at(-1),
      )}
      <p className="muted">
        O rascunho fica disponível para revisão. A aprovação exige NCM de
        referência, situação do CEST, origem e conversão.
      </p>
      <button disabled={locked}>Salvar rascunho fiscal</button>
    </WorkspaceForm>
  );
}

export function FiscalProductHistory({ id }: { id: string }) {
  const [profiles, setProfiles] = useState<FiscalProfile[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api<FiscalProfile[]>(`fiscal/products/${id}/history`)
      .then((rows) => {
        if (active) setProfiles(rows);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (error) return <p role="alert">{error}</p>;
  if (!profiles) return <p role="status">Carregando versões…</p>;
  if (!profiles.length) return <p>Nenhuma versão registrada.</p>;
  return (
    <div className="stack">
      {profiles.map((profile) => (
        <article key={profile.id} className="list-row">
          <strong>
            Versão {profile.revision} ·{" "}
            {profile.status === "approved" ? "Aprovada" : "Rascunho"}
          </strong>
          <p>
            {formatDateBr(profile.effectiveFrom)} · {profile.actor}
          </p>
          <FiscalProfileValues data={profile.data} />
          {profile.reviewReference && (
            <p>Referência da revisão {profile.reviewReference}</p>
          )}
        </article>
      ))}
    </div>
  );
}

export function FiscalProductApproval({
  productId,
  draft,
  locked,
  form,
  submit,
}: {
  productId: string;
  draft: FiscalProfile;
  locked: boolean;
  form: FormHandler;
  submit: Submit;
}) {
  const [reviewed] = useState(draft);
  return (
    <WorkspaceForm
      onSubmit={form(async (fields) => {
        await submit({
          type: "fiscal.productApprove",
          productId,
          expectedRevision: reviewed.revision,
          reviewReference: String(fields.get("reference")),
        });
      })}
    >
      <p>
        Versão {reviewed.revision} · vigência proposta {formatDateBr(reviewed.effectiveFrom)}
      </p>
      <FiscalProfileValues data={reviewed.data} />
      {field("Referência da revisão fiscal", "reference")}
      <button disabled={locked}>Confirmar aprovação</button>
    </WorkspaceForm>
  );
}

export function FiscalProfileValues({ data }: { data: FiscalProductData }) {
  const fields = [
    ["NCM", data.ncm ?? "Pendente"],
    [
      "CEST",
      data.cest ??
        (data.cestStatus === "notApplicable" ? "Não aplicável" : "Pendente"),
    ],
    ["GTIN comercial", data.gtin ?? "Sem informação"],
    ["Origem", data.origin ?? "Pendente"],
    ["Unidade tributável", data.taxUnit ?? "Pendente"],
    ["Fator de conversão", data.taxFactor ?? "Pendente"],
  ];
  return (
    <dl className="fiscal-profile-values">
      {fields.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
