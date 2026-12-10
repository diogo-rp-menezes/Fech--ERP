import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { businessDate } from "../shared/domain.js";
import type { ClosedShiftDetail, ShiftConference } from "../shared/views.js";
import { api, brl, decimal, formatDateBr } from "./api.js";
import { Panel } from "./components.js";
import { TaskWindow } from "./Workspace.js";
import { LookupControl, LookupModal } from "./LookupModal.js";

type ConferenceFilter =
  | "all"
  | "pending"
  | "conferido"
  | "conferido_com_ajuste"
  | "divergencia_pendente";

function shiftBusinessDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return businessDate(d);
}

function centsToInput(cents: number | null | undefined): string {
  return ((cents ?? 0) / 100).toFixed(2).replace(".", ",");
}

function safeDecimal(raw: string): number {
  try {
    return decimal(raw || "0");
  } catch {
    return 0;
  }
}

const statusMeta: Record<
  Exclude<ConferenceFilter, "all">,
  { label: string; className: string }
> = {
  pending: { label: "Pendente", className: "stock-warn-badge" },
  conferido: { label: "Conferido", className: "nfce-badge-ok" },
  conferido_com_ajuste: {
    label: "Com ajuste",
    className: "nfce-badge-ok",
  },
  divergencia_pendente: {
    label: "Divergência",
    className: "stock-warn-badge",
  },
};

function describeDiffs(
  shift: ClosedShiftDetail,
  conf: ShiftConference,
  prev: ShiftConference | null,
): string[] {
  const baseCash = prev ? prev.cash_counted_cents : (shift.counted_cents ?? 0);
  const baseRet = prev ? prev.retained_cents : (shift.retained_cents ?? 0);
  const baseRem = prev ? prev.remitted_cents : (shift.remitted_cents ?? 0);
  const baseCard = prev ? prev.card_cents : shift.expected_card_cents;
  const basePix = prev ? prev.pix_cents : shift.expected_pix_cents;
  const baseCredit = prev ? prev.credit_cents : shift.expected_credit_cents;

  const diffs: string[] = [];
  if (conf.cash_counted_cents !== baseCash)
    diffs.push(
      `Dinheiro: ${brl(baseCash)} → ${brl(conf.cash_counted_cents)}`,
    );
  if (conf.retained_cents !== baseRet)
    diffs.push(`Fundo retido: ${brl(baseRet)} → ${brl(conf.retained_cents)}`);
  if (conf.remitted_cents !== baseRem)
    diffs.push(`Recolhimento: ${brl(baseRem)} → ${brl(conf.remitted_cents)}`);
  if (conf.card_cents !== baseCard)
    diffs.push(`Cartão: ${brl(baseCard)} → ${brl(conf.card_cents)}`);
  if (conf.pix_cents !== basePix)
    diffs.push(`PIX: ${brl(basePix)} → ${brl(conf.pix_cents)}`);
  if (conf.credit_cents !== baseCredit)
    diffs.push(`Fiado: ${brl(baseCredit)} → ${brl(conf.credit_cents)}`);
  return diffs;
}

