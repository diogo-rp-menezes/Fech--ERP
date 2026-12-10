import {
  TaskStatus,
  ModuleView,
  TaskWindow,
  WorkspaceForm,
  TaskLauncher,
  TaskDetails,
} from "./Workspace.js";
import {
  CommandPalette,
  DomainTabs,
  SubmoduleTabs,
} from "./NavigationBar.js";
import {
  findNavContext,
  visibleNavGroups,
  type NavGroup,
} from "./navigation.js";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { api, ApiError, envelope, decimal, brl, formatDateBr } from "./api.js";
import { businessDate, totals, roles } from "../shared/domain.js";
import type { Command, Envelope } from "../shared/commands.js";
import type { State, Order, Report } from "../shared/views.js";
import "./style.css";
import "./desktop.css";
import { actionLabel } from "./labels.js";
import { field } from "./components.js";
import { CustomerManagement } from "./CustomerManagement.js";
import { PaymentDialog } from "./PaymentDialog.js";
import { DailyReconciliation } from "./DailyReconciliation.js";
import { DanfeNfceModal } from "./SaleNfceActions.js";
import { CashMovementForm, ShiftCloseForm } from "./FinancialForms.js";
import { SalesWorkspace } from "./SalesWorkspace.js";
import { ShiftConferenceWorkspace } from "./ShiftConferenceWorkspace.js";
import { ReportsWorkspace } from "./ReportsWorkspace.js";
import { PayablesWorkspace } from "./PayablesWorkspace.js";
import { BankingWorkspace } from "./BankingWorkspace.js";
import { CardReceivablesWorkspace } from "./CardReceivablesWorkspace.js";
import { BankReconciliationWorkspace } from "./BankReconciliationWorkspace.js";
import { PaymentMethodsWorkspace } from "./PaymentMethodsWorkspace.js";
import { ProductionWorkspace } from "./ProductionWorkspace.js";
import { CatalogManagement } from "./CatalogManagement.js";
import { EntriesWorkspace } from "./FiscalPurchaseWorkspace.js";
import { FiscalManagement } from "./FiscalManagement.js";
import { TrainingFiscalLab } from "./TrainingFiscalLab.js";
import { OrderProductEntry } from "./OrderProductEntry.js";
import { KitchenBoard } from "./KitchenBoard.js";
import { OrderBrowser } from "./OrderBrowser.js";
import { OrderIdentity } from "./OrderIdentity.js";
import { LookupControl, LookupModal } from "./LookupModal.js";
import type { DraftItem } from "../shared/order-entry.js";
function App() {
  const [training, setTraining] = useState(false);
  const [autoDanfe, setAutoDanfe] = useState<{
    saleId: string;
    series: number;
    number: number;
  } | null>(null);
  const [nfceHealth, setNfceHealth] = useState<{
    pendingContingencyCount: number;
    certDaysRemaining: number | null;
    certValidUntil: string | null;
  } | null>(null);
  const [flushingContingency, setFlushingContingency] = useState(false);
  const [fiscalSelection] = useState({
    product: "",
    visit: 0,
  });
  useEffect(() => {
    void fetch("/health")
      .then((r) => r.json())
      .then((health) => {
        if (health.environment === "training") setTraining(true);
      })
      .catch(() => {});
  }, []);
  const [state, setState] = useState<State | null>(null),
    [connected, setConnected] = useState(false),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [page, setPage] = useState("salão"),
    [selected, setSelected] = useState("");
  const [pending, setPending] = useState<Envelope | null>(null),
    [reportResult, setReport] = useState<{
      actorId: string;
      data: Report;
    } | null>(null),
    [date, setDate] = useState(businessDate(new Date()));
  const [draftRevision, setDraftRevision] = useState(0);
  const [entryFocus, setEntryFocus] = useState({ id: "", request: 0 });
  const [opened, setOpened] = useState<string[]>([]),
    [completion, setCompletion] = useState(0);
  const [lastPageByGroup, setLastPageByGroup] = useState<
    Record<string, string>
  >({});
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function selectPage(next: string) {
    setOpened((prev) => (prev.includes(next) ? prev : [...prev, next]));
    setPage(next);
    if (state) {
      const ctx = findNavContext(
        visibleNavGroups(state.actor.role, training),
        next,
      );
      if (ctx) {
        setLastPageByGroup((prev) => ({ ...prev, [ctx.group.id]: next }));
      }
    }
    setError("");
    setMessage("");
  }

  function selectGroup(group: NavGroup) {
    const remembered = lastPageByGroup[group.id];
    const target =
      remembered && group.items.some((i) => i.id === remembered)
        ? remembered
        : group.items[0].id;
    selectPage(target);
  }
  const [users, setUsers] = useState<
      {
        id: string;
        username: string;
        name: string;
        role: string;
        active: boolean;
      }[]
    >([]),
    [audit, setAudit] = useState<
      { id: number; action: string; actor_name: string; created_at: string }[]
    >([]);
  const actorId = state?.actor.id;
  const report =
    reportResult &&
    reportResult.actorId === actorId &&
    reportResult.data.date === date
      ? reportResult.data
      : null;
  const manager = state?.actor.role === "Gerente",
    cashier = manager || state?.actor.role === "Caixa",
    finance = cashier || state?.actor.role === "Contador";
  async function refresh() {
    try {
      const next = await api<State>("state");
      setState(next);
      setConnected(true);
      return next;
    } catch (e) {
      setConnected(false);
      if (e instanceof ApiError && e.status === 401) setState(null);
      throw e;
    }
  }
  useEffect(() => {
    void refresh().catch(() => {});
  }, []);
  useEffect(() => {
    if (!actorId) return;
    try {
      setPending(
        JSON.parse(localStorage.getItem("fecho:pending:" + actorId) ?? "null"),
      );
    } catch {
      setError("Pedido local ilegível. Procure o responsável antes de operar.");
    }
    const initialPage =
      state?.actor.role === "Cozinha"
        ? "cozinha"
        : state?.actor.role === "Contador"
          ? "gestão"
          : "salão";
    setPage(initialPage);
    setOpened([initialPage]);
    let socket: WebSocket | undefined,
      retry: ReturnType<typeof setTimeout> | undefined,
      disposed = false;
    function connect() {
      if (disposed) return;
      socket = new WebSocket(
        `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/v1/events`,
      );
      socket.onmessage = () => {
        void refresh().catch(() => {});
      };
      socket.onclose = () => {
        if (!disposed) retry = setTimeout(connect, 2000);
      };
      socket.onerror = () => {
        socket?.close();
      };
    }
    connect();
    const timer = setInterval(() => {
      void refresh().catch(() => {});
    }, 5000);
    return () => {
      disposed = true;
      clearInterval(timer);
      clearTimeout(retry);
      socket?.close();
    };
  }, [actorId]);
  useEffect(() => {
    if (!finance || !actorId || !date || page !== "gestão") return;
    let obsolete = false;
    void api<Report>(`reports/daily?date=${date}`)
      .then((data) => {
        if (!obsolete) setReport({ actorId, data });
      })
      .catch((e) => {
        if (!obsolete) setError(e.message);
      });
    return () => {
      obsolete = true;
    };
  }, [actorId, date, finance, page, state?.revision]);
  useEffect(() => {
    if (!manager || !actorId || page !== "equipe") return;
    let active = true;
    void Promise.all([
      api<typeof users>("users"),
      api<typeof audit>("audit"),
    ])
      .then(([u, a]) => {
        if (!active) return;
        setUsers(u);
        setAudit(a);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [actorId, manager, page, state?.revision]);
  useEffect(() => {
    if (!cashier || !actorId || training) return;
    let active = true;
    void api<{
      pendingContingencyCount: number;
      certDaysRemaining: number | null;
      certValidUntil: string | null;
    }>("fiscal/nfce/health")
      .then((data) => {
        if (active) setNfceHealth(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [actorId, cashier, training, state?.revision]);
  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await task();
      setCompletion((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Operação não concluída.");
    } finally {
      setBusy(false);
    }
  }
  async function submit(command: Command, retry?: Envelope) {
    if (!state) return false;
    if (!connected || (pending && !retry))
      throw Error(
        "Resolva o pedido pendente e confira a conexão com o servidor.",
      );
    const request = retry ?? envelope(command),
      key = "fecho:pending:" + state.actor.id;
    localStorage.setItem(key, JSON.stringify(request));
    setPending(request);
    try {
      const result = await api<{
        id: string;
        externalRefundRequired?: boolean;
      }>("commands", request);
      localStorage.removeItem(key);
      setPending(null);
      if (request.command.type === "order.send") {
        localStorage.removeItem(
          "fecho:draft:" + state.actor.id + ":" + request.command.orderId,
        );
        setDraftRevision((n) => n + 1);
      }
      setMessage(
        result.externalRefundRequired
          ? "Estorno registrado. Confirme também a restituição na maquininha/banco."
          : "Operação confirmada pelo servidor.",
      );
      await refresh();
      if (request.command.type === "sale.pay" && !training) {
        void (async () => {
          try {
            const issuer = await api<{ config: unknown | null }>("fiscal/issuer");
            if (!issuer.config) return;
            const emitted = await api<{
              status: string;
              series: number;
              number: number;
              xmotivo?: string | null;
            }>("fiscal/nfce/emit", { saleId: result.id });
            if (
              emitted.status === "authorized" ||
              emitted.status === "contingency"
            ) {
              setAutoDanfe({
                saleId: result.id,
                series: emitted.series,
                number: emitted.number,
              });
            } else if (emitted.xmotivo) {
              setError(`Venda confirmada · NFC-e: ${emitted.xmotivo}`);
            }
          } catch (e) {
            if (e instanceof ApiError && e.status === 422) {
              setError(`Venda confirmada · NFC-e pendente: ${e.message}`);
            }
          }
        })();
      }
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status < 500) {
        localStorage.removeItem(key);
        setPending(null);
        if (e.status === 409) await refresh();
      } else {
        setConnected(false);
      }
      throw e;
    }
  }
  function form(
    action: (data: FormData, form: HTMLFormElement) => Promise<unknown>,
  ) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      void run(() => action(new FormData(form), form));
    };
  }
  const locked = busy || !connected || !!pending;
  if (!state)
    return (
      <main className="login">
        {training && (
          <p className="training-notice">TREINAMENTO — dados fictícios</p>
        )}
        <div className="brand">
          fechô<span>OPERAÇÃO LOCAL</span>
        </div>
        <h1>Pronto para abrir a casa?</h1>
        <p>Entre com seu usuário da loja. O acesso funciona pela rede local.</p>
        <WorkspaceForm
          onSubmit={form(async (d) => {
            const actor = await api<State["actor"]>("auth/login", {
              username: d.get("username"),
              credential: d.get("credential"),
              pin: d.get("pin") === "on",
            });
            setMessage("Olá, " + actor.name);
            await refresh();
          })}
        >
          {field("Usuário", "username")}
          {field("Senha ou PIN", "credential", "password")}
          <label className="check">
            <input type="checkbox" name="pin" /> Usar PIN neste terminal
            cadastrado
          </label>
          <button disabled={busy}>Entrar</button>
        </WorkspaceForm>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <p className="muted">
          Os usuários são criados pelo responsável pela implantação. Sem
          credenciais padrão.
        </p>
      </main>
    );
  const shift = state.shifts.find((s) => !s.closed_at);
  const previousShift = state.shifts.find((s) => !!s.closed_at);
  const order = state.orders.find((o) => o.id === selected);
  const navGroups = visibleNavGroups(state.actor.role, training);
  const navContext =
    findNavContext(navGroups, page) ??
    (navGroups[0]
      ? { group: navGroups[0], item: navGroups[0].items[0] }
      : null);
  const firstPageId = navGroups[0]?.items[0]?.id ?? "salão";
  return (
    <TaskStatus.Provider
      value={{
        error,
        completion,
        busy,
        begin: () => {
          setError("");
          setMessage("");
        },
      }}
    >
      <div className="desktop-shell" key={state.actor.id}>
        <header className="application-header">
          {training && (
            <strong className="training-notice">
              TREINAMENTO — dados fictícios
            </strong>
          )}
          <button
            className="brand"
            type="button"
            onClick={() => selectPage(firstPageId)}
          >
            fechô<span>OPERAÇÃO LOCAL</span>
          </button>
          <div className="identity">
            <span
              className={"connection " + (connected ? "online" : "offline")}
            >
              {connected
                ? "Servidor da loja conectado"
                : "Servidor indisponível · gravações bloqueadas"}
            </span>
            <span title={state.actor.name + " · " + state.actor.role}>
              {state.actor.name} · {state.actor.role}
            </span>
            <button
              className="secondary"
              onClick={() =>
                void run(async () => {
                  await api("auth/logout", {});
                  setState(null);
                  setReport(null);
                  setSelected("");
                })
              }
            >
              Trocar operador
            </button>
          </div>
        </header>
        <DomainTabs
          groups={navGroups}
          activeGroupId={navContext?.group.id ?? ""}
          onSelectGroup={selectGroup}
          onOpenPalette={() => setPaletteOpen(true)}
        />
        <main className="application-main">
          <div className="page-title">
            <div className="page-title-left">
              <p className="eyebrow">UMA LOJA · UMA OPERAÇÃO</p>
              <h1>{navContext?.item.title ?? "Fechô ERP"}</h1>
              {navContext && navContext.group.items.length > 1 && (
                <SubmoduleTabs
                  group={navContext.group}
                  currentPage={page}
                  onSelectPage={selectPage}
                />
              )}
            </div>
            <span className="muted">
              {new Date().toLocaleDateString("pt-BR")}
            </span>
          </div>
          <div
            className="application-notices"
            aria-label="Situação da operação"
          >
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="success" role="status">
                {message}
              </p>
            )}
            {!training &&
              nfceHealth &&
              nfceHealth.pendingContingencyCount > 0 && (
                <div className="notice" role="status">
                  <strong>
                    {nfceHealth.pendingContingencyCount} NFC-e(s) em contingência
                    offline aguardando transmissão à SEFAZ.
                  </strong>
                  <button
                    type="button"
                    className="secondary small"
                    disabled={flushingContingency || !connected}
                    onClick={() => {
                      setFlushingContingency(true);
                      void api<{
                        processed: number;
                        authorized: number;
                        remaining: number;
                      }>("fiscal/nfce/flush-contingency", {})
                        .then((res) => {
                          setMessage(
                            `Retransmissão concluída: ${res.authorized} autorizada(s), ${res.remaining} pendente(s).`,
                          );
                          return api<{
                            pendingContingencyCount: number;
                            certDaysRemaining: number | null;
                            certValidUntil: string | null;
                          }>("fiscal/nfce/health");
                        })
                        .then(setNfceHealth)
                        .catch((e) =>
                          setError(
                            e instanceof Error
                              ? e.message
                              : "Falha ao retransmitir contingências.",
                          ),
                        )
                        .finally(() => setFlushingContingency(false));
                    }}
                  >
                    {flushingContingency
                      ? "Retransmitindo…"
                      : "Retransmitir agora"}
                  </button>
                </div>
              )}
            {!training &&
              nfceHealth &&
              nfceHealth.certDaysRemaining !== null &&
              nfceHealth.certDaysRemaining <= 30 && (
                <p className="error" role="status">
                  {nfceHealth.certDaysRemaining <= 0
                    ? "Certificado digital A1 vencido! Renove antes de emitir NFC-e."
                    : `Certificado digital A1 vence em ${nfceHealth.certDaysRemaining} dia(s).`}
                </p>
              )}
            {pending && (
              <div className="notice" role="status">
                <strong>
                  Confirmação pendente: {actionLabel(pending.command.type)}
                </strong>
                <p>
                  O pedido está guardado neste navegador. Repita com a mesma
                  identificação para consultar ou concluir sem duplicar.
                </p>
                <button
                  disabled={busy || !connected}
                  onClick={() =>
                    void run(() => submit(pending.command, pending))
                  }
                >
                  Conferir pedido pendente
                </button>
              </div>
            )}
          </div>
          <div className="module-host">
            {opened.includes("salão") && (
              <ModuleView name="salão" active={page === "salão"}>
                <div
                  className="workspace salon-workspace salon-bento"
                  data-order-selected={!!order}
                >
                  <OrderBrowser
                    orders={state.orders}
                    selected={selected}
                    locked={locked}
                    form={form}
                    submit={submit}
                    run={run}
                    onSelect={(id, fromSearch) => {
                      setSelected(id);
                      setEntryFocus((previous) => ({
                        id: fromSearch ? id : "",
                        request: previous.request + 1,
                      }));
                    }}
                  />
                  <section
                    className="bento-card salon-bento-pulse"
                    aria-label="Resumo do salão"
                  >
                    <div className="salon-pulse-stat">
                      <span>Abertas</span>
                      <strong>
                        {new Set(state.orders.map((o) => o.table_number)).size}{" "}
                        mesa(s) · {state.orders.length} cmd
                      </strong>
                    </div>
                    <div className="salon-pulse-divider" aria-hidden="true" />
                    <div className="salon-pulse-stat">
                      <span>Em consumo</span>
                      <strong>
                        {brl(
                          state.orders.reduce(
                            (sum, o) => sum + totals(o.items).totalCents,
                            0,
                          ),
                        )}
                      </strong>
                    </div>
                    <span
                      className={shift ? "nfce-badge-ok" : "stock-warn-badge"}
                    >
                      {shift ? "Caixa aberto" : "Caixa fechado"}
                    </span>
                  </section>
                  {order && (
                    <TaskWindow
                      open
                      wide
                      confirmDiscard={false}
                      title={`Mesa ${order.table_number} · Comanda #${order.order_number}`}
                      onClose={() => setSelected("")}
                    >
                      <OrderPanel
                        key={order.id}
                        order={order}
                        focusRequest={
                          entryFocus.id === order.id ? entryFocus.request : 0
                        }
                        state={state}
                        error={error}
                        draftRevision={draftRevision}
                        locked={locked}
                        cashier={!!cashier}
                        manager={!!manager}
                        submit={submit}
                        run={run}
                        form={form}
                        onClose={() => setSelected("")}
                      />
                    </TaskWindow>
                  )}
                </div>
              </ModuleView>
            )}
            {opened.includes("cozinha") && (
              <ModuleView
                name="cozinha"
                active={page === "cozinha"}
                tabIndex={-1}
              >
                <KitchenBoard
                  tickets={state.tickets}
                  role={state.actor.role}
                  locked={locked}
                  submit={submit}
                  run={run}
                />
              </ModuleView>
            )}
            {opened.includes("caixa") && (
              <ModuleView name="caixa" active={page === "caixa"}>
                <div className="caixa-bento">
                  <section
                    className={`bento-card bento-hero ${shift ? "bento-hero-open" : "bento-hero-closed"}`}
                  >
                    <div className="bento-card-head">
                      <div>
                        <p className="bento-eyebrow">OPERAÇÃO DO TURNO</p>
                        <h2>{shift ? "Turno aberto" : "Abrir turno"}</h2>
                      </div>
                      <span
                        className={
                          shift ? "nfce-badge-ok" : "stock-warn-badge"
                        }
                      >
                        {shift ? "Caixa em operação" : "Caixa fechado"}
                      </span>
                    </div>

                    {shift ? (
                      <div className="bento-hero-body">
                        <div className="bento-hero-kpi">
                          <span className="bento-kpi-label">Fundo inicial</span>
                          <strong className="bento-kpi-value">
                            {brl(shift.opening_cents)}
                          </strong>
                        </div>
                        <dl className="bento-meta-grid">
                          <div>
                            <dt>Operador</dt>
                            <dd>{shift.operator_name}</dd>
                          </div>
                          <div>
                            <dt>Data operacional</dt>
                            <dd>{formatDateBr(shift.business_date)}</dd>
                          </div>
                          {shift.previous_shift_id && (
                            <>
                              <div>
                                <dt>Esperado na passagem</dt>
                                <dd>
                                  {shift.expected_opening_cents === null
                                    ? "Não registrado"
                                    : brl(shift.expected_opening_cents)}
                                </dd>
                              </div>
                              <div>
                                <dt>Diferença na abertura</dt>
                                <dd>
                                  {shift.opening_difference_cents === null
                                    ? "Não apurada"
                                    : brl(shift.opening_difference_cents)}
                                </dd>
                              </div>
                            </>
                          )}
                        </dl>
                        {shift.opening_reason && (
                          <p className="bento-note muted">
                            Justificativa na abertura: {shift.opening_reason}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="bento-hero-body">
                        <p className="muted">
                          Nenhum turno aberto no momento. Confira o fundo de
                          troco na gaveta para iniciar o atendimento no caixa.
                        </p>
                        {previousShift && (
                          <div className="bento-hero-kpi">
                            <span className="bento-kpi-label">
                              Fundo deixado no turno anterior
                            </span>
                            <strong className="bento-kpi-value">
                              {previousShift.retained_cents === null
                                ? "Não registrado"
                                : brl(previousShift.retained_cents)}
                            </strong>
                          </div>
                        )}
                        <div className="bento-hero-actions">
                          <TaskLauncher
                            title="Abrir turno"
                            label="Abrir caixa"
                            className="primary"
                            disabled={locked}
                          >
                            {" "}
                            <WorkspaceForm
                              key={previousShift?.id ?? "primeira-abertura"}
                              onSubmit={form(async (d) => {
                                await submit({
                                  type: "shift.open",
                                  openingCents: decimal(d.get("opening")),
                                  previousShiftId: previousShift?.id,
                                  openingReason: String(
                                    d.get("openingReason") ?? "",
                                  ),
                                });
                              })}
                            >
                              {previousShift && (
                                <>
                                  <p>
                                    Fundo deixado pelo turno anterior:{" "}
                                    <strong>
                                      {previousShift.retained_cents === null
                                        ? "Não registrado"
                                        : brl(previousShift.retained_cents)}
                                    </strong>
                                  </p>
                                  {previousShift.handover && (
                                    <p>Passagem: {previousShift.handover}</p>
                                  )}
                                </>
                              )}
                              {field(
                                "Fundo contado em reais",
                                "opening",
                                "text",
                                ((previousShift?.retained_cents ?? 0) / 100)
                                  .toFixed(2)
                                  .replace(".", ","),
                              )}
                              {previousShift && (
                                <>
                                  <label className="check">
                                    <input type="checkbox" required /> Conferi o
                                    fundo recebido desta passagem
                                  </label>
                                  {field(
                                    "Justificativa da diferença na abertura ou fundo anterior não registrado",
                                    "openingReason",
                                    "text",
                                    "",
                                    false,
                                  )}
                                </>
                              )}
                              <button disabled={locked}>Abrir caixa</button>
                            </WorkspaceForm>
                          </TaskLauncher>
                        </div>
                      </div>
                    )}
                  </section>

                  <section className="bento-card bento-action bento-move">
                    <div className="bento-card-head">
                      <div>
                        <p className="bento-eyebrow">GAVETA</p>
                        <h2>Movimentar caixa</h2>
                      </div>
                    </div>
                    <p className="muted">
                      Registre suprimentos (entrada de troco) ou sangrias
                      (retiradas) com justificativa auditada.
                    </p>
                    <div className="bento-card-footer">
                      <TaskLauncher
                        title="Movimentar caixa"
                        label="Registrar movimento"
                        className="secondary"
                        disabled={locked || !shift}
                      >
                        {" "}
                        <CashMovementForm
                          shift={shift}
                          locked={locked}
                          submit={submit}
                          form={form}
                        />
                      </TaskLauncher>
                    </div>
                  </section>

                  <section className="bento-card bento-action bento-close">
                    <div className="bento-card-head">
                      <div>
                        <p className="bento-eyebrow">ENCERRAMENTO</p>
                        <h2>Contagem e passagem</h2>
                      </div>
                    </div>
                    <p className="muted">
                      Confira a gaveta e registre a passagem para o próximo
                      turno.
                    </p>
                    <div className="bento-card-footer">
                      <TaskLauncher
                        title="Contagem e passagem"
                        label="Conferir e fechar caixa"
                        className={shift ? "primary" : "secondary"}
                        disabled={locked || !shift}
                      >
                        <ShiftCloseForm
                          shift={shift}
                          locked={locked}
                          submit={submit}
                          form={form}
                        />
                      </TaskLauncher>
                    </div>
                  </section>

                  <section className="bento-card bento-stat">
                    <p className="bento-eyebrow">SALÃO AGORA</p>
                    <strong className="bento-stat-value">
                      {state.orders.length}{" "}
                      {state.orders.length === 1
                        ? "comanda aberta"
                        : "comandas abertas"}
                    </strong>
                    <p className="muted">
                      Em consumo:{" "}
                      <strong>
                        {brl(
                          state.orders.reduce(
                            (sum, o) => sum + totals(o.items).totalCents,
                            0,
                          ),
                        )}
                      </strong>
                    </p>
                  </section>

                  <section className="bento-card bento-stat">
                    <p className="bento-eyebrow">ÚLTIMA PASSAGEM</p>
                    {previousShift ? (
                      <>
                        <strong className="bento-stat-value">
                          {previousShift.retained_cents === null
                            ? "Sem registro"
                            : brl(previousShift.retained_cents)}
                        </strong>
                        <p className="muted">
                          {formatDateBr(previousShift.business_date)} ·{" "}
                          {previousShift.operator_name}
                          {previousShift.handover
                            ? ` · ${previousShift.handover}`
                            : ""}
                        </p>
                      </>
                    ) : (
                      <>
                        <strong className="bento-stat-value">—</strong>
                        <p className="muted">
                          Nenhum fechamento anterior registrado.
                        </p>
                      </>
                    )}
                  </section>

                  <section className="bento-card bento-stat">
                    <p className="bento-eyebrow">ACESSO RÁPIDO</p>
                    <p className="muted">
                      Consulte vendas emitidas ou audite fechamentos anteriores.
                    </p>
                    <div className="bento-quick-links">
                      {finance && (
                        <>
                          <button
                            type="button"
                            className="secondary small"
                            onClick={() => selectPage("vendas")}
                          >
                            Ver vendas
                          </button>
                          <button
                            type="button"
                            className="secondary small"
                            onClick={() => selectPage("conferência")}
                          >
                            Conferência de caixas
                          </button>
                        </>
                      )}
                    </div>
                  </section>
                </div>
              </ModuleView>
            )}
            {opened.includes("conferência") && (
              <ModuleView name="conferência" active={page === "conferência"}>
                <ShiftConferenceWorkspace
                  active={page === "conferência"}
                  initialDate={date}
                  revision={state.revision}
                  locked={locked}
                  canReview={manager || state.actor.role === "Contador"}
                />
              </ModuleView>
            )}
            {opened.includes("vendas") && (
              <ModuleView name="vendas" active={page === "vendas"}>
                <SalesWorkspace
                  active={page === "vendas"}
                  initialDate={date}
                  shift={shift}
                  revision={state.revision}
                  locked={locked}
                  training={training}
                  manager={manager}
                  cashier={cashier}
                  submit={submit}
                  form={form}
                />
              </ModuleView>
            )}
            {opened.includes("relatórios") && (
              <ModuleView name="relatórios" active={page === "relatórios"}>
                <ReportsWorkspace role={state.actor.role} />
              </ModuleView>
            )}
            {opened.includes("gestão") && (
              <ModuleView name="gestão" active={page === "gestão"}>
                <>
                  <div className="report-header">
                    <div className="report-header-left">
                      <label className="report-date-field">
                        <span>Data operacional</span>
                        <input
                          type="date"
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                        />
                      </label>
                      <button
                        type="button"
                        className="primary"
                        onClick={() => selectPage("conferência")}
                      >
                        Conferir caixas fechados
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => selectPage("vendas")}
                      >
                        Ver vendas do dia
                      </button>
                    </div>
                    <div
                      className="report-exports"
                      role="group"
                      aria-label="Exportações do dia"
                    >
                      <span className="report-exports-label">Exportar</span>
                      <a
                        className="button secondary small"
                        href={`/v1/reports/daily?date=${date}&format=csv`}
                        download={`fecho-vendas-${date}.csv`}
                      >
                        Vendas (CSV)
                      </a>
                      <a
                        className="button secondary small"
                        href={`/v1/reports/daily?date=${date}&format=receipts-csv`}
                        download={`fecho-recebimentos-${date}.csv`}
                      >
                        Recebimentos (CSV)
                      </a>
                      <a
                        className="button secondary small"
                        href={`/v1/reports/daily?date=${date}&format=shifts-csv`}
                        download={`fecho-turnos-${date}.csv`}
                      >
                        Turnos fechados (CSV)
                      </a>
                      <a
                        className="button secondary small"
                        href={`/v1/reports/daily?date=${date}&format=package`}
                        download={`fecho-pacote-diario-${date}.json`}
                        title="Pacote diário verificável (JSON + SHA-256)"
                      >
                        Pacote diário (JSON)
                      </a>
                    </div>
                  </div>
                  {report && (
                    <div className="report-results">
                      <div className="metrics report-metrics">
                        {[
                          {
                            label: "Vendas no dia",
                            value: String(report.summary.salesCount),
                            tone: "neutral",
                          },
                          {
                            label: "Total vendido",
                            value: brl(report.summary.totalCents),
                            tone: "accent",
                          },
                          {
                            label: "Serviço separado",
                            value: brl(report.summary.serviceCents),
                            tone: "neutral",
                          },
                          {
                            label: "Pendências fiscais",
                            value: String(report.summary.fiscalPending),
                            tone:
                              report.summary.fiscalPending > 0
                                ? "warn"
                                : "ok",
                          },
                        ].map((m) => (
                          <div
                            className={`metric metric-${m.tone}`}
                            key={m.label}
                          >
                            <span>{m.label}</span>
                            <strong>{m.value}</strong>
                          </div>
                        ))}
                      </div>
                      <DailyReconciliation report={report} />
                    </div>
                  )}
                </>
              </ModuleView>
            )}
            {opened.includes("fiado") && (
              <ModuleView name="fiado" active={page === "fiado"}>
                <CustomerManagement
                  state={state}
                  locked={locked}
                  submit={submit}
                  form={form}
                />
              </ModuleView>
            )}
            {opened.includes("pagar") && (
              <ModuleView name="pagar" active={page === "pagar"}>
                <PayablesWorkspace
                  active={page === "pagar"}
                  role={state.actor.role}
                  openShift={shift}
                  revision={state.revision}
                  locked={locked}
                  submit={submit}
                />
              </ModuleView>
            )}
            {opened.includes("bancos") && (
              <ModuleView name="bancos" active={page === "bancos"}>
                <BankingWorkspace
                  active={page === "bancos"}
                  role={state.actor.role}
                  revision={state.revision}
                  locked={locked}
                  submit={submit}
                />
              </ModuleView>
            )}
            {opened.includes("recebiveis") && (
              <ModuleView name="recebiveis" active={page === "recebiveis"}>
                <CardReceivablesWorkspace
                  active={page === "recebiveis"}
                  role={state.actor.role}
                  revision={state.revision}
                  locked={locked}
                  submit={submit}
                />
              </ModuleView>
            )}
            {opened.includes("conciliacao") && (
              <ModuleView name="conciliacao" active={page === "conciliacao"}>
                <BankReconciliationWorkspace
                  active={page === "conciliacao"}
                  role={state.actor.role}
                  revision={state.revision}
                  locked={locked}
                  submit={submit}
                />
              </ModuleView>
            )}
            {opened.includes("pagamentos") && (
              <ModuleView name="pagamentos" active={page === "pagamentos"}>
                <PaymentMethodsWorkspace
                  active={page === "pagamentos"}
                  role={state.actor.role}
                  revision={state.revision}
                  locked={locked}
                  submit={submit}
                />
              </ModuleView>
            )}
            {opened.includes("produção") && (
              <ModuleView name="produção" active={page === "produção"}>
                <ProductionWorkspace
                  state={state}
                  active={page === "produção"}
                  locked={locked}
                  submit={submit}
                />
              </ModuleView>
            )}
            {opened.includes("entradas") && (
              <ModuleView name="entradas" active={page === "entradas"}>
                <EntriesWorkspace
                  state={state}
                  active={page === "entradas"}
                  training={training}
                  locked={locked}
                  submit={submit}
                  form={form}
                />
              </ModuleView>
            )}
            {opened.includes("cadastros") && (
              <ModuleView name="cadastros" active={page === "cadastros"}>
                <CatalogManagement
                  state={state}
                  locked={locked}
                  submit={submit}
                  form={form}
                  canEditFiscal={!training}
                  onOpenEntries={() => selectPage("entradas")}
                />
              </ModuleView>
            )}
            {!training &&
              (manager || state.actor.role === "Contador") &&
              opened.includes("fiscal") && (
                <ModuleView name="fiscal" active={page === "fiscal"}>
                  <FiscalManagement
                    key={fiscalSelection.visit}
                    initialProduct={fiscalSelection.product}
                    active={page === "fiscal"}
                    locked={locked}
                    revision={state.revision}
                    form={form}
                    submit={submit}
                  />
                </ModuleView>
              )}
            {training && manager && opened.includes("laboratório") && (
              <ModuleView name="laboratório" active={page === "laboratório"}>
                <TrainingFiscalLab
                  products={state.products}
                  locked={locked}
                  form={form}
                  submit={submit}
                />
              </ModuleView>
            )}
            {opened.includes("equipe") && (
              <ModuleView name="equipe" active={page === "equipe"}>
                <div className="equipe-bento">
                  <section className="bento-card bento-hero-open equipe-bento-hero">
                    <div className="bento-card-head">
                      <div>
                        <p className="bento-eyebrow">PESSOAS E PERFIS</p>
                        <h2>Equipe da loja</h2>
                      </div>
                      <span className="nfce-badge-ok">
                        {users.filter((u) => u.active).length} ativo(s) de{" "}
                        {users.length}
                      </span>
                    </div>
                    <p className="muted">
                      Crie acessos individuais por função (Gerente, Caixa,
                      Garçom, Cozinha ou Contador) e controle quem opera a loja.
                    </p>
                    <div className="bento-hero-actions">
                      <TaskLauncher
                        title="Criar usuário"
                        label="Novo usuário"
                        className="primary"
                        disabled={locked}
                      >
                        {" "}
                        <WorkspaceForm
                          onSubmit={form(async (d, f) => {
                            await api("users", {
                              username: d.get("username"),
                              name: d.get("name"),
                              password: d.get("password"),
                              pin: d.get("pin"),
                              role: d.get("role"),
                            });
                            f.reset();
                            setMessage("Usuário criado.");
                            setUsers(await api("users"));
                          })}
                        >
                          {field("Nome", "name")}
                          {field("Usuário", "username")}
                          {field(
                            "Senha (mínimo 12 caracteres)",
                            "password",
                            "password",
                          )}
                          {field("PIN (6 a 12 dígitos)", "pin", "password")}
                          <label>
                            Perfil
                            <select name="role">
                              {roles.map((r) => (
                                <option key={r}>{r}</option>
                              ))}
                            </select>
                          </label>
                          <button disabled={locked}>Criar usuário</button>
                        </WorkspaceForm>
                      </TaskLauncher>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() =>
                          void run(async () => {
                            setUsers(await api("users"));
                            setAudit(await api("audit"));
                          })
                        }
                      >
                        Consultar usuários e auditoria
                      </button>
                    </div>
                  </section>

                  <section className="bento-card equipe-bento-terminal">
                    <div className="bento-card-head">
                      <div>
                        <p className="bento-eyebrow">ACESSO RÁPIDO</p>
                        <h2>Terminal de PIN</h2>
                      </div>
                    </div>
                    <p className="muted">
                      Autorize este navegador ou computador do balcão para
                      troca rápida de operador usando apenas PIN.
                    </p>
                    <div className="bento-card-footer">
                      <TaskLauncher
                        title="Cadastrar terminal"
                        label="Cadastrar este terminal"
                        className="secondary"
                        disabled={locked}
                      >
                        <WorkspaceForm
                          onSubmit={form(async (d) => {
                            await api("terminals", { name: d.get("name") });
                            setMessage(
                              "Este navegador foi cadastrado para troca por PIN.",
                            );
                          })}
                        >
                          {field("Nome deste terminal", "name")}
                          <button className="secondary" disabled={locked}>
                            Cadastrar este terminal
                          </button>
                        </WorkspaceForm>
                      </TaskLauncher>
                    </div>
                  </section>

                  <section className="bento-card equipe-bento-users">
                    <div className="bento-card-head">
                      <div>
                        <p className="bento-eyebrow">CONTAS DE ACESSO</p>
                        <h2>Usuários cadastrados</h2>
                      </div>
                      <span className="muted">{users.length} registro(s)</span>
                    </div>
                    <div className="equipe-scroll-list">
                      {!users.length && (
                        <p className="empty report-empty">
                          Nenhum usuário carregado.
                        </p>
                      )}
                      {users.map((u) => (
                        <article className="equipe-user-row" key={u.id}>
                          <div className="equipe-user-info">
                            <strong>{u.name}</strong>
                            <span className="muted">
                              @{u.username} · {u.role}
                            </span>
                          </div>
                          <div className="equipe-user-actions">
                            <span
                              className={
                                u.active ? "nfce-badge-ok" : "badge-muted"
                              }
                            >
                              {u.active ? "Ativo" : "Inativo"}
                            </span>
                            <button
                              type="button"
                              className="secondary small"
                              disabled={locked}
                              onClick={() =>
                                void run(async () => {
                                  await submit({
                                    type: "user.active",
                                    userId: u.id,
                                    active: !u.active,
                                  });
                                  setUsers(await api("users"));
                                })
                              }
                            >
                              {u.active ? "Desativar" : "Reativar"}
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>

                  <section className="bento-card equipe-bento-audit">
                    <div className="bento-card-head">
                      <div>
                        <p className="bento-eyebrow">RASTREABILIDADE</p>
                        <h2>Auditoria recente</h2>
                      </div>
                      <span className="muted">{audit.length} evento(s)</span>
                    </div>
                    <div className="equipe-scroll-list">
                      {!audit.length && (
                        <p className="empty report-empty">
                          Nenhum evento de auditoria recente.
                        </p>
                      )}
                      {audit.map((a) => (
                        <div className="equipe-audit-row" key={a.id}>
                          <strong>{actionLabel(a.action)}</strong>
                          <span className="muted">
                            {a.actor_name} ·{" "}
                            {new Date(a.created_at).toLocaleString("pt-BR")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </ModuleView>
            )}
          </div>
        </main>
        <footer className="application-status">
          Fechô · piloto assistido · emissão fiscal e aprovação de pagamentos
          nos sistemas externos
        </footer>
        <CommandPalette
          open={paletteOpen}
          groups={navGroups}
          currentPage={page}
          onSelect={selectPage}
          onClose={() => setPaletteOpen(false)}
        />
        {autoDanfe && (
          <DanfeNfceModal
            saleId={autoDanfe.saleId}
            title={`DANFE NFC-e ${autoDanfe.series}/${autoDanfe.number}`}
            onClose={() => setAutoDanfe(null)}
          />
        )}
      </div>
    </TaskStatus.Provider>
  );
}
type OrderProps = {
  focusRequest: number;
  error: string;
  order: Order;
  state: State;
  draftRevision: number;
  locked: boolean;
  cashier: boolean;
  manager: boolean;
  submit: (command: Command) => Promise<boolean | undefined>;
  run: (fn: () => Promise<unknown>) => Promise<void>;
  form: (
    fn: (d: FormData, f: HTMLFormElement) => Promise<unknown>,
  ) => (e: FormEvent<HTMLFormElement>) => void;
  onClose?: () => void;
};
function OrderPanel({
  focusRequest,
  error,
  order,
  state,
  draftRevision,
  locked,
  cashier,
  manager,
  submit,
  run,
  form,
}: OrderProps) {
  const [quote, setQuote] = useState<Order | null>(null);
  const sending = useRef(false);
  const draftPreview = useRef<HTMLDivElement>(null);
  const key = "fecho:draft:" + state.actor.id + ":" + order.id;
  const [draft, setDraft] = useState<DraftItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "[]");
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      setDraft(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {
      /* Rascunho atual permanece para recuperação manual. */
    }
  }, [state.revision, key, draftRevision]);
  useEffect(() => {
    const receive = (e: StorageEvent) => {
      if (e.key === key) {
        try {
          setDraft(JSON.parse(e.newValue ?? "[]"));
        } catch {
          /* Mantém o rascunho para recuperação manual. */
        }
      }
    };
    window.addEventListener("storage", receive);
    return () => window.removeEventListener("storage", receive);
  }, [key]);
  function save(next: typeof draft) {
    localStorage.setItem(key, JSON.stringify(next));
    setDraft(next);
  }
  function addDraft(item: DraftItem) {
    if (locked || sending.current) return false;
    if (draft.length >= 50 || order.items.length + draft.length >= 500)
      throw Error(
        "Limite de itens atingido. Envie ou revise o rascunho antes de adicionar.",
      );
    save([...draft, item]);
    requestAnimationFrame(() => {
      if (draftPreview.current?.parentElement)
        draftPreview.current.parentElement.scrollTop = 0;
    });
    return true;
  }
  async function sendDraft() {
    if (locked || sending.current || !draft.length) return;
    sending.current = true;
    try {
      if (
        await submit({
          type: "order.send",
          orderId: order.id,
          expectedVersion: order.version,
          items: draft,
        })
      )
        save([]);
    } finally {
      sending.current = false;
    }
  }
  return (
    <div className="salon-order-modal-grid">
      <div className="salon-order-modal-left">
        <div className="salon-order-entry-box">
          <OrderProductEntry
            order={order}
            products={state.products}
            focusRequest={focusRequest}
            draft={draft}
            locked={locked}
            onAdd={addDraft}
            onSend={() => run(sendDraft)}
          />
        </div>

        {!!draft.length && (
          <div className="draft" ref={draftPreview}>
            <strong>Rascunho · ainda não enviado</strong>
            {draft.map((i, n) => (
              <p key={n} className="draft-row">
                <span>
                  {i.quantityMilli / 1000} ×{" "}
                  {state.products.find((p) => p.id === i.productId)?.name}{" "}
                  {i.note && <small>{i.note}</small>}
                </span>
                <button
                  className="link"
                  disabled={locked}
                  onClick={() => save(draft.filter((_, j) => j !== n))}
                >
                  Remover
                </button>
              </p>
            ))}
            <WorkspaceForm onSubmit={form(sendDraft)}>
              <button disabled={locked}>Enviar pedido à cozinha</button>
            </WorkspaceForm>
          </div>
        )}

        <div className="salon-order-meta">
          <OrderIdentity
            order={order}
            locked={locked}
            form={form}
            submit={submit}
          />
          {cashier && (
            <OrderCustomerSelect
              order={order}
              customers={state.customers}
              locked={locked}
              onChange={(customerId) => {
                void run(() =>
                  submit({
                    type: "order.customer",
                    orderId: order.id,
                    expectedVersion: order.version,
                    customerId,
                  }),
                );
              }}
            />
          )}
        </div>
      </div>

      <div className="salon-order-modal-right">
        <div className="salon-order-items salon-order-items-scroll">
          <div className="salon-items-head">
            <span>Itens enviados ({order.items.length})</span>
            <span className="muted">
              Comanda {order.id.slice(0, 8)} · v{order.version}
            </span>
          </div>
          {!order.items.length && (
            <p className="muted salon-no-items">
              Nenhum item enviado ainda. Use F2 ou F3 ao lado para lançar.
            </p>
          )}
          {order.items.map((i, n) => (
            <div className="item" key={n}>
              <span>
                {i.quantityMilli / 1000} × {i.name}
                {i.note && <small>{i.note}</small>}
              </span>
              <b>{brl(Math.round((i.unitCents * i.quantityMilli) / 1000))}</b>
            </div>
          ))}
        </div>

        <div className="salon-order-footer">
          <p className="total">
            Subtotal <strong>{brl(totals(order.items).totalCents)}</strong>
          </p>
          {cashier && !!order.items.length && (
            <>
              {draft.length > 0 && (
                <p role="status" className="salon-draft-warning">
                  Envie ou remova os itens do rascunho antes de receber.
                </p>
              )}
              <button
                disabled={locked || draft.length > 0}
                className="order-receive"
                onClick={() => setQuote(order)}
              >
                Receber e encerrar comanda
              </button>
            </>
          )}
          {manager && (
            <TaskDetails
              onOpen={(element) => {
                if (element.open)
                  element.querySelector("form")!.dataset.expectedVersion =
                    String(order.version);
              }}
            >
              <summary>Cancelar comanda</summary>
              <WorkspaceForm
                onSubmit={form(async (d, f) => {
                  await submit({
                    type: "order.cancel",
                    orderId: order.id,
                    expectedVersion: Number(f.dataset.expectedVersion),
                    reason: String(d.get("reason")),
                    returnStock: d.get("returnStock") === "on",
                  });
                })}
              >
                {field("Motivo do cancelamento", "reason")}
                <label className="check">
                  <input name="returnStock" type="checkbox" /> Revenda retornou
                  fisicamente ao estoque
                </label>
                <button className="danger" disabled={locked}>
                  Confirmar cancelamento
                </button>
              </WorkspaceForm>
            </TaskDetails>
          )}
        </div>
      </div>

      {quote && (
        <PaymentDialog
          quote={quote}
          currentVersion={order.version}
          state={state}
          locked={locked}
          error={error}
          submit={submit}
          form={form}
          close={() => setQuote(null)}
          hasDraft={() =>
            JSON.parse(localStorage.getItem(key) ?? "[]").length > 0
          }
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

function OrderCustomerSelect({
  order,
  customers,
  locked,
  onChange,
}: {
  order: Order;
  customers: State["customers"];
  locked: boolean;
  onChange: (customerId: string | null) => void;
}) {
  const [lookupOpen, setLookupOpen] = useState(false);
  const selectRef = useRef<HTMLSelectElement>(null);
  const activeCustomers = customers.filter((c) => c.active);
  return (
    <>
      <label>
        Cliente cadastrado (para fiado)
        <LookupControl
          title="Cliente cadastrado"
          disabled={locked}
          onOpen={() => setLookupOpen(true)}
        >
          <select
            ref={selectRef}
            value={order.customer_id ?? ""}
            disabled={locked}
            onChange={(e) => onChange(e.target.value || null)}
          >
            <option value="">Sem cliente identificado</option>
            {activeCustomers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </LookupControl>
      </label>
      <LookupModal
        open={lookupOpen}
        title="Consultar cliente (F2)"
        placeholder="Buscar por nome ou telefone…"
        selectedValue={order.customer_id ?? ""}
        allowClear
        clearLabel="Sem cliente"
        items={activeCustomers.map((c) => ({
          value: c.id,
          label: c.name,
          meta: `Disp. ${brl(c.credit_limit_cents - c.debt_cents)}${c.phone ? ` · ${c.phone}` : ""}`,
          searchText: `${c.phone} ${c.email}`,
        }))}
        onSelect={(val) => onChange(val || null)}
        onClose={() => {
          setLookupOpen(false);
          requestAnimationFrame(() => selectRef.current?.focus());
        }}
      />
    </>
  );
}
