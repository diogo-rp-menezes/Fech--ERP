import { useEffect, useMemo, useRef, useState } from "react";
import {
  countedTime,
  inventoryClock,
  type InventoryClock,
} from "../shared/inventory-clock.js";
import type { Product } from "../shared/views.js";
import type {
  InventoryCount,
  InventoryView,
  StockMovement,
} from "../shared/inventory.js";
import type { Command } from "../shared/commands.js";
import type { Submit } from "./components.js";
import { api, decimal } from "./api.js";
import { useWindowEditState } from "./Workspace.js";
import { LookupControl, LookupModal } from "./LookupModal.js";

type Draft = {
  count: InventoryCount;
  quantity: string;
  countedAt: string | null;
  offsetMs: number;
  deviceTime: number;
};

type FilterGroup =
  | "all"
  | "entradas"
  | "vendas"
  | "producao"
  | "inventario"
  | "ajustes"
  | "unificacao";

type BadgeTone = "in" | "out" | "neutral" | "warn" | "purple";

type KindMeta = {
  label: string;
  tone: BadgeTone;
  group: Exclude<FilterGroup, "all">;
};

const KIND_META: Record<string, KindMeta> = {
  entrada: { label: "Entrada", tone: "in", group: "entradas" },
  saldo_inicial: { label: "Saldo inicial", tone: "in", group: "entradas" },
  estorno_entrada: { label: "Estorno NF-e", tone: "out", group: "entradas" },
  venda: { label: "Venda", tone: "out", group: "vendas" },
  receita: { label: "Venda (ficha)", tone: "out", group: "vendas" },
  producao_entrada: { label: "Produção OP", tone: "in", group: "producao" },
  producao_consumo: { label: "Consumo OP", tone: "out", group: "producao" },
  estorno_producao_entrada: {
    label: "Estorno OP",
    tone: "out",
    group: "producao",
  },
  estorno_producao_consumo: {
    label: "Estorno insumo OP",
    tone: "in",
    group: "producao",
  },
  inventario: { label: "Inventário", tone: "neutral", group: "inventario" },
  contagem: { label: "Ajuste saldo", tone: "neutral", group: "ajustes" },
  perda: { label: "Perda", tone: "warn", group: "ajustes" },
  unificacao_entrada: {
    label: "Unificação (+)",
    tone: "purple",
    group: "unificacao",
  },
  unificacao_saida: {
    label: "Unificação (-)",
    tone: "purple",
    group: "unificacao",
  },
};

const FILTER_OPTIONS: { id: FilterGroup; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "entradas", label: "Entradas" },
  { id: "vendas", label: "Vendas" },
  { id: "producao", label: "Produção" },
  { id: "inventario", label: "Inventário" },
  { id: "ajustes", label: "Perdas / Ajustes" },
  { id: "unificacao", label: "Unificação" },
];

function getKindMeta(kind: string): KindMeta {
  return (
    KIND_META[kind] ?? {
      label: kind.replace(/_/g, " "),
      tone: "neutral",
      group: "ajustes",
    }
  );
}

function formatQty(milli: number, unit?: string): string {
  const isWholeUn = unit === "UN" && milli % 1000 === 0;
  return (milli / 1000).toLocaleString("pt-BR", {
    minimumFractionDigits: isWholeUn ? 0 : 3,
    maximumFractionDigits: isWholeUn ? 0 : 3,
  });
}

function formatSignedQty(milli: number, unit?: string): string {
  const prefix = milli > 0 ? "+" : "";
  return `${prefix}${formatQty(milli, unit)}`;
}