export function ShiftConferenceWorkspace({
  active,
  initialDate,
  revision,
  locked,
  canReview,
}: {
  active: boolean;
  initialDate: string;
  revision: number;
  locked: boolean;
  canReview: boolean;
}) {
  const [fromDate, setFromDate] = useState(shiftBusinessDate(-6));
  const [toDate, setToDate] = useState(initialDate);
  const [shifts, setShifts] = useState<ClosedShiftDetail[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  const [query, setQuery] = useState("");
  const [shiftLookupOpen, setShiftLookupOpen] = useState(false);
  const queryInputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<ConferenceFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [initialModalTab, setInitialModalTab] = useState<"detail" | "review">(
    "detail",
  );

  useEffect(() => {
    setToDate((prev) => (initialDate > prev ? initialDate : prev));
    setFromDate((prev) => (initialDate < prev ? initialDate : prev));
  }, [initialDate]);

  useEffect(() => {
    if (!active || !fromDate || !toDate) return;
    let obsolete = false;
    setLoading(true);
    setError("");
    void api<{ from: string; to: string; shifts: ClosedShiftDetail[] }>(
      `shifts/closed?from=${fromDate}&to=${toDate}`,
    )
      .then((res) => {
        if (!obsolete) setShifts(res.shifts);
      })
      .catch((err) => {
        if (!obsolete)
          setError(
            err instanceof Error
              ? err.message
              : "Falha ao carregar caixas fechados.",
          );
      })
      .finally(() => {
        if (!obsolete) setLoading(false);
      });
    return () => {
      obsolete = true;
    };
  }, [active, fromDate, toDate, revision, reload]);

  const counts = useMemo(() => {
    const base = {
      all: shifts.length,
      pending: 0,
      conferido: 0,
      conferido_com_ajuste: 0,
      divergencia_pendente: 0,
    };
    for (const s of shifts) {
      const latest = s.conferences[0];
      const key = latest ? latest.status : "pending";
      base[key] += 1;
    }
    return base;
  }, [shifts]);

  const filtered = useMemo(() => {
    const q = query
      .trim()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase();
    return shifts.filter((s) => {
      const latest = s.conferences[0];
      const bucket = latest ? latest.status : "pending";
      if (filter !== "all" && bucket !== filter) return false;
      if (!q) return true;
      const hay = [
        s.operator_name,
        formatDateBr(s.business_date),
        s.business_date,
        s.id,
        s.reason ?? "",
        s.handover ?? "",
        ...s.conferences.map((c) => `${c.reviewer_name} ${c.notes}`),
      ]
        .join(" ")
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [shifts, filter, query]);

  const selectedShift = useMemo(
    () => shifts.find((s) => s.id === selectedId) ?? null,
    [shifts, selectedId],
  );

  const todayStr = shiftBusinessDate(0);
  const weekStartStr = shiftBusinessDate(-6);
  const monthStartStr = shiftBusinessDate(-29);

  const chips: { key: ConferenceFilter; label: string; warn?: boolean }[] = [
    { key: "all", label: `Todos (${counts.all})` },
    {
      key: "pending",
      label: `Pendentes (${counts.pending})`,
      warn: counts.pending > 0,
    },
    { key: "conferido", label: `Conferidos (${counts.conferido})` },
    {
      key: "conferido_com_ajuste",
      label: `Com ajuste (${counts.conferido_com_ajuste})`,
    },
    {
      key: "divergencia_pendente",
      label: `Divergência (${counts.divergencia_pendente})`,
      warn: counts.divergencia_pendente > 0,
    },
  ];

  const reviewedCount = counts.conferido + counts.conferido_com_ajuste;

  return (
    <div className="sales-workspace sales-bento-workspace">
      <div className="sales-bento-top">
        <section className="bento-card bento-hero-open sales-bento-period">
          <div className="bento-card-head">
            <div>
              <p className="bento-eyebrow">PERÍODO DE CONFERÊNCIA</p>
              <h2>Fechamentos por data</h2>
            </div>
            <div
              className="sales-presets"
              role="group"
              aria-label="Período rápido"
            >
              <button
                type="button"
                className={
                  fromDate === todayStr && toDate === todayStr
                    ? "small"
                    : "secondary small"
                }
                onClick={() => {
                  setFromDate(todayStr);
                  setToDate(todayStr);
                }}
              >
                Hoje
              </button>
              <button
                type="button"
                className={
                  fromDate === weekStartStr && toDate === todayStr
                    ? "small"
                    : "secondary small"
                }
                onClick={() => {
                  setFromDate(weekStartStr);
                  setToDate(todayStr);
                }}
              >
                7 dias
              </button>
              <button
                type="button"
                className={
                  fromDate === monthStartStr && toDate === todayStr
                    ? "small"
                    : "secondary small"
                }
                onClick={() => {
                  setFromDate(monthStartStr);
                  setToDate(todayStr);
                }}
              >
                30 dias
              </button>
            </div>
          </div>
          <div className="sales-date-pair">
            <label className="report-date-field">
              <span>De</span>
              <input
                type="date"
                value={fromDate}
                max={toDate}
                onChange={(e) => {
                  const v = e.target.value;
                  setFromDate(v);
                  if (v > toDate) setToDate(v);
                }}
              />
            </label>
            <label className="report-date-field">
              <span>Até</span>
              <input
                type="date"
                value={toDate}
                min={fromDate}
                onChange={(e) => {
                  const v = e.target.value;
                  setToDate(v);
                  if (v < fromDate) setFromDate(v);
                }}
              />
            </label>
          </div>
        </section>

        <section
          className={`bento-card sales-bento-stat ${counts.pending > 0 ? "fiado-bento-warn" : "fiado-bento-ok"}`}
        >
          <p className="bento-eyebrow">PENDENTES DE CONFERÊNCIA</p>
          <strong className="bento-stat-value">
            {counts.pending} {counts.pending === 1 ? "turno" : "turnos"}
          </strong>
          <p className="muted">{counts.all} fechamento(s) no período</p>
        </section>

        <section className="bento-card sales-bento-stat">
          <p className="bento-eyebrow">CAIXAS AUDITADOS</p>
          <strong className="bento-stat-value">
            {reviewedCount} {reviewedCount === 1 ? "conferido" : "conferidos"}
          </strong>
          <p className="muted">
            {counts.conferido_com_ajuste} com ajuste ·{" "}
            {counts.divergencia_pendente} divergência(s)
          </p>
        </section>
      </div>

      <div className="report-results">
        <Panel
          title="Fechamentos de caixa"
          filters={
            <div className="catalog-filters">
              <div className="catalog-search-row">
                <label className="catalog-search-field">
                  Buscar por operador, data ou observação
                  <LookupControl
                    title="Fechamentos"
                    disabled={!shifts.length}
                    onOpen={() => setShiftLookupOpen(true)}
                  >
                    <input
                      ref={queryInputRef}
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Operador, turno, motivo ou F2…"
                    />
                  </LookupControl>
                </label>
              </div>
              <div
                className="catalog-chips"
                role="group"
                aria-label="Filtrar fechamentos por status de conferência"
              >
                {chips.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className={[
                      "chip",
                      filter === c.key ? "chip-active" : "",
                      c.warn && filter !== c.key ? "chip-warn" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    aria-pressed={filter === c.key}
                    onClick={() => setFilter(c.key)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          }
        >
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {loading && !shifts.length && (
            <p className="muted">Carregando caixas fechados…</p>
          )}
          {!loading && !filtered.length && (
            <p className="empty report-empty">
              {shifts.length
                ? "Nenhum fechamento corresponde aos filtros atuais."
                : "Nenhum caixa fechado neste período."}
            </p>
          )}

          {filtered.length > 0 && (
            <>
              <div className="conference-table-head" aria-hidden="true">
                <span>Fechamento · Operador</span>
                <span className="num">Dinheiro (Gaveta)</span>
                <span className="num">Diferença</span>
                <span>Situação</span>
                <span className="actions-col">Ações</span>
              </div>

              {filtered.map((s) => {
                const latest = s.conferences[0] ?? null;
                const statusKey = latest ? latest.status : "pending";
                const badge = statusMeta[statusKey];
                const finalCash = latest
                  ? latest.cash_counted_cents
                  : (s.counted_cents ?? 0);
                const cashDiff = finalCash - s.computed_expected_cents;

                return (
                  <article className="list-row conference-row" key={s.id}>
                    <div className="conference-cell-main">
                      <strong>
                        {formatDateBr(s.business_date)} · {s.operator_name}
                      </strong>
                      <span className="muted">
                        Turno {s.id.slice(0, 8)} ·{" "}
                        {new Date(s.opened_at).toLocaleTimeString("pt-BR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        →{" "}
                        {new Date(s.closed_at).toLocaleTimeString("pt-BR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>

                    <div className="conference-cell-cash num">
                      <b>
                        {latest ? "Conferido " : "Contado "}
                        {brl(finalCash)}
                      </b>
                      <span className="muted">
                        Esperado {brl(s.computed_expected_cents)}
                      </span>
                    </div>

                    <div className="conference-cell-diff num">
                      <b className={cashDiff !== 0 ? "stock-warn-text" : ""}>
                        {brl(cashDiff)}
                      </b>
                      <span className="muted">
                        {cashDiff === 0 ? "Sem diferença" : "Divergência"}
                      </span>
                    </div>

                    <div className="conference-cell-status">
                      <span className={badge.className}>
                        {badge.label}
                        {latest ? ` · rev. ${latest.revision}` : ""}
                      </span>
                    </div>

                    <div className="conference-cell-actions">
                      <button
                        type="button"
                        className="secondary small"
                        onClick={() => {
                          setInitialModalTab("detail");
                          setSelectedId(s.id);
                        }}
                      >
                        Abrir conferência
                      </button>
                      {canReview && (
                        <button
                          type="button"
                          className="small"
                          disabled={locked}
                          onClick={() => {
                            setInitialModalTab("review");
                            setSelectedId(s.id);
                          }}
                        >
                          {latest ? "Ajustar" : "Conferir"}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </>
          )}
        </Panel>
      </div>

      {selectedShift && (
        <ShiftConferenceDetailModal
          key={`${selectedShift.id}-${initialModalTab}-${selectedShift.conferences.length}`}
          shift={selectedShift}
          initialTab={initialModalTab}
          locked={locked}
          canReview={canReview}
          onClose={() => setSelectedId(null)}
          onSaved={() => {
            setInitialModalTab("detail");
            setReload((n) => n + 1);
          }}
        />
      )}
      <LookupModal
        open={shiftLookupOpen}
        title="Consultar fechamento de caixa (F2)"
        placeholder="Buscar por operador, data ou turno…"
        selectedValue={query}
        allowClear
        clearLabel="Mostrar todos os fechamentos"
        items={shifts.map((s) => ({
          value: s.id.slice(0, 8),
          code: formatDateBr(s.business_date),
          label: `${s.operator_name} · Turno ${s.id.slice(0, 8)}`,
          detail: s.conferences[0]?.status ?? "Pendente",
          meta: brl(
            s.conferences[0]?.cash_counted_cents ?? s.counted_cents ?? 0,
          ),
          searchText: `${s.operator_name} ${formatDateBr(s.business_date)} ${s.business_date} ${s.id}`,
        }))}
        onSelect={(val) => setQuery(val)}
        onClose={() => {
          setShiftLookupOpen(false);
          requestAnimationFrame(() => queryInputRef.current?.focus());
        }}
      />
    </div>
  );
}

function ShiftConferenceDetailModal({
  shift,
  initialTab,
  locked,
  canReview,
  onClose,
  onSaved,
}: {
  shift: ClosedShiftDetail;
  initialTab: "detail" | "review";
  locked: boolean;
  canReview: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [tab, setTab] = useState<"detail" | "review">(
    canReview ? initialTab : "detail",
  );
  const latest = shift.conferences[0] ?? null;
  const statusKey = latest ? latest.status : "pending";
  const badge = statusMeta[statusKey];

  const finalCash = latest
    ? latest.cash_counted_cents
    : (shift.counted_cents ?? 0);
  const finalRetained = latest
    ? latest.retained_cents
    : (shift.retained_cents ?? 0);
  const finalRemitted = latest
    ? latest.remitted_cents
    : (shift.remitted_cents ?? 0);
  const finalCard = latest ? latest.card_cents : shift.expected_card_cents;
  const finalPix = latest ? latest.pix_cents : shift.expected_pix_cents;
  const finalCredit = latest
    ? latest.credit_cents
    : shift.expected_credit_cents;
  const cashDiff = finalCash - shift.computed_expected_cents;
  const cardDiff = finalCard - shift.expected_card_cents;
  const pixDiff = finalPix - shift.expected_pix_cents;
  const creditDiff = finalCredit - shift.expected_credit_cents;
  const chronological = [...shift.conferences].reverse();

  // Review form state
  const [cashStr, setCashStr] = useState(
    centsToInput(latest ? latest.cash_counted_cents : shift.counted_cents),
  );
  const [retainedStr, setRetainedStr] = useState(
    centsToInput(latest ? latest.retained_cents : shift.retained_cents),
  );
  const [cardStr, setCardStr] = useState(
    centsToInput(latest ? latest.card_cents : shift.expected_card_cents),
  );
  const [pixStr, setPixStr] = useState(
    centsToInput(latest ? latest.pix_cents : shift.expected_pix_cents),
  );
  const [creditStr, setCreditStr] = useState(
    centsToInput(latest ? latest.credit_cents : shift.expected_credit_cents),
  );
  const [status, setStatus] = useState<
    "conferido" | "conferido_com_ajuste" | "divergencia_pendente"
  >("conferido");
  const [statusTouched, setStatusTouched] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const cashCents = safeDecimal(cashStr);
  const retainedCents = safeDecimal(retainedStr);
  const remittedCents = Math.max(0, cashCents - retainedCents);
  const cardCents = safeDecimal(cardStr);
  const pixCents = safeDecimal(pixStr);
  const creditCents = safeDecimal(creditStr);

  const hasAdjustment =
    cashCents !== (shift.counted_cents ?? 0) ||
    retainedCents !== (shift.retained_cents ?? 0) ||
    cardCents !== shift.expected_card_cents ||
    pixCents !== shift.expected_pix_cents ||
    creditCents !== shift.expected_credit_cents;

  useEffect(() => {
    if (!statusTouched) {
      setStatus(hasAdjustment ? "conferido_com_ajuste" : "conferido");
    }
  }, [hasAdjustment, statusTouched]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (retainedCents > cashCents) {
      setError(
        "Fundo retido conferido não pode ser maior que o dinheiro contado conferido.",
      );
      return;
    }
    setBusy(true);
    try {
      await api(`shifts/${shift.id}/conferences`, {
        status,
        cashCountedCents: cashCents,
        retainedCents,
        remittedCents,
        cardCents,
        pixCents,
        creditCents,
        notes: notes.trim(),
      });
      setTab("detail");
      onSaved();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar a conferência.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <TaskWindow
      open
      title={`Conferência · ${formatDateBr(shift.business_date)} · ${shift.operator_name}`}
      onClose={onClose}
    >
      <div className="establishment-modal">
        {canReview && (
          <div
            className="modal-tabs"
            role="tablist"
            aria-label="Abas da conferência"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "detail"}
              className={tab === "detail" ? "" : "secondary"}
              onClick={() => setTab("detail")}
            >
              Análise e histórico
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "review"}
              className={tab === "review" ? "" : "secondary"}
              onClick={() => setTab("review")}
            >
              {latest ? "Nova revisão / ajuste" : "Conferir / Ajustar valores"}
            </button>
          </div>
        )}

        {tab === "detail" && (
          <div className="stack">
            <div className="conference-card-head">
              <div>
                <strong>Turno {shift.id.slice(0, 8)}</strong>
                <p className="muted">
                  {new Date(shift.opened_at).toLocaleString("pt-BR")} até{" "}
                  {new Date(shift.closed_at).toLocaleString("pt-BR")}
                </p>
              </div>
              <span className={badge.className}>
                {badge.label}
                {latest ? ` · rev. ${latest.revision}` : ""}
              </span>
            </div>

            <div className="table-scroll">
              <table className="reconciliation-table">
                <thead>
                  <tr>
                    <th scope="col">Item / Forma</th>
                    <th scope="col">Esperado</th>
                    <th scope="col">Operador</th>
                    <th scope="col">Conferido</th>
                    <th scope="col">Diferença</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Dinheiro contado</th>
                    <td>{brl(shift.computed_expected_cents)}</td>
                    <td>{brl(shift.counted_cents ?? 0)}</td>
                    <td>
                      {latest ? (
                        <strong>{brl(latest.cash_counted_cents)}</strong>
                      ) : (
                        <span className="muted">Pendente</span>
                      )}
                    </td>
                    <td>{brl(cashDiff)}</td>
                  </tr>
                  <tr>
                    <th scope="row">Fundo retido</th>
                    <td className="muted">—</td>
                    <td>
                      {shift.retained_cents === null
                        ? "—"
                        : brl(shift.retained_cents)}
                    </td>
                    <td>
                      {latest ? (
                        <strong>{brl(latest.retained_cents)}</strong>
                      ) : (
                        <span className="muted">Pendente</span>
                      )}
                    </td>
                    <td className="muted">—</td>
                  </tr>
                  <tr>
                    <th scope="row">Recolhimento</th>
                    <td className="muted">—</td>
                    <td>
                      {shift.remitted_cents === null
                        ? "—"
                        : brl(shift.remitted_cents)}
                    </td>
                    <td>
                      {latest ? (
                        <strong>{brl(latest.remitted_cents)}</strong>
                      ) : (
                        <span className="muted">Pendente</span>
                      )}
                    </td>
                    <td className="muted">—</td>
                  </tr>
                  <tr>
                    <th scope="row">Cartão externo</th>
                    <td>{brl(shift.expected_card_cents)}</td>
                    <td className="muted">Sistema</td>
                    <td>
                      {latest ? (
                        <strong>{brl(latest.card_cents)}</strong>
                      ) : (
                        <span className="muted">Pendente</span>
                      )}
                    </td>
                    <td>{brl(cardDiff)}</td>
                  </tr>
                  <tr>
                    <th scope="row">PIX externo</th>
                    <td>{brl(shift.expected_pix_cents)}</td>
                    <td className="muted">Sistema</td>
                    <td>
                      {latest ? (
                        <strong>{brl(latest.pix_cents)}</strong>
                      ) : (
                        <span className="muted">Pendente</span>
                      )}
                    </td>
                    <td>{brl(pixDiff)}</td>
                  </tr>
                  <tr>
                    <th scope="row">Fiado</th>
                    <td>{brl(shift.expected_credit_cents)}</td>
                    <td className="muted">Sistema</td>
                    <td>
                      {latest ? (
                        <strong>{brl(latest.credit_cents)}</strong>
                      ) : (
                        <span className="muted">Pendente</span>
                      )}
                    </td>
                    <td>{brl(creditDiff)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="muted conference-breakdown">
              Composição da gaveta: abertura {brl(shift.opening_cents)} · vendas{" "}
              {brl(shift.sales_cash_cents)} · fiado recebido{" "}
              {brl(shift.credit_receipts_cash_cents)} · estornos{" "}
              {brl(shift.reversal_cash_cents)} · suprimentos{" "}
              {brl(shift.supply_cents)} · sangrias {brl(shift.withdrawal_cents)}{" "}
              · retido {brl(finalRetained)} / recolhido {brl(finalRemitted)}.
            </p>

            <div className="conference-timeline">
              <p className="est-section-title">Histórico e rastreabilidade</p>
              <div className="conference-timeline-entry">
                <strong>Fechamento original · {shift.operator_name}</strong>
                <span className="muted">
                  {new Date(shift.closed_at).toLocaleString("pt-BR")}
                </span>
                <p>
                  Contado {brl(shift.counted_cents ?? 0)} · Fundo retido{" "}
                  {shift.retained_cents === null
                    ? "—"
                    : brl(shift.retained_cents)}{" "}
                  · Recolhimento{" "}
                  {shift.remitted_cents === null
                    ? "—"
                    : brl(shift.remitted_cents)}
                  {shift.reason ? ` · Motivo: ${shift.reason}` : ""}
                  {shift.handover ? ` · Passagem: ${shift.handover}` : ""}
                </p>
              </div>
              {chronological.map((conf, idx) => {
                const prev = idx > 0 ? chronological[idx - 1] : null;
                const diffs = describeDiffs(shift, conf, prev);
                return (
                  <div
                    className="conference-timeline-entry conference-timeline-review"
                    key={conf.id}
                  >
                    <strong>
                      Conferência #{conf.revision} · {conf.reviewer_name} (
                      {statusMeta[conf.status].label})
                    </strong>
                    <span className="muted">
                      {new Date(conf.created_at).toLocaleString("pt-BR")}
                    </span>
                    {diffs.length > 0 ? (
                      <p className="conference-diffs">
                        Ajustes: {diffs.join(" · ")}
                      </p>
                    ) : (
                      <p className="muted">
                        Valores confirmados sem alteração em relação à etapa
                        anterior.
                      </p>
                    )}
                    {conf.notes && <p>Observação: {conf.notes}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "review" && canReview && (
          <form className="stack" onSubmit={(e) => void handleSubmit(e)}>
            <p className="muted">
              O fechamento original do operador permanece intacto no histórico.
              Os valores abaixo gravam uma nova revisão auditável de
              conferência.
            </p>

            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}

            <p className="est-section-title">Gaveta em dinheiro</p>
            <div className="est-grid est-grid-sefaz">
              <label>
                Dinheiro contado (R$)
                <input
                  type="text"
                  inputMode="decimal"
                  value={cashStr}
                  onChange={(e) => setCashStr(e.target.value)}
                  required
                />
                <small className="muted">
                  Operador: {brl(shift.counted_cents ?? 0)} · Esperado:{" "}
                  {brl(shift.computed_expected_cents)}
                </small>
              </label>
              <label>
                Fundo retido (R$)
                <input
                  type="text"
                  inputMode="decimal"
                  value={retainedStr}
                  onChange={(e) => setRetainedStr(e.target.value)}
                  required
                />
                <small className="muted">
                  Operador:{" "}
                  {shift.retained_cents === null
                    ? "—"
                    : brl(shift.retained_cents)}
                </small>
              </label>
              <label>
                Recolhimento (calculado)
                <input
                  type="text"
                  value={brl(remittedCents)}
                  readOnly
                  disabled
                />
                <small className="muted">
                  Dif. gaveta: {brl(cashCents - shift.computed_expected_cents)}
                </small>
              </label>
            </div>

            <p className="est-section-title">Demais formas de pagamento</p>
            <div className="est-grid est-grid-sefaz">
              <label>
                Cartão externo (R$)
                <input
                  type="text"
                  inputMode="decimal"
                  value={cardStr}
                  onChange={(e) => setCardStr(e.target.value)}
                  required
                />
                <small className="muted">
                  Sistema: {brl(shift.expected_card_cents)}
                </small>
              </label>
              <label>
                PIX externo (R$)
                <input
                  type="text"
                  inputMode="decimal"
                  value={pixStr}
                  onChange={(e) => setPixStr(e.target.value)}
                  required
                />
                <small className="muted">
                  Sistema: {brl(shift.expected_pix_cents)}
                </small>
              </label>
              <label>
                Fiado (R$)
                <input
                  type="text"
                  inputMode="decimal"
                  value={creditStr}
                  onChange={(e) => setCreditStr(e.target.value)}
                  required
                />
                <small className="muted">
                  Sistema: {brl(shift.expected_credit_cents)}
                </small>
              </label>
            </div>

            <p className="est-section-title">Parecer do conferente</p>
            <div className="est-grid est-grid-1">
              <label>
                Situação da conferência
                <select
                  value={status}
                  onChange={(e) => {
                    setStatusTouched(true);
                    setStatus(
                      e.target.value as
                        | "conferido"
                        | "conferido_com_ajuste"
                        | "divergencia_pendente",
                    );
                  }}
                >
                  <option value="conferido">Conferido sem divergência</option>
                  <option value="conferido_com_ajuste">
                    Conferido com ajuste de valores
                  </option>
                  <option value="divergencia_pendente">
                    Divergência pendente de apuração
                  </option>
                </select>
              </label>
              <label>
                Justificativa / observação{" "}
                {status !== "conferido" ? "(obrigatória)" : "(opcional)"}
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  required={status !== "conferido"}
                  minLength={status !== "conferido" ? 5 : 0}
                  maxLength={500}
                  placeholder="Ex.: Conferido envelope físico de dinheiro, encontrados R$ 50,00 adicionais na contagem."
                />
              </label>
            </div>

            <div className="row">
              <button
                type="button"
                className="secondary"
                onClick={() => setTab("detail")}
                disabled={busy}
              >
                Voltar à análise
              </button>
              <button type="submit" disabled={locked || busy}>
                {busy
                  ? "Registrando conferência…"
                  : "Salvar conferência auditada"}
              </button>
            </div>
          </form>
        )}
      </div>
    </TaskWindow>
  );
}
