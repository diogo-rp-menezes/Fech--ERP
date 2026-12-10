import { useEffect, useMemo, useRef, useState } from "react";
import { businessDate } from "../shared/domain.js";
import type { Sale, Shift } from "../shared/views.js";
import { api, brl } from "./api.js";
import { Panel, field, type FormHandler, type Submit } from "./components.js";
import { SaleReceipts } from "./DailyReconciliation.js";
import { ReversalForm } from "./FinancialForms.js";
import { fiscalLabel } from "./labels.js";
import { SaleNfceActions } from "./SaleNfceActions.js";
import { TaskDetails, WorkspaceForm } from "./Workspace.js";
import { LookupControl, LookupModal } from "./LookupModal.js";

type StatusFilter =
  | "all"
  | "authorized"
  | "pending"
  | "contingency"
  | "cancelled";
type PaymentFilter = "all" | "dinheiro" | "cartao" | "pix" | "fiado";

function shiftBusinessDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return businessDate(d);
}

function saleStatusBucket(s: Sale): Exclude<StatusFilter, "all"> {
  if (s.reversed_at || s.nfce_status === "cancelled") return "cancelled";
  if (s.nfce_status === "contingency") return "contingency";
  if (
    s.nfce_status === "authorized" ||
    s.fiscal_status === "conferido_manualmente" ||
    s.fiscal_status === "conferido_automaticamente"
  ) {
    return "authorized";
  }
  return "pending";
}

function saleBadge(s: Sale): { label: string; className: string } {
  if (s.reversed_at) return { label: "Estornada", className: "badge-muted" };
  if (s.nfce_status === "authorized")
    return { label: "NFC-e autorizada", className: "nfce-badge-ok" };
  if (s.nfce_status === "contingency")
    return { label: "Contingência offline", className: "stock-warn-badge" };
  if (s.nfce_status === "cancelled")
    return { label: "NFC-e cancelada", className: "badge-muted" };
  if (s.nfce_status === "rejected")
    return { label: "NFC-e rejeitada", className: "stock-warn-badge" };
  return {
    label: fiscalLabel(s.fiscal_status),
    className: "badge-muted",
  };
}

