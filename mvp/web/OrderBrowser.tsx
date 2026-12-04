import { useEffect, useId, useRef, useState } from "react";
import type { Order } from "../shared/views.js";
import { searchOrders, orderDisplayName } from "../shared/order-search.js";
import { totals } from "../shared/domain.js";
import { brl } from "./api.js";
import { Panel, field, type FormHandler, type Submit } from "./components.js";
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
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const previousScroll = useRef(0);
  const options = useRef(new Map<string, HTMLDivElement>());
  const id = useId();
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
        event.key !== "F4" ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.repeat ||
        !visible()
      )
        return;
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
  return (
    <div
      className="order-browser"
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
      <Panel
        title="Mesas e comandas"
        filters={
          <>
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
            <p
              id={`${id}-help`}
              className={`order-search-help${open ? "" : " visually-hidden"}`}
            >
              ↑↓ Selecionar · Enter Abrir · Esc Voltar
            </p>
          </>
        }
      >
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
                Nenhuma comanda aberta encontrada. Confira o nome, o número ou a
                mesa.
              </p>
            )}
          </>
        )}
        <div className="order-default-view" hidden={open} inert={open}>
          <WorkspaceForm
            className="inline"
            onSubmit={form(async (data, element) => {
              if (
                await submit({
                  type: "order.open",
                  tableNumber: Number(data.get("table")),
                  guestName: String(data.get("guestName") ?? ""),
                })
              ) {
                const name = element.elements.namedItem("guestName");
                if (name instanceof HTMLInputElement) name.value = "";
              }
            })}
          >
            {field("Número da mesa", "table", "number")}
            <label>
              Nome na comanda (opcional)
              <input
                name="guestName"
                maxLength={120}
                placeholder="Ex.: João do balcão"
              />
            </label>
            <button disabled={locked}>Abrir comanda</button>
          </WorkspaceForm>
          <div className="tables">
            {[...new Set(orders.map((order) => order.table_number))].map(
              (table) => (
                <section className="table-group" key={table}>
                  <h3>Mesa {table}</h3>
                  <p>
                    {
                      orders.filter((order) => order.table_number === table)
                        .length
                    }{" "}
                    comanda(s) em atendimento
                  </p>
                  {orders
                    .filter((order) => order.table_number === table)
                    .map((order) => (
                      <button
                        key={order.id}
                        aria-label={`Mesa ${order.table_number} · Comanda #${order.order_number}`}
                        className={`table ${selected === order.id ? "chosen" : ""}`}
                        onClick={() => onSelect(order.id, false)}
                      >
                        <strong>Comanda #{order.order_number}</strong>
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
                        <span>{order.items.length} lançamento(s)</span>
                        <b>{brl(totals(order.items).totalCents)}</b>
                      </button>
                    ))}
                  <button
                    className="secondary"
                    disabled={locked}
                    onClick={() =>
                      void run(() =>
                        submit({ type: "order.open", tableNumber: table }),
                      )
                    }
                  >
                    Nova comanda nesta mesa
                  </button>
                </section>
              ),
            )}
          </div>
          {!orders.length && (
            <p className="empty">A casa está pronta. Abra a primeira mesa.</p>
          )}
        </div>
      </Panel>
    </div>
  );
}
