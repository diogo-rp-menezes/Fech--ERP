import { useEffect, useState } from "react";
import type {
  FiscalPurchase,
  FiscalPurchaseLine,
} from "../shared/fiscalCatalog.js";
import { api, decimal, envelope } from "./api.js";
import { field, Panel, type FormHandler, type Submit } from "./components.js";
import { TaskLauncher, WorkspaceForm } from "./Workspace.js";
import { LookupControl, LookupModal } from "./LookupModal.js";

type Detail = Pick<FiscalPurchase, "id" | "key" | "supplier" | "issuedDate"> & {
  lines: FiscalPurchaseLine[];
  products: {
    id: string;
    name: string;
    unit: string;
    stockControl: boolean;
    profileId: string | null;
  }[];
};

export function FiscalPurchaseWorkspace({
  locked,
  revision,
  form,
  submit,
}: {
  locked: boolean;
  revision: number;
  form: FormHandler;
  submit: Submit;
}) {
  const [notes, setNotes] = useState<FiscalPurchase[]>();
  const [selected, setSelected] = useState("");
  const [detail, setDetail] = useState<Detail>();
  const [lineFilter, setLineFilter] = useState("open");
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    setError("");
    api<FiscalPurchase[]>("fiscal/purchases")
      .then((data) => {
        if (current) setNotes(data);
      })
      .catch((error) => {
        if (current) setError(error.message);
      });
    return () => {
      current = false;
    };
  }, [revision, reload]);
  useEffect(() => {
    if (!selected) return;
    let current = true;
    api<Detail>(`fiscal/purchases/${selected}`)
      .then((data) => {
        if (current) setDetail(data);
      })
      .catch((error) => {
        if (current) setError(error.message);
      });
    return () => {
      current = false;
    };
  }, [selected, revision, reload]);
  const current = detail?.id === selected ? detail : undefined;
  const lineProgress = current
    ? current.lines.reduce(
        (acc, line) => {
          const linkedProduct = line.review?.productId
            ? current.products.find(({ id }) => id === line.review?.productId)
            : undefined;
          const needsStockReceipt =
            Boolean(linkedProduct?.stockControl) &&
            Number(line.remainingCommercial) > 0;
          acc.total += 1;
          if (!line.review) {
            acc.unreviewed += 1;
          } else if (needsStockReceipt) {
            acc.awaitingReceipt += 1;
          } else {
            acc.completed += 1;
          }
          return acc;
        },
        { total: 0, unreviewed: 0, awaitingReceipt: 0, completed: 0 },
      )
    : null;
  const pendingTotal = lineProgress
    ? lineProgress.unreviewed + lineProgress.awaitingReceipt
    : 0;
  const progressPct =
    lineProgress && lineProgress.total > 0
      ? Math.round((lineProgress.completed / lineProgress.total) * 100)
      : 0;

  const shown =
    current?.lines.filter((line) => {
      if (lineFilter === "all") return true;
      if (lineFilter === "open") {
        if (!line.review) return true;
        const linkedProduct = line.review.productId
          ? current.products.find(({ id }) => id === line.review?.productId)
          : undefined;
        return (
          Boolean(linkedProduct?.stockControl) &&
          Number(line.remainingCommercial) > 0
        );
      }
      if (lineFilter === "pending") return !line.review;
      return !line.review && !line.suggestedProductId;
    }) ?? [];

  return (
    <div className="purchase-workspace">
      <Panel
        title="Notas de compra"
        toolbar={
          <TaskLauncher title="Importar XML de compra" disabled={locked}>
            <WorkspaceForm
              onSubmit={form(async (data) => {
                const file = data.get("xml");
                if (
                  !(file instanceof File) ||
                  !file.size ||
                  file.size > 500_000
                )
                  throw Error("Selecione um XML de até 500 KB.");
                const imported = await api<{ id: string }>(
                  "commands",
                  envelope({
                    type: "fiscal.purchaseImport",
                    xml: await file.text(),
                  }),
                );
                setSelected(imported.id);
                setReload((n) => n + 1);
              })}
            >
              <p>
                Importe uma NF-e modelo 55 de produção emitida para o CNPJ da
                loja. A conferência é local e separada dos movimentos de estoque
                e da escrituração.
              </p>
              <label>
                XML da nota de compra
                <input
                  name="xml"
                  type="file"
                  accept=".xml,text/xml,application/xml"
                  required
                />
              </label>
              <button disabled={locked}>Importar nota</button>
            </WorkspaceForm>
          </TaskLauncher>
        }
      >
        {error && <p role="alert">{error}</p>}
        <div className="purchase-notes-list">
          {notes?.map((note) => (
            <button
              type="button"
              className="secondary list-row"
              key={note.id}
              aria-pressed={selected === note.id}
              onClick={() => setSelected(note.id)}
            >
              {note.supplier} · {note.issuedDate} · {note.pending}/{note.count}{" "}
              pendentes
            </button>
          ))}
        </div>
        {notes?.length === 0 && <p>Nenhuma nota de compra importada.</p>}
      </Panel>
      {current && (
        <Panel
          title={`Itens da nota · ${current.supplier}`}
          filters={
            <label>
              Exibir itens
              <select
                value={lineFilter}
                onChange={(event) => setLineFilter(event.target.value)}
              >
                <option value="open">
                  Pendentes (conferir ou receber) ({pendingTotal})
                </option>
                <option value="pending">
                  Somente sem conferência ({lineProgress?.unreviewed ?? 0})
                </option>
                <option value="exceptions">Só exceções sem sugestão</option>
                <option value="all">
                  Todos os itens ({lineProgress?.total ?? 0})
                </option>
              </select>
            </label>
          }
        >
          {lineProgress && (
            <div
              className={`purchase-progress-banner ${pendingTotal === 0 ? "purchase-progress-done" : "purchase-progress-open"}`}
              role="status"
            >
              <div className="purchase-progress-row">
                <strong>
                  {pendingTotal === 0
                    ? `Entrada concluída 100%! Todos os ${lineProgress.total} itens foram conferidos e recebidos.`
                    : `Progresso da entrada: ${lineProgress.completed}/${lineProgress.total} concluído(s) (${progressPct}%)`}
                </strong>
                {pendingTotal > 0 && (
                  <span>
                    Faltam <strong>{pendingTotal}</strong> item(ns)
                    {lineProgress.unreviewed > 0
                      ? ` · ${lineProgress.unreviewed} sem vínculo`
                      : ""}
                    {lineProgress.awaitingReceipt > 0
                      ? ` · ${lineProgress.awaitingReceipt} aguardando recebimento`
                      : ""}
                  </span>
                )}
              </div>
              <div className="purchase-progress-track" aria-hidden="true">
                <div
                  className="purchase-progress-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
          <p className="muted">Chave {current.key}</p>
          {!shown.length && (
            <p className="empty report-empty">
              {pendingTotal === 0
                ? "Nenhum item pendente — entrada da NF-e 100% finalizada."
                : "Nenhum item neste filtro."}
            </p>
          )}
          {shown.map((line) => {
            const linkedProduct = line.review?.productId
              ? current.products.find(({ id }) => id === line.review?.productId)
              : undefined;
            const canReceive =
              Boolean(linkedProduct?.stockControl) &&
              Number(line.remainingCommercial) > 0;
            return (
              <article className="list-row" key={line.number}>
                <strong>
                  {line.number} · {line.description}
                </strong>
                <p>
                  {line.quantity} {line.unit} · NCM {line.ncm} · CEST{" "}
                  {line.cest ?? "ausente"} · GTIN {line.gtin ?? "ausente"}
                </p>
                {line.review ? (
                  <>
                    <p>
                      Conferido por {line.review.actor} ·{" "}
                      {line.review.productName ?? "Sem vínculo"} ·{" "}
                      {line.review.reason}
                    </p>
                    {line.review.differences.map((reason) => (
                      <p key={reason}>{reason}</p>
                    ))}
                  </>
                ) : (
                  <p>
                    {line.suggestedProductId
                      ? "Correspondência encontrada no cadastro vigente."
                      : "Requer conferência manual."}
                  </p>
                )}
                {line.review?.productId && (
                  <p>
                    Recebido: {line.receivedCommercial} de {line.quantity}{" "}
                    {line.unit} (restante: {line.remainingCommercial}{" "}
                    {line.unit})
                  </p>
                )}
                {line.receipts.map((receipt) => (
                  <p key={receipt.id} className="muted">
                    Lote recebido por {receipt.actor}:{" "}
                    {receipt.commercialQuantity} {line.unit} ×{" "}
                    {receipt.conversionFactor} ={" "}
                    {(receipt.stockQuantityMilli / 1000).toLocaleString(
                      "pt-BR",
                    )}{" "}
                    {linkedProduct?.unit ?? ""}
                    {receipt.unitCostCents !== null
                      ? ` · Custo R$ ${(receipt.unitCostCents / 100).toFixed(2).replace(".", ",")}`
                      : ""}
                    {" · "}
                    {receipt.reason}
                  </p>
                ))}
                <div className="row-actions">
                  <TaskLauncher
                    title={`Conferir item ${line.number}`}
                    label={line.review ? "Revisar novamente" : "Conferir item"}
                    className="secondary small"
                    disabled={locked}
                  >
                    <PurchaseLineForm
                      purchase={current}
                      line={line}
                      locked={locked}
                      form={form}
                      submit={submit}
                    />
                  </TaskLauncher>
                  {!line.review?.productId && (
                    <TaskLauncher
                      title={`Cadastrar produto · Item ${line.number}`}
                      label="+ Cadastrar produto novo"
                      className="secondary small"
                      disabled={locked}
                    >
                      <PurchaseCreateProductForm
                        purchase={current}
                        line={line}
                        locked={locked}
                        form={form}
                        submit={submit}
                        onCreated={() => setReload((n) => n + 1)}
                      />
                    </TaskLauncher>
                  )}
                  {canReceive && linkedProduct && line.review && (
                    <TaskLauncher
                      title={`Receber item ${line.number} no estoque`}
                      label="Receber no estoque"
                      className="primary small"
                      disabled={locked}
                    >
                      <PurchaseReceiveForm
                        purchaseId={current.id}
                        line={line}
                        reviewRevision={line.review.revision}
                        product={linkedProduct}
                        locked={locked}
                        form={form}
                        submit={submit}
                      />
                    </TaskLauncher>
                  )}
                </div>
              </article>
            );
          })}
        </Panel>
      )}
    </div>
  );
}

function PurchaseLineForm({
  purchase,
  line,
  locked,
  form,
  submit,
}: {
  purchase: Detail;
  line: FiscalPurchaseLine;
  locked: boolean;
  form: FormHandler;
  submit: Submit;
}) {
  const [reviewed] = useState({ products: purchase.products, line });
  const item = reviewed.line;
  const [selectedProduct, setSelectedProduct] = useState(
    item.review
      ? (item.review.productId ?? "none")
      : (item.suggestedProductId ?? ""),
  );
  const [lookupOpen, setLookupOpen] = useState(false);
  return (
    <>
      <WorkspaceForm
        onSubmit={form(async (data) => {
          const choice = String(data.get("product"));
          const product = reviewed.products.find(({ id }) => id === choice);
          if (!product && choice !== "none")
            throw Error(
              "Selecione um produto ou indique a conferência sem vínculo.",
            );
          await submit({
            type: "fiscal.purchaseReview",
            purchaseId: purchase.id,
            line: item.number,
            productId: product?.id ?? null,
            expectedProfileId: product?.profileId ?? null,
            expectedReviewRevision: item.review?.revision ?? 0,
            reason: String(data.get("reason")),
          });
        })}
      >
        <p>
          {item.description} · {item.quantity} {item.unit} · NCM {item.ncm} ·
          CEST {item.cest ?? "ausente"}
        </p>
        <label>
          Produto da loja
          <LookupControl
            title="Produto da loja"
            disabled={locked}
            onOpen={() => setLookupOpen(true)}
          >
            <select
              name="product"
              required
              value={selectedProduct}
              onChange={(e) => setSelectedProduct(e.target.value)}
            >
              <option value="">Selecione</option>
              <option value="none">Conferir sem vínculo com produto</option>
              {reviewed.products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} · {product.unit}
                </option>
              ))}
            </select>
          </LookupControl>
        </label>
        {field("Justificativa da conferência", "reason")}
        <button disabled={locked}>Salvar conferência</button>
      </WorkspaceForm>
      <LookupModal
        open={lookupOpen}
        title="Consultar produto da loja (F2)"
        placeholder="Buscar por nome ou unidade…"
        selectedValue={selectedProduct}
        items={[
          {
            value: "none",
            label: "Conferir sem vínculo com produto",
            meta: "Sem vínculo",
          },
          ...reviewed.products.map((product) => ({
            value: product.id,
            label: product.name,
            meta: product.unit,
          })),
        ]}
        onSelect={(val) => setSelectedProduct(val)}
        onClose={() => setLookupOpen(false)}
      />
    </>
  );
}

