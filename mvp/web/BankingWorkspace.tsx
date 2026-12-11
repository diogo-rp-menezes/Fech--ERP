import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { Role } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import {
  BANK_TRANSACTION_KIND_LABELS,
  COMMON_BANKS,
  FINANCIAL_ACCOUNT_TYPES,
  FINANCIAL_ACCOUNT_TYPE_LABELS,
  MANUAL_TRANSACTION_KINDS,
  type BankTransactionKind,
  type BankTransactionRow,
  type FinancialAccountRow,
  type FinancialAccountType,
  type ManualTransactionKind,
} from "../shared/banking.js";
import { api, brl, decimal, formatDateBr } from "./api.js";
import { TaskWindow } from "./Workspace.js";

function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function monthStartIso(): string {
  const t = todayIso();
  return `${t.slice(0, 8)}01`;
}

function bankLabel(code: string): string {
  if (!code) return "";
  const found = COMMON_BANKS.find((b) => b.code === code);
  return found ? `${code} · ${found.name}` : `Banco ${code}`;
}

function kindTone(kind: BankTransactionKind, amountCents: number): string {
  if (kind === "transferencia_entrada" || kind === "transferencia_saida")
    return "inv-tone-purple";
  if (kind === "tarifa_bancaria") return "inv-tone-warn";
  if (kind === "saldo_inicial" || kind === "ajuste_manual")
    return "inv-tone-neutral";
  return amountCents >= 0 ? "inv-tone-in" : "inv-tone-out";
}

