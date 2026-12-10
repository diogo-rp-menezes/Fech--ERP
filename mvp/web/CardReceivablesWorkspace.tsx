import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Role } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import type { FinancialAccountRow } from "../shared/banking.js";
import {
  RECEIVABLE_STATUS_LABELS,
  type CardReceivableRow,
  type CardReceivablesSummary,
  type ReceivableStatus,
} from "../shared/cardReceivables.js";
import {
  CARD_BRAND_LABELS,
  formatBps,
  type CardBrand,
} from "../shared/paymentMethods.js";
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

const EMPTY_SUMMARY: CardReceivablesSummary = {
  dueTodayCents: 0,
  dueTodayCount: 0,
  next7DaysCents: 0,
  next7DaysCount: 0,
  totalPendingNetCents: 0,
  totalPendingGrossCents: 0,
  totalPendingCount: 0,
  periodFeesCents: 0,
  periodSettledCents: 0,
};

export function CardReceivablesWorkspace({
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
  const [receivables, setReceivables] = useState<CardReceivableRow[]>([]);
  const [summary, setSummary] = useState<CardReceivablesSummary>(EMPTY_SUMMARY);
  const [accounts, setAccounts] = useState<FinancialAccountRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("pendente");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [settleOpen, setSettleOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!active) return;
    let mounted = true;
    setLoading(true);
    setError("");
    const qs = new URLSearchParams();
    if (statusFilter !== "all") qs.set("status", statusFilter);
    if (fromDate) qs.set("from", fromDate);
    if (toDate) qs.set("to", toDate);
    if (search.trim()) qs.set("q", search.trim());

    Promise.all([
      api<{
        receivables: CardReceivableRow[];
        summary: CardReceivablesSummary;
      }>(`card-receivables?${qs.toString()}`),
      api<{ accounts: FinancialAccountRow[] }>("banking/accounts"),
    ])
      .then(([recRes, accRes]) => {
        if (!mounted) return;
        setReceivables(recRes.receivables);
        setSummary(recRes.summary);
        setAccounts(accRes.accounts);
        setSelectedIds((prev) =>
          prev.filter((id) =>
            recRes.receivables.some(
              (r) => r.id === id && r.status === "pendente",
            ),
          ),
        );
      })
      .catch((err) => {
        if (mounted)
          setError(
            err instanceof Error
              ? err.message
              : "Falha ao carregar recebíveis de cartão.",
          );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [active, revision, reloadTick, statusFilter, fromDate, toDate, search]);

  const pendingInView = useMemo(
    () => receivables.filter((r) => r.status === "pendente"),
    [receivables],
  );
  const selectedRows = useMemo(
    () => pendingInView.filter((r) => selectedIds.includes(r.id)),
    [pendingInView, selectedIds],
  );
  const selectedNetCents = useMemo(
    () => selectedRows.reduce((s, r) => s + r.net_cents, 0),
    [selectedRows],
  );

  function toggleOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleAllPending() {
    if (
      pendingInView.length > 0 &&
      pendingInView.every((r) => selectedIds.includes(r.id))
    ) {
      setSelectedIds([]);
    } else {
      setSelectedIds(pendingInView.map((r) => r.id));
    }
  }

  function statusTone(status: ReceivableStatus): string {
    if (status === "liquidado") return "inv-tone-in";
    if (status === "antecipado") return "inv-tone-purple";
    if (status === "estornado") return "inv-tone-out";
    return "inv-tone-warn";
  }

  return (
    <div className="workspace banking-workspace">
      <div className="payables-kpi-grid">
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">A RECEBER HOJE / VENCIDOS</span>
          <strong className="inv-qty-pos">{brl(summary.dueTodayCents)}</strong>
          <span className="muted">
            {summary.dueTodayCount} lançamento(s) previsto(s)
          </span>
        </div>
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">PRÓXIMOS 7 DIAS</span>
          <strong>{brl(summary.next7DaysCents)}</strong>
          <span className="muted">{summary.next7DaysCount} lançamento(s)</span>
        </div>
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">TOTAL A RECEBER (LÍQUIDO)</span>
          <strong>{brl(summary.totalPendingNetCents)}</strong>
          <span className="muted">
            Bruto {brl(summary.totalPendingGrossCents)} ·{" "}
            {summary.totalPendingCount} parcela(s)
          </span>
        </div>
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">TAXAS MDR + ANTECIPAÇÃO</span>
          <strong className="inv-qty-neg">
            {brl(summary.periodFeesCents)}
          </strong>
          <span className="muted">
            Já liquidado: {brl(summary.periodSettledCents)}
          </span>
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

      <section className="bento-card">
        <div className="banking-section-head">
          <div>
            <p className="bento-eyebrow">CARTÕES · AGENDA DE RECEBÍVEIS</p>
            <h2>Liquidação de cartões e taxas MDR</h2>
          </div>
          <div className="banking-actions-bar">
            {loading && <span className="muted">Atualizando…</span>}
            {isManager && (
              <button
                type="button"
                disabled={locked || selectedRows.length === 0}
                onClick={() => setSettleOpen(true)}
              >
                {selectedRows.length > 0
                  ? `Liquidar lote (${selectedRows.length} · ${brl(selectedNetCents)})`
                  : "Selecione parcelas para liquidar"}
              </button>
            )}
          </div>
        </div>

        <div className="inv-ledger-toolbar" style={{ marginBottom: 10 }}>
          <div className="inv-filter-chips">
            {(
              [
                ["pendente", "A receber"],
                ["liquidado", "Liquidados"],
                ["antecipado", "Antecipados"],
                ["estornado", "Estornados"],
                ["all", "Todos"],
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
        </div>

        <div className="banking-filters-row">
          <label>
            <span>Prev. de</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </label>
          <label>
            <span>Prev. até</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </label>
          <label className="banking-search-field" style={{ gridColumn: "span 2" }}>
            <span>Buscar</span>
            <input
              type="search"
              placeholder="Adquirente, bandeira, modalidade ou NSU…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>

        <div className="table-scroll inv-table-wrap">
          <table className="inv-table">
            <thead>
              <tr>
                {isManager && (
                  <th style={{ width: 32 }}>
                    <input
                      type="checkbox"
                      aria-label="Selecionar todos pendentes"
                      checked={
                        pendingInView.length > 0 &&
                        pendingInView.every((r) => selectedIds.includes(r.id))
                      }
                      onChange={toggleAllPending}
                    />
                  </th>
                )}
                <th>Prev. Liquidação</th>
                <th>Venda</th>
                <th>Modalidade / Bandeira</th>
                <th>Parcela</th>
                <th>NSU / Ref.</th>
                <th className="num">Bruto</th>
                <th className="num">Taxa MDR</th>
                <th className="num">Líquido</th>
                <th>Conta Destino</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {receivables.length === 0 ? (
                <tr>
                  <td colSpan={isManager ? 11 : 10} className="inv-table-empty">
                    Nenhum recebível de cartão encontrado.
                  </td>
                </tr>
              ) : (
                receivables.map((r) => (
                  <tr key={r.id}>
                    {isManager && (
                      <td>
                        {r.status === "pendente" && (
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(r.id)}
                            onChange={() => toggleOne(r.id)}
                            aria-label={`Selecionar recebível ${r.nsu_reference || r.id}`}
                          />
                        )}
                      </td>
                    )}
                    <td className="inv-col-time">
                      <strong>{formatDateBr(r.expected_settlement_date)}</strong>
                      {r.settled_date && (
                        <div className="inv-reason-actor">
                          Pago {formatDateBr(r.settled_date)}
                        </div>
                      )}
                    </td>
                    <td className="inv-col-time">{formatDateBr(r.sale_date)}</td>
                    <td>
                      <div className="inv-reason-main">
                        {r.payment_method_name}
                        {r.brand
                          ? ` · ${CARD_BRAND_LABELS[r.brand as CardBrand] ?? r.brand}`
                          : ""}
                      </div>
                      {r.acquirer && (
                        <div className="inv-reason-actor">{r.acquirer}</div>
                      )}
                    </td>
                    <td className="inv-col-time">
                      {r.installment_number}/{r.installment_total}
                    </td>
                    <td className="mono">{r.nsu_reference || "—"}</td>
                    <td className="num">{brl(r.gross_cents)}</td>
                    <td className="num inv-qty-neg">
                      -{brl(r.fee_cents + r.anticipation_fee_cents)}
                      <div className="inv-reason-actor">
                        {formatBps(r.fee_bps)}
                      </div>
                    </td>
                    <td className="num inv-col-balance">
                      {brl(r.settled_amount_cents ?? r.net_cents)}
                    </td>
                    <td>{r.destination_account_name || "—"}</td>
                    <td>
                      <span
                        className={`inv-kind-badge ${statusTone(r.status)}`}
                      >
                        {RECEIVABLE_STATUS_LABELS[r.status]}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <SettleBatchModal
        open={settleOpen}
        rows={selectedRows}
        accounts={accounts}
        locked={locked}
        onClose={() => setSettleOpen(false)}
        submit={submit}
        onSettled={(msg) => {
          setSettleOpen(false);
          setSelectedIds([]);
          setNotice(msg);
          setReloadTick((t) => t + 1);
        }}
      />
    </div>
  );
}

function SettleBatchModal({
  open,
  rows,
  accounts,
  locked,
  onClose,
  submit,
  onSettled,
}: {
  open: boolean;
  rows: CardReceivableRow[];
  accounts: FinancialAccountRow[];
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onSettled: (msg: string) => void;
}) {
  const [accountId, setAccountId] = useState("");
  const [settledDate, setSettledDate] = useState(todayIso);
  const [anticipationFee, setAnticipationFee] = useState("0,00");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  const totalNet = rows.reduce((s, r) => s + r.net_cents, 0);

  useEffect(() => {
    if (!open) return;
    const preferred =
      rows.find((r) => r.destination_account_id)?.destination_account_id ??
      accounts.find((a) => a.type === "conta_corrente")?.id ??
      accounts[0]?.id ??
      "";
    setAccountId(preferred);
    setSettledDate(todayIso());
    setAnticipationFee("0,00");
    setReference("");
    setNotes("");
    setErr("");
  }, [open, rows, accounts]);

  let antCents = 0;
  try {
    antCents = decimal(anticipationFee || "0");
  } catch {
    antCents = 0;
  }
  const finalCredit = Math.max(0, totalNet - antCents);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      const feeCents = decimal(anticipationFee || "0");
      if (!accountId) throw Error("Selecione a conta bancária de destino.");
      if (feeCents >= totalNet)
        throw Error("Taxa de antecipação deve ser menor que o valor líquido.");
      setSubmitting(true);
      const ok = await submit({
        type: "receivable.settleBatch",
        receivableIds: rows.map((r) => r.id),
        accountId,
        settledDate,
        ...(feeCents > 0 ? { anticipationFeeCents: feeCents } : {}),
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      if (ok) {
        onSettled(
          `${rows.length} recebível(is) liquidado(s) — ${brl(totalNet - feeCents)} creditado(s) na conta.`,
        );
      }
    } catch (error) {
      setErr(
        error instanceof Error ? error.message : "Erro ao liquidar recebíveis.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={open}
      title={`Liquidar lote (${rows.length} recebível${rows.length > 1 ? "is" : ""})`}
      onClose={onClose}
      compact
    >
      <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="window-form-body">
          <div className="payables-summary-strip">
            <div>
              <strong>Total líquido previsto</strong>
              <div className="muted">{rows.length} parcela(s) selecionada(s)</div>
            </div>
            <div className="num">
              <strong>{brl(finalCredit)}</strong>
              {antCents > 0 && (
                <div className="inv-qty-neg">Antecipação: -{brl(antCents)}</div>
              )}
            </div>
          </div>
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <label>
            <span>Conta bancária onde o valor caiu *</span>
            <select
              required
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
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
              <span>Data do crédito *</span>
              <input
                type="date"
                required
                value={settledDate}
                onChange={(e) => setSettledDate(e.target.value)}
              />
            </label>
            <label>
              <span>Taxa de antecipação (R$, se houver)</span>
              <input
                inputMode="decimal"
                value={anticipationFee}
                onChange={(e) => setAnticipationFee(e.target.value)}
              />
            </label>
          </div>
          <label>
            <span>Referência / Lote da adquirente</span>
            <input
              maxLength={120}
              placeholder="Ex.: Lote C6 Pay 10/12"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
          <label>
            <span>Descrição no extrato (opcional)</span>
            <input
              maxLength={240}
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
            {submitting ? "Liquidando…" : `Creditar ${brl(finalCredit)}`}
          </button>
        </div>
      </form>
    </TaskWindow>
  );
}
