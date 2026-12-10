import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type FormHTMLAttributes,
  type DetailsHTMLAttributes,
} from "react";
export const TaskStatus = createContext({
  error: "",
  completion: 0,
  busy: false,
  begin: () => {},
});
const WindowContext = createContext<{
  cancel: () => void;
  setEdited: (edited: boolean) => void;
} | null>(null);
export function useWindowEditState() {
  return useContext(WindowContext)?.setEdited;
}
export function WindowCancel({ children }: { children: ReactNode }) {
  const context = useContext(WindowContext);
  return (
    <button
      type="button"
      className="secondary"
      onClick={() => context?.cancel()}
    >
      {children}
    </button>
  );
}
export function WorkspaceForm({
  children,
  ...props
}: FormHTMLAttributes<HTMLFormElement>) {
  const window = useContext(WindowContext);
  if (!window) return <form {...props}>{children}</form>;
  const nodes = Children.toArray(children),
    last = nodes.at(-1);
  const actions =
    isValidElement<{ className?: string }>(last) &&
    (last.type === "button" ||
      last.props.className?.includes("customer-actions"))
      ? nodes.pop()
      : null;
  const hasCancel =
    isValidElement<{ className?: string }>(actions) &&
    actions.props.className?.includes("customer-actions");
  return (
    <form
      {...props}
      className={["window-form", props.className].filter(Boolean).join(" ")}
    >
      <div className="window-form-body">{nodes}</div>
      <div className="window-form-actions">
        {!hasCancel && (
          <button type="button" className="secondary" onClick={window.cancel}>
            Cancelar
          </button>
        )}
        {actions}
      </div>
    </form>
  );
}
export function TaskWindow({
  open,
  title,
  children,
  onClose,
  autoClose = false,
  compact = false,
  wide = false,
  confirmDiscard = true,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  autoClose?: boolean;
  compact?: boolean;
  wide?: boolean;
  confirmDiscard?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    opener = useRef<HTMLElement | null>(null),
    editedField = useRef<HTMLElement | null>(null),
    attempt = useRef<number | null>(null);
  const [dirty, setDirty] = useState(false),
    [discard, setDiscard] = useState(false),
    id = useId(),
    status = useContext(TaskStatus);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    opener.current = document.activeElement as HTMLElement;
    status.begin();
    setDirty(false);
    setDiscard(false);
    element.showModal();
    const field = element.querySelector<HTMLElement>(
      "input:not([type=checkbox]):not([disabled]),select:not([disabled]),textarea",
    );
    field?.focus({ preventScroll: true });
    return () => {
      element.close();
      const target = opener.current;
      requestAnimationFrame(() => {
        if (target?.isConnected) target.focus({ preventScroll: true });
      });
    };
  }, [open]);
  useEffect(() => {
    if (
      open &&
      autoClose &&
      attempt.current !== null &&
      status.completion > attempt.current
    ) {
      attempt.current = null;
      onClose();
    }
  }, [status.completion, open, autoClose, onClose]);
  const requestClose = () => {
    if (discard) return;
    if (confirmDiscard && dirty) {
      editedField.current = document.activeElement as HTMLElement;
      setDiscard(true);
    } else onClose();
  };
  return (
    <dialog
      ref={dialog}
      className={`task-window${compact ? " task-window-compact" : ""}${wide ? " task-window-wide" : ""}`}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onChangeCapture={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest("dialog") !== dialog.current
        )
          return;
        if (
          !(
            event.target instanceof HTMLInputElement &&
            event.target.type === "search"
          )
        )
          setDirty(true);
      }}
      onSubmitCapture={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest("dialog") !== dialog.current
        )
          return;
        attempt.current = status.completion;
      }}
    >
      <header className="task-titlebar">
        <h2 id={id}>{title}</h2>
        <button
          type="button"
          className="window-close"
          aria-label={"Fechar " + title}
          onClick={requestClose}
        >
          ×
        </button>
      </header>
      {discard && (
        <div className="task-discard" role="alert">
          <strong>Descartar alterações desta janela?</strong>
          <p>Os dados preenchidos ainda não foram concluídos.</p>
          <div className="row">
            <button
              type="button"
              className="secondary"
              autoFocus
              onClick={() => {
                setDiscard(false);
                requestAnimationFrame(() =>
                  editedField.current?.focus({ preventScroll: true }),
                );
              }}
            >
              Continuar editando
            </button>
            <button type="button" className="danger" onClick={onClose}>
              Descartar alterações
            </button>
          </div>
        </div>
      )}
      {status.error && (
        <p className="error task-error" role="alert">
          {status.error}
        </p>
      )}
      {status.busy && (
        <p className="task-progress" role="status">
          Aguarde a confirmação do servidor…
        </p>
      )}
      <div className="task-body" inert={discard}>
        <WindowContext.Provider
          value={{
            cancel: requestClose,
            setEdited: (edited) => {
              setDirty(edited);
              if (!edited) setDiscard(false);
            },
          }}
        >
          {children}
        </WindowContext.Provider>
      </div>
    </dialog>
  );
}
export function TaskLauncher({
  title,
  label = title,
  ariaLabel,
  children,
  disabled = false,
  className = "secondary",
  autoClose = true,
  wide = false,
}: {
  title: string;
  label?: string;
  ariaLabel?: string;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
  autoClose?: boolean;
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={ariaLabel}
        title={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
      {open && (
        <TaskWindow
          open
          title={title}
          onClose={() => setOpen(false)}
          autoClose={autoClose}
          wide={wide}
        >
          {children}
        </TaskWindow>
      )}
    </>
  );
}
export function TaskDetails({
  children,
  title,
  onOpen,
  ...props
}: Omit<DetailsHTMLAttributes<HTMLDetailsElement>, "onToggle"> & {
  title?: string;
  onOpen?: (element: HTMLDetailsElement) => void;
}) {
  const details = useRef<HTMLDetailsElement>(null),
    [open, setOpen] = useState(false),
    nodes = Children.toArray(children),
    summary = nodes.find(
      (child) => isValidElement(child) && child.type === "summary",
    );
  const label =
    title ??
    (isValidElement<{ children: ReactNode }>(summary)
      ? String(summary.props.children)
      : "Tarefa");
  const close = () => {
    if (details.current) details.current.open = false;
    setOpen(false);
  };
  useLayoutEffect(() => {
    if (open && details.current) onOpen?.(details.current);
  }, [open]);
  return (
    <details
      {...props}
      ref={details}
      className={["task-entry", props.className].filter(Boolean).join(" ")}
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
      }}
    >
      {summary}
      {open && (
        <TaskWindow open title={label} onClose={close} autoClose>
          {nodes.filter((node) => node !== summary)}
        </TaskWindow>
      )}
    </details>
  );
}
export function WorkspaceTabs({
  pages,
  current,
  onSelect,
}: {
  pages: string[];
  current: string;
  onSelect: (page: string) => void;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  return (
    <nav
      role="tablist"
      aria-label="Áreas de trabalho"
      className="workspace-tabs"
    >
      {pages.map((page, index) => (
        <button
          key={page}
          ref={(e) => {
            refs.current[page] = e;
          }}
          role="tab"
          id={"tab-" + page}
          aria-controls={"view-" + page}
          aria-selected={page === current}
          tabIndex={page === current ? 0 : -1}
          className={page === current ? "active" : ""}
          onClick={() => onSelect(page)}
          onKeyDown={(e) => {
            const next =
              e.key === "ArrowRight"
                ? (index + 1) % pages.length
                : e.key === "ArrowLeft"
                  ? (index - 1 + pages.length) % pages.length
                  : e.key === "Home"
                    ? 0
                    : e.key === "End"
                      ? pages.length - 1
                      : -1;
            if (next >= 0) {
              e.preventDefault();
              onSelect(pages[next]);
              refs.current[pages[next]]?.focus();
            }
          }}
        >
          {page[0].toLocaleUpperCase() + page.slice(1)}
        </button>
      ))}
    </nav>
  );
}
export function ModuleView({
  name,
  active,
  tabIndex = 0,
  children,
}: {
  name: string;
  active: boolean;
  tabIndex?: 0 | -1;
  children: ReactNode;
}) {
  return (
    <section
      id={"view-" + name}
      aria-labelledby={"tab-" + name}
      role="tabpanel"
      hidden={!active}
      inert={!active}
      tabIndex={tabIndex}
      className={"module-screen module-" + name}
    >
      {children}
    </section>
  );
}
