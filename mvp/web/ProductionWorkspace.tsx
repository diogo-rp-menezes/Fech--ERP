import { useEffect, useMemo, useState, type FormEvent } from "react";
import { businessDate, lineTotal } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import type { Product, State } from "../shared/views.js";
import {
  calcPlannedMilli,
  formatOpNumber,
  PRODUCTION_STATUS_LABELS,
  type ProductionListResponse,
  type ProductionOrderDetailResponse,
  type ProductionOrderRow,
  type ProductionStatus,
} from "../shared/production.js";
import { api, brl, decimal, formatDateBr } from "./api.js";
import { TaskWindow } from "./Workspace.js";

function fmtQty(milli: number, unit: string): string {
  const n = milli / 1000;
  return `${n.toLocaleString("pt-BR", {
    minimumFractionDigits: unit === "UN" ? 0 : 3,
    maximumFractionDigits: unit === "UN" ? 0 : 3,
  })} ${unit}`;
}

function milliToInput(milli: number, unit: string): string {
  if (unit === "UN") return String(Math.round(milli / 1000));
  return (milli / 1000).toFixed(3).replace(".", ",");
}

function statusBadgeClass(status: ProductionStatus): string {
  if (status === "em_producao") return "stock-warn-badge";
  if (status === "concluida") return "nfce-badge-ok";
  if (status === "estornada") return "payable-badge-danger";
  return "payable-badge-muted";
}