function formatUnitValue(raw?: string | null): string {
  if (!raw) return "";
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return "";
  return num.toFixed(2).replace(".", ",");
}

function inferStoreUnit(nfeUnit: string): "UN" | "KG" | "L" {
  const u = nfeUnit.trim().toUpperCase();
  if (u === "KG") return "KG";
  if (u === "L" || u === "LT") return "L";
  return "UN";
}

function PurchaseCreateProductForm({
  purchase,
  line,
  locked,
  form,
  submit,
  onCreated,
}: {
  purchase: Detail;
  line: FiscalPurchaseLine;
  locked: boolean;
  form: FormHandler;
  submit: Submit;
  onCreated: () => void;
}) {
  const defaultUnit = inferStoreUnit(line.unit);
  const [kind, setKind] = useState<"revenda" | "insumo">("revenda");
  const [route, setRoute] = useState<"balcao" | "cozinha" | "nenhum">("balcao");
  const defaultCost = formatUnitValue(line.unitValue);
  const suggestedPrice =
    line.unitValue && Number(line.unitValue) > 0
      ? (Number(line.unitValue) * 2).toFixed(2).replace(".", ",")
      : "0,00";

  return (
    <WorkspaceForm
      onSubmit={form(async (data) => {
        const name = String(data.get("name") ?? "").trim();
        const unit = String(data.get("unit") ?? defaultUnit) as
          | "UN"
          | "KG"
          | "L";
        const selectedKind = String(data.get("kind") ?? "revenda") as
          | "revenda"
          | "insumo";
        const selectedRoute = String(data.get("route") ?? "balcao") as
          | "balcao"
          | "cozinha"
          | "nenhum";
        const costCents = decimal(data.get("cost") || "0");
        const priceCents =
          selectedKind === "insumo" ? 0 : decimal(data.get("price") || "0");
        const minimumMilli = decimal(data.get("minimum") || "0", 3);
        const stockControl = data.get("stock") === "on";

        // 1. Cria o produto no catálogo
        const created = await api<{ id: string }>(
          "commands",
          envelope({
            type: "product.create",
            name,
            priceCents,
            costCents,
            unit,
            stockControl,
            kind: selectedKind,
            route: selectedRoute,
            minimumMilli,
          }),
        );

        // 2. Grava rascunho fiscal a partir do XML da NF-e e tenta aprovar se NCM existir no Classif
        let approvedProfileId: string | null = null;
        if (/^\d{8}$/.test(line.ncm)) {
          try {
            await api(
              "commands",
              envelope({
                type: "fiscal.productDraft",
                productId: created.id,
                expectedRevision: 0,
                expectedProduct: { name, unit, kind: selectedKind },
                effectiveFrom: purchase.issuedDate,
                data: {
                  ncm: line.ncm,
                  ...(line.gtin ? { gtin: line.gtin } : {}),
                  cestStatus: line.cest ? "informed" : "notApplicable",
                  ...(line.cest ? { cest: line.cest } : {}),
                  origin: "0",
                  taxUnit: unit,
                  taxFactor: "1",
                },
              }),
            );
            try {
              const approved = await api<{ id?: string }>(
                "commands",
                envelope({
                  type: "fiscal.productApprove",
                  productId: created.id,
                  expectedRevision: 1,
                  reviewReference: `Cadastro via NF-e ${purchase.key.slice(25, 34)}`,
                }),
              );
              approvedProfileId = approved.id ?? null;
            } catch {
              // Mantém como rascunho se a tabela Classif não estiver carregada para a data da nota
            }
          } catch {
            // Se falhar o rascunho fiscal, ainda vincula o produto normalmente
          }
        }

        // Busca o profileId vigente se não retornou diretamente
        if (!approvedProfileId) {
          try {
            const refreshed = await api<Detail>(`fiscal/purchases/${purchase.id}`);
            approvedProfileId =
              refreshed.products.find((p) => p.id === created.id)?.profileId ??
              null;
          } catch {
            approvedProfileId = null;
          }
        }

        // 3. Já vincula o produto recém-criado ao item da nota (liberando o recebimento no estoque)
        await submit({
          type: "fiscal.purchaseReview",
          purchaseId: purchase.id,
          line: line.number,
          productId: created.id,
          expectedProfileId: approvedProfileId,
          expectedReviewRevision: line.review?.revision ?? 0,
          reason: `Produto cadastrado e vinculado na entrada da NF-e (${line.supplierCode})`,
        });
        onCreated();
      })}
    >
      <p className="muted">
        Item {line.number} da NF-e: <strong>{line.description}</strong> ·{" "}
        {line.quantity} {line.unit} · NCM {line.ncm}
        {line.cest ? ` · CEST ${line.cest}` : ""}
        {line.gtin ? ` · GTIN ${line.gtin}` : ""}
      </p>
      {field("Nome do produto na loja", "name", "text", line.description)}
      <div className="est-grid est-grid-2">
        <label>
          Tipo operacional
          <select
            name="kind"
            value={kind}
            onChange={(e) => {
              const next = e.target.value as "revenda" | "insumo";
              setKind(next);
              setRoute(next === "insumo" ? "nenhum" : "balcao");
            }}
          >
            <option value="revenda">Revenda</option>
            <option value="insumo">Insumo</option>
          </select>
        </label>
        <label>
          Destino do pedido
          <select
            name="route"
            value={route}
            onChange={(e) =>
              setRoute(e.target.value as "balcao" | "cozinha" | "nenhum")
            }
          >
            {kind === "revenda" && (
              <>
                <option value="balcao">Balcão</option>
                <option value="cozinha">Cozinha</option>
              </>
            )}
            <option value="nenhum">Sem produção</option>
          </select>
        </label>
      </div>
      <div className="est-grid est-grid-sefaz">
        <label>
          Unidade na loja
          <select name="unit" defaultValue={defaultUnit}>
            <option value="UN">UN</option>
            <option value="KG">KG</option>
            <option value="L">L</option>
          </select>
        </label>
        {field(
          "Custo unitário (R$)",
          "cost",
          "text",
          defaultCost || "0,00",
        )}
        {kind === "revenda" &&
          field("Preço de venda (R$)", "price", "text", suggestedPrice)}
      </div>
      {field("Estoque mínimo", "minimum", "text", "0")}
      <label className="check">
        <input type="checkbox" name="stock" defaultChecked /> Controlar saldo
        direto no estoque
      </label>
      <p className="muted">
        O produto será criado com os dados fiscais do XML (NCM {line.ncm}
        {line.gtin ? `, GTIN ${line.gtin}` : ""}) e já ficará vinculado a este
        item para recebimento imediato no estoque.
      </p>
      <button disabled={locked}>Cadastrar e vincular à nota</button>
    </WorkspaceForm>
  );
}

