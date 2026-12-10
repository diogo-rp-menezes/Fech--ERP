import { WorkspaceForm, TaskLauncher } from "./Workspace.js";
import { useEffect, useRef, useState } from "react";
import type { Product, ProductBarcode, State } from "../shared/views.js";
import type { FiscalProductSummary } from "../shared/fiscalCatalog.js";
import { api, decimal, brl, formatDateBr } from "./api.js";
import { Panel, field, type Submit, type FormHandler } from "./components.js";
import { InventoryWorkspace } from "./InventoryWorkspace.js";
import {
  FiscalProductApproval,
  FiscalProductForm,
  FiscalProductHistory,
} from "./FiscalProductForm.js";
import { EstablishmentModal } from "./EstablishmentModal.js";
import { LookupControl, LookupModal } from "./LookupModal.js";
import { NcmBrowser } from "./NcmBrowserModal.js";

type Props = {
  state: State;
  locked: boolean;
  submit: Submit;
  form: FormHandler;
  canEditFiscal?: boolean;
  openFiscal?: (productId: string) => void;
  onOpenEntries?: () => void;
};

type FilterKey = "all" | "low" | Product["kind"];

const kindLabels: Record<Product["kind"], string> = {
  revenda: "Revenda",
  preparado: "Preparado",
  insumo: "Insumo",
  servico: "Serviço",
};

const routeLabels: Record<Product["route"], string> = {
  nenhum: "Sem produção",
  balcao: "Balcão",
  cozinha: "Cozinha",
};

function formatStockQty(quantity: string, unit: Product["unit"]) {
  const num = Number(quantity);
  if (unit === "UN" && Number.isInteger(num)) return `${num} UN`;
  return `${num.toLocaleString("pt-BR", {
    minimumFractionDigits: unit === "UN" ? 0 : 3,
    maximumFractionDigits: 3,
  })} ${unit}`;
}

function isLowStock(p: Product) {
  return (
    p.active &&
    p.stock_control &&
    Number(p.quantity) <= Number(p.minimum_quantity)
  );
}