function formatMoney(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

const formatTime = (value: string) => new Date(value).toLocaleString("pt-BR");

export function InventoryWorkspace({
  products,
  actorId,
  submit,
  revision,
}: {
  products: Product[];
  actorId: string;
  submit: Submit;
  revision: number;
}) {
  const [showInactive, setShowInactive] = useState(false);
  const allStock = products.filter((p) => p.stock_control);
  const inactiveCount = allStock.filter((p) => !p.active).length;
  const selectable = showInactive
    ? allStock
    : allStock.filter((p) => p.active);
  const [productId, setProductId] = useState(selectable[0]?.id ?? "");
  const [lookupOpen, setLookupOpen] = useState(false);
  const selectRef = useRef<HTMLSelectElement>(null);
  const product = selectable.find((p) => p.id === productId) ?? selectable[0];

  return (
    <div className="inventory-workspace">
      <div className="inv-selector-bar">
        <div className="inv-selector-head">
          <span className="inv-selector-title">Produto do estoque</span>
          {inactiveCount > 0 && (
            <label className="inv-inactive-toggle">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
              />
              <span>Mostrar inativos ({inactiveCount})</span>
            </label>
          )}
        </div>
        <LookupControl
          title="Produto do estoque"
          disabled={!selectable.length}
          onOpen={() => setLookupOpen(true)}
        >
          <select
            ref={selectRef}
            aria-label="Produto do estoque"
            value={product?.id ?? ""}
            onChange={(e) => setProductId(e.target.value)}
          >
            {selectable.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name}
                {!p.active ? " (Inativo)" : ""}
              </option>
            ))}
          </select>
        </LookupControl>
      </div>

      <LookupModal
        open={lookupOpen}
        title="Consultar produto do estoque (F2)"
        placeholder="Buscar por código, barras ou nome…"
        selectedValue={product?.id ?? ""}
        items={selectable.map((p) => ({
          value: p.id,
          code: p.code,
          label: p.active ? p.name : `${p.name} (Inativo)`,
          meta: `${formatQty(Math.round(Number(p.quantity) * 1000), p.unit)} ${p.unit}`,
          searchText: `${p.code} ${p.name} ${(p.barcodes ?? []).map((b) => `${b.barcode} ${b.label}`).join(" ")}`,
        }))}
        onSelect={(val) => setProductId(val)}
        onClose={() => {
          setLookupOpen(false);
          requestAnimationFrame(() => selectRef.current?.focus());
        }}
      />

      {product ? (
        <ProductInventory
          key={actorId + product.id}
          product={product}
          actorId={actorId}
          submit={submit}
          revision={revision}
        />
      ) : (
        <div className="inv-empty-state">
          Cadastre um produto com controle de estoque para acompanhar saldo e
          movimentos.
        </div>
      )}
    </div>
  );
}

