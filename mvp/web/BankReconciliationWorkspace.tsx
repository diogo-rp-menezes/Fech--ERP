import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Role } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import {
  BANK_TRANSACTION_KIND_LABELS,
  MANUAL_TRANSACTION_KINDS,
  type FinancialAccountRow,
  type ManualTransactionKind,
} from "../shared/banking.js";
import type {
  BankStatementLineRow,
  BankStatementSummary,
  MatchSuggestion,
} from "../shared/bankReconciliation.js";
import { api, brl, formatDateBr } from "./api.js";
import { TaskWindow } from "./Workspace.js";

export function BankReconciliationWorkspace({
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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [accounts, setAccounts] = useState<FinancialAccountRow[]>([]);
  const [accountId, setAccountId] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "pendente" | "conciliado" | "ignorado" | "all"
  >("pendente");
  const [summary, setSummary] = useState<BankStatementSummary | null>(null);
  const [lines, setLines] = useState<BankStatementLineRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // Modals for manual action on a statement line
  const [createTarget, setCreateTarget] = useState<BankStatementLineRow | null>(
    null,
  );
  const [ignoreTarget, setIgnoreTarget] = useState<BankStatementLineRow | null>(
    null,
  );

  // Load accounts
  useEffect(() => {
    if (!active) return;
    let mounted = true;
    api<{ accounts: FinancialAccountRow[] }>("banking/accounts")
      .then((res) => {
        if (!mounted) return;
        setAccounts(res.accounts);
        setAccountId((prev) => {
          if (prev && res.accounts.some((a) => a.id === prev)) return prev;
          const bank = res.accounts.find((a) => a.type === "conta_corrente");
          return bank?.id ?? res.accounts[0]?.id ?? "";
        });
      })
      .catch((err) => {
        if (mounted)
          setError(
            err instanceof Error ? err.message : "Erro ao carregar contas.",
          );
      });
    return () => {
      mounted = false;
    };
  }, [active, revision]);

  // Load reconciliation view for selected account
  useEffect(() => {
    if (!active || !accountId) return;
    let mounted = true;
    setLoading(true);
    setError("");
    api<{ summary: BankStatementSummary; lines: BankStatementLineRow[] }>(
      `reconciliation/view?accountId=${accountId}&status=${statusFilter}`,
    )
      .then((res) => {
        if (!mounted) return;
        setSummary(res.summary);
        setLines(res.lines);
      })
      .catch((err) => {
        if (mounted)
          setError(
            err instanceof Error
              ? err.message
              : "Falha ao carregar conciliação.",
          );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [active, accountId, statusFilter, revision, reloadTick]);

  async function handleFileUpload(file: File) {
    if (!accountId) return;
    setError("");
    setNotice("");
    setImporting(true);
    try {
      const raw = await file.text();
      const res = await api<{
        format: string;
        totalLines: number;
        importedLines: number;
        skippedDuplicates: number;
      }>("reconciliation/import", {
        accountId,
        filename: file.name,
        raw,
      });
      setNotice(
        `Extrato ${res.format.toUpperCase()} importado: ${res.importedLines} nova(s) linha(s)${
          res.skippedDuplicates > 0
            ? ` (${res.skippedDuplicates} duplicada(s) ignorada(s))`
            : ""
        }.`,
      );
      setStatusFilter("pendente");
      setReloadTick((t) => t + 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Falha ao importar extrato.",
      );
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function applySuggestion(
    line: BankStatementLineRow,
    s: MatchSuggestion,
  ) {
    setError("");
    setNotice("");
    try {
      let ok = false;
      if (s.kind === "transaction") {
        ok = await submit({
          type: "reconciliation.matchTransaction",
          statementLineId: line.id,
          transactionId: s.transactionId,
        });
      } else if (s.kind === "receivable_batch") {
        ok = await submit({
          type: "reconciliation.settleReceivables",
          statementLineId: line.id,
          receivableIds: s.receivableIds,
        });
      } else if (s.kind === "payable") {
        ok = await submit({
          type: "reconciliation.settlePayable",
          statementLineId: line.id,
          payableId: s.payableId,
          expectedVersion: s.expectedVersion,
          method: line.memo.toLowerCase().includes("pix")
            ? "pix"
            : line.memo.toLowerCase().includes("boleto")
              ? "boleto"
              : "transferencia",
        });
      }
      if (ok) {
        setNotice("Linha conciliada com sucesso.");
        setReloadTick((t) => t + 1);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao conciliar linha.",
      );
    }
  }

  return (
    <div className="workspace banking-workspace">
      {/* Cabeçalho + Seletor de Conta + Upload OFX/CSV */}
      <section className="bento-card">
        <div className="banking-section-head" style={{ marginBottom: 0 }}>
          <div>
            <p className="bento-eyebrow">CONCILIAÇÃO BANCÁRIA · OFX &amp; CSV</p>
            <h2>Conferência de extrato bancário</h2>
            <p className="muted">
              Importe o extrato OFX ou CSV (compatível com C6 Bank PJ, Itaú, BB,
              Bradesco, Santander, Inter e Nubank) para parear automaticamente
              com o ERP.
            </p>
          </div>
          <div className="banking-actions-bar">
            <select
              aria-label="Conta bancária para conciliação"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({brl(a.current_balance_cents)})
                </option>
              ))}
            </select>
            {isManager && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".ofx,.OFX,.csv,.CSV,text/csv,application/x-ofx"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileUpload(f);
                  }}
                />
                <button
                  type="button"
                  disabled={locked || importing || !accountId}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {importing ? "Importando…" : "Importar extrato (OFX / CSV)"}
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* KPIs de Conferência */}
      {summary && (
        <div className="payables-kpi-grid">
          <div className="bento-card payables-kpi-card">
            <span className="bento-eyebrow">SALDO NO ERP</span>
            <strong>{brl(summary.erpBalanceCents)}</strong>
            <span className="muted">{summary.accountName}</span>
          </div>
          <div className="bento-card payables-kpi-card">
            <span className="bento-eyebrow">SALDO NO EXTRATO DO BANCO</span>
            <strong>
              {summary.lastBankBalanceCents != null
                ? brl(summary.lastBankBalanceCents)
                : "Não informado"}
            </strong>
            <span className="muted">
              {summary.differenceCents == null
                ? `${summary.statementsCount} arquivo(s) importado(s)`
                : summary.differenceCents === 0
                  ? "Saldo conferido (diferença R$ 0,00)"
                  : `Diferença: ${summary.differenceCents > 0 ? "+" : ""}${brl(summary.differenceCents)}`}
            </span>
          </div>
          <div className="bento-card payables-kpi-card">
            <span className="bento-eyebrow">LINHAS PENDENTES</span>
            <strong
              className={summary.pendingCount > 0 ? "inv-qty-neg" : "inv-qty-pos"}
            >
              {summary.pendingCount}
            </strong>
            <span className="muted">Aguardando pareamento</span>
          </div>
          <div className="bento-card payables-kpi-card">
            <span className="bento-eyebrow">LINHAS CONCILIADAS</span>
            <strong className="inv-qty-pos">{summary.reconciledCount}</strong>
            <span className="muted">{summary.ignoredCount} ignorada(s)</span>
          </div>
        </div>
      )}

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

      {/* Lista de Linhas do Extrato */}
      <section className="bento-card">
        <div className="banking-section-head">
          <div className="inv-filter-chips">
            {(
              [
                ["pendente", `Pendentes (${summary?.pendingCount ?? 0})`],
                ["conciliado", `Conciliadas (${summary?.reconciledCount ?? 0})`],
                ["ignorado", `Ignoradas (${summary?.ignoredCount ?? 0})`],
                ["all", "Todas"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`inv-filter-chip ${statusFilter === k ? "active" : ""}`}
                onClick={() => setStatusFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
          {loading && <span className="muted">Atualizando…</span>}
        </div>

        <div className="recon-lines-list">
          {lines.length === 0 ? (
            <div className="inv-empty-state">
              {statusFilter === "pendente"
                ? "Nenhuma linha pendente para conciliar nesta conta. Importe um arquivo OFX ou CSV para começar."
                : "Nenhuma linha encontrada neste filtro."}
            </div>
          ) : (
            lines.map((line) => (
              <article
                key={line.id}
                className={`recon-line-card recon-status-${line.status}`}
              >
                <div className="recon-line-left">
                  <div className="recon-line-top">
                    <span className="inv-col-time">
                      {formatDateBr(line.posted_date)}
                    </span>
                    <span
                      className={`inv-kind-badge ${
                        line.status === "conciliado"
                          ? "inv-tone-in"
                          : line.status === "ignorado"
                            ? "inv-tone-neutral"
                            : "inv-tone-warn"
                      }`}
                    >
                      {line.status === "conciliado"
                        ? "Conciliado"
                        : line.status === "ignorado"
                          ? "Ignorado"
                          : "Pendente"}
                    </span>
                  </div>
                  <strong className="recon-line-memo">{line.memo}</strong>
                  <div className="recon-line-meta">
                    <span
                      className={`recon-line-amount ${
                        line.amount_cents >= 0 ? "inv-qty-pos" : "inv-qty-neg"
                      }`}
                    >
                      {line.amount_cents > 0 ? "+" : ""}
                      {brl(line.amount_cents)}
                    </span>
                    <span className="mono muted">ID: {line.fitid}</span>
                  </div>
                </div>

                <div className="recon-line-right">
                  {line.status === "conciliado" && (
                    <div className="recon-matched-info">
                      <strong>Vinculado no ERP:</strong>{" "}
                      {line.matched_description || "Lançamento confirmado"}
                    </div>
                  )}
                  {line.status === "ignorado" && (
                    <div className="recon-matched-info muted">
                      Ignorado: {line.ignore_reason}
                    </div>
                  )}
                  {line.status === "pendente" && isManager && (
                    <>
                      {line.suggestions.length > 0 && (
                        <div className="recon-suggestions">
                          {line.suggestions.map((s, idx) => (
                            <div className="recon-suggestion-item" key={idx}>
                              <div>
                                <span className="inv-status-pill inv-status-ok">
                                  Sugestão {s.score}%
                                </span>{" "}
                                <strong>{s.label}</strong>
                                <div className="muted">{s.detail}</div>
                              </div>
                              <button
                                type="button"
                                className="small"
                                disabled={locked}
                                onClick={() => void applySuggestion(line, s)}
                              >
                                {s.kind === "transaction"
                                  ? "Confirmar vínculo"
                                  : s.kind === "receivable_batch"
                                    ? "Liquidar e conciliar"
                                    : "Baixar título"}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="recon-fallback-actions">
                        <button
                          type="button"
                          className="secondary small"
                          disabled={locked}
                          onClick={() => setCreateTarget(line)}
                        >
                          Criar lançamento no ERP
                        </button>
                        <button
                          type="button"
                          className="secondary small"
                          disabled={locked}
                          onClick={() => setIgnoreTarget(line)}
                        >
                          Ignorar linha
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </section>

      <CreateFromLineModal
        line={createTarget}
        locked={locked}
        onClose={() => setCreateTarget(null)}
        submit={submit}
        onDone={(msg) => {
          setCreateTarget(null);
          setNotice(msg);
          setReloadTick((t) => t + 1);
        }}
      />

      <IgnoreLineModal
        line={ignoreTarget}
        locked={locked}
        onClose={() => setIgnoreTarget(null)}
        submit={submit}
        onDone={(msg) => {
          setIgnoreTarget(null);
          setNotice(msg);
          setReloadTick((t) => t + 1);
        }}
      />
    </div>
  );
}

function CreateFromLineModal({
  line,
  locked,
  onClose,
  submit,
  onDone,
}: {
  line: BankStatementLineRow | null;
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onDone: (msg: string) => void;
}) {
  const [kind, setKind] = useState<ManualTransactionKind>("ajuste_manual");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!line) return;
    setKind(line.amount_cents < 0 ? "tarifa_bancaria" : "deposito_caixa");
    setDescription(line.memo);
    setErr("");
  }, [line]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!line) return;
    setErr("");
    try {
      setSubmitting(true);
      const ok = await submit({
        type: "reconciliation.createTransaction",
        statementLineId: line.id,
        kind,
        description: description.trim(),
      });
      if (ok) onDone("Lançamento criado e linha conciliada.");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Erro ao lançar.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={!!line}
      title="Criar lançamento no ERP e conciliar"
      onClose={onClose}
      compact
    >
      {line && (
        <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="window-form-body">
            <div className="payables-summary-strip">
              <div>
                <strong>{formatDateBr(line.posted_date)}</strong>
                <div className="muted">{line.memo}</div>
              </div>
              <strong
                className={line.amount_cents >= 0 ? "inv-qty-pos" : "inv-qty-neg"}
              >
                {line.amount_cents > 0 ? "+" : ""}
                {brl(line.amount_cents)}
              </strong>
            </div>
            {err && (
              <p className="error" role="alert">
                {err}
              </p>
            )}
            <label>
              <span>Tipo do lançamento *</span>
              <select
                value={kind}
                onChange={(e) =>
                  setKind(e.target.value as ManualTransactionKind)
                }
              >
                {MANUAL_TRANSACTION_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {BANK_TRANSACTION_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Descrição *</span>
              <input
                required
                maxLength={240}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
          </div>
          <div className="window-form-actions">
            <button type="button" className="secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" disabled={locked || submitting}>
              {submitting ? "Conciliando…" : "Criar e conciliar"}
            </button>
          </div>
        </form>
      )}
    </TaskWindow>
  );
}

function IgnoreLineModal({
  line,
  locked,
  onClose,
  submit,
  onDone,
}: {
  line: BankStatementLineRow | null;
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onDone: (msg: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!line) return;
    setReason("");
    setErr("");
  }, [line]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!line) return;
    setErr("");
    try {
      setSubmitting(true);
      const ok = await submit({
        type: "reconciliation.ignoreLine",
        statementLineId: line.id,
        reason: reason.trim(),
      });
      if (ok) onDone("Linha marcada como ignorada.");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Erro ao ignorar.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={!!line}
      title="Ignorar linha do extrato"
      onClose={onClose}
      compact
    >
      {line && (
        <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="window-form-body">
            <p className="muted">
              {formatDateBr(line.posted_date)} · {line.memo} (
              {brl(line.amount_cents)})
            </p>
            {err && (
              <p className="error" role="alert">
                {err}
              </p>
            )}
            <label>
              <span>Justificativa (mín. 5 caracteres) *</span>
              <input
                required
                minLength={5}
                maxLength={240}
                placeholder="Ex.: Movimentação pessoal ou anterior à implantação"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          </div>
          <div className="window-form-actions">
            <button type="button" className="secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" disabled={locked || submitting}>
              {submitting ? "Salvando…" : "Confirmar"}
            </button>
          </div>
        </form>
      )}
    </TaskWindow>
  );
}
