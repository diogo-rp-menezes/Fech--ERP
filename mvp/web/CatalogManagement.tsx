import { WorkspaceForm, TaskLauncher, TaskDetails } from "./Workspace.js";
import { useState } from "react";
import type { Product, State } from "../shared/views.js";
import { decimal, brl } from "./api.js";
import { Panel, field, type Submit, type FormHandler } from "./components.js";
import { InventoryWorkspace } from "./InventoryWorkspace.js";
type Props = {
  state: State;
  locked: boolean;
  submit: Submit;
  form: FormHandler;
  openFiscal?: (productId: string) => void;
};
export function CatalogManagement({
  state,
  locked,
  submit,
  form,
  openFiscal,
}: Props) {
  const [query, setQuery] = useState("");
  const operation = (d: FormData) => ({
    kind: d.get("kind") as Product["kind"],
    route: d.get("route") as Product["route"],
    minimumMilli: decimal(d.get("minimum"), 3),
  });
  return (
    <div className="workspace catalog-workspace">
      <div className="stack catalog-tools">
        <TaskLauncher title="Estoque e inventário" label="Estoque e inventário">
          <InventoryWorkspace
            products={state.products}
            actorId={state.actor.id}
            submit={submit}
            revision={state.revision}
          />
        </TaskLauncher>
        <TaskLauncher
          title="Identificação da loja"
          label="Identificação da loja"
          disabled={locked}
        >
          <p>Informe o emitente usado no sistema fiscal existente.</p>
          <WorkspaceForm
            onSubmit={form(async (d) => {
              await submit({
                type: "site.configure",
                name: String(d.get("name")),
                issuerCnpj: String(d.get("cnpj"))
                  .toUpperCase()
                  .replace(/[.\/\s-]/g, ""),
              });
            })}
          >
            {field("Nome da loja", "name", "text", state.site.name)}
            {field(
              "CNPJ do estabelecimento",
              "cnpj",
              "text",
              state.site.issuer_cnpj ?? "",
            )}
            <button disabled={locked}>Salvar identificação</button>
          </WorkspaceForm>
        </TaskLauncher>
        <TaskLauncher
          title="Cadastrar produto"
          label="Novo produto"
          disabled={locked}
        >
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
                })
              )
                f.reset();
            })}
          >
            {field("Nome", "name")}
            {field("Preço em reais", "price")}
            {field("Custo por unidade em reais", "cost")}
            <OperationFields />
            <label>
              Unidade
              <select name="unit">
                <option>UN</option>
                <option>KG</option>
                <option>L</option>
              </select>
            </label>
            <label className="check">
              <input type="checkbox" name="stock" defaultChecked /> Controlar
              saldo direto
            </label>
            <p className="muted">
              Desmarque para produto preparado com ficha simples. Cadastre os
              ingredientes com saldo.
            </p>
            <button disabled={locked}>Cadastrar produto</button>
          </WorkspaceForm>
        </TaskLauncher>
      </div>
      <Panel
        title="Produtos, fichas e saldos"
        filters={
          <label>
            Buscar produtos
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Código ou nome do produto"
            />
          </label>
        }
      >
        {state.products
          .filter(
            (p) =>
              p.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()) ||
              p.code.includes(query.trim()),
          )
          .map((p) => (
            <article className="list-row" key={p.id}>
              <div className="row">
                <strong>
                  <span className="product-code">{p.code}</span> ·{" "}
                  <span>{p.name}</span>
                </strong>
                <b>{brl(p.price_cents)}</b>
                <span>
                  {p.quantity} {p.unit} · {p.active ? "Ativo" : "Inativo"}
                </span>
                <span>
                  {
                    {
                      revenda: "Revenda",
                      preparado: "Preparado",
                      insumo: "Insumo",
                      servico: "Serviço",
                    }[p.kind]
                  }{" "}
                  ·{" "}
                  {p.route === "nenhum"
                    ? "Sem produção"
                    : p.route === "balcao"
                      ? "Balcão"
                      : "Cozinha"}
                </span>
              </div>
              {p.stock_control &&
                Number(p.quantity) <= Number(p.minimum_quantity) && (
                  <p role="status">
                    Estoque no mínimo ou abaixo · mínimo {p.minimum_quantity}{" "}
                    {p.unit}
                  </p>
                )}
              <TaskDetails
                onOpen={(element) => {
                  if (element.open) {
                    const form = element.querySelector("form")!;
                    form.dataset.expectedVersion = String(p.version);
                    form.reset();
                  }
                }}
              >
                <summary>Editar produto</summary>
                <WorkspaceForm
                  onSubmit={form(async (d, f) => {
                    await submit({
                      type: "product.update",
                      productId: p.id,
                      expectedVersion: Number(f.dataset.expectedVersion),
                      name: String(d.get("name")),
                      priceCents: decimal(d.get("price")),
                      costCents: decimal(d.get("cost")),
                      unit: d.get("unit") as Product["unit"],
                      stockControl: d.get("stock") === "on",
                      ...operation(d),
                      active: d.get("active") === "on",
                    });
                  })}
                >
                  {field("Nome", "name", "text", p.name)}
                  <OperationFields product={p} />
                  <label>
                    Unidade do produto
                    <select name="unit" defaultValue={p.unit}>
                      <option>UN</option>
                      <option>KG</option>
                      <option>L</option>
                    </select>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      name="stock"
                      defaultChecked={p.stock_control}
                    />{" "}
                    Controlar estoque do produto
                  </label>
                  {field(
                    "Preço em reais",
                    "price",
                    "text",
                    (p.price_cents / 100).toFixed(2),
                  )}
                  {field(
                    "Custo de referência em reais",
                    "cost",
                    "text",
                    ((p.cost_cents ?? 0) / 100).toFixed(2),
                  )}
                  <label className="check">
                    <input
                      name="active"
                      type="checkbox"
                      defaultChecked={p.active}
                    />{" "}
                    Produto ativo
                  </label>
                  <p className="muted">
                    Vendas e pedidos já enviados preservam seus preços e custos.
                  </p>
                  <button disabled={locked}>Salvar produto</button>
                </WorkspaceForm>
              </TaskDetails>
              {openFiscal && p.kind !== "servico" && (
                <button
                  type="button"
                  className="secondary small"
                  onClick={() => openFiscal(p.id)}
                >
                  Dados fiscais
                </button>
              )}
              {p.stock_control && (
                <TaskDetails
                  onOpen={(element) => {
                    if (element.open)
                      element.querySelector("form")!.dataset.expectedVersion =
                        String(p.version);
                  }}
                >
                  <summary>Entrada, contagem ou perda</summary>
                  <WorkspaceForm
                    onSubmit={form(async (d, f) => {
                      await submit({
                        type: "stock.adjust",
                        productId: p.id,
                        expectedVersion: Number(f.dataset.expectedVersion),
                        kind: d.get("kind") as "entrada" | "contagem" | "perda",
                        quantityMilli: decimal(d.get("quantity"), 3),
                        ...(String(d.get("cost")).trim()
                          ? { unitCostCents: decimal(d.get("cost")) }
                          : {}),
                        reason: String(d.get("reason")),
                      });
                    })}
                  >
                    <label>
                      Operação
                      <select name="kind">
                        <option value="entrada">Entrada</option>
                        <option value="contagem">Saldo contado</option>
                        <option value="perda">Perda física</option>
                      </select>
                    </label>
                    {field("Quantidade em " + p.unit, "quantity")}
                    {field(
                      "Custo unitário da entrada (opcional)",
                      "cost",
                      "text",
                      "",
                      false,
                    )}
                    {field("Motivo ou documento de origem", "reason")}
                    <button disabled={locked}>Confirmar ajuste</button>
                  </WorkspaceForm>
                </TaskDetails>
              )}
              {!p.stock_control &&
                p.unit === "UN" &&
                !["servico", "insumo"].includes(p.kind) && (
                  <RecipeEditor
                    key={p.id}
                    product={p}
                    {...{ state, locked, submit, form }}
                  />
                )}
            </article>
          ))}
      </Panel>
    </div>
  );
}
function RecipeEditor({
  product,
  state,
  locked,
  submit,
  form,
}: Props & { product: Product }) {
  const [parts, setParts] = useState(
    state.recipes
      .filter((r) => r.product_id === product.id)
      .map((r) => ({ productId: r.component_id, quantity: r.quantity })),
  );
  return (
    <TaskDetails
      onOpen={(element) => {
        if (element.open) {
          element.querySelector("form")!.dataset.expectedVersion = String(
            product.version,
          );
          setParts(
            state.recipes
              .filter((r) => r.product_id === product.id)
              .map((r) => ({
                productId: r.component_id,
                quantity: r.quantity,
              })),
          );
        }
      }}
    >
      <summary>Ficha simples por unidade</summary>
      <WorkspaceForm
        onSubmit={form(async (_d, f) => {
          await submit({
            type: "recipe.set",
            productId: product.id,
            expectedVersion: Number(f.dataset.expectedVersion),
            components: parts.map((p) => ({
              productId: p.productId,
              quantityMilli: decimal(p.quantity, 3),
            })),
          });
        })}
      >
        {parts.map((part, index) => (
          <div className="recipe-row" key={index}>
            <label>
              Ingrediente {index + 1}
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
                {state.products
                  .filter((p) => p.stock_control && p.active)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.unit})
                    </option>
                  ))}
              </select>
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
    </TaskDetails>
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
