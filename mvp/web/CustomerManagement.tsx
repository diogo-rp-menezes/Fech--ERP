import { WorkspaceForm, TaskWindow, WindowCancel } from "./Workspace.js";
import { useEffect, useRef, useState } from "react";
import type { Customer, State, Shift } from "../shared/views.js";
import {
  CashReview,
  useCashReview,
  reviewedShiftFields,
} from "./CashReview.js";
import { api, brl, decimal } from "./api.js";
import type { FinancialAccountRow } from "../shared/banking.js";
import {
  formatCustomerPhone,
  matchesCustomerPhone,
  parseCustomerLimit,
  parseCustomerPhone,
} from "../shared/customer-input.js";
import { CustomerLimitInput, CustomerPhoneInput } from "./CustomerInputs.js";
import { Panel, field, type Submit, type FormHandler } from "./components.js";
import { LookupControl, LookupModal } from "./LookupModal.js";
type Editor = { mode: "create" } | { mode: "edit"; customer: Customer };
type Props = {
  state: State;
  locked: boolean;
  submit: Submit;
  form: FormHandler;
};
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase();
const matches = (c: Customer, query: string) =>
  normalize([c.name, c.phone, c.email].join(" ")).includes(normalize(query)) ||
  matchesCustomerPhone(c.phone, query);
const identity = (c: Customer) =>
  formatCustomerPhone(c.phone) || c.email || "Código " + c.id.slice(0, 8);