function ProductInventory({
  product,
  actorId,
  submit,
  revision,
}: {
  product: Product;
  actorId: string;
  submit: Submit;
  revision: number;
}) {
  const key = "fecho:inventory:" + actorId + ":" + product.id;
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [storedDraft, setDraft] = useState<Draft | null>(() => {
    try {
      const saved = localStorage.getItem(key);
      if (!saved) return null;
      const parsed = JSON.parse(saved) as Draft;
      if (
        parsed.count.product_id !== product.id ||
        typeof parsed.quantity !== "string" ||
        !Number.isFinite(parsed.offsetMs) ||
        !Number.isFinite(parsed.deviceTime)
      )
        throw Error("Rascunho inválido.");
      return parsed;
    } catch {
      return null;
    }
  });
  const [view, setView] = useState<InventoryView | null>(null);
  const [ledger, setLedger] = useState<StockMovement[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [showHelp, setShowHelp] = useState(false);

  // Quick adjust / loss inline drawer
  const [quickAdjustOpen, setQuickAdjustOpen] = useState(false);
  const [adjustKind, setAdjustKind] = useState<"perda" | "contagem">("perda");
  const [adjustQty, setAdjustQty] = useState("");
  const [adjustReason, setAdjustReason] = useState("");

  // Ledger filters
  const [filterGroup, setFilterGroup] = useState<FilterGroup>("all");
  const [searchText, setSearchText] = useState("");

  const clock = useRef<InventoryClock | null>(null);
  const edited = useWindowEditState();

  const count = view
    ? (view.counts.find(
        (c) => c.status === "counting" || c.status === "recorded",
      ) ?? null)
    : storedDraft?.count.status === "counting"
      ? storedDraft.count
      : null;
  const draft = storedDraft?.count.id === count?.id ? storedDraft : null;
  const applied = view?.counts.find((c) => c.status === "applied");

  // KPI calculations
  const currentMilli = Math.round(Number(product.quantity) * 1000);
  const minMilli = Math.round(Number(product.minimum_quantity) * 1000);
  const costCents = product.cost_cents ?? 0;
  const totalValueCents = Math.round((currentMilli / 1000) * costCents);
  const stockStatus: "zero" | "low" | "ok" =
    currentMilli <= 0
      ? "zero"
      : minMilli > 0 && currentMilli <= minMilli
        ? "low"
        : "ok";

  // Quick adjust live preview
  const quickAdjustPreview = useMemo(() => {
    const trimmed = adjustQty.trim();
    if (!trimmed) return null;
    try {
      const parsed = decimal(trimmed, 3);
      if (parsed < 0) return null;
      if (product.unit === "UN" && parsed % 1000 !== 0) {
        return { error: "Produto em UN exige quantidade inteira." };
      }
      const resulting =
        adjustKind === "perda" ? currentMilli - parsed : parsed;
      const delta = resulting - currentMilli;
      return { parsed, resulting, delta, error: null };
    } catch {
      return { error: "Informe uma quantidade válida." };
    }
  }, [adjustQty, adjustKind, currentMilli, product.unit]);

  // Filter counts and filtered ledger
  const groupCounts = useMemo(() => {
    const counts: Record<FilterGroup, number> = {
      all: ledger.length,
      entradas: 0,
      vendas: 0,
      producao: 0,
      inventario: 0,
      ajustes: 0,
      unificacao: 0,
    };
    for (const m of ledger) {
      counts[getKindMeta(m.kind).group] += 1;
    }
    return counts;
  }, [ledger]);

  const filteredLedger = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return ledger.filter((m) => {
      const meta = getKindMeta(m.kind);
      if (filterGroup !== "all" && meta.group !== filterGroup) return false;
      if (!q) return true;
      const haystack = [
        meta.label,
        m.kind,
        m.reason,
        m.actor_name ?? "",
        m.order_id ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [ledger, filterGroup, searchText]);

  async function refresh() {
    const [counts, movements] = await Promise.all([
      api<InventoryView>(`inventory?productId=${product.id}`),
      api<{ movements: StockMovement[]; nextBefore: number | null }>(
        `stock/ledger?productId=${product.id}`,
      ),
    ]);
    setView(counts);
    setLedger(movements.movements);
    setNext(movements.nextBefore);
    return counts;
  }

  useEffect(() => {
    let active = true;
    void refresh().catch(() => {
      if (active)
        setError(
          "Servidor indisponível. O rascunho local continua disponível.",
        );
    });
    return () => {
      active = false;
    };
  }, [revision]);

  function save(nextDraft: Draft) {
    if (storedDraft && storedDraft.count.id !== nextDraft.count.id)
      localStorage.setItem(
        key + ":history:" + storedDraft.count.id,
        JSON.stringify(storedDraft),
      );
    localStorage.setItem(key, JSON.stringify(nextDraft));
    setDraft(nextDraft);
    edited?.(false);
  }

  async function act(action: () => Promise<void> | void) {
    setBusy(true);
    setError("");
    setSuccessMsg("");
    try {
      await action();
      edited?.(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operação não concluída.");
    } finally {
      setBusy(false);
    }
  }

  async function command(value: Command) {
    if (!(await submit(value))) throw Error("Operação não confirmada.");
    return refresh();
  }

  function saveCount() {
    if (!draft || !count) throw Error("Inicie uma contagem conectada.");
    const quantity = decimal(draft.quantity, 3);
    if (count.unit === "UN" && quantity % 1000 !== 0)
      throw Error("Informe quantidade inteira em UN.");
    save({
      ...draft,
      countedAt: countedTime(clock.current, Date.now(), performance.now()),
    });
  }

  const activeStep: 1 | 2 | 3 = !count
    ? 1
    : count.status === "recorded"
      ? 3
      : draft?.countedAt
        ? 2
        : 1;

  return (
    <div className="inventory-body">
      {/* Bloco 1: Faixa de KPIs do produto */}
      <div className="inv-kpi-grid">
        <div className="inv-kpi-card">
          <div className="inv-kpi-top">
            <span className="inv-kpi-label">SALDO ATUAL</span>
            {stockStatus === "zero" ? (
              <span className="inv-status-pill inv-status-danger">Zerado</span>
            ) : stockStatus === "low" ? (
              <span className="inv-status-pill inv-status-warn">
                Abaixo do mín.
              </span>
            ) : (
              <span className="inv-status-pill inv-status-ok">Normal</span>
            )}
          </div>
          <strong className="inv-kpi-value">
            {formatQty(currentMilli, product.unit)}{" "}
            <span className="inv-kpi-unit">{product.unit}</span>
          </strong>
        </div>

        <div className="inv-kpi-card">
          <span className="inv-kpi-label">ESTOQUE MÍNIMO</span>
          <strong className="inv-kpi-value">
            {minMilli > 0 ? (
              <>
                {formatQty(minMilli, product.unit)}{" "}
                <span className="inv-kpi-unit">{product.unit}</span>
              </>
            ) : (
              <span className="inv-kpi-muted">Não definido</span>
            )}
          </strong>
        </div>

        <div className="inv-kpi-card">
          <span className="inv-kpi-label">CUSTO MÉDIO</span>
          <strong className="inv-kpi-value">
            {formatMoney(costCents)}
            <span className="inv-kpi-unit"> / {product.unit}</span>
          </strong>
        </div>

        <div className="inv-kpi-card">
          <span className="inv-kpi-label">VALOR EM ESTOQUE</span>
          <strong className="inv-kpi-value">
            {formatMoney(Math.max(0, totalValueCents))}
          </strong>
        </div>
      </div>

      {error && (
        <p role="alert" className="notice inv-alert">
          {error}
        </p>
      )}
      {successMsg && (
        <p role="status" className="inv-success-banner">
          {successMsg}
        </p>
      )}
      {storedDraft && count && storedDraft.count.id !== count.id && (
        <p role="alert" className="notice inv-alert">
          Há um rascunho de outra contagem neste coletor. Ao retomar a contagem
          atual, o rascunho anterior será arquivado.
        </p>
      )}

      {/* Bloco 2: Contagem física & Ajuste rápido */}
      <section className="inv-section-card">
        {!count ? (
          <>
            <div className="inv-count-idle-bar">
              <div className="inv-count-idle-info">
                <div className="inv-section-title-row">
                  <h3>Contagem física e ajustes</h3>
                  <button
                    type="button"
                    className="inv-help-toggle"
                    onClick={() => setShowHelp((v) => !v)}
                    aria-expanded={showHelp}
                  >
                    {showHelp ? "Ocultar ajuda" : "Como funciona?"}
                  </button>
                </div>
                {applied ? (
                  <p className="inv-meta-line" role="status">
                    Última contagem aplicada em{" "}
                    <strong>{formatTime(applied.applied_at!)}</strong> ·
                    Diferença{" "}
                    <strong
                      className={
                        (applied.delta_milli ?? 0) > 0
                          ? "inv-qty-pos"
                          : (applied.delta_milli ?? 0) < 0
                            ? "inv-qty-neg"
                            : ""
                      }
                    >
                      {formatSignedQty(applied.delta_milli!, applied.unit)}{" "}
                      {applied.unit}
                    </strong>
                  </p>
                ) : (
                  <p className="inv-meta-line">
                    Nenhuma contagem física aplicada ainda para este produto.
                  </p>
                )}
              </div>

              <div className="inv-count-idle-actions">
                <button
                  type="button"
                  disabled={busy || !product.active}
                  onClick={() => {
                    setQuickAdjustOpen(false);
                    void act(async () => {
                      const countId = crypto.randomUUID();
                      const started = Date.now();
                      const result = await command({
                        type: "inventory.start",
                        countId,
                        productId: product.id,
                        expectedVersion: product.version,
                      });
                      const created = result.counts.find(
                        (c) => c.id === countId,
                      )!;
                      save({
                        count: created,
                        quantity: "",
                        countedAt: null,
                        offsetMs: Date.parse(result.serverTime) - Date.now(),
                        deviceTime: started,
                      });
                      clock.current = inventoryClock(
                        result.serverTime,
                        started,
                        Date.now(),
                        performance.now(),
                      );
                    });
                  }}
                >
                  Iniciar contagem
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy || !product.active}
                  onClick={() => setQuickAdjustOpen((v) => !v)}
                >
                  {quickAdjustOpen
                    ? "Fechar ajuste rápido"
                    : "Ajuste / Perda rápida"}
                </button>
              </div>
            </div>

            {showHelp && (
              <div className="inv-help-box">
                <p>
                  <strong>Contagem física (inventário):</strong> confira todo o
                  estoque geral deste produto — a loja pode continuar operando.
                  A baixa ocorre ao enviar pedidos; se houver movimentação
                  durante a janela da contagem, será solicitada recontagem.
                </p>
                <p>
                  <strong>Ajuste / Perda rápida:</strong> use para registrar
                  quebra, vencimento ou correção pontual de saldo sem abrir uma
                  sessão de inventário.
                </p>
              </div>
            )}

            {quickAdjustOpen && (
              <div className="inv-quick-adjust">
                <div className="inv-quick-adjust-modes">
                  <button
                    type="button"
                    className={`inv-mode-pill ${adjustKind === "perda" ? "active" : ""}`}
                    onClick={() => setAdjustKind("perda")}
                  >
                    Registrar perda / quebra
                  </button>
                  <button
                    type="button"
                    className={`inv-mode-pill ${adjustKind === "contagem" ? "active" : ""}`}
                    onClick={() => setAdjustKind("contagem")}
                  >
                    Corrigir saldo direto
                  </button>
                </div>

                <div className="inv-quick-adjust-grid">
                  <label>
                    {adjustKind === "perda"
                      ? `Quantidade perdida (${product.unit})`
                      : `Novo saldo físico (${product.unit})`}
                    <input
                      inputMode="decimal"
                      placeholder={product.unit === "UN" ? "Ex.: 2" : "Ex.: 0,500"}
                      value={adjustQty}
                      onChange={(e) => setAdjustQty(e.target.value)}
                    />
                  </label>
                  <label>
                    Justificativa (mín. 5 caracteres)
                    <input
                      maxLength={500}
                      placeholder={
                        adjustKind === "perda"
                          ? "Ex.: Embalagem avariada no estoque"
                          : "Ex.: Acerto de conferência pontual"
                      }
                      value={adjustReason}
                      onChange={(e) => setAdjustReason(e.target.value)}
                    />
                  </label>
                </div>

                {quickAdjustPreview && (
                  <div className="inv-quick-preview">
                    {quickAdjustPreview.error ? (
                      <span className="inv-qty-neg">
                        {quickAdjustPreview.error}
                      </span>
                    ) : (
                      <span>
                        Saldo atual:{" "}
                        <strong>
                          {formatQty(currentMilli, product.unit)} {product.unit}
                        </strong>{" "}
                        → Novo saldo:{" "}
                        <strong
                          className={
                            quickAdjustPreview.delta! < 0
                              ? "inv-qty-neg"
                              : quickAdjustPreview.delta! > 0
                                ? "inv-qty-pos"
                                : ""
                          }
                        >
                          {formatQty(
                            quickAdjustPreview.resulting!,
                            product.unit,
                          )}{" "}
                          {product.unit}
                        </strong>{" "}
                        (
                        {formatSignedQty(
                          quickAdjustPreview.delta!,
                          product.unit,
                        )}{" "}
                        {product.unit})
                      </span>
                    )}
                  </div>
                )}

                <div className="inv-quick-adjust-footer">
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      setQuickAdjustOpen(false);
                      setAdjustQty("");
                      setAdjustReason("");
                    }}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={
                      busy ||
                      !quickAdjustPreview ||
                      !!quickAdjustPreview.error ||
                      adjustReason.trim().length < 5 ||
                      (adjustKind === "perda" &&
                        (quickAdjustPreview.parsed ?? 0) <= 0)
                    }
                    onClick={() =>
                      void act(async () => {
                        const quantityMilli = decimal(adjustQty, 3);
                        await command({
                          type: "stock.adjust",
                          productId: product.id,
                          expectedVersion: product.version,
                          kind: adjustKind,
                          quantityMilli,
                          reason: adjustReason.trim(),
                        });
                        setAdjustQty("");
                        setAdjustReason("");
                        setQuickAdjustOpen(false);
                        setSuccessMsg(
                          adjustKind === "perda"
                            ? "Perda registrada no estoque."
                            : "Saldo ajustado com sucesso.",
                        );
                      })
                    }
                  >
                    {adjustKind === "perda"
                      ? "Confirmar perda"
                      : "Confirmar ajuste"}
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="inv-count-active">
            <div className="inv-count-active-header">
              <div>
                <h3>Contagem em andamento</h3>
                <p className="inv-meta-line">
                  Início {formatTime(count.started_at)} · Estoque geral ·{" "}
                  {count.unit}
                </p>
              </div>
              <div className="inv-stepper" aria-label="Etapas da contagem">
                <span
                  className={`inv-step ${activeStep === 1 ? "current" : activeStep > 1 ? "done" : ""}`}
                >
                  1. Contar
                </span>
                <span
                  className={`inv-step ${activeStep === 2 ? "current" : activeStep > 2 ? "done" : ""}`}
                >
                  2. Sincronizar
                </span>
                <span
                  className={`inv-step ${activeStep === 3 ? "current" : ""}`}
                >
                  3. Conferir e aplicar
                </span>
              </div>
            </div>

            {count.status === "counting" && !draft && (
              <div className="inv-count-step-body">
                <p className="inv-meta-line">
                  Há uma contagem iniciada no servidor sem rascunho neste
                  dispositivo.
                </p>
                <div className="inv-action-row">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        // Um novo relógio só pode ser referenciado pela leitura conectada.
                        const started = Date.now();
                        const result = await refresh();
                        save({
                          count,
                          quantity: "",
                          countedAt: null,
                          offsetMs:
                            Date.parse(result.serverTime) - Date.now(),
                          deviceTime: Date.now(),
                        });
                        clock.current = inventoryClock(
                          result.serverTime,
                          started,
                          Date.now(),
                          performance.now(),
                        );
                      })
                    }
                  >
                    Retomar coletor
                  </button>
                </div>
              </div>
            )}

            {count.status === "counting" && draft && !draft.countedAt && (
              <div className="inv-count-step-body">
                <div className="inv-count-input-row">
                  <label>
                    Quantidade contada ({count.unit})
                    <input
                      inputMode="decimal"
                      placeholder={
                        count.unit === "UN" ? "Ex.: 24" : "Ex.: 5,000"
                      }
                      value={draft.quantity}
                      onChange={(e) => {
                        try {
                          save({ ...draft, quantity: e.target.value });
                        } catch {
                          setError(
                            "Não foi possível salvar o rascunho neste coletor.",
                          );
                        }
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void act(saveCount)}
                  >
                    Salvar contagem neste coletor
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="secondary"
                    onClick={() =>
                      void act(async () => {
                        const started = Date.now();
                        const result = await refresh();
                        clock.current = inventoryClock(
                          result.serverTime,
                          started,
                          Date.now(),
                          performance.now(),
                        );
                      })
                    }
                  >
                    Atualizar relógio
                  </button>
                </div>
              </div>
            )}

            {count.status === "counting" && draft && draft.countedAt && (
              <div className="inv-count-step-body">
                <div className="inv-sync-box" role="status">
                  <div>
                    <strong>Contagem salva neste coletor</strong>
                    <p className="inv-meta-line">
                      {draft.quantity} {count.unit} · Concluída em{" "}
                      {formatTime(draft.countedAt)} · Aguardando sincronização
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        await command({
                          type: "inventory.record",
                          countId: count.id,
                          expectedVersion: count.version,
                          quantityMilli: decimal(draft.quantity, 3),
                          countedAt: draft.countedAt!,
                        });
                      })
                    }
                  >
                    Sincronizar contagem
                  </button>
                </div>
              </div>
            )}

            {count.status === "recorded" && (
              <div className="inv-count-step-body">
                <p className="inv-meta-line">
                  Sincronizada · Conclusão {formatTime(count.counted_at!)} ·
                  Recebida {formatTime(count.received_at!)}
                </p>
                <div className="inv-compare-grid">
                  <div className="inv-compare-item">
                    <span>Teórico na referência</span>
                    <strong>
                      {formatQty(count.theoreticalMilli, count.unit)}{" "}
                      {count.unit}
                    </strong>
                  </div>
                  <div className="inv-compare-item">
                    <span>Quantidade contada</span>
                    <strong>
                      {formatQty(count.quantity_milli!, count.unit)}{" "}
                      {count.unit}
                    </strong>
                  </div>
                  <div className="inv-compare-item">
                    <span>Diferença a ajustar</span>
                    <strong
                      className={
                        (count.proposedDeltaMilli ?? 0) > 0
                          ? "inv-qty-pos"
                          : (count.proposedDeltaMilli ?? 0) < 0
                            ? "inv-qty-neg"
                            : ""
                      }
                    >
                      {formatSignedQty(count.proposedDeltaMilli!, count.unit)}{" "}
                      {count.unit}
                    </strong>
                  </div>
                  <div className="inv-compare-item">
                    <span>Saldo após ajuste</span>
                    <strong>
                      {formatQty(count.resultingMilli!, count.unit)}{" "}
                      {count.unit}
                    </strong>
                  </div>
                </div>

                {count.windowMovements > 0 && (
                  <p role="alert" className="notice inv-alert">
                    Houve {count.windowMovements} movimento(s) durante a janela,
                    considerando a margem de relógio de 5 segundos. Cancele e
                    faça recontagem deste produto.
                  </p>
                )}

                <div className="inv-apply-row">
                  <label>
                    Justificativa do inventário (mín. 5 caracteres)
                    <input
                      value={reason}
                      placeholder="Ex.: Contagem física mensal de prateleira e depósito"
                      onChange={(e) => setReason(e.target.value)}
                      maxLength={500}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={
                      busy ||
                      count.windowMovements > 0 ||
                      reason.trim().length < 5
                    }
                    onClick={() =>
                      void act(async () => {
                        await command({
                          type: "inventory.apply",
                          countId: count.id,
                          expectedVersion: count.version,
                          reason,
                        });
                        localStorage.removeItem(key);
                        setDraft(null);
                        setReason("");
                        setSuccessMsg("Inventário aplicado ao estoque.");
                      })
                    }
                  >
                    Aplicar diferença ao estoque
                  </button>
                </div>
              </div>
            )}

            <div className="inv-count-active-footer">
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await command({
                      type: "inventory.cancel",
                      countId: count.id,
                      expectedVersion: count.version,
                      reason: "Contagem cancelada para nova conferência",
                    });
                    localStorage.removeItem(key);
                    setDraft(null);
                  })
                }
              >
                Cancelar contagem e recontar
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Bloco 3: Extrato de movimentos (Kardex) */}
      <section className="inv-section-card inv-ledger-card">
        <div className="inv-ledger-header">
          <div>
            <h3>Extrato de movimentos</h3>
            <p className="inv-meta-line">
              Quantidades em {product.unit} · {filteredLedger.length} de{" "}
              {ledger.length} movimento(s) carregado(s)
            </p>
          </div>
          <a
            className="button secondary inv-export-btn"
            href={`/v1/stock/ledger?productId=${product.id}&format=csv`}
          >
            Exportar CSV (100 recentes)
          </a>
        </div>

        <div className="inv-ledger-toolbar">
          <div className="inv-filter-chips" role="group" aria-label="Filtrar por tipo de movimento">
            {FILTER_OPTIONS.map((opt) => {
              const total = groupCounts[opt.id];
              const isActive = filterGroup === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`inv-filter-chip ${isActive ? "active" : ""}`}
                  onClick={() => setFilterGroup(opt.id)}
                >
                  {opt.label}{" "}
                  <span className="inv-chip-count">{total}</span>
                </button>
              );
            })}
          </div>
          <div className="inv-search-wrap">
            <input
              type="search"
              className="inv-search-input"
              placeholder="Buscar por motivo, operador, NF-e ou comanda…"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>
        </div>

        <div
          className="table-scroll inv-table-wrap"
          role="region"
          tabIndex={0}
          aria-label="Movimentos de estoque"
        >
          <table className="inv-table">
            <thead>
              <tr>
                <th>Horário</th>
                <th>Origem</th>
                <th className="num">Quantidade</th>
                <th className="num">Saldo</th>
                <th>Motivo e responsável</th>
              </tr>
            </thead>
            <tbody>
              {filteredLedger.length === 0 ? (
                <tr>
                  <td colSpan={5} className="inv-table-empty">
                    {ledger.length === 0
                      ? "Nenhum movimento registrado para este produto."
                      : "Nenhum movimento corresponde aos filtros aplicados."}
                  </td>
                </tr>
              ) : (
                filteredLedger.map((m) => {
                  const meta = getKindMeta(m.kind);
                  const qtyClass =
                    m.quantity_milli > 0
                      ? "inv-qty-pos"
                      : m.quantity_milli < 0
                        ? "inv-qty-neg"
                        : "inv-qty-zero";
                  return (
                    <tr key={m.id}>
                      <td className="inv-col-time">{formatTime(m.recorded_at)}</td>
                      <td className="inv-col-origin">
                        <span className={`inv-kind-badge inv-tone-${meta.tone}`}>
                          {meta.label}
                        </span>
                        {m.order_id && (
                          <span className="inv-order-tag">
                            Cmd #{m.order_id.slice(0, 6)}
                          </span>
                        )}
                      </td>
                      <td className={`num inv-col-qty ${qtyClass}`}>
                        {formatSignedQty(m.quantity_milli, m.unit)} {m.unit}
                      </td>
                      <td className="num inv-col-balance">
                        {formatQty(m.balance_milli, m.unit)} {m.unit}
                      </td>
                      <td className="inv-col-reason">
                        <div className="inv-reason-main">{m.reason}</div>
                        <div className="inv-reason-actor">
                          {m.actor_name ?? "Registro anterior"}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {next && (
          <div className="inv-load-more">
            <button
              type="button"
              disabled={busy}
              className="secondary"
              onClick={() =>
                void act(async () => {
                  const result = await api<{
                    movements: StockMovement[];
                    nextBefore: number | null;
                  }>(`stock/ledger?productId=${product.id}&before=${next}`);
                  setLedger((previous) => [...previous, ...result.movements]);
                  setNext(result.nextBefore);
                })
              }
            >
              Carregar movimentos anteriores
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
