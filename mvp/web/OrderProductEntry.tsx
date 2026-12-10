import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { Order, Product } from "../shared/views.js";
import {
  draftItem,
  parseQuickEntry,
  type DraftItem,
} from "../shared/order-entry.js";
import { brl } from "./api.js";
import { TaskWindow, WorkspaceForm } from "./Workspace.js";

type Props = {
  order: Order;
  products: Product[];
  draft: DraftItem[];
  locked: boolean;
  focusRequest?: number;
  onAdd: (item: DraftItem) => boolean;
  onSend: () => Promise<void>;
};
export function OrderProductEntry({
  order,
  products,
  draft,
  locked,
  focusRequest = 0,
  onAdd,
  onSend,
}: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [armed, setArmed] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const quick = useRef<HTMLInputElement>(null);
  const id = useId();
  const fingerprint = JSON.stringify(draft);
  const canSend = armed === fingerprint && draft.length > 0;
  const hasBlockingDialog = () => {
    const ownDialog = root.current?.closest("dialog");
    return Array.from(document.querySelectorAll("dialog[open]")).some(
      (d) => d !== ownDialog,
    );
  };
  useLayoutEffect(() => {
    if (
      focusRequest &&
      root.current?.closest(".module-screen:not([hidden])") &&
      !hasBlockingDialog()
    ) {
      setArmed(null);
      quick.current?.focus({ preventScroll: true });
    }
  }, [focusRequest]);
  useEffect(() => {
    if (armed && armed !== fingerprint) setArmed(null);
  }, [fingerprint, armed]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        locked ||
        event.repeat ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        !root.current?.closest(".module-screen:not([hidden])") ||
        hasBlockingDialog()
      )
        return;
      if (event.key === "F2") {
        if (
          event.defaultPrevented ||
          (event.target instanceof Element &&
            event.target.closest("[data-f2-lookup]"))
        )
          return;
        event.preventDefault();
        setOpen(true);
      }
      if (event.key === "F3") {
        event.preventDefault();
        quick.current?.focus();
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [locked]);
  return (
    <div className="order-entry" ref={root}>
      <button
        type="button"
        className="secondary"
        disabled={locked}
        onClick={() => setOpen(true)}
        aria-keyshortcuts="F2"
      >
        Adicionar produto <kbd>F2</kbd>
      </button>
      <form
        className="quick-entry"
        onSubmit={async (event) => {
          event.preventDefault();
          if (locked) return;
          if (!text.trim()) {
            if (!canSend) return;
            setArmed(null);
            setMessage("");
            await onSend();
            requestAnimationFrame(() => {
              if (root.current?.closest(".module-screen:not([hidden])"))
                quick.current?.focus();
            });
            return;
          }
          setArmed(null);
          setError("");
          setMessage("");
          try {
            const { product, item } = parseQuickEntry(text, products);
            if (!onAdd(item)) return;
            setText("");
            setArmed(JSON.stringify([...draft, item]));
            setMessage(
              `${item.quantityMilli / 1000} ${product.unit} de ${product.name} no rascunho.`,
            );
          } catch (error) {
            setError(
              error instanceof Error ? error.message : "Confira o lançamento.",
            );
          }
        }}
      >
        <label htmlFor={id}>
          Lançamento rápido <kbd>F3</kbd>
        </label>
        <div className="quick-entry-controls">
          <input
            id={id}
            ref={quick}
            value={text}
            disabled={locked}
            placeholder="2 * 0001 ou código de barras"
            autoComplete="off"
            spellCheck={false}
            aria-describedby={`${id}-help`}
            aria-invalid={!!error}
            aria-keyshortcuts="F3"
            onChange={(e) => {
              setText(e.target.value);
              setArmed(null);
              setError("");
              setMessage("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.repeat || e.nativeEvent.isComposing))
                e.preventDefault();
            }}
          />
          <button type="submit" disabled={locked || (!text.trim() && !canSend)}>
            {canSend && !text.trim() ? "Enviar rascunho" : "Adicionar"}
          </button>
        </div>
        <p id={`${id}-help`} className="quick-entry-help" role="status">
          {message && <span>{message} </span>}
          {canSend ? (
            <strong>
              Enter novamente para enviar todo o rascunho ({draft.length}{" "}
              {draft.length === 1 ? "lançamento" : "lançamentos"}).
            </strong>
          ) : (
            "Quantidade * código ou bipe o código de barras + Enter."
          )}
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </form>
      {open && (
        <TaskWindow
          open
          title={`Adicionar produto · Mesa ${order.table_number} · Comanda #${order.order_number}`}
          onClose={() => setOpen(false)}
        >
          <ProductPicker
            products={products}
            locked={locked}
            onAdd={(item) => {
              if (!onAdd(item)) return false;
              setArmed(null);
              setError("");
              setMessage("Produto adicionado ao rascunho.");
              setOpen(false);
              return true;
            }}
          />
        </TaskWindow>
      )}
    </div>
  );
}

function ProductPicker({
  products,
  locked,
  onAdd,
}: Pick<Props, "products" | "locked" | "onAdd">) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const quantityField = useRef<HTMLInputElement>(null);
  const selected = products.find((p) => p.id === selectedId);
  const matches = products.filter((p) => {
    if (!p.active || p.kind === "insumo") return false;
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
    <div className="product-picker">
      <label>
        Buscar produto por código, barras ou nome
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Código, barras ou nome do produto"
          autoComplete="off"
        />
      </label>
      <div
        className="product-picker-results"
        role="group"
        aria-label="Produtos disponíveis"
      >
        {matches.map((p) => (
          <button
            type="button"
            className="product-picker-choice secondary"
            key={p.id}
            aria-pressed={selectedId === p.id}
            disabled={locked}
            onClick={() => {
              setSelectedId(p.id);
              setError("");
              quantityField.current?.focus();
            }}
          >
            <span>
              <span className="product-code">{p.code}</span> ·{" "}
              <strong>{p.name}</strong>
            </span>
            <span>
              {brl(p.price_cents)}/{p.unit}
            </span>
          </button>
        ))}
        {!matches.length && <p className="empty">Nenhum produto encontrado.</p>}
      </div>
      <WorkspaceForm
        onSubmit={(event) => {
          event.preventDefault();
          if (locked || !selected) return;
          try {
            onAdd(draftItem(selected, quantity, note));
          } catch (error) {
            setError(
              error instanceof Error ? error.message : "Confira o produto.",
            );
          }
        }}
      >
        <p className="product-picker-selected">
          {selected
            ? `${selected.code} · ${selected.name} · ${brl(selected.price_cents)}/${selected.unit}`
            : "Selecione um produto na lista."}
        </p>
        <label>
          Quantidade
          <input
            ref={quantityField}
            name="quantity"
            inputMode="decimal"
            value={quantity}
            required
            onChange={(e) => setQuantity(e.target.value)}
          />
        </label>
        <label>
          Observação para cozinha
          <input
            name="note"
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button disabled={locked || !selected}>Adicionar ao rascunho</button>
      </WorkspaceForm>
    </div>
  );
}
