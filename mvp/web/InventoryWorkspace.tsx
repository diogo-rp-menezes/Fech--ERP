import { useEffect, useRef, useState } from "react";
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
const qty = (milli: number) =>
  (milli / 1000).toLocaleString("pt-BR", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
const time = (value: string) => new Date(value).toLocaleString("pt-BR");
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
  const selectable = products.filter((p) => p.stock_control);
  const [productId, setProductId] = useState(selectable[0]?.id ?? "");
  const [lookupOpen, setLookupOpen] = useState(false);
  const selectRef = useRef<HTMLSelectElement>(null);
  const product = selectable.find((p) => p.id === productId) ?? selectable[0];
  return (
    <div className="inventory-workspace">
      <label>
        Produto do estoque
        <LookupControl
          title="Produto do estoque"
          disabled={!selectable.length}
          onOpen={() => setLookupOpen(true)}
        >
          <select
            ref={selectRef}
            value={product?.id ?? ""}
            onChange={(e) => setProductId(e.target.value)}
          >
            {selectable.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name}
              </option>
            ))}
          </select>
        </LookupControl>
      </label>
      <LookupModal
        open={lookupOpen}
        title="Consultar produto do estoque (F2)"
        placeholder="Buscar por código ou nome…"
        selectedValue={product?.id ?? ""}
        items={selectable.map((p) => ({
          value: p.id,
          code: p.code,
          label: p.name,
          meta: `${p.quantity} ${p.unit}`,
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
        <p>Cadastre um produto com controle de estoque.</p>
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
  return (
    <div className="inventory-body">
      <p>
        Confira todo o estoque geral deste produto. A loja pode continuar
        operando. Se houver movimento durante a contagem, será necessária
        recontagem.
      </p>
      <p className="muted">
        A baixa ocorre ao enviar pedidos. Confira o estoque físico
        correspondente, incluindo os locais onde este produto está guardado.
      </p>
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {storedDraft && count && storedDraft.count.id !== count.id && (
        <p role="alert">
          Há um rascunho de outra contagem neste coletor. Ao retomar a contagem
          atual, o rascunho anterior será arquivado.
        </p>
      )}
      {!count && (
        <button
          disabled={busy || !product.active}
          onClick={() =>
            void act(async () => {
              const countId = crypto.randomUUID();
              const started = Date.now();
              const result = await command({
                type: "inventory.start",
                countId,
                productId: product.id,
                expectedVersion: product.version,
              });
              const created = result.counts.find((c) => c.id === countId)!;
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
            })
          }
        >
          Iniciar contagem
        </button>
      )}
      {count && (
        <>
          <h3>Contagem em andamento</h3>
          <p>
            Início {time(count.started_at)} · Estoque geral · {count.unit}
          </p>
          {count.status === "counting" && !draft && (
            <button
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
                    offsetMs: Date.parse(result.serverTime) - Date.now(),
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
          )}
          {count.status === "counting" && draft && (
            <>
              {!draft.countedAt && (
                <button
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
                  Atualizar relógio do coletor
                </button>
              )}
              {!draft.countedAt ? (
                <>
                  <label>
                    Quantidade contada
                    <input
                      inputMode="decimal"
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
                  <button disabled={busy} onClick={() => void act(saveCount)}>
                    Salvar contagem neste coletor
                  </button>
                </>
              ) : (
                <>
                  <p role="status">
                    Contagem salva neste coletor. Aguardando sincronização.
                  </p>
                  <p>
                    {draft.quantity} {count.unit} · Conclusão{" "}
                    {time(draft.countedAt)}
                  </p>
                  <button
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
                </>
              )}
            </>
          )}
          {count.status === "recorded" && (
            <>
              <p>
                Contagem sincronizada · Conclusão {time(count.counted_at!)} ·
                Recebida {time(count.received_at!)}
              </p>
              <p>
                Contado {qty(count.quantity_milli!)} {count.unit} · Teórico na
                referência {qty(count.theoreticalMilli)} {count.unit}
              </p>
              <p>
                Diferença a ajustar {qty(count.proposedDeltaMilli!)}{" "}
                {count.unit} · Saldo após ajuste {qty(count.resultingMilli!)}{" "}
                {count.unit}
              </p>
              {count.windowMovements > 0 && (
                <p role="alert" className="notice">
                  Houve {count.windowMovements} movimento(s) durante a janela,
                  considerando a margem de relógio de 5 segundos. Cancele e faça
                  recontagem deste produto.
                </p>
              )}
              <label>
                Justificativa do inventário
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={500}
                />
              </label>
              <button
                disabled={
                  busy || count.windowMovements > 0 || reason.trim().length < 5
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
                  })
                }
              >
                Aplicar diferença ao estoque
              </button>
            </>
          )}
          <button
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
        </>
      )}
      {!count && applied && (
        <p role="status">
          Contagem aplicada · {time(applied.applied_at!)} · Diferença{" "}
          {qty(applied.delta_milli!)} {applied.unit}
        </p>
      )}
      <h3>Movimentos do produto</h3>
      <p>
        Quantidades em {product.unit}. O histórico anterior à implantação
        conserva o horário de registro disponível.
      </p>
      <a
        className="button secondary"
        href={`/v1/stock/ledger?productId=${product.id}&format=csv`}
      >
        Exportar 100 movimentos recentes CSV
      </a>
      <div
        className="table-scroll"
        role="region"
        tabIndex={0}
        aria-label="Movimentos de estoque"
      >
        <table>
          <thead>
            <tr>
              <th>Horário</th>
              <th>Origem</th>
              <th>Quantidade</th>
              <th>Saldo</th>
              <th>Responsável e motivo</th>
            </tr>
          </thead>
          <tbody>
            {ledger.map((m) => (
              <tr key={m.id}>
                <td>{time(m.recorded_at)}</td>
                <td>
                  {m.kind}
                  {m.order_id && (
                    <small> · Comanda {m.order_id.slice(0, 8)}</small>
                  )}
                </td>
                <td>
                  {qty(m.quantity_milli)} {m.unit}
                </td>
                <td>
                  {qty(m.balance_milli)} {m.unit}
                </td>
                <td>
                  {m.actor_name ?? "Registro anterior"} · {m.reason}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {next && (
        <button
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
      )}
    </div>
  );
}