export function ProductionWorkspace({
  state,
  active,
  locked,
  submit,
}: {
  state: State;
  active: boolean;
  locked: boolean;
  submit: (command: Command) => Promise<boolean>;
}) {
  const role = state.actor.role;
  const isManager = role === "Gerente";
  const canOperate = role === "Gerente" || role === "Cozinha";
  const today = businessDate(new Date());

  const [fromDate, setFromDate] = useState(`${today.slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(today);
  const [productFilter, setProductFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | ProductionStatus>(
    "all",
  );

  const [listData, setListData] = useState<ProductionListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const [createOpen, setCreateOpen] = useState(false);
  const [completingOp, setCompletingOp] = useState<ProductionOrderRow | null>(
    null,
  );
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailData, setDetailData] =
    useState<ProductionOrderDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const recipeByProduct = useMemo(() => {
    const map = new Map<
      string,
      Array<{ component_id: string; quantity: string }>
    >();
    for (const r of state.recipes) {
      const list = map.get(r.product_id) ?? [];
      list.push({ component_id: r.component_id, quantity: r.quantity });
      map.set(r.product_id, list);
    }
    return map;
  }, [state.recipes]);

  const producibleProducts = useMemo(
    () =>
      state.products.filter(
        (p) =>
          p.active &&
          p.kind === "preparado" &&
          p.stock_control &&
          (recipeByProduct.get(p.id)?.length ?? 0) > 0,
      ),
    [state.products, recipeByProduct],
  );

  const productById = useMemo(
    () => new Map(state.products.map((p) => [p.id, p])),
    [state.products],
  );

  useEffect(() => {
    if (!active) return;
    let obsolete = false;
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (productFilter) params.set("productId", productFilter);
    params.set("status", statusFilter);

    void api<ProductionListResponse>(`production?${params.toString()}`)
      .then((res) => {
        if (!obsolete) setListData(res);
      })
      .catch((e) => {
        if (!obsolete)
          setError(
            e instanceof Error
              ? e.message
              : "Falha ao carregar ordens de produção.",
          );
      })
      .finally(() => {
        if (!obsolete) setLoading(false);
      });
    return () => {
      obsolete = true;
    };
  }, [
    active,
    fromDate,
    toDate,
    productFilter,
    statusFilter,
    state.revision,
    reloadTick,
  ]);

  useEffect(() => {
    if (!detailId) {
      setDetailData(null);
      return;
    }
    let obsolete = false;
    setDetailLoading(true);
    void api<ProductionOrderDetailResponse>(`production/${detailId}`)
      .then((res) => {
        if (!obsolete) setDetailData(res);
      })
      .catch((e) => {
        if (!obsolete)
          setError(
            e instanceof Error
              ? e.message
              : "Falha ao carregar detalhes da OP.",
          );
      })
      .finally(() => {
        if (!obsolete) setDetailLoading(false);
      });
    return () => {
      obsolete = true;
    };
  }, [detailId, state.revision, reloadTick]);

  const summary = listData?.summary;
  const rows = listData?.rows ?? [];

  return (
    <div className="payables-workspace">
      {/* KPIs */}
      <div className="payables-kpi-grid">
        <button
          type="button"
          className={`bento-card payables-kpi-card${(summary?.inProgressOrdersCount ?? 0) > 0 ? " payables-kpi-warn" : ""}${statusFilter === "em_producao" ? " is-selected" : ""}`}
          onClick={() => setStatusFilter("em_producao")}
        >
          <span className="bento-eyebrow">EM PRODUÇÃO</span>
          <strong className="payables-kpi-val">
            {summary?.inProgressOrdersCount ?? 0}
          </strong>
          <span className="muted">Aguardando confirmação de entrega</span>
        </button>

        <button
          type="button"
          className={`bento-card payables-kpi-card${statusFilter === "concluida" ? " is-selected" : ""}`}
          onClick={() => setStatusFilter("concluida")}
        >
          <span className="bento-eyebrow">CONCLUÍDAS</span>
          <strong className="payables-kpi-val">
            {summary?.activeOrdersCount ?? 0}
          </strong>
          <span className="muted">
            {summary?.reversedOrdersCount ?? 0} estornada(s) ·{" "}
            {summary?.cancelledOrdersCount ?? 0} cancelada(s)
          </span>
        </button>

        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">ENTREGUE / PERDAS</span>
          <strong className="payables-kpi-val">
            {((summary?.totalProducedUnitsMilli ?? 0) / 1000).toLocaleString(
              "pt-BR",
              { maximumFractionDigits: 3 },
            )}
          </strong>
          <span className="muted">
            {(summary?.totalLossUnitsMilli ?? 0) > 0
              ? `Perda: ${((summary?.totalLossUnitsMilli ?? 0) / 1000).toLocaleString("pt-BR")} (${brl(summary?.totalLossCostCents ?? 0)})`
              : "Sem perdas registradas"}
          </span>
        </div>

        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">CUSTO ACABADO</span>
          <strong className="payables-kpi-val">
            {brl(summary?.totalGoodCostCents ?? 0)}
          </strong>
          <span className="muted">
            Total insumos: {brl(summary?.totalProductionCostCents ?? 0)}
          </span>
        </div>
      </div>

      {/* Cabeçalho e filtros */}
      <section className="bento-card payables-toolbar-card">
        <div className="bento-card-head">
          <div>
            <p className="bento-eyebrow">
              PRODUÇÃO EM LOTE · BLOCO K · CONTÁBIL
            </p>
            <h2>Ordens de Produção (OP)</h2>
          </div>
          {canOperate && (
            <button
              type="button"
              disabled={locked || producibleProducts.length === 0}
              onClick={() => setCreateOpen(true)}
            >
              + Nova Ordem de Produção
            </button>
          )}
        </div>

        {producibleProducts.length === 0 && (
          <p className="muted">
            Para lançar uma Ordem de Produção, cadastre um produto em{" "}
            <strong>Cadastros</strong> como tipo <strong>Preparado</strong>,
            marque <strong>Controlar estoque do produto</strong> e salve a{" "}
            <strong>Ficha técnica</strong> com seus insumos.
          </p>
        )}

        <div className="payables-filter-chips">
          {(
            [
              ["all", "Todas"],
              ["em_producao", "Em produção"],
              ["concluida", "Concluídas"],
              ["cancelada", "Canceladas"],
              ["estornada", "Estornadas"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`small ${statusFilter === key ? "" : "secondary"}`}
              onClick={() => setStatusFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="payables-filter-row">
          <label>
            <span>De</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </label>
          <label>
            <span>Até</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </label>
          <label>
            <span>Produto acabado</span>
            <select
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
            >
              <option value="">Todos</option>
              {producibleProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="success" role="status">
            {notice}
          </p>
        )}
      </section>

      {/* Tabela de OPs */}
      <section className="bento-card payables-table-card">
        <div className="reports-table-wrap">
          <table className="reports-table">
            <thead>
              <tr>
                <th>OP</th>
                <th>Data</th>
                <th>Produto Acabado / Lote</th>
                <th className="num">Previsto</th>
                <th className="num">Entregue / Perda</th>
                <th className="num">Custo Acabado</th>
                <th>Situação</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading && !rows.length && (
                <tr>
                  <td colSpan={8} className="empty">
                    Carregando ordens de produção…
                  </td>
                </tr>
              )}
              {!loading && !rows.length && (
                <tr>
                  <td colSpan={8} className="empty">
                    Nenhuma ordem de produção registrada neste período.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="mono">
                    <strong>{formatOpNumber(r.order_number)}</strong>
                  </td>
                  <td>{formatDateBr(r.production_date)}</td>
                  <td>
                    <strong>{r.product_name}</strong>
                    <div className="muted mono">
                      {r.batch_code || "Sem lote"}
                      {r.expires_at
                        ? ` · Val. ${formatDateBr(r.expires_at)}`
                        : ""}
                    </div>
                  </td>
                  <td className="num">
                    {fmtQty(r.planned_quantity_milli, r.product_unit)}
                  </td>
                  <td className="num">
                    {r.status === "em_producao" || r.status === "cancelada" ? (
                      <span className="muted">—</span>
                    ) : (
                      <>
                        <strong>
                          {fmtQty(r.quantity_milli, r.product_unit)}
                        </strong>
                        {r.loss_quantity_milli > 0 && (
                          <div>
                            <span className="payable-badge-danger">
                              Perda:{" "}
                              {fmtQty(r.loss_quantity_milli, r.product_unit)}
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </td>
                  <td className="num">
                    {r.status === "em_producao" || r.status === "cancelada" ? (
                      <span className="muted">—</span>
                    ) : (
                      <>
                        <strong>{brl(r.good_cost_cents)}</strong>
                        {r.loss_cost_cents > 0 && (
                          <div className="muted">
                            Perda: {brl(r.loss_cost_cents)}
                          </div>
                        )}
                      </>
                    )}
                  </td>
                  <td>
                    <span className={statusBadgeClass(r.status)}>
                      {PRODUCTION_STATUS_LABELS[r.status]}
                    </span>
                  </td>
                  <td>
                    <div className="row">
                      {canOperate && r.status === "em_producao" && (
                        <button
                          type="button"
                          className="small"
                          disabled={locked}
                          onClick={() => setCompletingOp(r)}
                        >
                          Finalizar entrega
                        </button>
                      )}
                      <button
                        type="button"
                        className="secondary small"
                        onClick={() => setDetailId(r.id)}
                      >
                        Detalhes
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal 1: Abrir OP (em_producao) */}
      <CreateProductionModal
        open={createOpen}
        products={producibleProducts}
        productById={productById}
        recipeByProduct={recipeByProduct}
        today={today}
        locked={locked}
        onClose={() => setCreateOpen(false)}
        submit={submit}
        onCreated={(msg) => {
          setCreateOpen(false);
          setNotice(msg);
          setReloadTick((n) => n + 1);
        }}
      />

      {/* Modal 2: Finalizar entrega / Apontar perda */}
      <CompleteProductionModal
        op={completingOp}
        productById={productById}
        recipeByProduct={recipeByProduct}
        locked={locked}
        onClose={() => setCompletingOp(null)}
        submit={submit}
        onCompleted={(msg) => {
          setCompletingOp(null);
          setNotice(msg);
          setReloadTick((n) => n + 1);
        }}
      />

      {/* Modal 3: Detalhes, Cancelamento e Estorno */}
      <ProductionDetailModal
        open={!!detailId}
        loading={detailLoading}
        detail={detailData}
        isManager={isManager}
        canOperate={canOperate}
        locked={locked}
        onClose={() => setDetailId(null)}
        onOpenComplete={(op) => {
          setDetailId(null);
          setCompletingOp(op);
        }}
        submit={submit}
        onChanged={(msg) => {
          setNotice(msg);
          setReloadTick((n) => n + 1);
        }}
      />
    </div>
  );
}

function CreateProductionModal({
  open,
  products,
  productById,
  recipeByProduct,
  today,
  locked,
  onClose,
  submit,
  onCreated,
}: {
  open: boolean;
  products: Product[];
  productById: Map<string, Product>;
  recipeByProduct: Map<
    string,
    Array<{ component_id: string; quantity: string }>
  >;
  today: string;
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onCreated: (msg: string) => void;
}) {
  const [productId, setProductId] = useState("");
  const [productionDate, setProductionDate] = useState(today);
  const [plannedRaw, setPlannedRaw] = useState("10");
  const [batchCode, setBatchCode] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setProductId(products[0]?.id ?? "");
    setProductionDate(today);
    setPlannedRaw("10");
    setBatchCode("");
    setExpiresAt("");
    setNotes("");
    setFormError("");
  }, [open, products, today]);

  const selectedProduct = productById.get(productId);
  const plannedMilli = useMemo(() => {
    try {
      const n = decimal(plannedRaw || "0", 3);
      return n > 0 ? n : 0;
    } catch {
      return 0;
    }
  }, [plannedRaw]);

  const previewIngredients = useMemo(() => {
    if (!selectedProduct || plannedMilli <= 0) return [];
    const parts = recipeByProduct.get(selectedProduct.id) ?? [];
    return parts.map((part) => {
      const comp = productById.get(part.component_id);
      const recipeMilli = Math.round(Number(part.quantity) * 1000);
      const neededMilli = calcPlannedMilli(recipeMilli, plannedMilli);
      const stockMilli = comp ? Math.round(Number(comp.quantity) * 1000) : 0;
      return {
        componentId: part.component_id,
        name: comp?.name ?? "Insumo",
        unit: comp?.unit ?? "UN",
        neededMilli,
        stockMilli,
        insufficient: neededMilli > stockMilli,
      };
    });
  }, [selectedProduct, plannedMilli, recipeByProduct, productById]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!selectedProduct || plannedMilli <= 0) {
      setFormError("Informe uma quantidade prevista válida.");
      return;
    }
    try {
      setSubmitting(true);
      await submit({
        type: "production.create",
        productId: selectedProduct.id,
        productionDate,
        plannedQuantityMilli: plannedMilli,
        batchCode: batchCode.trim() || undefined,
        expiresAt: expiresAt || null,
        notes: notes.trim() || undefined,
      });
      onCreated(
        `Ordem de produção aberta (${fmtQty(plannedMilli, selectedProduct.unit)} previsto de ${selectedProduct.name}). Clique em "Finalizar entrega" ao concluir o preparo.`,
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Falha ao abrir ordem de produção.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={open}
      title="Abrir Ordem de Produção"
      onClose={onClose}
      wide
    >
      <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="window-form-body stack">
          {formError && (
            <p className="error" role="alert">
              {formError}
            </p>
          )}
          <div className="payables-form-grid">
            <label className="payables-full-col">
              <span>Produto acabado *</span>
              <select
                required
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name} (Saldo atual: {p.quantity} {p.unit})
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>
                Quantidade prevista ({selectedProduct?.unit ?? "UN"}) *
              </span>
              <input
                required
                inputMode="decimal"
                value={plannedRaw}
                onChange={(e) => setPlannedRaw(e.target.value)}
              />
            </label>
            <label>
              <span>Data de produção *</span>
              <input
                type="date"
                required
                value={productionDate}
                onChange={(e) => setProductionDate(e.target.value)}
              />
            </label>
            <label>
              <span>Código do lote (opcional)</span>
              <input
                maxLength={60}
                value={batchCode}
                onChange={(e) => setBatchCode(e.target.value)}
                placeholder={`LOTE-${productionDate.replaceAll("-", "")}`}
              />
            </label>
            <label>
              <span>Validade estimada (opcional)</span>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </label>
            <label className="payables-full-col">
              <span>Observações para a cozinha</span>
              <input
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Produção turno da manhã"
              />
            </label>
          </div>

          {previewIngredients.length > 0 && (
            <div>
              <strong>Previsão de insumos necessários</strong>
              <p className="muted">
                O estoque só será baixado ao clicar em{" "}
                <strong>Finalizar entrega</strong>, quando a quantidade real
                entregue e eventuais perdas forem confirmadas.
              </p>
              <table className="reports-table" style={{ marginTop: 6 }}>
                <thead>
                  <tr>
                    <th>Insumo</th>
                    <th className="num">Necessário</th>
                    <th className="num">Saldo Atual</th>
                  </tr>
                </thead>
                <tbody>
                  {previewIngredients.map((item) => (
                    <tr
                      key={item.componentId}
                      className={item.insufficient ? "payable-row-overdue" : ""}
                    >
                      <td>
                        <strong>{item.name}</strong>
                      </td>
                      <td className="num">
                        {fmtQty(item.neededMilli, item.unit)}
                      </td>
                      <td className="num">
                        {fmtQty(item.stockMilli, item.unit)}
                        {item.insufficient && (
                          <div>
                            <span className="payable-badge-danger">
                              Saldo abaixo do previsto
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="window-form-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="submit"
            disabled={locked || submitting || plannedMilli <= 0}
          >
            {submitting ? "Abrindo OP…" : "Abrir Ordem de Produção"}
          </button>
        </div>
      </form>
    </TaskWindow>
  );
}

function CompleteProductionModal({
  op,
  productById,
  recipeByProduct,
  locked,
  onClose,
  submit,
  onCompleted,
}: {
  op: ProductionOrderRow | null;
  productById: Map<string, Product>;
  recipeByProduct: Map<
    string,
    Array<{ component_id: string; quantity: string }>
  >;
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onCompleted: (msg: string) => void;
}) {
  const [deliveredRaw, setDeliveredRaw] = useState("");
  const [lossReason, setLossReason] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [notes, setNotes] = useState("");
  const [customConsumptions, setCustomConsumptions] = useState<
    Record<string, string>
  >({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!op) return;
    setDeliveredRaw(milliToInput(op.planned_quantity_milli, op.product_unit));
    setLossReason("");
    setExpiresAt(op.expires_at ?? "");
    setNotes(op.notes);
    setCustomConsumptions({});
    setFormError("");
  }, [op]);

  const plannedMilli = op?.planned_quantity_milli ?? 0;
  const deliveredMilli = useMemo(() => {
    try {
      const n = decimal(deliveredRaw || "0", 3);
      return n > 0 ? n : 0;
    } catch {
      return 0;
    }
  }, [deliveredRaw]);
  const exceedsPlanned = deliveredMilli > plannedMilli;
  const lossMilli = exceedsPlanned
    ? 0
    : Math.max(0, plannedMilli - deliveredMilli);
  const yieldPct =
    plannedMilli > 0 && !exceedsPlanned
      ? Math.round((deliveredMilli / plannedMilli) * 10000) / 100
      : 0;

  const explosion = useMemo(() => {
    if (!op || plannedMilli <= 0) return [];
    const parts = recipeByProduct.get(op.product_id) ?? [];
    return parts.map((part) => {
      const comp = productById.get(part.component_id);
      const recipeMilli = Math.round(Number(part.quantity) * 1000);
      const plannedCompMilli = calcPlannedMilli(recipeMilli, plannedMilli);
      const overrideRaw = customConsumptions[part.component_id];
      let actualMilli = plannedCompMilli;
      if (overrideRaw !== undefined && overrideRaw.trim() !== "") {
        try {
          const parsed = decimal(overrideRaw, 3);
          if (parsed > 0) actualMilli = parsed;
        } catch {
          // mantém previsto
        }
      }
      const stockMilli = comp ? Math.round(Number(comp.quantity) * 1000) : 0;
      const unitCostCents = comp?.cost_cents ?? 0;
      const totalCostCents = lineTotal(unitCostCents, actualMilli);
      return {
        componentId: part.component_id,
        name: comp?.name ?? "Insumo",
        unit: comp?.unit ?? "UN",
        plannedMilli: plannedCompMilli,
        actualMilli,
        stockMilli,
        insufficient: actualMilli > stockMilli,
        unitCostCents,
        totalCostCents,
      };
    });
  }, [op, plannedMilli, recipeByProduct, productById, customConsumptions]);

  const totalCostCents = explosion.reduce((s, e) => s + e.totalCostCents, 0);
  const goodCostCents =
    plannedMilli > 0 && deliveredMilli > 0 && !exceedsPlanned
      ? Math.round((totalCostCents * deliveredMilli) / plannedMilli)
      : 0;
  const lossCostCents = Math.max(0, totalCostCents - goodCostCents);
  const unitCostCents =
    deliveredMilli > 0 ? Math.round((goodCostCents * 1000) / deliveredMilli) : 0;
  const hasInsufficient = explosion.some((e) => e.insufficient);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!op) return;
    setFormError("");
    if (deliveredMilli <= 0) {
      setFormError("Informe uma quantidade entregue maior que zero.");
      return;
    }
    if (exceedsPlanned) {
      setFormError(
        "A quantidade entregue não pode ultrapassar a quantidade prevista da OP.",
      );
      return;
    }
    if (lossMilli > 0 && lossReason.trim().length < 5) {
      setFormError(
        "Informe o motivo da perda na produção (mínimo 5 caracteres).",
      );
      return;
    }
    if (hasInsufficient) {
      setFormError("Há insumos com saldo insuficiente em estoque.");
      return;
    }
    try {
      setSubmitting(true);
      await submit({
        type: "production.complete",
        productionOrderId: op.id,
        deliveredQuantityMilli: deliveredMilli,
        ...(lossMilli > 0 ? { lossReason: lossReason.trim() } : {}),
        expiresAt: expiresAt || null,
        notes: notes.trim(),
        consumptions: explosion.map((item) => ({
          componentId: item.componentId,
          actualQuantityMilli: item.actualMilli,
        })),
      });
      onCompleted(
        `${formatOpNumber(op.order_number)} finalizada: +${fmtQty(deliveredMilli, op.product_unit)} boas${lossMilli > 0 ? ` (${fmtQty(lossMilli, op.product_unit)} perda)` : ""} no estoque.`,
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Falha ao finalizar ordem de produção.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={!!op}
      title={
        op
          ? `Finalizar entrega · ${formatOpNumber(op.order_number)}`
          : "Finalizar entrega"
      }
      onClose={onClose}
      wide
    >
      {op && (
        <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="window-form-body stack">
            <div className="payables-summary-strip">
              <div>
                <strong>{op.product_name}</strong>
                <div className="muted mono">
                  {op.batch_code} · Aberta por {op.actor_name} em{" "}
                  {formatDateBr(op.production_date)}
                </div>
              </div>
              <div className="num">
                <span className="muted">Previsto na ordem</span>
                <div>
                  <strong>
                    {fmtQty(op.planned_quantity_milli, op.product_unit)}
                  </strong>
                </div>
              </div>
            </div>

            {formError && (
              <p className="error" role="alert">
                {formError}
              </p>
            )}

            <div className="payables-form-grid">
              <label>
                <span>
                  Quantidade boa entregue ({op.product_unit}) *
                </span>
                <input
                  required
                  inputMode="decimal"
                  value={deliveredRaw}
                  onChange={(e) => setDeliveredRaw(e.target.value)}
                />
              </label>
              <label>
                <span>Validade final (opcional)</span>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
              </label>

              {lossMilli > 0 && (
                <div className="payables-full-col payables-inline-box">
                  <strong>
                    Perda / refugo detectado:{" "}
                    {fmtQty(lossMilli, op.product_unit)} (Rendimento:{" "}
                    {yieldPct.toLocaleString("pt-BR")}%)
                  </strong>
                  <label>
                    <span>Motivo da perda (mín. 5 caracteres) *</span>
                    <input
                      required
                      minLength={5}
                      maxLength={500}
                      value={lossReason}
                      onChange={(e) => setLossReason(e.target.value)}
                      placeholder="Ex.: 1 unidade queimou no forno / caiu no chão"
                    />
                  </label>
                </div>
              )}

              <label className="payables-full-col">
                <span>Observações da entrega</span>
                <input
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
            </div>

            {explosion.length > 0 && (
              <div>
                <strong>Consumo real de insumos a baixar (K235)</strong>
                <table className="reports-table" style={{ marginTop: 8 }}>
                  <thead>
                    <tr>
                      <th>Insumo</th>
                      <th className="num">Previsto</th>
                      <th>Consumo Real</th>
                      <th className="num">Saldo Atual</th>
                      <th className="num">Custo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {explosion.map((item) => (
                      <tr
                        key={item.componentId}
                        className={
                          item.insufficient ? "payable-row-overdue" : ""
                        }
                      >
                        <td>
                          <strong>{item.name}</strong>
                        </td>
                        <td className="num">
                          {fmtQty(item.plannedMilli, item.unit)}
                        </td>
                        <td>
                          <input
                            type="text"
                            style={{ width: 96 }}
                            value={
                              customConsumptions[item.componentId] ??
                              milliToInput(item.plannedMilli, item.unit)
                            }
                            onChange={(e) =>
                              setCustomConsumptions((prev) => ({
                                ...prev,
                                [item.componentId]: e.target.value,
                              }))
                            }
                          />{" "}
                          <span className="muted">{item.unit}</span>
                        </td>
                        <td className="num">
                          {fmtQty(item.stockMilli, item.unit)}
                          {item.insufficient && (
                            <div>
                              <span className="payable-badge-danger">
                                Insuficiente
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="num">{brl(item.totalCostCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="payables-preview-box">
              <strong>Resumo Gerencial & Contábil</strong>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span>
                  Entrada no acabado:{" "}
                  <strong>{fmtQty(deliveredMilli, op.product_unit)}</strong>{" "}
                  (Rendimento: <strong>{yieldPct.toLocaleString("pt-BR")}%</strong>)
                </span>
                <span>
                  Custo unitário:{" "}
                  <strong>
                    {brl(unitCostCents)} / {op.product_unit}
                  </strong>
                </span>
              </div>
              <span className="muted">
                Partidas: <strong>D</strong> 1.1.04.03 Produtos Acabados (
                {brl(goodCostCents)})
                {lossCostCents > 0 && (
                  <>
                    {" · "}
                    <strong>D</strong> 3.2.02 Perdas na Produção (
                    {brl(lossCostCents)})
                  </>
                )}
                {" · "}
                <strong>C</strong> 1.1.04.02 Insumos ({brl(totalCostCents)})
              </span>
            </div>
          </div>
          <div className="window-form-actions">
            <button type="button" className="secondary" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                locked ||
                submitting ||
                hasInsufficient ||
                deliveredMilli <= 0 ||
                exceedsPlanned
              }
            >
              {submitting
                ? "Finalizando…"
                : "Confirmar entrega e baixar estoque"}
            </button>
          </div>
        </form>
      )}
    </TaskWindow>
  );
}

function ProductionDetailModal({
  open,
  loading,
  detail,
  isManager,
  canOperate,
  locked,
  onClose,
  onOpenComplete,
  submit,
  onChanged,
}: {
  open: boolean;
  loading: boolean;
  detail: ProductionOrderDetailResponse | null;
  isManager: boolean;
  canOperate: boolean;
  locked: boolean;
  onClose: () => void;
  onOpenComplete: (op: ProductionOrderRow) => void;
  submit: (command: Command) => Promise<boolean>;
  onChanged: (msg: string) => void;
}) {
  const [actionMode, setActionMode] = useState<"none" | "cancel" | "reverse">(
    "none",
  );
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setActionMode("none");
    setReason("");
    setError("");
  }, [detail?.order.id, open]);

  const op = detail?.order;

  async function confirmAction(e: FormEvent) {
    e.preventDefault();
    if (!op) return;
    setError("");
    try {
      setBusy(true);
      if (actionMode === "cancel") {
        await submit({
          type: "production.cancel",
          productionOrderId: op.id,
          reason: reason.trim(),
        });
        onChanged(`${formatOpNumber(op.order_number)} cancelada.`);
      } else if (actionMode === "reverse") {
        await submit({
          type: "production.reverse",
          productionOrderId: op.id,
          reason: reason.trim(),
        });
        onChanged(`${formatOpNumber(op.order_number)} estornada com sucesso.`);
      }
      setActionMode("none");
      setReason("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Falha ao executar ação na ordem de produção.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <TaskWindow
      open={open}
      title={
        op ? `Detalhes · ${formatOpNumber(op.order_number)}` : "Detalhes da OP"
      }
      onClose={onClose}
      wide
      confirmDiscard={false}
    >
      {loading && <p className="muted">Carregando detalhes…</p>}
      {!loading && op && detail && (
        <div className="stack">
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="payables-detail-grid">
            <div>
              <span className="bento-eyebrow">PRODUTO ACABADO (K230)</span>
              <div>
                <strong>{op.product_name}</strong>
              </div>
              <div className="muted mono">
                NCM {op.product_ncm || "—"} · Previsto:{" "}
                {fmtQty(op.planned_quantity_milli, op.product_unit)}
              </div>
              {(op.status === "concluida" || op.status === "estornada") && (
                <div className="muted mono">
                  Entregue: {fmtQty(op.quantity_milli, op.product_unit)}
                  {op.loss_quantity_milli > 0
                    ? ` · Perda: ${fmtQty(op.loss_quantity_milli, op.product_unit)} (${op.yield_pct.toLocaleString("pt-BR")}%)`
                    : ""}
                </div>
              )}
            </div>
            <div>
              <span className="bento-eyebrow">LOTE / DATAS</span>
              <div className="mono">{op.batch_code || "—"}</div>
              <div className="muted">
                Prod.: {formatDateBr(op.production_date)}
                {op.expires_at ? ` · Val.: ${formatDateBr(op.expires_at)}` : ""}
              </div>
            </div>
            <div>
              <span className="bento-eyebrow">CUSTOS</span>
              {op.status === "em_producao" || op.status === "cancelada" ? (
                <div className="muted">Apurado ao finalizar</div>
              ) : (
                <>
                  <div>
                    Acabado: <strong>{brl(op.good_cost_cents)}</strong>
                  </div>
                  <div className="muted">
                    Unitário: {brl(op.unit_cost_cents)} / {op.product_unit}
                  </div>
                </>
              )}
            </div>
            <div>
              <span className="bento-eyebrow">SITUAÇÃO</span>
              <div>
                <span className={statusBadgeClass(op.status)}>
                  {PRODUCTION_STATUS_LABELS[op.status]}
                </span>
              </div>
              <div className="muted">Aberta por: {op.actor_name}</div>
              {op.completed_by_name && (
                <div className="muted">
                  Finalizada por: {op.completed_by_name}
                </div>
              )}
            </div>
          </div>

          {op.loss_quantity_milli > 0 && (
            <p className="error">
              Perda registrada: {fmtQty(op.loss_quantity_milli, op.product_unit)}{" "}
              ({brl(op.loss_cost_cents)}) — {op.loss_reason}
            </p>
          )}
          {op.notes && <p className="muted">Obs.: {op.notes}</p>}
          {op.status === "cancelada" && (
            <p className="error">
              Cancelada em{" "}
              {op.cancelled_at
                ? new Date(op.cancelled_at).toLocaleString("pt-BR")
                : ""}{" "}
              por {op.cancelled_by_name} — {op.cancel_reason}
            </p>
          )}
          {op.reversed_at && (
            <p className="error">
              Estornada em {new Date(op.reversed_at).toLocaleString("pt-BR")}{" "}
              por {op.reversed_by_name} — {op.reversal_reason}
            </p>
          )}

          {(op.status === "concluida" || op.status === "estornada") && (
            <>
              <div className="payables-preview-box">
                <strong>Espelho Contábil (Reclassificação de Estoque)</strong>
                <div>
                  <strong>D</strong> {detail.accounting.debitAccount} ·{" "}
                  <strong>{brl(detail.accounting.goodAmountCents)}</strong>
                </div>
                {detail.accounting.lossAmountCents > 0 && (
                  <div>
                    <strong>D</strong> {detail.accounting.lossDebitAccount} ·{" "}
                    <strong>{brl(detail.accounting.lossAmountCents)}</strong>
                  </div>
                )}
                <div>
                  <strong>C</strong> {detail.accounting.creditAccount} ·{" "}
                  <strong>{brl(detail.accounting.amountCents)}</strong>
                </div>
                <span className="muted">{detail.accounting.description}</span>
              </div>

              <div>
                <h3>Insumos Consumidos (K235)</h3>
                <table className="reports-table">
                  <thead>
                    <tr>
                      <th>Insumo</th>
                      <th>NCM</th>
                      <th className="num">Previsto</th>
                      <th className="num">Consumido Real</th>
                      <th className="num">Custo Unit.</th>
                      <th className="num">Custo Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.consumptions.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.component_name}</strong>
                        </td>
                        <td className="mono">{c.component_ncm || "—"}</td>
                        <td className="num">
                          {fmtQty(c.planned_quantity_milli, c.component_unit)}
                        </td>
                        <td className="num">
                          <strong>
                            {fmtQty(c.actual_quantity_milli, c.component_unit)}
                          </strong>
                        </td>
                        <td className="num">{brl(c.unit_cost_cents)}</td>
                        <td className="num">
                          <strong>{brl(c.total_cost_cents)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {actionMode === "none" && (
            <div className="row">
              {canOperate && op.status === "em_producao" && (
                <>
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => onOpenComplete(op)}
                  >
                    Finalizar entrega
                  </button>
                  <button
                    type="button"
                    className="danger"
                    disabled={locked}
                    onClick={() => setActionMode("cancel")}
                  >
                    Cancelar OP
                  </button>
                </>
              )}
              {isManager && op.status === "concluida" && (
                <button
                  type="button"
                  className="danger"
                  disabled={locked}
                  onClick={() => setActionMode("reverse")}
                >
                  Estornar Ordem de Produção
                </button>
              )}
            </div>
          )}

          {actionMode !== "none" && (
            <form
              className="payables-inline-box"
              onSubmit={(e) => void confirmAction(e)}
            >
              <strong>
                {actionMode === "cancel"
                  ? `Confirmar cancelamento da ${formatOpNumber(op.order_number)}`
                  : `Confirmar estorno da ${formatOpNumber(op.order_number)}`}
              </strong>
              <p className="muted">
                {actionMode === "cancel"
                  ? "A ordem será cancelada sem movimentar estoque."
                  : `Retira ${fmtQty(op.quantity_milli, op.product_unit)} do estoque de ${op.product_name} e devolve todos os insumos consumidos ao estoque.`}
              </p>
              <label>
                <span>Motivo (mín. 5 caracteres)</span>
                <input
                  required
                  minLength={5}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ex.: Ordem aberta por engano"
                />
              </label>
              <div className="row">
                <button
                  type="button"
                  className="secondary small"
                  onClick={() => setActionMode("none")}
                >
                  Voltar
                </button>
                <button type="submit" className="danger small" disabled={busy}>
                  {busy
                    ? "Processando…"
                    : actionMode === "cancel"
                      ? "Confirmar cancelamento"
                      : "Confirmar estorno"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </TaskWindow>
  );
}
