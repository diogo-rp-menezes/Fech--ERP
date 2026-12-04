import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import type { Role } from "../shared/domain.js";
import type { Ticket } from "../shared/views.js";
import {
  canAdvanceTicket,
  navigateTickets,
  nextStage,
  stages,
  stageTitles,
  ticketActions,
  type TicketSelection,
} from "../shared/kds-navigation.js";
import type { Submit } from "./components.js";
type Props = {
  tickets: Ticket[];
  role: Role;
  locked: boolean;
  submit: Submit;
  run: (task: () => Promise<unknown>) => Promise<void>;
};
export function KitchenBoard({ tickets, role, locked, submit, run }: Props) {
  const [selection, setSelection] = useState<TicketSelection>({
    stage: "fila",
    id: null,
  });
  const [feedback, setFeedback] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLElement>());
  const headings = useRef(new Map<Ticket["status"], HTMLHeadingElement>());
  const latestSelection = useRef(selection);
  const previous = useRef<TicketSelection>(selection);
  const focusOwned = useRef(false);
  const inFlight = useRef(false);
  const enterHeld = useRef(false);
  const id = useId();
  latestSelection.current = selection;
  const selected = tickets.find((t) => t.id === selection.id);
  const selectedStage = selected?.status ?? selection.stage;
  const visible = () =>
    !!root.current?.closest(".module-screen:not([hidden])") &&
    !document.querySelector("dialog[open]");
  function focusSelection(next: TicketSelection) {
    if (!visible()) return;
    const card = next.id ? cards.current.get(next.id) : null;
    const element =
      card?.querySelector<HTMLButtonElement>("button:not(:disabled)") ??
      card ??
      headings.current.get(next.stage);
    element?.focus({ preventScroll: true });
    (card ?? element)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      const selectedId = latestSelection.current.id;
      if (selectedId && focusOwned.current && visible())
        cards.current
          .get(selectedId)
          ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    if (root.current) observer.observe(root.current);
    const release = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Enter") enterHeld.current = false;
    };
    const blur = () => {
      enterHeld.current = false;
    };
    document.addEventListener("keyup", release);
    window.addEventListener("blur", blur);
    return () => {
      observer.disconnect();
      document.removeEventListener("keyup", release);
      window.removeEventListener("blur", blur);
    };
  }, []);
  useLayoutEffect(() => {
    const before = previous.current;
    const canRestore =
      focusOwned.current &&
      visible() &&
      (root.current?.contains(document.activeElement) ||
        document.activeElement === document.body);
    if (selection.id && !selected) {
      const next = { stage: selection.stage, id: null };
      setSelection(next);
      if (canRestore) focusSelection(next);
      setFeedback(
        "O pedido selecionado saiu do quadro. Use as setas para selecionar outro.",
      );
    } else if (selected) {
      const observed = { id: selected.id, stage: selected.status };
      if (selection.stage !== selected.status) {
        setSelection(observed);
        latestSelection.current = observed;
      }
      if (
        canRestore &&
        before.id === selected.id &&
        before.stage !== selected.status
      )
        focusSelection(observed);
    }
    previous.current = { id: selected?.id ?? null, stage: selectedStage };
  });
  function select(next: TicketSelection) {
    setFeedback("");
    setSelection(next);
    latestSelection.current = next;
    focusSelection(next);
  }
  async function advance(ticket: Ticket) {
    if (
      locked ||
      inFlight.current ||
      !visible() ||
      !canAdvanceTicket(role, ticket.status)
    )
      return;
    inFlight.current = true;
    setSelection({ id: ticket.id, stage: ticket.status });
    latestSelection.current = { id: ticket.id, stage: ticket.status };
    setFeedback(
      `Mesa ${ticket.table_number} · Comanda #${ticket.order_number}: aguardando confirmação.`,
    );
    const restore = !!root.current?.contains(document.activeElement);
    let confirmed = false;
    try {
      await run(async () => {
        confirmed = !!(await submit({
          type: "ticket.advance",
          ticketId: ticket.id,
          expectedVersion: ticket.version,
          status: nextStage[ticket.status],
        }));
      });
      if (confirmed)
        setFeedback(
          `Mesa ${ticket.table_number} · Comanda #${ticket.order_number}: ${ticket.status === "pronto" ? "entrega confirmada" : stageTitles[nextStage[ticket.status] as Ticket["status"]].toLocaleLowerCase()}.`,
        );
      else
        setFeedback(
          "Etapa não confirmada. Confira o aviso do servidor antes de tentar novamente.",
        );
    } finally {
      inFlight.current = false;
      requestAnimationFrame(() => {
        const current = latestSelection.current;
        if (
          restore &&
          (current.id === ticket.id ||
            (ticket.status === "pronto" && !current.id)) &&
          (root.current?.contains(document.activeElement) ||
            document.activeElement === document.body)
        ) {
          focusSelection(
            ticket.status === "pronto"
              ? { id: null, stage: "pronto" }
              : {
                  id: ticket.id,
                  stage: nextStage[ticket.status] as Ticket["status"],
                },
          );
        }
      });
    }
  }
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (
      !visible() ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    )
      return;
    if (
      !(event.target instanceof HTMLElement) ||
      event.target.closest('input,textarea,select,[contenteditable="true"]')
    )
      return;
    if (
      [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Home",
        "End",
      ].includes(event.key)
    ) {
      event.preventDefault();
      select(navigateTickets(tickets, latestSelection.current, event.key));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (event.repeat || enterHeld.current) return;
      enterHeld.current = true;
      const target = tickets.find((t) => t.id === latestSelection.current.id);
      if (target) void advance(target);
    }
  }
  return (
    <>
      <div className="kds-help" id={`${id}-help`}>
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd> Pedidos
        </span>
        <span>
          <kbd>←</kbd> <kbd>→</kbd> Etapas
        </span>
        <span>
          <kbd>Enter</kbd> Ação do selecionado
        </span>
        <span>
          <kbd>Home</kbd> <kbd>End</kbd> Primeiro / último
        </span>
      </div>
      <p className="kds-feedback" role="status">
        {feedback ||
          (selected
            ? `Selecionado: Mesa ${selected.table_number} · Comanda #${selected.order_number} · ${canAdvanceTicket(role, selected.status) ? ticketActions[selected.status] : "Somente consulta nesta etapa"}.`
            : "Selecione um pedido com as setas ou clique no cartão.")}
      </p>
      <div
        className="board kds-board"
        role="group"
        aria-label="Pedidos da cozinha"
        aria-describedby={`${id}-help`}
        ref={root}
        onKeyDownCapture={keyboard}
        onFocusCapture={() => {
          focusOwned.current = true;
        }}
        onBlurCapture={(event) => {
          if (
            event.relatedTarget instanceof Node &&
            !root.current?.contains(event.relatedTarget)
          )
            focusOwned.current = false;
        }}
      >
        {stages.map((stage) => (
          <section
            className={`panel kds-column${selectedStage === stage ? " kds-column-current" : ""}`}
            key={stage}
            aria-labelledby={`${id}-${stage}`}
          >
            <h2
              id={`${id}-${stage}`}
              ref={(element) => {
                if (element) headings.current.set(stage, element);
                else headings.current.delete(stage);
              }}
              tabIndex={!selected && selectedStage === stage ? 0 : -1}
              onFocus={() => {
                setSelection({ id: null, stage });
                latestSelection.current = { id: null, stage };
              }}
            >
              {stageTitles[stage]}{" "}
              <span className="kds-count">
                {tickets.filter((t) => t.status === stage).length}
              </span>
            </h2>
            <div className="panel-body">
              {tickets
                .filter((t) => t.status === stage)
                .map((ticket) => {
                  const chosen = selected?.id === ticket.id;
                  const actionable = canAdvanceTicket(role, stage);
                  return (
                    <article
                      key={ticket.id}
                      className={`ticket${chosen ? " ticket-selected" : ""}`}
                      data-ticket-id={ticket.id}
                      role="group"
                      aria-current={chosen ? "true" : undefined}
                      aria-labelledby={`${id}-${ticket.id}-title`}
                      aria-describedby={`${id}-${ticket.id}-items`}
                      ref={(element) => {
                        if (element) cards.current.set(ticket.id, element);
                        else cards.current.delete(ticket.id);
                      }}
                      tabIndex={chosen && (!actionable || locked) ? 0 : -1}
                      onFocus={() => {
                        if (latestSelection.current.id !== ticket.id)
                          setFeedback("");
                        setSelection({ id: ticket.id, stage });
                        latestSelection.current = { id: ticket.id, stage };
                      }}
                      onClick={(event) => {
                        if (
                          !(
                            event.target instanceof HTMLElement &&
                            event.target.closest("button")
                          )
                        )
                          select({ id: ticket.id, stage });
                      }}
                    >
                      <div className="row">
                        <strong id={`${id}-${ticket.id}-title`}>
                          Mesa {ticket.table_number} · Comanda #
                          {ticket.order_number}
                        </strong>
                        <span>
                          {ticket.station === "balcao" ? "Balcão" : "Cozinha"}
                        </span>
                        <span>
                          {new Date(ticket.created_at).toLocaleTimeString(
                            "pt-BR",
                            { hour: "2-digit", minute: "2-digit" },
                          )}
                        </span>
                      </div>
                      <div id={`${id}-${ticket.id}-items`}>
                        {ticket.items.map((item, index) => (
                          <p key={index}>
                            <b>
                              {item.quantityMilli / 1000} × {item.name}
                            </b>
                            {item.note && <em>{item.note}</em>}
                          </p>
                        ))}
                      </div>
                      {actionable ? (
                        <button
                          disabled={locked}
                          tabIndex={chosen ? 0 : -1}
                          aria-label={ticketActions[stage]}
                          aria-keyshortcuts={chosen ? "Enter" : undefined}
                          aria-describedby={`${id}-${ticket.id}-title ${id}-${ticket.id}-items`}
                          onClick={() => void advance(ticket)}
                        >
                          {ticketActions[stage]}{" "}
                          <kbd aria-hidden="true">Enter</kbd>
                        </button>
                      ) : (
                        <p className="muted">
                          {stage === "pronto"
                            ? "Entrega confirmada pelo salão."
                            : "Preparo atualizado pela cozinha."}
                        </p>
                      )}
                    </article>
                  );
                })}
              {!tickets.some((t) => t.status === stage) && (
                <p className="empty">Nenhum pedido nesta etapa.</p>
              )}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