export function CatalogManagement({
  state,
  locked,
  submit,
  form,
  canEditFiscal = false,
  openFiscal,
  onOpenEntries,
}: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [productLookupOpen, setProductLookupOpen] = useState(false);
  const queryInputRef = useRef<HTMLInputElement>(null);
  const [showInactive, setShowInactive] = useState(false);

  const operation = (d: FormData) => ({
    kind: d.get("kind") as Product["kind"],
    route: d.get("route") as Product["route"],
    minimumMilli: decimal(d.get("minimum"), 3),
  });

  const activeList = state.products.filter((p) => p.active);
  const baseList = state.products.filter((p) => showInactive || p.active);
  const lowCount = state.products.filter(isLowStock).length;
  const revendaCount = activeList.filter((p) => p.kind === "revenda").length;
  const preparadoCount = activeList.filter((p) => p.kind === "preparado").length;
  const insumoCount = activeList.filter((p) => p.kind === "insumo").length;
  const servicoCount = activeList.filter((p) => p.kind === "servico").length;

  const chips: { key: FilterKey; label: string; warn?: boolean }[] = [
    { key: "all", label: `Todos (${baseList.length})` },
    {
      key: "low",
      label: `Estoque baixo (${lowCount})`,
      warn: lowCount > 0,
    },
    {
      key: "revenda",
      label: `Revenda (${baseList.filter((p) => p.kind === "revenda").length})`,
    },
    {
      key: "preparado",
      label: `Preparado (${baseList.filter((p) => p.kind === "preparado").length})`,
    },
    {
      key: "insumo",
      label: `Insumo (${baseList.filter((p) => p.kind === "insumo").length})`,
    },
    {
      key: "servico",
      label: `Serviço (${baseList.filter((p) => p.kind === "servico").length})`,
    },
  ];

  const filtered = state.products.filter((p) => {
    if (!showInactive && !p.active) return false;
    if (filter === "low" && !isLowStock(p)) return false;
    if (
      ["revenda", "preparado", "insumo", "servico"].includes(filter) &&
      p.kind !== filter
    )
      return false;
    const q = query.trim().toLocaleLowerCase();
    if (!q) return true;
    return (
      p.name.toLocaleLowerCase().includes(q) ||
      p.code.includes(q) ||
      (p.barcodes ?? []).some(
        (b) =>
          b.barcode.toLocaleLowerCase().includes(q) ||
          b.label.toLocaleLowerCase().includes(q),
      )
    );
  });

  return (
    <div className="workspace catalog-workspace catalog-bento-workspace">
      <div className="catalog-bento-top">
        <section className="bento-card bento-hero-open catalog-bento-hero">
          <div className="bento-card-head">
            <div>
              <p className="bento-eyebrow">ESTABELECIMENTO &amp; FISCAL</p>
              <h2>{state.site.name || "Loja não identificada"}</h2>
              <p className="muted">
                CNPJ {state.site.issuer_cnpj || "não informado"}
              </p>
            </div>
            {canEditFiscal && (
              <span
                className={
                  state.site.issuer_cnpj ? "nfce-badge-ok" : "stock-warn-badge"
                }
              >
                {state.site.issuer_cnpj ? "NFC-e ativa" : "CNPJ pendente"}
              </span>
            )}
          </div>
          <div className="bento-quick-links">
            <TaskLauncher
              title="Dados do estabelecimento"
              label="Estabelecimento"
              className="secondary small"
              disabled={locked}
              autoClose={false}
            >
              <EstablishmentModal
                site={state.site}
                locked={locked}
                canEditFiscal={canEditFiscal}
                submit={submit}
                form={form}
              />
            </TaskLauncher>
            {canEditFiscal && (
              <TaskLauncher
                title="Tabela NCM · Classif (Siscomex)"
                label="Tabela NCM"
                className="secondary small"
                disabled={locked}
                autoClose={false}
                wide
              >
                <NcmTableModal locked={locked} form={form} />
              </TaskLauncher>
            )}
          </div>
        </section>

        <section className="bento-card catalog-bento-kpis">
          <p className="bento-eyebrow">RESUMO DO CATÁLOGO</p>
          <div className="catalog-mini-grid">
            <div className="catalog-mini-stat">
              <span>Produtos ativos</span>
              <strong>{activeList.length}</strong>
            </div>
            <button
              type="button"
              className={`catalog-mini-stat catalog-mini-btn ${lowCount > 0 ? "catalog-mini-warn" : ""}`}
              onClick={() => setFilter(filter === "low" ? "all" : "low")}
              title="Filtrar itens com estoque baixo"
            >
              <span>Estoque baixo</span>
              <strong>{lowCount}</strong>
            </button>
          </div>
          <p className="muted">
            {revendaCount} revenda · {preparadoCount} preparado · {insumoCount}{" "}
            insumo · {servicoCount} serviço
          </p>
        </section>

        <section className="bento-card catalog-bento-actions">
          <p className="bento-eyebrow">AÇÕES RÁPIDAS</p>
          <div className="catalog-actions-stack">
            <TaskLauncher
              title="Cadastrar produto"
              label="Novo produto"
              className="primary catalog-btn-full"
              disabled={locked}
            >
              <CreateProductForm
                allProducts={state.products}
                locked={locked}
                submit={submit}
                form={form}
                operation={operation}
              />
            </TaskLauncher>
            <TaskLauncher
              title="Estoque e inventário"
              label="Estoque e inventário"
              className="secondary catalog-btn-full"
              autoClose={false}
              wide
            >
              <InventoryWorkspace
                products={state.products}
                actorId={state.actor.id}
                submit={submit}
                revision={state.revision}
              />
            </TaskLauncher>
            <TaskLauncher
              title="Unificar produtos duplicados"
              label="Unificar duplicados"
              className="secondary catalog-btn-full"
              disabled={locked || activeList.length < 2}
              wide
            >
              <ProductMergeForm
                products={activeList}
                locked={locked}
                form={form}
                submit={submit}
              />
            </TaskLauncher>
          </div>
        </section>
      </div>

      <Panel
        title="Produtos, fichas e saldos"
        filters={
          <div className="catalog-filters">
            <div className="catalog-search-row">
              <label className="catalog-search-field">
                Buscar produtos
                <LookupControl
                  title="Produtos"
                  disabled={!baseList.length}
                  onOpen={() => setProductLookupOpen(true)}
                >
                  <input
                    ref={queryInputRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Código, barras ou nome (F2)"
                  />
                </LookupControl>
              </label>
              <label className="check catalog-inactive-toggle">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                />{" "}
                Mostrar inativos
              </label>
            </div>
            <div
              className="catalog-chips"
              role="group"
              aria-label="Filtrar produtos por tipo ou estoque"
            >
              {chips.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className={[
                    "chip",
                    filter === c.key ? "chip-active" : "",
                    c.warn && filter !== c.key ? "chip-warn" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  aria-pressed={filter === c.key}
                  onClick={() => setFilter(c.key)}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        }
      >
        <div className="catalog-table-head" aria-hidden="true">
          <span>Produto</span>
          <span>Tipo · Rota</span>
          <span className="num">Preço / Custo</span>
          <span className="num">Estoque</span>
          <span className="actions-col">Ações</span>
        </div>

        {!filtered.length && (
          <p className="muted catalog-empty">
            Nenhum produto encontrado para os filtros atuais.
          </p>
        )}

        {filtered.map((p) => {
          const low = isLowStock(p);
          return (
            <article
              className={`list-row catalog-row ${!p.active ? "catalog-row-inactive" : ""}`}
              key={p.id}
            >
              <div className="catalog-cell-product">
                <div className="catalog-title-line">
                  <span className="product-code">{p.code}</span>
                  <strong>{p.name}</strong>
                  {!p.active && <span className="badge-muted">Inativo</span>}
                  {p.barcodes && p.barcodes.length > 0 && (
                    <span
                      className="barcode-count-pill"
                      title={p.barcodes
                        .map((b) =>
                          b.label ? `${b.barcode} (${b.label})` : b.barcode,
                        )
                        .join(", ")}
                    >
                      {p.barcodes.length === 1
                        ? p.barcodes[0].barcode
                        : `${p.barcodes.length} códigos`}
                    </span>
                  )}
                </div>
                <span className="catalog-mobile-meta muted">
                  {kindLabels[p.kind]} · {routeLabels[p.route]}
                </span>
              </div>

              <div className="catalog-cell-kind">
                <span>{kindLabels[p.kind]}</span>
                <span className="muted">{routeLabels[p.route]}</span>
              </div>

              <div className="catalog-cell-price num">
                <b>{p.kind === "insumo" ? "—" : brl(p.price_cents)}</b>
                <span className="muted">Custo {brl(p.cost_cents ?? 0)}</span>
              </div>

              <div className="catalog-cell-stock num">
                {p.stock_control ? (
                  <>
                    <span className={low ? "stock-warn-text" : ""}>
                      {formatStockQty(p.quantity, p.unit)}
                    </span>
                    <span
                      className={low ? "stock-warn-badge" : "muted"}
                      role={low ? "status" : undefined}
                    >
                      {low
                        ? `Estoque no mínimo ou abaixo · mínimo ${p.minimum_quantity} ${p.unit}`
                        : `Mín. ${formatStockQty(p.minimum_quantity, p.unit)}`}
                    </span>
                  </>
                ) : (
                  <span className="muted">Sem controle direto</span>
                )}
              </div>

              <div className="catalog-cell-actions">
                {p.stock_control && (
                  <TaskLauncher
                    title={`Ajuste de estoque · ${p.code} ${p.name}`}
                    label="Ajustar"
                    ariaLabel="Contagem ou perda"
                    className="secondary small"
                    disabled={locked}
                  >
                    <StockAdjustModal
                      product={p}
                      locked={locked}
                      submit={submit}
                      form={form}
                      onOpenEntries={onOpenEntries}
                    />
                  </TaskLauncher>
                )}

                <TaskLauncher
                  title={`Editar · ${p.code} ${p.name}`}
                  label="Editar"
                  ariaLabel="Editar produto"
                  className="secondary small"
                  disabled={locked}
                >
                  <EditProductModal
                    product={p}
                    allProducts={state.products}
                    revision={state.revision}
                    locked={locked}
                    submit={submit}
                    form={form}
                    operation={operation}
                    canEditFiscal={
                      (canEditFiscal || Boolean(openFiscal)) &&
                      p.kind !== "servico"
                    }
                  />
                </TaskLauncher>

                {p.unit === "UN" &&
                  (p.kind === "preparado" ||
                    (!p.stock_control &&
                      !["servico", "insumo"].includes(p.kind))) && (
                    <TaskLauncher
                      title={`Ficha simples · ${p.code} ${p.name}`}
                      label="Ficha"
                      ariaLabel="Ficha simples por unidade"
                      className="secondary small"
                      disabled={locked}
                    >
                      <RecipeEditor
                        product={p}
                        state={state}
                        locked={locked}
                        submit={submit}
                        form={form}
                      />
                    </TaskLauncher>
                  )}

                {openFiscal && p.kind !== "servico" && (
                  <button
                    type="button"
                    className="secondary small"
                    aria-label="Dados fiscais"
                    title="Dados fiscais"
                    onClick={() => openFiscal(p.id)}
                  >
                    Fiscal
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </Panel>
      <LookupModal
        open={productLookupOpen}
        title="Consultar produto (F2)"
        placeholder="Buscar por código ou nome…"
        selectedValue={query}
        allowClear
        clearLabel="Mostrar todos os produtos"
        items={baseList.map((p) => ({
          value: p.code,
          code: p.code,
          label: p.name,
          detail: `${kindLabels[p.kind]} · ${p.unit}${p.stock_control ? ` · Saldo ${p.quantity}` : ""}${p.barcodes && p.barcodes.length > 0 ? ` · ${p.barcodes.length} cód. barras` : ""}`,
          meta: brl(p.price_cents),
          searchText: `${p.code} ${p.name} ${(p.barcodes ?? []).map((b) => `${b.barcode} ${b.label}`).join(" ")}`,
        }))}
        onSelect={(val) => setQuery(val)}
        onClose={() => {
          setProductLookupOpen(false);
          requestAnimationFrame(() => queryInputRef.current?.focus());
        }}
      />
    </div>
  );
}

const BARCODE_RE = /^[A-Za-z0-9._-]{3,64}$/;

function NcmTableModal({
  locked,
  form,
}: {
  locked: boolean;
  form: FormHandler;
}) {
  const [tab, setTab] = useState<"browse" | "import">("browse");
  const [importKey, setImportKey] = useState(0);
  const [importedMsg, setImportedMsg] = useState("");
  return (
    <div className="ncm-table-modal">
      <div className="modal-tabs" role="tablist" aria-label="Tabela NCM">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "browse"}
          className={tab === "browse" ? "" : "secondary"}
          onClick={() => setTab("browse")}
        >
          Consultar NCM (Sumário e Busca)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "import"}
          className={tab === "import" ? "" : "secondary"}
          onClick={() => setTab("import")}
        >
          Atualizar JSON do Classif
        </button>
      </div>
      {importedMsg && (
        <p role="status" className="inv-success-banner">
          {importedMsg}
        </p>
      )}
      {tab === "browse" ? (
        <NcmBrowser key={importKey} />
      ) : (
        <WorkspaceForm
          onSubmit={form(async (data, f) => {
            const file = data.get("ncm");
            if (
              !(file instanceof File) ||
              !file.size ||
              file.size > 12_000_000
            )
              throw Error("Selecione o JSON do Classif de até 12 MB.");
            await api("fiscal/ncm/import", {
              raw: await file.text(),
            });
            f.reset();
            setImportKey((k) => k + 1);
            setImportedMsg("Tabela NCM atualizada com sucesso.");
            setTab("browse");
          })}
        >
          <p>
            Selecione o arquivo JSON de nomenclaturas baixado do Portal Único
            Siscomex (Classif) da Receita Federal.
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
      )}
    </div>
  );
}

function BarcodeListEditor({
  value,
  onChange,
  allProducts,
  currentProductId,
}: {
  value: ProductBarcode[];
  onChange: (next: ProductBarcode[]) => void;
  allProducts: Product[];
  currentProductId?: string;
}) {
  const [codeInput, setCodeInput] = useState("");
  const [labelInput, setLabelInput] = useState("");
  const [error, setError] = useState("");
  const codeInputRef = useRef<HTMLInputElement>(null);

  function addBarcode() {
    const barcode = codeInput.trim();
    const label = labelInput.trim();
    if (!barcode) return;
    if (!BARCODE_RE.test(barcode)) {
      setError(
        "Use entre 3 e 64 caracteres (números, letras, ponto, traço ou sublinhado).",
      );
      return;
    }
    const lower = barcode.toLowerCase();
    if (value.some((b) => b.barcode.toLowerCase() === lower)) {
      setError(`Código ${barcode} já está na lista deste produto.`);
      return;
    }
    const conflict = allProducts.find(
      (p) =>
        p.id !== currentProductId &&
        (p.barcodes ?? []).some((b) => b.barcode.toLowerCase() === lower),
    );
    if (conflict) {
      setError(
        `Código ${barcode} já está vinculado a ${conflict.code} · ${conflict.name}.`,
      );
      return;
    }
    onChange([...value, { barcode, label }]);
    setCodeInput("");
    setLabelInput("");
    setError("");
    requestAnimationFrame(() => codeInputRef.current?.focus());
  }

  return (
    <div className="barcode-editor">
      <div className="barcode-editor-head">
        <span className="barcode-editor-title">
          Códigos de barras ({value.length})
        </span>
        <span className="barcode-editor-hint">
          Bipe com o leitor ou digite e pressione Enter (aceita vários sabores/EANs)
        </span>
      </div>
      <div className="barcode-input-row">
        <input
          ref={codeInputRef}
          type="text"
          value={codeInput}
          placeholder="Ex.: 78938858 (bipe ou digite)"
          aria-label="Novo código de barras"
          onChange={(e) => {
            setCodeInput(e.target.value);
            if (error) setError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addBarcode();
            }
          }}
        />
        <input
          type="text"
          value={labelInput}
          maxLength={60}
          placeholder="Rótulo opcional (ex.: Cereja, Menta)"
          aria-label="Rótulo do código de barras"
          onChange={(e) => setLabelInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addBarcode();
            }
          }}
        />
        <button
          type="button"
          className="secondary"
          onClick={addBarcode}
          disabled={!codeInput.trim()}
        >
          Adicionar
        </button>
      </div>
      {error && (
        <p role="alert" className="barcode-error">
          {error}
        </p>
      )}
      {value.length > 0 && (
        <div className="barcode-chip-list" role="list">
          {value.map((item) => (
            <span
              key={item.barcode}
              className="barcode-chip"
              role="listitem"
            >
              <span className="barcode-chip-code">{item.barcode}</span>
              {item.label && (
                <span className="barcode-chip-label">· {item.label}</span>
              )}
              <button
                type="button"
                className="barcode-chip-remove"
                aria-label={`Remover código ${item.barcode}`}
                onClick={() =>
                  onChange(value.filter((b) => b.barcode !== item.barcode))
                }
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function CreateProductForm({
  allProducts,
  locked,
  submit,
  form,
  operation,
}: {
  allProducts: Product[];
  locked: boolean;
  submit: Submit;
  form: FormHandler;
  operation: (d: FormData) => {
    kind: Product["kind"];
    route: Product["route"];
    minimumMilli: number;
  };
}) {
  const [barcodes, setBarcodes] = useState<ProductBarcode[]>([]);
  return (
    <WorkspaceForm
      onSubmit={form(async (d, f) => {
        if (
          await submit({
            type: "product.create",
            name: String(d.get("name")),
            priceCents: decimal(d.get("price")),
            costCents: decimal(d.get("cost")),
            unit: d.get("unit") as "UN" | "KG" | "L",
            stockControl: d.get("stock") === "on",
            ...operation(d),
            barcodes,
          })
        ) {
          f.reset();
          setBarcodes([]);
        }
      })}
    >
      {field("Nome", "name")}
      {field("Preço em reais", "price")}
      {field("Custo por unidade em reais", "cost")}
      <OperationFields />
      <label>
        Unidade do produto
        <select name="unit" defaultValue="UN">
          <option>UN</option>
          <option>KG</option>
          <option>L</option>
        </select>
      </label>
      <label className="check">
        <input type="checkbox" name="stock" defaultChecked /> Controlar saldo
        direto
      </label>
      <BarcodeListEditor
        value={barcodes}
        onChange={setBarcodes}
        allProducts={allProducts}
      />
      <button disabled={locked}>Salvar produto</button>
    </WorkspaceForm>
  );
}

function EditProductModal({
  product,
  allProducts,
  revision,
  locked,
  submit,
  form,
  operation,
  canEditFiscal,
}: {
  product: Product;
  allProducts: Product[];
  revision: number;
  locked: boolean;
  submit: Submit;
  form: FormHandler;
  operation: (d: FormData) => {
    kind: Product["kind"];
    route: Product["route"];
    minimumMilli: number;
  };
  canEditFiscal: boolean;
}) {
  const [expectedVersion] = useState(product.version);
  const [barcodes, setBarcodes] = useState<ProductBarcode[]>(
    () => product.barcodes ?? [],
  );
  const [tab, setTab] = useState<"general" | "fiscal">("general");
  const [fiscalData, setFiscalData] = useState<{
    date: string;
    item?: FiscalProductSummary;
  }>();
  const [fiscalError, setFiscalError] = useState("");

  useEffect(() => {
    if (tab !== "fiscal" || !canEditFiscal) return;
    let active = true;
    setFiscalError("");
    api<{ date: string; products: FiscalProductSummary[] }>("fiscal/products")
      .then((res) => {
        if (!active) return;
        setFiscalData({
          date: res.date,
          item: res.products.find((p) => p.id === product.id),
        });
      })
      .catch((err) => {
        if (active) setFiscalError(err.message);
      });
    return () => {
      active = false;
    };
  }, [tab, canEditFiscal, product.id, revision]);

  const draft =
    fiscalData?.item?.latest?.status === "draft"
      ? fiscalData.item.latest
      : null;

  return (
    <>
      {canEditFiscal && (
        <div className="modal-tabs" role="tablist" aria-label="Abas do produto">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "general"}
            className={tab === "general" ? "" : "secondary"}
            onClick={() => setTab("general")}
          >
            Dados gerais
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "fiscal"}
            className={tab === "fiscal" ? "" : "secondary"}
            onClick={() => setTab("fiscal")}
          >
            Dados fiscais
          </button>
        </div>
      )}
      {tab === "fiscal" && canEditFiscal ? (
        fiscalError ? (
          <p role="alert">{fiscalError}</p>
        ) : !fiscalData?.item ? (
          <p className="muted">Carregando dados fiscais…</p>
        ) : (
          <div className="modal-fiscal-wrap">
            <p className="muted">
              {fiscalData.item.requiresReview
                ? "Cadastro vigente exige revisão"
                : fiscalData.item.effective
                  ? `Cadastro aprovado em vigor · versão ${fiscalData.item.effective.revision} · desde ${formatDateBr(fiscalData.item.effective.effectiveFrom)}`
                  : "Sem cadastro aprovado em vigor"}
            </p>
            <div className="row">
              {draft && (
                <TaskLauncher
                  title="Aprovar cadastro fiscal"
                  label={`Aprovar rascunho v${draft.revision}`}
                  className="primary small"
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
              <TaskLauncher
                title="Histórico fiscal"
                label="Histórico fiscal"
                className="secondary small"
              >
                <FiscalProductHistory id={product.id} />
              </TaskLauncher>
            </div>
            <FiscalProductForm
              product={fiscalData.item}
              date={fiscalData.date}
              locked={locked}
              form={form}
              submit={submit}
            />
          </div>
        )
      ) : (
        <WorkspaceForm
          onSubmit={form(async (d) => {
            await submit({
              type: "product.update",
              productId: product.id,
              expectedVersion,
              name: String(d.get("name")),
              priceCents: decimal(d.get("price")),
              costCents: decimal(d.get("cost")),
              unit: d.get("unit") as Product["unit"],
              stockControl: d.get("stock") === "on",
              ...operation(d),
              active: d.get("active") === "on",
              barcodes,
            });
          })}
        >
          {field("Nome", "name", "text", product.name)}
          <BarcodeListEditor
            value={barcodes}
            onChange={setBarcodes}
            allProducts={allProducts}
            currentProductId={product.id}
          />
          <OperationFields product={product} />
          <label>
            Unidade do produto
            <select name="unit" defaultValue={product.unit}>
              <option>UN</option>
              <option>KG</option>
              <option>L</option>
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              name="stock"
              defaultChecked={product.stock_control}
            />{" "}
            Controlar estoque do produto
          </label>
          {field(
            "Preço em reais",
            "price",
            "text",
            (product.price_cents / 100).toFixed(2),
          )}
          {field(
            "Custo de referência em reais",
            "cost",
            "text",
            ((product.cost_cents ?? 0) / 100).toFixed(2),
          )}
          <label className="check">
            <input
              name="active"
              type="checkbox"
              defaultChecked={product.active}
            />{" "}
            Produto ativo
          </label>
          <p className="muted">
            Vendas e pedidos já enviados preservam seus preços e custos.
          </p>
          <button disabled={locked}>Salvar produto</button>
        </WorkspaceForm>
      )}
    </>
  );
}

function StockAdjustModal({
  product,
  locked,
  submit,
  form,
  onOpenEntries,
}: {
  product: Product;
  locked: boolean;
  submit: Submit;
  form: FormHandler;
  onOpenEntries?: () => void;
}) {
  const [expectedVersion] = useState(product.version);
  return (
    <WorkspaceForm
      onSubmit={form(async (d) => {
        await submit({
          type: "stock.adjust",
          productId: product.id,
          expectedVersion,
          kind: d.get("kind") as "contagem" | "perda",
          quantityMilli: decimal(d.get("quantity"), 3),
          reason: String(d.get("reason")),
        });
      })}
    >
      {onOpenEntries && (
        <p className="muted">
          Para registrar compra por XML ou entrada avulsa de mercadorias, acesse
          a aba{" "}
          <button
            type="button"
            className="link"
            onClick={() => onOpenEntries()}
          >
            Entradas
          </button>
          .
        </p>
      )}
      <label>
        Operação
        <select name="kind" defaultValue="contagem">
          <option value="contagem">Saldo contado</option>
          <option value="perda">Perda física</option>
        </select>
      </label>
      {field("Quantidade em " + product.unit, "quantity")}
      {field("Motivo ou documento de origem", "reason")}
      <button disabled={locked}>Confirmar ajuste</button>
    </WorkspaceForm>
  );
}

function RecipeEditor({
  product,
  state,
  locked,
  submit,
  form,
}: Props & { product: Product }) {
  const [expectedVersion] = useState(product.version);
  const [parts, setParts] = useState(
    state.recipes
      .filter((r) => r.product_id === product.id)
      .map((r) => ({ productId: r.component_id, quantity: r.quantity })),
  );
  const [lookupIndex, setLookupIndex] = useState<number | null>(null);
  const existingHasRevenda = parts.some((part) => {
    const prod = state.products.find((p) => p.id === part.productId);
    return prod?.kind === "revenda";
  });
  const [includeRevenda, setIncludeRevenda] = useState(existingHasRevenda);
  const insumoProducts = state.products.filter(
    (p) =>
      p.stock_control &&
      p.active &&
      p.id !== product.id &&
      p.kind === "insumo",
  );
  const revendaProducts = state.products.filter(
    (p) =>
      p.stock_control &&
      p.active &&
      p.id !== product.id &&
      p.kind === "revenda",
  );
  const stockProducts = includeRevenda
    ? [...insumoProducts, ...revendaProducts]
    : insumoProducts;
  return (
    <>
      <WorkspaceForm
        onSubmit={form(async () => {
          await submit({
            type: "recipe.set",
            productId: product.id,
            expectedVersion,
            components: parts.map((p) => ({
              productId: p.productId,
              quantityMilli: decimal(p.quantity, 3),
            })),
          });
        })}
      >
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={includeRevenda}
            onChange={(e) => setIncludeRevenda(e.target.checked)}
          />
          <span>
            Incluir também produtos de revenda (para combos e drinks)
          </span>
        </label>
        {parts.map((part, index) => (
          <div className="recipe-row" key={index}>
            <label>
              Ingrediente {index + 1}
              <LookupControl
                title={`Ingrediente ${index + 1}`}
                disabled={locked}
                onOpen={() => setLookupIndex(index)}
              >
                <select
                  value={part.productId}
                  onChange={(e) =>
                    setParts(
                      parts.map((p, i) =>
                        i === index ? { ...p, productId: e.target.value } : p,
                      ),
                    )
                  }
                  required
                >
                  <option value="">Selecione</option>
                  {includeRevenda ? (
                    <>
                      <optgroup label="Insumos">
                        {insumoProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.unit})
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Revenda">
                        {revendaProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.unit})
                          </option>
                        ))}
                      </optgroup>
                    </>
                  ) : (
                    insumoProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.unit})
                      </option>
                    ))
                  )}
                </select>
              </LookupControl>
            </label>
            <label>
              Quantidade por unidade
              <input
                value={part.quantity}
                onChange={(e) =>
                  setParts(
                    parts.map((p, i) =>
                      i === index ? { ...p, quantity: e.target.value } : p,
                    ),
                  )
                }
                required
              />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => setParts(parts.filter((_, i) => i !== index))}
            >
              Remover ingrediente {index + 1}
            </button>
          </div>
        ))}
        <button
          type="button"
          className="secondary"
          disabled={locked || parts.length >= 30}
          onClick={() => setParts([...parts, { productId: "", quantity: "1" }])}
        >
          Adicionar ingrediente
        </button>
        <button disabled={locked}>Confirmar ficha completa</button>
      </WorkspaceForm>
      <LookupModal
        open={lookupIndex !== null}
        title="Consultar ingrediente (F2)"
        placeholder="Buscar por código ou nome do insumo…"
        selectedValue={
          lookupIndex !== null ? (parts[lookupIndex]?.productId ?? "") : ""
        }
        items={stockProducts.map((p) => ({
          value: p.id,
          code: p.code,
          label: p.name,
          meta: `${formatStockQty(p.quantity, p.unit)} · ${p.unit}`,
        }))}
        onSelect={(val) => {
          if (lookupIndex === null) return;
          setParts(
            parts.map((p, i) =>
              i === lookupIndex ? { ...p, productId: val } : p,
            ),
          );
        }}
        onClose={() => setLookupIndex(null)}
      />
    </>
  );
}

function OperationFields({ product }: { product?: Product }) {
  const [kind, setKind] = useState<Product["kind"]>(product?.kind ?? "revenda"),
    [route, setRoute] = useState<Product["route"]>(product?.route ?? "cozinha");
  return (
    <>
      <label>
        Tipo operacional
        <select
          name="kind"
          value={kind}
          onChange={(e) => {
            const next = e.target.value as Product["kind"];
            setKind(next);
            setRoute(
              ["insumo", "servico"].includes(next) ? "nenhum" : "cozinha",
            );
            const f = e.target.form!;
            const stock = f.elements.namedItem(
              "stock",
            ) as HTMLInputElement | null;
            if (stock) stock.checked = ["revenda", "insumo"].includes(next);
            const unit = f.elements.namedItem(
              "unit",
            ) as HTMLSelectElement | null;
            if (unit && ["servico", "preparado"].includes(next))
              unit.value = "UN";
          }}
        >
          <option value="revenda">Revenda</option>
          <option value="preparado">Preparado por ficha simples</option>
          <option value="insumo">Insumo</option>
          <option value="servico">Serviço</option>
        </select>
      </label>
      <label>
        Destino do pedido
        <select
          name="route"
          value={route}
          onChange={(e) => setRoute(e.target.value as Product["route"])}
        >
          {!["insumo", "servico"].includes(kind) && (
            <>
              <option value="cozinha">Cozinha</option>
              <option value="balcao">Balcão</option>
            </>
          )}
          {kind !== "preparado" && <option value="nenhum">Sem produção</option>}
        </select>
      </label>
      {field(
        "Estoque mínimo na unidade do produto",
        "minimum",
        "text",
        product?.minimum_quantity ?? "0",
      )}
    </>
  );
}

function normalizeProductName(name: string): string {
  return name
    .trim()
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

function ProductMergeForm({
  products,
  locked,
  form,
  submit,
}: {
  products: Product[];
  locked: boolean;
  form: FormHandler;
  submit: Submit;
}) {
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [reason, setReason] = useState("Cadastro duplicado unificado");

  // Detecta pares com o mesmo nome normalizado para 1 clique
  const duplicateGroups = Array.from(
    products.reduce((map, p) => {
      const key = `${normalizeProductName(p.name)}|${p.unit}|${p.stock_control}`;
      const list = map.get(key) ?? [];
      list.push(p);
      map.set(key, list);
      return map;
    }, new Map<string, Product[]>()),
  )
    .map(([, list]) => list)
    .filter((list) => list.length > 1);

  const source = products.find((p) => p.id === sourceId);
  const compatibleTargets = source
    ? products.filter(
        (p) =>
          p.id !== source.id &&
          p.unit === source.unit &&
          p.stock_control === source.stock_control,
      )
    : products;
  const target = compatibleTargets.find((p) => p.id === targetId);

  const sourceQtyMilli = source ? Math.round(Number(source.quantity) * 1000) : 0;
  const targetQtyMilli = target ? Math.round(Number(target.quantity) * 1000) : 0;
  const totalQtyMilli = sourceQtyMilli + targetQtyMilli;
  const estimatedWeightedCost =
    source && target && source.stock_control && totalQtyMilli > 0
      ? Math.round(
          (targetQtyMilli * (target.cost_cents ?? 0) +
            sourceQtyMilli * (source.cost_cents ?? 0)) /
            totalQtyMilli,
        )
      : (target?.cost_cents ?? 0);

  return (
    <WorkspaceForm
      onSubmit={form(async () => {
        if (!source || !target) {
          throw Error(
            "Selecione o produto duplicado (origem) e o produto principal (destino).",
          );
        }
        await submit({
          type: "product.merge",
          sourceProductId: source.id,
          sourceExpectedVersion: source.version,
          targetProductId: target.id,
          targetExpectedVersion: target.version,
          reason: reason.trim(),
        });
      })}
    >
      <p className="muted">
        Transfere o saldo de estoque, recalcula o custo médio ponderado, migra
        vínculos de fichas técnicas para o <strong>produto principal</strong> e
        inativa o <strong>produto duplicado</strong> preservando 100% do
        histórico fiscal e de vendas.
      </p>

      {duplicateGroups.length > 0 && (
        <div className="payables-preview-box">
          <strong>Possíveis duplicidades detectadas</strong>
          <div className="payables-preview-list">
            {duplicateGroups.map((group) => {
              const sorted = [...group].sort((a, b) =>
                a.code.localeCompare(b.code),
              );
              const keep = sorted[0];
              const dup = sorted[1];
              return (
                <button
                  key={`${keep.id}-${dup.id}`}
                  type="button"
                  className="secondary small"
                  onClick={() => {
                    setTargetId(keep.id);
                    setSourceId(dup.id);
                  }}
                >
                  Unificar {dup.code} → {keep.code} ({keep.name})
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="payables-form-grid">
        <label>
          <span>Produto duplicado (será inativado) *</span>
          <select
            required
            value={sourceId}
            onChange={(e) => {
              const nextSrc = e.target.value;
              setSourceId(nextSrc);
              if (nextSrc === targetId) setTargetId("");
            }}
          >
            <option value="">Selecione o duplicado…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name} ({formatStockQty(p.quantity, p.unit)} ·{" "}
                {brl(p.cost_cents ?? 0)})
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Produto principal (receberá o saldo) *</span>
          <select
            required
            value={targetId}
            disabled={!source}
            onChange={(e) => setTargetId(e.target.value)}
          >
            <option value="">
              {source
                ? "Selecione o principal…"
                : "Escolha primeiro o duplicado"}
            </option>
            {compatibleTargets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name} ({formatStockQty(p.quantity, p.unit)} ·{" "}
                {brl(p.cost_cents ?? 0)})
              </option>
            ))}
          </select>
        </label>
      </div>

      {source && target && (
        <div className="payables-preview-box">
          <strong>Prévia da unificação</strong>
          <div>
            <strong>{source.code} {source.name}</strong>:{" "}
            {source.stock_control
              ? `${formatStockQty(source.quantity, source.unit)} → 0 ${source.unit}`
              : "sem estoque"}{" "}
            · <span className="payable-badge-danger">Será inativado</span>
          </div>
          <div>
            <strong>{target.code} {target.name}</strong>:{" "}
            {target.stock_control
              ? `${formatStockQty(target.quantity, target.unit)} → ${formatStockQty(String(totalQtyMilli / 1000), target.unit)} · Custo médio ${brl(estimatedWeightedCost)}`
              : "mantém cadastro principal"}{" "}
            · <span className="nfce-badge-ok">Mantido ativo</span>
          </div>
        </div>
      )}

      <label>
        <span>Justificativa (mín. 5 caracteres) *</span>
        <input
          type="text"
          required
          minLength={5}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>

      <button
        type="submit"
        className="danger"
        disabled={locked || !source || !target}
      >
        Confirmar unificação
      </button>
    </WorkspaceForm>
  );
}