function parseOptionalCents(raw: string): number | undefined {
  const clean = raw.trim().replace(",", ".");
  if (!clean) return undefined;
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(clean))
    throw Error("Informe o custo unitário em reais (ex: 12,50).");
  const [whole, frac = ""] = clean.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

function PurchaseReceiveForm({
  purchaseId,
  line,
  reviewRevision,
  product,
  locked,
  form,
  submit,
}: {
  purchaseId: string;
  line: FiscalPurchaseLine;
  reviewRevision: number;
  product: Detail["products"][number];
  locked: boolean;
  form: FormHandler;
  submit: Submit;
}) {
  const [commercialQty, setCommercialQty] = useState(line.remainingCommercial);
  const [factor, setFactor] = useState(
    line.unit.toUpperCase() === product.unit ? "1" : "",
  );
  const preview =
    /^\d+(?:\.\d{1,4})?$/.test(commercialQty) &&
    /^\d+(?:\.\d{1,6})?$/.test(factor)
      ? (Number(commercialQty) * Number(factor)).toLocaleString("pt-BR", {
          maximumFractionDigits: 3,
        })
      : "—";

  return (
    <WorkspaceForm
      onSubmit={form(async (data) => {
        const qty = String(data.get("commercialQuantity")).trim().replace(",", ".");
        const conv = String(data.get("conversionFactor")).trim().replace(",", ".");
        const costCents = parseOptionalCents(String(data.get("unitCost") ?? ""));
        await submit({
          type: "fiscal.purchaseReceive",
          purchaseId,
          line: line.number,
          expectedReviewRevision: reviewRevision,
          expectedReceivedCommercial: line.receivedCommercial,
          commercialQuantity: qty,
          conversionFactor: conv,
          ...(costCents !== undefined ? { unitCostCents: costCents } : {}),
          reason: String(data.get("reason")),
        });
      })}
    >
      <p>
        Item: {line.description} · Saldo restante na nota:{" "}
        {line.remainingCommercial} {line.unit} → Estoque em {product.name} (
        {product.unit})
      </p>
      <label>
        Quantidade comercial recebida ({line.unit})
        <input
          name="commercialQuantity"
          type="text"
          value={commercialQty}
          onChange={(e) => setCommercialQty(e.target.value)}
          required
        />
      </label>
      <label>
        Fator de conversão ({product.unit} por {line.unit})
        <input
          name="conversionFactor"
          type="text"
          value={factor}
          onChange={(e) => setFactor(e.target.value)}
          placeholder={line.unit.toUpperCase() === product.unit ? "1" : "Ex: 12"}
          required
        />
      </label>
      <p className="muted">
        Entrada prevista no estoque: {preview} {product.unit}
      </p>
      {field(
        `Custo unitário por ${product.unit} (R$, opcional)`,
        "unitCost",
        "text",
        line.unit.toUpperCase() === product.unit
          ? formatUnitValue(line.unitValue)
          : "",
        false,
      )}
      {field(
        "Observação do recebimento",
        "reason",
        "text",
        `Recebimento NF-e item ${line.number}`,
      )}
      <button disabled={locked}>Confirmar recebimento</button>
    </WorkspaceForm>
  );
}