const fields = (d: FormData) => ({
  name: String(d.get("name")),
  creditLimitCents: parseCustomerLimit(String(d.get("limit") ?? "")),
  phone: parseCustomerPhone(String(d.get("phone") ?? "")),
  email: String(d.get("email") ?? ""),
  notes: String(d.get("notes") ?? ""),
});
export function CustomerManagement({ state, locked, submit, form }: Props) {
  const [area, setArea] = useState<"clients" | "receipts">("clients"),
    [query, setQuery] = useState(""),
    [receiptQuery, setReceiptQuery] = useState(""),
    [inactive, setInactive] = useState(false),
    [selectedId, setSelectedId] = useState(""),
    [editor, setEditor] = useState<Editor | null>(null),
    [receipt, setReceipt] = useState<Customer | null>(null),
    [clientLookupOpen, setClientLookupOpen] = useState(false),
    [debtorLookupOpen, setDebtorLookupOpen] = useState(false);
  const clientQueryRef = useRef<HTMLInputElement>(null);
  const debtorQueryRef = useRef<HTMLInputElement>(null);
  const detail = useRef<HTMLElement>(null);
  const manager = state.actor.role === "Gerente",
    cashier = manager || state.actor.role === "Caixa";
  const selected = state.customers.find((c) => c.id === selectedId),
    activeCustomers = state.customers.filter((c) => c.active),
    debtors = state.customers.filter((c) => c.debt_cents > 0),
    totalDebtCents = debtors.reduce((sum, c) => sum + c.debt_cents, 0),
    totalLimitCents = activeCustomers.reduce(
      (sum, c) => sum + c.credit_limit_cents,
      0,
    );
  const currentEditor =
    editor?.mode === "edit"
      ? state.customers.find((c) => c.id === editor.customer.id)
      : null;
  const editorStale =
    editor?.mode === "edit" &&
    currentEditor?.version !== editor.customer.version;
  const currentReceipt = receipt
      ? state.customers.find((c) => c.id === receipt.id)
      : null,
    receiptStale = !!receipt && currentReceipt?.version !== receipt.version;
  const changing = !!editor || !!receipt;
  useEffect(() => {
    if (selectedId || editor || receipt) {
      detail.current?.focus({ preventScroll: true });
      detail.current?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedId, editor, receipt]);
  return (
    <div className="customer-app fiado-bento-app">
      <div className="fiado-bento-top">
        <section className="bento-card bento-hero-open fiado-bento-nav">
          <div className="bento-card-head">
            <div>
              <p className="bento-eyebrow">CLIENTES E CRÉDITO</p>
              <h2>Carteira de fiado</h2>
            </div>
            {cashier && (
              <button
                type="button"
                className="primary"
                disabled={locked || changing}
                onClick={() => {
                  setArea("clients");
                  setEditor({ mode: "create" });
                }}
              >
                Novo cliente
              </button>
            )}
          </div>
          <div
            className="customer-switch"
            role="group"
            aria-label="Clientes e fiado"
          >
            <button
              type="button"
              aria-pressed={area === "clients"}
              disabled={changing || locked}
              onClick={() => setArea("clients")}
            >
              Clientes
            </button>
            <button
              type="button"
              aria-pressed={area === "receipts"}
              disabled={changing || locked}
              onClick={() => setArea("receipts")}
            >
              Receber fiado
            </button>
          </div>
        </section>

        <section
          className={`bento-card fiado-bento-stat ${totalDebtCents > 0 ? "fiado-bento-warn" : "fiado-bento-ok"}`}
        >
          <p className="bento-eyebrow">TOTAL A RECEBER</p>
          <strong className="bento-stat-value">{brl(totalDebtCents)}</strong>
          <p className="muted">
            {debtors.length} cliente(s) com saldo em aberto
          </p>
        </section>

        <section className="bento-card fiado-bento-stat">
          <p className="bento-eyebrow">CARTEIRA ATIVA</p>
          <strong className="bento-stat-value">
            {activeCustomers.length} cliente(s)
          </strong>
          <p className="muted">Limite total: {brl(totalLimitCents)}</p>
        </section>
      </div>
      {editor && (
        <TaskWindow
          open
          title={editor.mode === "create" ? "Novo cliente" : "Editar cadastro"}
          onClose={() => setEditor(null)}
          compact
        >
          {" "}
          <WorkspaceForm
            key={
              editor.mode === "edit"
                ? editor.customer.id + ":" + editor.customer.version
                : "new"
            }
            onSubmit={form(async (d) => {
              if (editorStale)
                throw Error(
                  "O cadastro mudou. Recarregue os dados antes de salvar.",
                );
              if (
                await submit(
                  editor.mode === "create"
                    ? { type: "customer.create", ...fields(d) }
                    : {
                        type: "customer.update",
                        customerId: editor.customer.id,
                        expectedVersion: editor.customer.version,
                        ...fields(d),
                        active: manager
                          ? d.get("active") === "on"
                          : editor.customer.active,
                      },
                )
              )
                setEditor(null);
            })}
          >
            {editor.mode === "edit" && (
              <p>
                Você está editando <strong>{editor.customer.name}</strong> ·{" "}
                {identity(editor.customer)}
              </p>
            )}
            <CustomerFields
              customer={editor.mode === "edit" ? editor.customer : undefined}
              manager={manager}
            />
            {editor.mode === "edit" && (
              <label className="check">
                <input
                  name="active"
                  type="checkbox"
                  defaultChecked={editor.customer.active}
                  disabled={!manager}
                />{" "}
                Cliente ativo
              </label>
            )}
            {editorStale && (
              <div role="alert" className="customer-warning">
                <p>
                  Este cadastro mudou em outro terminal. Recarregue os dados
                  para conferir antes de salvar.
                </p>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    if (currentEditor)
                      setEditor({
                        mode: "edit",
                        customer: { ...currentEditor },
                      });
                  }}
                >
                  Recarregar cadastro
                </button>
              </div>
            )}
            <p className="muted">
              Somente gerente altera limite e situação. Inativar preserva o
              histórico e exige ausência de dívida e de comanda aberta
              vinculada.
            </p>
            <div className="customer-actions">
              <WindowCancel>Cancelar edição</WindowCancel>
              <button disabled={locked || editorStale}>
                {editor.mode === "create"
                  ? "Cadastrar cliente"
                  : "Salvar cliente"}
              </button>
            </div>
          </WorkspaceForm>
        </TaskWindow>
      )}
      {area === "clients" ? (
        <div className="workspace customer-workspace customer-workspace-hub">
          <Panel
            title="Clientes cadastrados"
            filters={
              <>
                <label>
                  Buscar clientes
                  <LookupControl
                    title="Clientes"
                    disabled={!state.customers.length}
                    onOpen={() => setClientLookupOpen(true)}
                  >
                    <input
                      ref={clientQueryRef}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Nome, telefone ou F2"
                    />
                  </LookupControl>
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={inactive}
                    onChange={(e) => setInactive(e.target.checked)}
                  />{" "}
                  Incluir clientes inativos
                </label>
              </>
            }
          >
            <p className="muted">
              Selecione um cliente para consultar os saldos ou editar o cadastro.
            </p>
            <div className="customer-list">
              {state.customers
                .filter((c) => (inactive || c.active) && matches(c, query))
                .map((c) => (
                  <button
                    type="button"
                    className="customer-choice"
                    key={c.id}
                    aria-label={`Selecionar cliente ${c.name} · ${identity(c)}`}
                    aria-pressed={selectedId === c.id}
                    disabled={locked || !!editor}
                    onClick={() => setSelectedId(c.id)}
                  >
                    <span className="customer-choice-title">
                      <strong>{c.name}</strong>
                      <span className="customer-badge">
                        {c.active ? "Ativo" : "Inativo"}
                      </span>
                    </span>
                    <span className="muted">{identity(c)}</span>
                    <span>
                      Em aberto <b>{brl(c.debt_cents)}</b>
                      <small>Ver cadastro →</small>
                    </span>
                  </button>
                ))}
            </div>
            {!state.customers.some(
              (c) => (inactive || c.active) && matches(c, query),
            ) && (
              <p className="empty">
                Nenhum cliente encontrado. Ajuste a busca ou cadastre um novo
                cliente.
              </p>
            )}
          </Panel>
          <TaskWindow
            open={Boolean(selected) && !editor}
            title={selected ? `Dados do cliente · ${selected.name}` : "Dados do cliente"}
            onClose={() => setSelectedId("")}
            compact
          >
            {selected && (
              <section className="customer-detail-modal" ref={detail} tabIndex={-1}>
                <p>
                  {selected.active ? "Cliente ativo" : "Cliente inativo"} ·{" "}
                  {identity(selected)}
                </p>
                {selected.email && <p>{selected.email}</p>}
                <dl className="customer-balances">
                  <div>
                    <dt>Em aberto</dt>
                    <dd>{brl(selected.debt_cents)}</dd>
                  </div>
                  <div>
                    <dt>Limite de fiado</dt>
                    <dd>{brl(selected.credit_limit_cents)}</dd>
                  </div>
                  <div>
                    <dt>Disponível</dt>
                    <dd>
                      {brl(
                        Math.max(
                          0,
                          selected.credit_limit_cents - selected.debt_cents,
                        ),
                      )}
                    </dd>
                  </div>
                </dl>
                {selected.notes && (
                  <p className="customer-notes">{selected.notes}</p>
                )}
                <div className="row-actions">
                  {cashier && (
                    <button
                      disabled={locked}
                      type="button"
                      onClick={() =>
                        setEditor({ mode: "edit", customer: { ...selected } })
                      }
                    >
                      Editar cliente
                    </button>
                  )}
                </div>
                <p className="muted">
                  Para registrar um pagamento, acesse Receber fiado no topo
                  desta área.
                </p>
              </section>
            )}
          </TaskWindow>
        </div>
      ) : (
        <div className="workspace customer-workspace fiado-bento-main">
          <Panel
            title="Selecione quem vai pagar"
              filters={
                <label>
                  Buscar fiados
                  <LookupControl
                    title="Fiados em aberto"
                    disabled={!debtors.length}
                    onOpen={() => setDebtorLookupOpen(true)}
                  >
                    <input
                      ref={debtorQueryRef}
                      value={receiptQuery}
                      onChange={(e) => setReceiptQuery(e.target.value)}
                      placeholder="Nome, telefone ou F2"
                    />
                  </LookupControl>
                </label>
              }
            >
              <p className="muted">
                Esta área registra pagamentos de fiados já lançados.
              </p>
              <div className="customer-list">
                {debtors
                  .filter((c) => matches(c, receiptQuery))
                  .map((c) => (
                    <button
                      type="button"
                      className="customer-choice"
                      key={c.id}
                      aria-label={`Receber de ${c.name} · ${identity(c)}`}
                      aria-pressed={receipt?.id === c.id}
                      disabled={!cashier || locked || !!receipt}
                      onClick={() => setReceipt({ ...c })}
                    >
                      <span className="customer-choice-title">
                        <strong>{c.name}</strong>
                        <b>{brl(c.debt_cents)}</b>
                      </span>
                      <span className="muted">{identity(c)}</span>
                      <span>Selecionar para receber →</span>
                    </button>
                  ))}
              </div>
              {!debtors.some((c) => matches(c, receiptQuery)) && (
                <p className="empty">Nenhum fiado em aberto para esta busca.</p>
              )}
            </Panel>
            <section
              className="panel customer-detail"
              ref={detail}
              tabIndex={-1}
              aria-labelledby="customer-receipt-title"
            >
              <h2 id="customer-receipt-title">Registrar recebimento</h2>
              {receipt ? (
                <TaskWindow
                  open
                  title={"Receber de " + receipt.name}
                  onClose={() => setReceipt(null)}
                >
                  <p>{identity(receipt)}</p>
                  <div className="customer-receipt-balance">
                    <span>Saldo conferido</span>
                    <strong>{brl(receipt.debt_cents)}</strong>
                  </div>
                  <ReceiptForm
                    key={receipt.id}
                    customer={receipt}
                    shift={state.shifts.find((s) => !s.closed_at)}
                    disabled={locked || receiptStale}
                    form={form}
                    submit={submit}
                    cancel={() => setReceipt(null)}
                  />
                  {receiptStale && (
                    <div role="alert" className="customer-warning">
                      <p>
                        O saldo ou o cadastro mudou em outro terminal. Confira
                        novamente antes de receber.
                      </p>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                          if (currentReceipt?.debt_cents)
                            setReceipt({ ...currentReceipt });
                          else setReceipt(null);
                        }}
                      >
                        Conferir saldo atualizado
                      </button>
                    </div>
                  )}
                </TaskWindow>
              ) : (
                <div className="empty customer-empty">
                  <h3>Receba sem alterar o cadastro</h3>
                  <p>
                    Escolha um cliente com saldo em aberto. Depois informe o
                    valor e a forma de pagamento.
                  </p>
                </div>
              )}
            </section>
        </div>
      )}
      <LookupModal
        open={clientLookupOpen}
        title="Consultar cliente (F2)"
        placeholder="Buscar por nome, telefone ou e-mail…"
        selectedValue={query}
        allowClear
        clearLabel="Mostrar todos os clientes"
        items={state.customers
          .filter((c) => inactive || c.active)
          .map((c) => ({
            value: c.name,
            code: c.active ? "Ativo" : "Inativo",
            label: c.name,
            detail: identity(c),
            meta: brl(c.debt_cents),
            searchText: `${c.name} ${c.phone} ${c.email}`,
          }))}
        onSelect={(val) => setQuery(val)}
        onClose={() => {
          setClientLookupOpen(false);
          requestAnimationFrame(() => clientQueryRef.current?.focus());
        }}
      />
      <LookupModal
        open={debtorLookupOpen}
        title="Consultar fiado em aberto (F2)"
        placeholder="Buscar por nome ou telefone…"
        selectedValue={receiptQuery}
        allowClear
        clearLabel="Mostrar todos os fiados"
        items={debtors.map((c) => ({
          value: c.name,
          label: c.name,
          detail: identity(c),
          meta: brl(c.debt_cents),
          searchText: `${c.name} ${c.phone} ${c.email}`,
        }))}
        onSelect={(val) => setReceiptQuery(val)}
        onClose={() => {
          setDebtorLookupOpen(false);
          requestAnimationFrame(() => debtorQueryRef.current?.focus());
        }}
      />
    </div>
  );
}
function CustomerFields({
  customer,
  manager,
}: {
  customer?: Customer;
  manager: boolean;
}) {
  return (
    <div className="customer-fields">
      <div className="customer-fields-grid">
        <label className="customer-field-wide">
          {customer ? "Nome do cliente" : "Nome"}
          <input
            name="name"
            defaultValue={customer?.name}
            maxLength={120}
            required
          />
        </label>
        <CustomerLimitInput
          initialCents={customer?.credit_limit_cents ?? 0}
          readOnly={!manager}
        />
        <CustomerPhoneInput
          label={customer ? "Telefone do cliente" : "Telefone com DDD"}
          initialValue={customer?.phone ?? ""}
        />
        <label className="customer-field-email">
          {customer ? "E-mail do cliente" : "E-mail"}
          <input
            name="email"
            type="email"
            defaultValue={customer?.email ?? ""}
            maxLength={200}
          />
        </label>
        <label className="customer-field-wide">
          {customer ? "Observações do cliente" : "Observações"}
          <textarea
            name="notes"
            rows={3}
            defaultValue={customer?.notes ?? ""}
            maxLength={1000}
          />
        </label>
      </div>
    </div>
  );
}
function ReceiptForm({
  customer,
  shift,
  disabled,
  form,
  submit,
  cancel,
}: {
  customer: Customer;
  shift: Shift | undefined;
  disabled: boolean;
  form: FormHandler;
  submit: Submit;
  cancel: () => void;
}) {
  const cash = useCashReview(shift);
  const [method, setMethod] = useState<"dinheiro" | "cartao" | "pix">("pix");
  const [accounts, setAccounts] = useState<FinancialAccountRow[]>([]);
  const [destination, setDestination] = useState<string>(""); // "account:<id>" | "drawer"
  const [receivedDate, setReceivedDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date()),
  );

  useEffect(() => {
    let active = true;
    api<{ accounts: FinancialAccountRow[] }>("banking/accounts")
      .then((res) => {
        if (!active) return;
        setAccounts(res.accounts);
        const bank =
          res.accounts.find((a) => a.type === "conta_corrente") ??
          res.accounts.find((a) => a.is_default) ??
          res.accounts[0];
        setDestination(bank ? `account:${bank.id}` : shift ? "drawer" : "");
      })
      .catch(() => {
        if (active) setDestination(shift ? "drawer" : "");
      });
    return () => {
      active = false;
    };
  }, [shift]);

  const useDrawer = method === "dinheiro" && destination === "drawer";
  const financialAccountId = destination.startsWith("account:")
    ? destination.slice("account:".length)
    : undefined;

  return (
    <WorkspaceForm
      onSubmit={form(async (d) => {
        if (disabled || (useDrawer && cash.stale))
          throw Error("Confira o saldo e o caixa antes de receber.");
        if (useDrawer && !shift)
          throw Error("Abra um turno de caixa para receber na gaveta.");
        if (method === "dinheiro" && !useDrawer && !financialAccountId)
          throw Error("Selecione a conta/cofre de destino.");
        if (
          await submit({
            type: "credit.receive",
            ...(useDrawer ? reviewedShiftFields(cash.review) : {}),
            toCashDrawer: useDrawer,
            ...(financialAccountId ? { financialAccountId } : {}),
            receivedDate,
            customerId: customer.id,
            expectedVersion: customer.version,
            amountCents: decimal(d.get("amount")),
            method,
            reference: String(d.get("reference") ?? ""),
          })
        )
          cancel();
      })}
    >
      {useDrawer && (
        <CashReview
          review={cash.review}
          current={shift}
          onReview={cash.confirmCurrent}
          disabled={disabled}
        />
      )}
      {field(
        "Valor recebido",
        "amount",
        "text",
        (customer.debt_cents / 100).toFixed(2),
      )}
      <p className="muted">
        Pode informar um valor parcial. O restante continuará em aberto.
      </p>
      <label>
        Forma de pagamento
        <select
          value={method}
          onChange={(e) => {
            const next = e.target.value as typeof method;
            setMethod(next);
            if (next === "dinheiro") {
              const currentAcc = destination.startsWith("account:")
                ? accounts.find(
                    (a) => a.id === destination.slice("account:".length),
                  )
                : null;
              if (!destination || (currentAcc && currentAcc.type !== "cofre")) {
                const vault = accounts.find((a) => a.type === "cofre");
                setDestination(
                  vault
                    ? `account:${vault.id}`
                    : shift
                      ? "drawer"
                      : accounts[0]
                        ? `account:${accounts[0].id}`
                        : "",
                );
              }
            } else {
              const currentAcc = destination.startsWith("account:")
                ? accounts.find(
                    (a) => a.id === destination.slice("account:".length),
                  )
                : null;
              if (
                destination === "drawer" ||
                !destination ||
                (currentAcc && currentAcc.type === "cofre")
              ) {
                const bank =
                  accounts.find((a) => a.type === "conta_corrente") ??
                  accounts.find((a) => a.type === "carteira_digital") ??
                  accounts[0];
                setDestination(bank ? `account:${bank.id}` : "");
              }
            }
          }}
        >
          <option value="pix">PIX (Retaguarda / Banco)</option>
          <option value="dinheiro">Dinheiro (Cofre ou Gaveta)</option>
          <option value="cartao">Cartão (Gera recebível)</option>
        </select>
      </label>
      <label>
        Destino do recurso (Retaguarda ou PDV)
        <select
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          required
        >
          {accounts.map((acc) => (
            <option key={acc.id} value={`account:${acc.id}`}>
              {acc.name} — Saldo {brl(acc.current_balance_cents)}
            </option>
          ))}
          {method === "dinheiro" && (
            <option value="drawer" disabled={!shift}>
              Gaveta do caixa atual
              {shift
                ? ` (Turno de ${shift.operator_name})`
                : " — sem turno aberto"}
            </option>
          )}
        </select>
      </label>
      {!useDrawer && (
        <label>
          Data do recebimento
          <input
            type="date"
            required
            value={receivedDate}
            onChange={(e) => setReceivedDate(e.target.value)}
          />
        </label>
      )}
      {method !== "dinheiro" && (
        <>
          {field("Referência externa (cartão/PIX)", "reference")}
          <label className="check">
            <input type="checkbox" required /> Confirmei o pagamento no
            banco/maquininha
          </label>
        </>
      )}
      <div className="customer-actions">
        <WindowCancel>Cancelar recebimento</WindowCancel>
        <button disabled={disabled || (useDrawer && cash.stale)}>
          Confirmar recebimento
        </button>
      </div>
    </WorkspaceForm>
  );
}