export function SalesWorkspace({
  active,
  initialDate,
  shift,
  revision,
  locked,
  training,
  manager,
  cashier,
  submit,
  form,
}: {
  active: boolean;
  initialDate: string;
  shift?: Shift;
  revision: number;
  locked: boolean;
  training: boolean;
  manager: boolean;
  cashier: boolean;
  submit: Submit;
  form: FormHandler;
}) {
  const [fromDate, setFromDate] = useState(initialDate);
  const [toDate, setToDate] = useState(initialDate);
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  const [query, setQuery] = useState("");
  const [saleLookupOpen, setSaleLookupOpen] = useState(false);
  const queryInputRef = useRef<HTMLInputElement>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");

  useEffect(() => {
    setFromDate(initialDate);
    setToDate(initialDate);
  }, [initialDate]);

  useEffect(() => {
    if (!active || !fromDate || !toDate) return;
    let obsolete = false;
    setLoading(true);
    setError("");
    void api<{ from: string; to: string; sales: Sale[] }>(
      `sales?from=${fromDate}&to=${toDate}`,
    )
      .then((res) => {
        if (!obsolete) setSales(res.sales);
      })
      .catch((err) => {
        if (!obsolete)
          setError(
            err instanceof Error ? err.message : "Falha ao carregar vendas.",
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
      all: sales.length,
      authorized: 0,
      pending: 0,
      contingency: 0,
      cancelled: 0,
    };
    for (const s of sales) {
      base[saleStatusBucket(s)] += 1;
    }
    return base;
  }, [sales]);

  const filtered = useMemo(() => {
    const q = query
      .trim()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== "all" && saleStatusBucket(s) !== statusFilter)
        return false;
      if (
        paymentFilter !== "all" &&
        !s.payments.some((p) => p.method === paymentFilter)
      )
        return false;
      if (!q) return true;
      const haystack = [
        s.id,
        `mesa ${s.snapshot.tableNumber}`,
        s.snapshot.orderNumber ? `comanda ${s.snapshot.orderNumber}` : "",
        s.snapshot.guestName ?? "",
        s.nfce_number ? String(s.nfce_number) : "",
        s.nfce_protocol ?? "",
        s.nfce_access_key ?? "",
        s.access_key ?? "",
        ...s.snapshot.items.map((i) => i.name),
        ...s.payments.map((p) => p.reference ?? ""),
      ]
        .join(" ")
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [sales, statusFilter, paymentFilter, query]);

  const filteredTotalCents = useMemo(
    () =>
      filtered.reduce(
        (sum, s) => (s.reversed_at ? sum : sum + s.total_cents),
        0,
      ),
    [filtered],
  );

  const chips: { key: StatusFilter; label: string; warn?: boolean }[] = [
    { key: "all", label: `Todas (${counts.all})` },
    { key: "authorized", label: `NFC-e autorizada (${counts.authorized})` },
    { key: "pending", label: `Pendentes (${counts.pending})` },
    {
      key: "contingency",
      label: `Contingência (${counts.contingency})`,
      warn: counts.contingency > 0,
    },
    {
      key: "cancelled",
      label: `Canceladas / Estornadas (${counts.cancelled})`,
    },
  ];

  const todayStr = shiftBusinessDate(0);
  const yesterdayStr = shiftBusinessDate(-1);
  const weekStartStr = shiftBusinessDate(-6);

  const pendingFiscalCount = counts.pending + counts.contingency;

  return (
    <div className="sales-workspace sales-bento-workspace">
      <div className="sales-bento-top">
        <section className="bento-card bento-hero-open sales-bento-period">
          <div className="bento-card-head">
            <div>
              <p className="bento-eyebrow">PERÍODO DE CONSULTA</p>
              <h2>Filtro de datas</h2>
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
                  fromDate === yesterdayStr && toDate === yesterdayStr
                    ? "small"
                    : "secondary small"
                }
                onClick={() => {
                  setFromDate(yesterdayStr);
                  setToDate(yesterdayStr);
                }}
              >
                Ontem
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

        <section className="bento-card sales-bento-stat">
          <p className="bento-eyebrow">TOTAL FILTRADO</p>
          <strong className="bento-stat-value">{brl(filteredTotalCents)}</strong>
          <p className="muted">
            {filtered.length} venda(s) · {counts.authorized} NFC-e autorizada(s)
          </p>
        </section>

        <section
          className={`bento-card sales-bento-stat ${pendingFiscalCount > 0 ? "fiado-bento-warn" : "fiado-bento-ok"}`}
        >
          <p className="bento-eyebrow">FISCAL &amp; EXPORTAÇÃO</p>
          <strong className="bento-stat-value">
            {pendingFiscalCount}{" "}
            {pendingFiscalCount === 1 ? "pendência" : "pendências"}
          </strong>
          <div className="bento-quick-links">
            {fromDate === toDate ? (
              <a
                className="button secondary small"
                href={`/v1/reports/daily?date=${fromDate}&format=csv`}
                download={`fecho-vendas-${fromDate}.csv`}
              >
                Exportar vendas CSV
              </a>
            ) : (
              <span className="muted">
                Selecione 1 dia para exportar CSV
              </span>
            )}
          </div>
        </section>
      </div>

      <div className="report-results">
        <Panel
          title="Vendas e documentos externos"
          filters={
            <div className="catalog-filters">
              <div className="sales-filter-row">
                <label className="catalog-search-field">
                  Buscar venda, comanda, item ou NFC-e
                  <LookupControl
                    title="Vendas"
                    disabled={!sales.length}
                    onOpen={() => setSaleLookupOpen(true)}
                  >
                    <input
                      ref={queryInputRef}
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Código, mesa, comanda, item ou F2…"
                    />
                  </LookupControl>
                </label>
                <label className="sales-payment-filter">
                  Forma de pagamento
                  <select
                    value={paymentFilter}
                    onChange={(e) =>
                      setPaymentFilter(e.target.value as PaymentFilter)
                    }
                  >
                    <option value="all">Todas as formas</option>
                    <option value="dinheiro">Dinheiro</option>
                    <option value="cartao">Cartão externo</option>
                    <option value="pix">PIX externo</option>
                    <option value="fiado">Fiado</option>
                  </select>
                </label>
              </div>
              <div
                className="catalog-chips"
                role="group"
                aria-label="Filtrar vendas por situação fiscal"
              >
                {chips.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className={[
                      "chip",
                      statusFilter === c.key ? "chip-active" : "",
                      c.warn && statusFilter !== c.key ? "chip-warn" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    aria-pressed={statusFilter === c.key}
                    onClick={() => setStatusFilter(c.key)}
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
          {loading && !sales.length && (
            <p className="muted">Carregando vendas…</p>
          )}
          {!loading && !filtered.length && (
            <p className="empty report-empty">
              {sales.length
                ? "Nenhuma venda corresponde aos filtros selecionados."
                : "Nenhuma venda registrada neste período."}
            </p>
          )}
          {filtered.map((s) => {
            const badge = saleBadge(s);
            return (
              <article className="sale" key={s.id}>
                <div className="row">
                  <strong>Venda {s.id.slice(0, 8)}</strong>
                  <b>{brl(s.total_cents)}</b>
                  <span className={badge.className}>{badge.label}</span>
                </div>
                <p>
                  {s.snapshot.items
                    .map((i) => `${i.quantityMilli / 1000} × ${i.name}`)
                    .join(" · ")}
                </p>
                <SaleReceipts sale={s} />
                {!training && (manager || cashier) && (
                  <SaleNfceActions
                    sale={s}
                    locked={locked}
                    canCancel={manager}
                    onUpdated={() => setReload((n) => n + 1)}
                  />
                )}
                {s.access_key && <p className="key">Chave: {s.access_key}</p>}
                {manager && !s.reversed_at && (
                  <TaskDetails>
                    <summary>Documento e revisão da venda</summary>
                    {!s.document_id ? (
                      <WorkspaceForm
                        onSubmit={form(async (d) => {
                          const file = d.get("xml");
                          if (!(file instanceof File))
                            throw Error("Selecione o XML.");
                          await submit({
                            type: "fiscal.import",
                            saleId: s.id,
                            xml: await file.text(),
                            basis:
                              d.get("basis") === "sem_servico"
                                ? "sem_servico"
                                : "conta",
                          });
                        })}
                      >
                        <label>
                          XML processado do emissor
                          <input name="xml" type="file" accept=".xml" required />
                        </label>
                        {s.snapshot.serviceCents > 0 && (
                          <label>
                            Base de comparação com este documento
                            <select name="basis" required>
                              <option value="conta">
                                Total da conta, incluindo serviço
                              </option>
                              <option value="sem_servico">
                                Venda sem o serviço destacado
                              </option>
                            </select>
                            <small>
                              Selecione conforme o documento do emissor. Esta
                              escolha não define o tratamento tributário.
                            </small>
                          </label>
                        )}
                        <button disabled={locked}>
                          Vincular à venda selecionada
                        </button>
                      </WorkspaceForm>
                    ) : (
                      ![
                        "conferido_manualmente",
                        "cancelado_no_emissor",
                      ].includes(s.fiscal_status ?? "") && (
                        <WorkspaceForm
                          onSubmit={form(async (d) => {
                            await submit({
                              type: "fiscal.review",
                              documentId: s.document_id!,
                              reason: String(d.get("reason")),
                            });
                          })}
                        >
                          {field(
                            "Evidência da conferência no emissor",
                            "reason",
                          )}
                          <button disabled={locked}>
                            Registrar conferência manual
                          </button>
                        </WorkspaceForm>
                      )
                    )}
                    {s.document_id &&
                      s.fiscal_status !== "cancelado_no_emissor" && (
                        <WorkspaceForm
                          onSubmit={form(async (d) => {
                            await submit({
                              type: "fiscal.cancelExternal",
                              documentId: s.document_id!,
                              reason: String(d.get("reason")),
                              reference: String(d.get("reference")),
                            });
                          })}
                        >
                          {field(
                            "Motivo do cancelamento já feito no emissor",
                            "reason",
                          )}
                          {field(
                            "Protocolo ou comprovante externo",
                            "reference",
                          )}
                          <button className="danger" disabled={locked}>
                            Registrar cancelamento externo conferido
                          </button>
                        </WorkspaceForm>
                      )}
                    {(!s.document_id ||
                      s.fiscal_status === "cancelado_no_emissor") && (
                      <ReversalForm
                        sale={s}
                        shift={shift}
                        locked={locked}
                        submit={submit}
                        form={form}
                      />
                    )}
                  </TaskDetails>
                )}
              </article>
            );
          })}
        </Panel>
      </div>
      <LookupModal
        open={saleLookupOpen}
        title="Consultar venda no período (F2)"
        placeholder="Buscar por código, item ou chave…"
        selectedValue={query}
        allowClear
        clearLabel="Mostrar todas as vendas"
        items={sales.map((s) => ({
          value: s.id.slice(0, 8),
          code: s.id.slice(0, 8),
          label: s.snapshot.items
            .map((i) => `${i.quantityMilli / 1000}× ${i.name}`)
            .join(" · "),
          detail: saleBadge(s).label,
          meta: brl(s.total_cents),
          searchText: `${s.id} ${s.access_key ?? ""}`,
        }))}
        onSelect={(val) => setQuery(val)}
        onClose={() => {
          setSaleLookupOpen(false);
          requestAnimationFrame(() => queryInputRef.current?.focus());
        }}
      />
    </div>
  );
}
