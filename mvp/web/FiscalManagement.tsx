import { useEffect, useRef, useState } from "react";
import type {
  FiscalProductSummary,
  FiscalReference,
} from "../shared/fiscalCatalog.js";
import { api, formatDateBr } from "./api.js";
import { Panel, type FormHandler, type Submit } from "./components.js";
import { TaskLauncher, WorkspaceForm } from "./Workspace.js";
import {
  FiscalProductApproval,
  FiscalProductForm,
  FiscalProductHistory,
  FiscalProfileValues,
} from "./FiscalProductForm.js";
import { FiscalPurchaseWorkspace } from "./FiscalPurchaseWorkspace.js";
import { LookupControl, LookupModal } from "./LookupModal.js";

type Props = {
  initialProduct?: string;
  active: boolean;
  locked: boolean;
  revision: number;
  form: FormHandler;
  submit: Submit;
};
type Catalog = {
  date: string;
  reference: FiscalReference | null;
  products: FiscalProductSummary[];
};

export function FiscalManagement({
  initialProduct,
  active,
  locked,
  revision,
  form,
  submit,
}: Props) {
  const [view, setView] = useState<"products" | "purchases">("products");
  const [catalog, setCatalog] = useState<Catalog>();
  const [productId, setProductId] = useState(initialProduct ?? "");
  const [search, setSearch] = useState("");
  const [fiscalLookupOpen, setFiscalLookupOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!active || view !== "products") return;
    let current = true;
    setError("");
    api<Catalog>("fiscal/products")
      .then((data) => {
        if (current) setCatalog(data);
      })
      .catch((error) => {
        if (current) setError(error.message);
      });
    return () => {
      current = false;
    };
  }, [active, view, revision, reload]);
  const product = catalog?.products.find(({ id }) => id === productId);
  const draft = product?.latest?.status === "draft" ? product.latest : null;
  const match = search.trim().toLocaleLowerCase();
  const products =
    catalog?.products.filter((item) =>
      `${item.code} ${item.name}`.toLocaleLowerCase().includes(match),
    ) ?? [];

  return (
    <div className="workspace catalog-workspace">
      <div className="catalog-tools" aria-label="Seções fiscais">
        <button
          type="button"
          className={view === "products" ? "" : "secondary"}
          aria-pressed={view === "products"}
          onClick={() => setView("products")}
        >
          Produtos fiscais
        </button>
        <button
          type="button"
          className={view === "purchases" ? "" : "secondary"}
          aria-pressed={view === "purchases"}
          onClick={() => setView("purchases")}
        >
          Compras fiscais
        </button>
      </div>
      {view === "purchases" ? (
        <FiscalPurchaseWorkspace
          locked={locked}
          revision={revision}
          form={form}
          submit={submit}
        />
      ) : (
        <Panel
          title="Cadastro fiscal de mercadorias"
          filters={
            <label>
              Buscar produto fiscal
              <LookupControl
                title="Produto fiscal"
                disabled={!catalog?.products.length}
                onOpen={() => setFiscalLookupOpen(true)}
              >
                <input
                  ref={searchInputRef}
                  type="search"
                  placeholder="Código, nome ou F2"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </LookupControl>
            </label>
          }
          toolbar={
            <TaskLauncher title="Carregar tabela NCM" disabled={locked}>
              <WorkspaceForm
                onSubmit={form(async (data) => {
                  const file = data.get("ncm");
                  if (
                    !(file instanceof File) ||
                    !file.size ||
                    file.size > 12_000_000
                  )
                    throw Error("Selecione o JSON do Classif de até 12 MB.");
                  await api("fiscal/ncm/import", { raw: await file.text() });
                  setReload((n) => n + 1);
                })}
              >
                <p>
                  Selecione o arquivo JSON de nomenclaturas baixado do Classif
                  da Receita Federal.
                </p>
                <label>
                  JSON do Classif
                  <input
                    type="file"
                    name="ncm"
                    accept=".json,application/json"
                    required
                  />
                </label>
                <button disabled={locked}>Carregar referência NCM</button>
              </WorkspaceForm>
            </TaskLauncher>
          }
        >
          {error && <p role="alert">{error}</p>}
          <p className="muted">
            {catalog?.reference
              ? `Classif de ${catalog.reference.date} · ${catalog.reference.act}`
              : "Carregue a tabela Classif para aprovar cadastros."}
          </p>
          <label>
            Mercadoria
            <select
              value={
                products.some(({ id }) => id === productId) ? productId : ""
              }
              onChange={(event) => setProductId(event.target.value)}
            >
              <option value="">Selecione o produto</option>
              {products.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} · {item.name}
                </option>
              ))}
            </select>
          </label>
          {product && catalog && (
            <section
              key={product.id}
              className="stack"
              aria-label="Dados fiscais do produto"
            >
              <h3>
                {product.code} · {product.name}
              </h3>
              <p>
                {product.requiresReview
                  ? "Cadastro vigente exige revisão"
                  : product.effective
                    ? "Cadastro aprovado em vigor"
                    : "Sem cadastro aprovado em vigor"}
                {product.effective &&
                  ` · versão ${product.effective.revision} · desde ${formatDateBr(product.effective.effectiveFrom)}`}
              </p>
              {product.effective && (
                <FiscalProfileValues data={product.effective.data} />
              )}
              {draft && (
                <p>
                  Rascunho versão {draft.revision} · NCM{" "}
                  {draft.data.ncm ?? "pendente"} · vigência proposta{" "}
                  {formatDateBr(draft.effectiveFrom)}
                </p>
              )}
              {product.latest?.status === "approved" &&
                product.latest.effectiveFrom > catalog.date && (
                  <p>
                    Versão {product.latest.revision} programada para{" "}
                    {formatDateBr(product.latest.effectiveFrom)}.
                  </p>
                )}
              <div className="row">
                <TaskLauncher
                  title="Editar dados fiscais"
                  disabled={locked || !product.active}
                >
                  <FiscalProductForm
                    product={product}
                    date={catalog.date}
                    locked={locked}
                    form={form}
                    submit={submit}
                  />
                </TaskLauncher>
                {draft && (
                  <TaskLauncher
                    title="Aprovar cadastro fiscal"
                    disabled={locked || !product.active}
                  >
                    <FiscalProductApproval
                      productId={product.id}
                      draft={draft}
                      locked={locked}
                      form={form}
                      submit={submit}
                    />
                  </TaskLauncher>
                )}
                <TaskLauncher title="Histórico fiscal">
                  <FiscalProductHistory id={product.id} />
                </TaskLauncher>
              </div>
            </section>
          )}
        </Panel>
      )}
      <LookupModal
        open={fiscalLookupOpen}
        title="Consultar produto fiscal (F2)"
        placeholder="Buscar por código ou nome…"
        selectedValue={search}
        allowClear
        clearLabel="Mostrar todos os produtos"
        items={(catalog?.products ?? []).map((p) => ({
          value: p.code,
          code: p.code,
          label: p.name,
          meta: p.latest?.status ?? "Sem perfil",
          searchText: `${p.code} ${p.name}`,
        }))}
        onSelect={(val) => setSearch(val)}
        onClose={() => {
          setFiscalLookupOpen(false);
          requestAnimationFrame(() => searchInputRef.current?.focus());
        }}
      />
    </div>
  );
}
