import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Order } from "../shared/views.js";
import { searchOrders, orderDisplayName } from "../shared/order-search.js";
import { totals } from "../shared/domain.js";
import { brl } from "./api.js";
import { type FormHandler, type Submit } from "./components.js";
import { WorkspaceForm } from "./Workspace.js";

type Props = {
  orders: Order[];
  selected: string;
  locked: boolean;
  form: FormHandler;
  submit: Submit;
  run: (task: () => Promise<unknown>) => Promise<void>;
  onSelect: (id: string, fromSearch: boolean) => void;
};

type MapFilter = "all" | "active" | "empty";

export function OrderBrowser({
  orders,
  selected,
  locked,
  form,
  submit,
  run,
  onSelect,
}: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [mapFilter, setMapFilter] = useState<MapFilter>("all");
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const tableInput = useRef<HTMLInputElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const previousScroll = useRef(0);
  const options = useRef(new Map<string, HTMLDivElement>());
  const id = useId();
  const tableInputId = useId();
  const guestInputId = useId();

  const results = searchOrders(orders, query);
  const active = results.find((order) => order.id === activeId);
  const resultIds = results.map((order) => order.id).join(",");
  const visible = () =>
    !!root.current?.closest(".module-screen:not([hidden])") &&
    !document.querySelector("dialog[open]");

  function begin(candidate: HTMLElement | null) {
    if (!open) {
      if (candidate !== search.current) origin.current = candidate;
      previousScroll.current =
        root.current?.querySelector(".panel-body")?.scrollTop ?? 0;
    }
    setOpen(true);
    setNotice("");
    setActiveId(results[0]?.id ?? null);
  }
  function close(restore: boolean) {
    setOpen(false);
    setQuery("");
    setActiveId(null);
    setNotice("");
    requestAnimationFrame(() => {
      const body = root.current?.querySelector(".panel-body");
      if (body) body.scrollTop = previousScroll.current;
      if (restore && visible() && origin.current?.isConnected)
        origin.current.focus({ preventScroll: true });
    });
  }
  function choose(order: Order) {
    if (!orders.some((current) => current.id === order.id)) return;
    close(false);
    onSelect(order.id, true);
  }
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.repeat ||
        !visible()
      )
        return;
      if (event.key === "F3") {
        event.preventDefault();
        if (open) close(false);
        tableInput.current?.focus({ preventScroll: true });
        tableInput.current?.select();
        return;
      }
      if (event.key !== "F4") return;
      event.preventDefault();
      begin(
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
      );
      search.current?.focus({ preventScroll: true });
      search.current?.select();
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  });
  useEffect(() => {
    if (open && activeId && !results.some((order) => order.id === activeId)) {
      setActiveId(null);
      setNotice(
        "A comanda destacada saiu dos resultados. Selecione outra com as setas.",
      );
    }
  }, [open, activeId, resultIds]);
  useEffect(() => {
    if (open && activeId)
      options.current
        .get(activeId)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [open, activeId]);

  const withItemsCount = useMemo(
    () => orders.filter((o) => o.items.length > 0).length,
    [orders],
  );
  const emptyCount = orders.length - withItemsCount;
  const visibleOrders = useMemo(() => {
    if (mapFilter === "active") return orders.filter((o) => o.items.length > 0);
    if (mapFilter === "empty") return orders.filter((o) => o.items.length === 0);
    return orders;
  }, [orders, mapFilter]);
  const tableNumbers = useMemo(
    () => [...new Set(visibleOrders.map((order) => order.table_number))],
    [visibleOrders],
  );

  return (
    <div
      className="order-browser salon-bento-left"
      data-searching={open}
      ref={root}
      onBlurCapture={(event) => {
        if (
          open &&
          event.relatedTarget instanceof Node &&
          !root.current?.contains(event.relatedTarget)
        )
          close(false);
      }}
    >
      <div className="salon-bento-left-top">
        <section
          className="bento-card bento-hero-open salon-bento-open"
          aria-label="Abrir nova comanda"
        >
          <WorkspaceForm
            className="salon-open-form"
            onSubmit={form(async (data, element) => {
              if (
                await submit({
                  type: "order.open",
                  tableNumber: Number(data.get("table")),
                  guestName: String(data.get("guestName") ?? ""),
                })
              ) {
                const table = element.elements.namedItem("table");
                if (table instanceof HTMLInputElement) table.value = "";
                const name = element.elements.namedItem("guestName");
                if (name instanceof HTMLInputElement) name.value = "";
              }
            })}
          >
            <div className="salon-open-field salon-open-table">
              <label htmlFor={tableInputId} className="salon-table-kbd">
                <span className="visually-hidden">Número da mesa</span>{" "}
                <kbd>F3</kbd>
              </label>
              <input
                id={tableInputId}
                ref={tableInput}
                name="table"
                type="number"
                min={1}
                required
                aria-keyshortcuts="F3"
                placeholder="Mesa nº"
              />
            </div>
            <div className="salon-open-field salon-open-guest">
              <label htmlFor={guestInputId} className="visually-hidden">
                Nome na comanda (opcional)
              </label>
              <input
                id={guestInputId}
                name="guestName"
                maxLength={120}
                placeholder="Nome na comanda (opcional)"
              />
            </div>
            <button disabled={locked} className="primary">
              Abrir comanda
            </button>
          </WorkspaceForm>
        </section>

        <section
          className="bento-card salon-bento-search"
          aria-label="Buscar comandas"
        >
          <div className="salon-search-wrap">
            <label className="order-search-label" htmlFor={id}>
              <span className="visually-hidden">Buscar comandas</span>{" "}
              <kbd>F4</kbd>
            </label>
            <input
              id={id}
              ref={search}
              type="text"
              role="combobox"
              aria-label="Buscar comandas"
              aria-keyshortcuts="F4"
              aria-expanded={open}
              aria-controls={open ? `${id}-results` : undefined}
              aria-activedescendant={
                open && active ? `${id}-${active.id}` : undefined
              }
              aria-autocomplete="list"
              aria-haspopup="listbox"
              aria-describedby={`${id}-help`}
              value={query}
              maxLength={120}
              autoComplete="off"
              placeholder="Buscar nome, #comanda ou mesa 1"
              onFocus={(event) => {
                if (!open)
                  begin(
                    event.relatedTarget instanceof HTMLElement
                      ? event.relatedTarget
                      : null,
                  );
              }}
              onChange={(event) => {
                const value = event.target.value;
                setQuery(value);
                setOpen(true);
                setNotice("");
                setActiveId(searchOrders(orders, value)[0]?.id ?? null);
              }}
              onKeyDown={(event) => {
                if (
                  event.ctrlKey ||
                  event.altKey ||
                  event.metaKey ||
                  event.nativeEvent.isComposing
                )
                  return;
                if (event.key === "Escape") {
                  event.preventDefault();
                  close(true);
                }
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  if (!open) setOpen(true);
                  const current = results.findIndex(
                    (order) => order.id === activeId,
                  );
                  const next =
                    current < 0
                      ? event.key === "ArrowDown"
                        ? 0
                        : results.length - 1
                      : Math.max(
                          0,
                          Math.min(
                            results.length - 1,
                            current + (event.key === "ArrowDown" ? 1 : -1),
                          ),
                        );
                  setActiveId(results[next]?.id ?? null);
                  setNotice("");
                }
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (!event.repeat && open && active) choose(active);
                }
              }}
            />
          </div>
          <p
            id={`${id}-help`}
            className={`order-search-help${open ? "" : " visually-hidden"}`}
          >
            ↑↓ Selecionar · Enter Abrir · Esc Voltar
          </p>
        </section>
      </div>

      <section className="bento-card salon-bento-map">
        <div className="salon-map-head">
          <div>
            <p className="bento-eyebrow">PISTA AO VIVO</p>
            <h2>Mesas e comandas</h2>
          </div>
          {!open && (
            <div
              className="catalog-chips"
              role="group"
              aria-label="Filtrar mesas e comandas"
            >
              <button
                type="button"
                className={`chip ${mapFilter === "all" ? "chip-active" : ""}`}
                aria-pressed={mapFilter === "all"}
                onClick={() => setMapFilter("all")}
              >
                Todas ({orders.length})
              </button>
              <button
                type="button"
                className={`chip ${mapFilter === "active" ? "chip-active" : ""}`}
                aria-pressed={mapFilter === "active"}
                onClick={() => setMapFilter("active")}
              >
                Com consumo ({withItemsCount})
              </button>
              <button
                type="button"
                className={`chip ${mapFilter === "empty" ? "chip-active" : ""}`}
                aria-pressed={mapFilter === "empty"}
                onClick={() => setMapFilter("empty")}
              >
                Recém-abertas ({emptyCount})
              </button>
            </div>
          )}
        </div>

        <div className="panel-body salon-map-body">
          {open && (
            <>
              <p className="order-search-count" role="status">
                {notice || `${results.length} comanda(s) encontrada(s)`}
              </p>
              <div
                id={`${id}-results`}
                role="listbox"
                aria-label="Comandas encontradas"
                className="order-results"
              >
                {results.map((order) => (
                  <div
                    role="option"
                    id={`${id}-${order.id}`}
                    aria-selected={activeId === order.id}
                    key={order.id}
                    className="order-result"
                    ref={(element) => {
                      if (element) options.current.set(order.id, element);
                      else options.current.delete(order.id);
                    }}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(order)}
                  >
                    <strong>
                      Comanda #{order.order_number} · Mesa {order.table_number}
                    </strong>
                    <span>
                      {orderDisplayName(order)}
                      {order.guest_name &&
                        order.customer_name &&
                        order.guest_name !== order.customer_name && (
                          <small className="order-linked-customer">
                            Cadastro: {order.customer_name}
                          </small>
                        )}
                    </span>
                    <b>{brl(totals(order.items).totalCents)}</b>
                  </div>
                ))}
              </div>
              {!results.length && (
                <p className="empty">
                  Nenhuma comanda aberta encontrada. Confira o nome, o número ou
                  a mesa.
                </p>
              )}
            </>
          )}

          <div className="order-default-view" hidden={open} inert={open}>
            <div className="tables salon-tables-grid">
              {tableNumbers.map((table) => {
                const tableOrders = visibleOrders.filter(
                  (order) => order.table_number === table,
                );
                const tableTotalCents = tableOrders.reduce(
                  (sum, o) => sum + totals(o.items).totalCents,
                  0,
                );
                return (
                  <section className="table-group salon-mesa-card" key={table}>
                    <div className="salon-mesa-head">
                      <div>
                        <h3>Mesa {table}</h3>
                        <p className="muted">
                          {tableOrders.length} comanda(s) ·{" "}
                          <strong>{brl(tableTotalCents)}</strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        className="secondary small"
                        disabled={locked}
                        onClick={() =>
                          void run(() =>
                            submit({ type: "order.open", tableNumber: table }),
                          )
                        }
                      >
                        Nova comanda nesta mesa
                      </button>
                    </div>
                    <div className="salon-mesa-orders">
                      {tableOrders.map((order) => (
                        <button
                          key={order.id}
                          aria-label={`Mesa ${order.table_number} · Comanda #${order.order_number}`}
                          className={`table salon-comanda-btn ${selected === order.id ? "chosen" : ""}`}
                          onClick={() => onSelect(order.id, false)}
                        >
                          <div className="salon-comanda-row">
                            <strong>Comanda #{order.order_number}</strong>
                            <b>{brl(totals(order.items).totalCents)}</b>
                          </div>
                          <div className="salon-comanda-row">
                            <span className="order-customer-name">
                              {orderDisplayName(order)}
                              {order.guest_name &&
                                order.customer_name &&
                                order.guest_name !== order.customer_name && (
                                  <small className="order-linked-customer">
                                    Cadastro: {order.customer_name}
                                  </small>
                                )}
                            </span>
                            <span className="muted">
                              {order.items.length} lançamento(s)
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
            {!visibleOrders.length && (
              <p className="empty report-empty">
                {orders.length
                  ? "Nenhuma comanda neste filtro."
                  : "A casa está pronta. Abra a primeira mesa."}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