export function BankingWorkspace({
  active,
  role,
  revision,
  locked,
  submit,
}: {
  active: boolean;
  role: Role;
  revision: number;
  locked: boolean;
  submit: (command: Command) => Promise<boolean>;
}) {
  const isManager = role === "Gerente";
  const [accounts, setAccounts] = useState<FinancialAccountRow[]>([]);
  const [openDrawer, setOpenDrawer] = useState<{
    shiftId: string;
    operatorName: string;
    balanceCents: number;
  } | null>(null);
  const [transactions, setTransactions] = useState<BankTransactionRow[]>([]);
  const [summary, setSummary] = useState({
    totalInCents: 0,
    totalOutCents: 0,
    netCents: 0,
    count: 0,
  });
  const [showInactive, setShowInactive] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [fromDate, setFromDate] = useState(monthStartIso);
  const [toDate, setToDate] = useState(todayIso);
  const [kindFilter, setKindFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // Modals
  const [editingAccount, setEditingAccount] = useState<
    FinancialAccountRow | "new" | null
  >(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  useEffect(() => {
    if (!active) return;
    let mounted = true;
    setLoading(true);
    setError("");

    if (fromDate && toDate && fromDate > toDate) {
      setError("A data inicial não pode ser posterior à data final.");
      setLoading(false);
      return;
    }

    const qs = new URLSearchParams();
    if (selectedAccountId) qs.set("accountId", selectedAccountId);
    if (fromDate) qs.set("from", fromDate);
    if (toDate) qs.set("to", toDate);
    if (kindFilter !== "all") qs.set("kind", kindFilter);
    if (search.trim()) qs.set("q", search.trim());

    Promise.all([
      api<{
        accounts: FinancialAccountRow[];
        openDrawer?: {
          shiftId: string;
          operatorName: string;
          balanceCents: number;
        } | null;
      }>(
        `banking/accounts?includeInactive=${showInactive ? "true" : "false"}`,
      ),
      api<{
        transactions: BankTransactionRow[];
        summary: {
          totalInCents: number;
          totalOutCents: number;
          netCents: number;
          count: number;
        };
      }>(`banking/transactions?${qs.toString()}`),
    ])
      .then(([accRes, txRes]) => {
        if (!mounted) return;
        setAccounts(accRes.accounts);
        setOpenDrawer(accRes.openDrawer ?? null);
        if (
          selectedAccountId &&
          !accRes.accounts.some((a) => a.id === selectedAccountId)
        ) {
          setSelectedAccountId("");
        }
        setTransactions(txRes.transactions);
        setSummary(txRes.summary);
      })
      .catch((err) => {
        if (mounted)
          setError(
            err instanceof Error
              ? err.message
              : "Falha ao carregar contas bancárias.",
          );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [
    active,
    revision,
    reloadTick,
    showInactive,
    selectedAccountId,
    fromDate,
    toDate,
    kindFilter,
    search,
  ]);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.active),
    [accounts],
  );

  const consolidatedCents = useMemo(
    () => activeAccounts.reduce((s, a) => s + a.current_balance_cents, 0),
    [activeAccounts],
  );

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId) ?? null,
    [accounts, selectedAccountId],
  );

  const csvHref = useMemo(() => {
    const qs = new URLSearchParams({ format: "csv" });
    if (selectedAccountId) qs.set("accountId", selectedAccountId);
    if (fromDate) qs.set("from", fromDate);
    if (toDate) qs.set("to", toDate);
    if (kindFilter !== "all") qs.set("kind", kindFilter);
    if (search.trim()) qs.set("q", search.trim());
    return `/v1/banking/transactions?${qs.toString()}`;
  }, [selectedAccountId, fromDate, toDate, kindFilter, search]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const qs = new URLSearchParams();
      if (selectedAccountId) qs.set("accountId", selectedAccountId);
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);
      if (kindFilter !== "all") qs.set("kind", kindFilter);
      if (search.trim()) qs.set("q", search.trim());
      qs.set("offset", String(transactions.length));
      qs.set("limit", "100");
      const res = await api<{ transactions: BankTransactionRow[] }>(
        `banking/transactions?${qs.toString()}`,
      );
      setTransactions((prev) => [...prev, ...res.transactions]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao carregar mais lançamentos.",
      );
    } finally {
      setLoadingMore(false);
    }
  }

  function notifyAndRefresh(msg: string) {
    setNotice(msg);
    setReloadTick((t) => t + 1);
  }

  const headlineBalanceCents = selectedAccount
    ? selectedAccount.current_balance_cents
    : consolidatedCents;

  return (
    <div className="workspace banking-workspace">
      {/* KPIs Consolidados / Conta selecionada */}
      <div className="payables-kpi-grid">
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">
            {selectedAccount
              ? `SALDO ATUAL · ${selectedAccount.name.toUpperCase()}`
              : "SALDO CONSOLIDADO (CONTAS E COFRE)"}
          </span>
          <strong
            className={
              headlineBalanceCents < 0 ? "inv-qty-neg" : "banking-kpi-total"
            }
          >
            {brl(headlineBalanceCents)}
          </strong>
          <span className="muted">
            {selectedAccount
              ? FINANCIAL_ACCOUNT_TYPE_LABELS[selectedAccount.type]
              : openDrawer
                ? `${activeAccounts.length} conta(s) · c/ gaveta: ${brl(consolidatedCents + openDrawer.balanceCents)}`
                : `${activeAccounts.length} conta(s) ativa(s)`}
          </span>
        </div>
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">ENTRADAS NO PERÍODO</span>
          <strong className="inv-qty-pos">{brl(summary.totalInCents)}</strong>
          <span className="muted">Créditos no filtro atual</span>
        </div>
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">SAÍDAS NO PERÍODO</span>
          <strong className="inv-qty-neg">{brl(summary.totalOutCents)}</strong>
          <span className="muted">Débitos e pagamentos</span>
        </div>
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">RESULTADO DO PERÍODO</span>
          <strong
            className={
              summary.netCents > 0
                ? "inv-qty-pos"
                : summary.netCents < 0
                  ? "inv-qty-neg"
                  : ""
            }
          >
            {summary.netCents > 0 ? "+" : ""}
            {brl(summary.netCents)}
          </strong>
          <span className="muted">{summary.count} lançamento(s)</span>
        </div>
      </div>

      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="inv-success-banner" role="status">
          {notice}
        </p>
      )}

      {/* Bloco de Contas */}
      <section className="bento-card">
        <div className="banking-section-head">
          <div>
            <p className="bento-eyebrow">TESOURARIA · CONTAS FINANCEIRAS</p>
            <h2>Bancos, carteiras e cofre</h2>
          </div>
          <div className="banking-actions-bar">
            <label className="inv-inactive-toggle">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
              />
              <span>Mostrar inativas</span>
            </label>
            {isManager && (
              <>
                <button
                  type="button"
                  className="secondary"
                  disabled={locked || activeAccounts.length < 1}
                  onClick={() => setManualOpen(true)}
                >
                  Lançamento manual
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={locked || activeAccounts.length < 2}
                  onClick={() => setTransferOpen(true)}
                >
                  Transferir entre contas
                </button>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => setEditingAccount("new")}
                >
                  Nova conta
                </button>
              </>
            )}
          </div>
        </div>

        <div className="banking-accounts-grid">
          <button
            type="button"
            className={`banking-account-card ${selectedAccountId === "" ? "selected" : ""}`}
            onClick={() => setSelectedAccountId("")}
          >
            <div className="banking-account-top">
              <span className="banking-account-type">VISÃO GERAL</span>
            </div>
            <strong className="banking-account-name">Todas as contas</strong>
            <div className="banking-account-balance">
              {brl(consolidatedCents)}
            </div>
            <span className="muted">
              Clique em uma conta ao lado para filtrar o extrato
            </span>
          </button>

          {openDrawer && (
            <div className="banking-account-card" style={{ cursor: "default" }}>
              <div className="banking-account-top">
                <span className="banking-account-type">GAVETA DO CAIXA</span>
                <span className="inv-status-pill inv-status-ok">
                  Turno aberto
                </span>
              </div>
              <strong className="banking-account-name">
                Caixa · {openDrawer.operatorName}
              </strong>
              <div className="banking-account-balance">
                {brl(openDrawer.balanceCents)}
              </div>
              <span className="muted banking-account-meta">
                Dinheiro vivo na gaveta · vai para o Cofre via sangria ou
                fechamento
              </span>
            </div>
          )}

          {accounts.map((acc) => {
            const isSelected = selectedAccountId === acc.id;
            return (
              <div
                key={acc.id}
                className={`banking-account-card ${isSelected ? "selected" : ""} ${!acc.active ? "inactive" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() =>
                  setSelectedAccountId(isSelected ? "" : acc.id)
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedAccountId(isSelected ? "" : acc.id);
                  }
                }}
              >
                <div className="banking-account-top">
                  <span className="banking-account-type">
                    {FINANCIAL_ACCOUNT_TYPE_LABELS[acc.type]}
                  </span>
                  <div className="banking-account-badges">
                    {acc.is_default && (
                      <span className="inv-status-pill inv-status-ok">
                        Padrão
                      </span>
                    )}
                    {!acc.active && (
                      <span className="badge-muted">Inativa</span>
                    )}
                    {isManager && (
                      <button
                        type="button"
                        className="secondary small"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingAccount(acc);
                        }}
                      >
                        Editar
                      </button>
                    )}
                  </div>
                </div>
                <strong className="banking-account-name">{acc.name}</strong>
                <div
                  className={`banking-account-balance ${
                    acc.current_balance_cents < 0 ? "inv-qty-neg" : ""
                  }`}
                >
                  {brl(acc.current_balance_cents)}
                </div>
                <span className="muted banking-account-meta">
                  {[
                    bankLabel(acc.bank_code),
                    acc.agency && `Ag. ${acc.agency}`,
                    acc.account_number && `Cc. ${acc.account_number}`,
                    acc.pix_key && `PIX: ${acc.pix_key}`,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Sem dados bancários adicionais"}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Extrato / Razão Bancário */}
      <section className="bento-card">
        <div className="banking-section-head">
          <div>
            <p className="bento-eyebrow">RAZÃO IMUTÁVEL</p>
            <h2>
              Extrato de movimentações
              {selectedAccount ? ` · ${selectedAccount.name}` : ""}
            </h2>
          </div>
          <div className="banking-actions-bar">
            {loading && <span className="muted">Atualizando…</span>}
            <a className="button secondary inv-export-btn" href={csvHref}>
              Exportar CSV
            </a>
          </div>
        </div>

        <div className="banking-filters-row">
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
            <span>Tipo</span>
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
            >
              <option value="all">Todos os tipos</option>
              {(
                Object.entries(BANK_TRANSACTION_KIND_LABELS) as [
                  BankTransactionKind,
                  string,
                ][]
              ).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </label>
          <label className="banking-search-field">
            <span>Buscar</span>
            <input
              type="search"
              placeholder="Fornecedor, descrição ou referência…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>

        <div className="table-scroll inv-table-wrap">
          <table className="inv-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Conta</th>
                <th>Tipo</th>
                <th>Descrição e referência</th>
                <th className="num">Valor</th>
                <th className="num">Saldo após</th>
                <th>Operador</th>
              </tr>
            </thead>
            <tbody>
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="inv-table-empty">
                    Nenhuma movimentação bancária encontrada no período.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="inv-col-time">
                      {formatDateBr(tx.transaction_date)}
                    </td>
                    <td>
                      <strong>{tx.account_name}</strong>
                    </td>
                    <td>
                      <span
                        className={`inv-kind-badge ${kindTone(tx.kind, tx.amount_cents)}`}
                      >
                        {BANK_TRANSACTION_KIND_LABELS[tx.kind] ?? tx.kind}
                      </span>
                    </td>
                    <td className="inv-col-reason">
                      <div className="inv-reason-main">
                        {tx.description}
                        {tx.reconciled_at && (
                          <span
                            className="inv-status-pill inv-status-ok"
                            style={{ marginLeft: 6 }}
                          >
                            Conciliado
                          </span>
                        )}
                      </div>
                      {tx.reference && (
                        <div className="inv-reason-actor">
                          Ref.: {tx.reference}
                        </div>
                      )}
                    </td>
                    <td
                      className={`num inv-col-qty ${tx.amount_cents >= 0 ? "inv-qty-pos" : "inv-qty-neg"}`}
                    >
                      {tx.amount_cents > 0 ? "+" : ""}
                      {brl(tx.amount_cents)}
                    </td>
                    <td className="num inv-col-balance">
                      {brl(tx.balance_after_cents)}
                    </td>
                    <td className="muted">{tx.actor_name ?? "Sistema"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {transactions.length < summary.count && (
          <div className="inv-load-more">
            <button
              type="button"
              className="secondary"
              disabled={loadingMore}
              onClick={() => void loadMore()}
            >
              {loadingMore
                ? "Carregando…"
                : `Carregar mais (${transactions.length} de ${summary.count})`}
            </button>
          </div>
        )}
      </section>

      {/* Modais */}
      <AccountFormModal
        target={editingAccount}
        locked={locked}
        onClose={() => setEditingAccount(null)}
        submit={submit}
        onSaved={(msg) => {
          setEditingAccount(null);
          notifyAndRefresh(msg);
        }}
      />

      <TransferModal
        open={transferOpen}
        accounts={activeAccounts}
        locked={locked}
        onClose={() => setTransferOpen(false)}
        submit={submit}
        onSaved={(msg) => {
          setTransferOpen(false);
          notifyAndRefresh(msg);
        }}
      />

      <ManualTransactionModal
        open={manualOpen}
        accounts={activeAccounts}
        defaultAccountId={selectedAccountId || activeAccounts[0]?.id || ""}
        locked={locked}
        onClose={() => setManualOpen(false)}
        submit={submit}
        onSaved={(msg) => {
          setManualOpen(false);
          notifyAndRefresh(msg);
        }}
      />
    </div>
  );
}

function AccountFormModal({
  target,
  locked,
  onClose,
  submit,
  onSaved,
}: {
  target: FinancialAccountRow | "new" | null;
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onSaved: (msg: string) => void;
}) {
  const isNew = target === "new";
  const editing = target && target !== "new" ? target : null;
  const [name, setName] = useState("");
  const [typeAccount, setTypeAccount] =
    useState<FinancialAccountType>("conta_corrente");
  const [bankCode, setBankCode] = useState("336");
  const [agency, setAgency] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [pixKey, setPixKey] = useState("");
  const [openingBalance, setOpeningBalance] = useState("0,00");
  const [openingDate, setOpeningDate] = useState(todayIso);
  const [isDefault, setIsDefault] = useState(false);
  const [active, setActive] = useState(true);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!target) return;
    setErr("");
    if (target === "new") {
      setName("");
      setTypeAccount("conta_corrente");
      setBankCode("336");
      setAgency("");
      setAccountNumber("");
      setPixKey("");
      setOpeningBalance("0,00");
      setOpeningDate(todayIso());
      setIsDefault(false);
      setActive(true);
      setNotes("");
    } else {
      setName(target.name);
      setTypeAccount(target.type);
      setBankCode(target.bank_code);
      setAgency(target.agency);
      setAccountNumber(target.account_number);
      setPixKey(target.pix_key);
      setIsDefault(target.is_default);
      setActive(target.active);
      setNotes(target.notes);
    }
  }, [target]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    setErr("");
    try {
      setSubmitting(true);
      if (isNew) {
        const trimmed = openingBalance.trim();
        const isNeg = trimmed.startsWith("-");
        const abs = decimal(isNeg ? trimmed.slice(1) : trimmed);
        const openingBalanceCents = isNeg ? -abs : abs;
        const ok = await submit({
          type: "account.create",
          name: name.trim(),
          typeAccount,
          bankCode: typeAccount === "cofre" ? "" : bankCode.trim(),
          agency: agency.trim(),
          accountNumber: accountNumber.trim(),
          pixKey: pixKey.trim(),
          openingBalanceCents,
          openingBalanceDate: openingDate,
          isDefault,
          notes: notes.trim(),
        });
        if (ok) onSaved(`Conta "${name.trim()}" cadastrada com sucesso.`);
      } else if (editing) {
        const ok = await submit({
          type: "account.update",
          accountId: editing.id,
          expectedVersion: editing.version,
          name: name.trim(),
          typeAccount,
          bankCode: typeAccount === "cofre" ? "" : bankCode.trim(),
          agency: agency.trim(),
          accountNumber: accountNumber.trim(),
          pixKey: pixKey.trim(),
          isDefault,
          active,
          notes: notes.trim(),
        });
        if (ok) onSaved(`Conta "${name.trim()}" atualizada.`);
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Erro ao salvar conta.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={!!target}
      title={isNew ? "Nova conta financeira" : `Editar · ${editing?.name ?? ""}`}
      onClose={onClose}
      compact
    >
      <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="window-form-body">
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <label>
            <span>Nome da conta *</span>
            <input
              required
              maxLength={100}
              placeholder="Ex.: C6 Bank PJ, Itaú Movimento, Cofre"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            <span>Tipo *</span>
            <select
              value={typeAccount}
              onChange={(e) =>
                setTypeAccount(e.target.value as FinancialAccountType)
              }
            >
              {FINANCIAL_ACCOUNT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {FINANCIAL_ACCOUNT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
          {typeAccount !== "cofre" && (
            <>
              <label>
                <span>Instituição bancária</span>
                <select
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                >
                  <option value="">Outro / não informado</option>
                  {COMMON_BANKS.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.code} · {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="row">
                <label>
                  <span>Agência</span>
                  <input
                    maxLength={20}
                    placeholder="0001"
                    value={agency}
                    onChange={(e) => setAgency(e.target.value)}
                  />
                </label>
                <label>
                  <span>Conta</span>
                  <input
                    maxLength={30}
                    placeholder="123456-7"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                  />
                </label>
              </div>
              <label>
                <span>Chave PIX principal</span>
                <input
                  maxLength={120}
                  placeholder="CNPJ, e-mail, telefone ou chave aleatória"
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                />
              </label>
            </>
          )}
          {isNew && (
            <div className="row">
              <label>
                <span>Saldo inicial (R$)</span>
                <input
                  inputMode="decimal"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                />
              </label>
              <label>
                <span>Data do saldo</span>
                <input
                  type="date"
                  required
                  value={openingDate}
                  onChange={(e) => setOpeningDate(e.target.value)}
                />
              </label>
            </div>
          )}
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
            />
            <span>Definir como conta padrão para pagamentos</span>
          </label>
          {!isNew && (
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
              <span>Conta ativa</span>
            </label>
          )}
          <label>
            <span>Observações</span>
            <input
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
        </div>
        <div className="window-form-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={locked || submitting}>
            {submitting ? "Salvando…" : "Salvar conta"}
          </button>
        </div>
      </form>
    </TaskWindow>
  );
}

function TransferModal({
  open,
  accounts,
  locked,
  onClose,
  submit,
  onSaved,
}: {
  open: boolean;
  accounts: FinancialAccountRow[];
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onSaved: (msg: string) => void;
}) {
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayIso);
  const [description, setDescription] = useState("Depósito / Transferência");
  const [reference, setReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open && !wasOpen.current) {
      setFromId(accounts[0]?.id ?? "");
      setToId(accounts[1]?.id ?? "");
      setAmount("");
      setDate(todayIso());
      setDescription("Depósito / Transferência");
      setReference("");
      setErr("");
    }
    wasOpen.current = open;
  }, [open, accounts]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      const amountCents = decimal(amount);
      if (amountCents <= 0) throw Error("Informe um valor maior que zero.");
      if (!fromId || !toId || fromId === toId)
        throw Error("Selecione contas de origem e destino diferentes.");
      setSubmitting(true);
      const ok = await submit({
        type: "account.transfer",
        fromAccountId: fromId,
        toAccountId: toId,
        transactionDate: date,
        amountCents,
        description: description.trim(),
        reference: reference.trim() || undefined,
      });
      if (ok) onSaved(`Transferência de ${brl(amountCents)} registrada.`);
    } catch (error) {
      setErr(
        error instanceof Error ? error.message : "Erro ao transferir valor.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={open}
      title="Transferir entre contas"
      onClose={onClose}
      compact
    >
      <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="window-form-body">
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <label>
            <span>Conta de origem *</span>
            <select
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
              required
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({brl(a.current_balance_cents)})
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Conta de destino *</span>
            <select
              value={toId}
              onChange={(e) => setToId(e.target.value)}
              required
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({brl(a.current_balance_cents)})
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <label>
              <span>Valor (R$) *</span>
              <input
                required
                inputMode="decimal"
                placeholder="0,00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <label>
              <span>Data *</span>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          </div>
          <label>
            <span>Descrição *</span>
            <input
              required
              maxLength={240}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <label>
            <span>Comprovante / Referência</span>
            <input
              maxLength={120}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
        </div>
        <div className="window-form-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={locked || submitting}>
            {submitting ? "Transferindo…" : "Confirmar transferência"}
          </button>
        </div>
      </form>
    </TaskWindow>
  );
}

function ManualTransactionModal({
  open,
  accounts,
  defaultAccountId,
  locked,
  onClose,
  submit,
  onSaved,
}: {
  open: boolean;
  accounts: FinancialAccountRow[];
  defaultAccountId: string;
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onSaved: (msg: string) => void;
}) {
  const [accountId, setAccountId] = useState(defaultAccountId);
  const [direction, setDirection] = useState<"entrada" | "saida">("entrada");
  const [kind, setKind] = useState<ManualTransactionKind>("deposito_caixa");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayIso);
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open && !wasOpen.current) {
      setAccountId(defaultAccountId || accounts[0]?.id || "");
      setDirection("entrada");
      setKind("deposito_caixa");
      setAmount("");
      setDate(todayIso());
      setDescription("");
      setReference("");
      setErr("");
    }
    wasOpen.current = open;
  }, [open, defaultAccountId, accounts]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      const amountCents = decimal(amount);
      if (amountCents <= 0) throw Error("Informe um valor maior que zero.");
      setSubmitting(true);
      const ok = await submit({
        type: "account.transaction",
        accountId,
        transactionDate: date,
        direction,
        amountCents,
        kind,
        description: description.trim(),
        reference: reference.trim() || undefined,
      });
      if (ok) onSaved("Lançamento bancário registrado.");
    } catch (error) {
      setErr(
        error instanceof Error ? error.message : "Erro ao registrar lançamento.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={open}
      title="Lançamento manual em conta"
      onClose={onClose}
      compact
    >
      <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="window-form-body">
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <label>
            <span>Conta *</span>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              required
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({brl(a.current_balance_cents)})
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <label>
              <span>Natureza *</span>
              <select
                value={direction}
                onChange={(e) =>
                  setDirection(e.target.value as "entrada" | "saida")
                }
              >
                <option value="entrada">Entrada (+)</option>
                <option value="saida">Saída (-)</option>
              </select>
            </label>
            <label>
              <span>Tipo *</span>
              <select
                value={kind}
                onChange={(e) => {
                  const next = e.target.value as ManualTransactionKind;
                  setKind(next);
                  if (next === "tarifa_bancaria") setDirection("saida");
                  if (next === "deposito_caixa") setDirection("entrada");
                }}
              >
                {MANUAL_TRANSACTION_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {BANK_TRANSACTION_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="row">
            <label>
              <span>Valor (R$) *</span>
              <input
                required
                inputMode="decimal"
                placeholder="0,00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <label>
              <span>Data *</span>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          </div>
          <label>
            <span>Descrição *</span>
            <input
              required
              maxLength={240}
              placeholder="Ex.: Depósito do recolhimento do caixa / Tarifa mensal"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <label>
            <span>Comprovante / Referência</span>
            <input
              maxLength={120}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
        </div>
        <div className="window-form-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={locked || submitting}>
            {submitting ? "Registrando…" : "Confirmar lançamento"}
          </button>
        </div>
      </form>
    </TaskWindow>
  );
}
