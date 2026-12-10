import { useEffect, useMemo, useState } from "react";
import { businessDate, type Role } from "../shared/domain.js";
import {
  REPORT_CATALOG,
  type AbcProductsReportResponse,
  type AccountantPackagePreviewResponse,
  type CatalogReportResponse,
  type CustomersReportResponse,
  type DreReportResponse,
  type FiadoAgingReportResponse,
  type FiscalBooksReportResponse,
  type FiscalProductsReportResponse,
  type ReportCategory,
  type ReportId,
  type SalesPeriodReportResponse,
  type StockPositionReportResponse,
} from "../shared/reports.js";
import { api, brl, formatDateBr } from "./api.js";
import { TaskWindow } from "./Workspace.js";
import {
  BarTrendChart,
  HorizontalDistributionChart,
  ParetoAbcChart,
} from "./ReportCharts.js";
import {
  ReportPhase2Content,
  type Phase2ReportPayload,
} from "./ReportsPhase2Views.js";

type ReportPayload =
  | CatalogReportResponse
  | CustomersReportResponse
  | FiscalProductsReportResponse
  | SalesPeriodReportResponse
  | AbcProductsReportResponse
  | StockPositionReportResponse
  | FiadoAgingReportResponse
  | DreReportResponse
  | FiscalBooksReportResponse
  | AccountantPackagePreviewResponse
  | Phase2ReportPayload;

const CATEGORY_LABELS: Record<ReportCategory, string> = {
  cadastrais: "Cadastrais",
  gerenciais: "Gerenciais",
  contabeis: "Contábeis e Fiscais",
};

const CATEGORY_SHORT_LABELS: Record<ReportCategory, string> = {
  cadastrais: "Cadastrais",
  gerenciais: "Gerenciais",
  contabeis: "Contábeis",
};

function fmtMilli(milli: number): string {
  const n = milli / 1000;
  return n.toLocaleString("pt-BR", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 3,
    maximumFractionDigits: 3,
  });
}

function fmtPct(pct: number): string {
  return `${pct.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  })}%`;
}

function monthStart(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}

function fmtCnpj(cnpj: string | null | undefined): string {
  if (!cnpj) return "";
  const d = cnpj.replace(/\D/g, "");
  if (d.length !== 14) return cnpj;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

export function ReportsWorkspace({ role }: { role: Role }) {
  const today = businessDate(new Date());
  const availableReports = useMemo(
    () => REPORT_CATALOG.filter((r) => r.allowedRoles.includes(role)),
    [role],
  );

  const [category, setCategory] = useState<ReportCategory>("gerenciais");
  const [selectedId, setSelectedId] = useState<ReportId>(
    availableReports.find((r) => r.category === "gerenciais")?.id ??
      availableReports[0]?.id ??
      "sales-period",
  );

  // Filtros
  const [from, setFrom] = useState(monthStart(today));
  const [to, setTo] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [q, setQ] = useState("");
  const [catalogKind, setCatalogKind] = useState("all");
  const [activeFilter, setActiveFilter] = useState("all");
  const [onlyWithDebt, setOnlyWithDebt] = useState("false");
  const [fiscalStatus, setFiscalStatus] = useState("all");
  const [stockStatus, setStockStatus] = useState("all");
  const [onlyControlled, setOnlyControlled] = useState("true");
  const [referenceDate, setReferenceDate] = useState(today);
  const [booksKind, setBooksKind] = useState<"all" | "saidas" | "entradas">("all");
  const [movementKind, setMovementKind] = useState("all");
  const [cutoffDate, setCutoffDate] = useState(today);
  const [onlyPositive, setOnlyPositive] = useState("true");
  const [auditAction, setAuditAction] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<ReportPayload | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [autoPrint, setAutoPrint] = useState(() => {
    try {
      return localStorage.getItem("fecho:reports:autoPrint") === "1";
    } catch {
      return false;
    }
  });

  const categoryReports = useMemo(
    () => availableReports.filter((r) => r.category === category),
    [availableReports, category],
  );

  const currentMeta =
    availableReports.find((r) => r.id === selectedId) ?? availableReports[0];

  function selectCategory(next: ReportCategory) {
    setCategory(next);
    const first = availableReports.find((r) => r.category === next);
    if (first) setSelectedId(first.id);
  }

  function buildQueryParams(format: "json" | "csv" | "xlsx" | "pdf" | "zip") {
    const p = new URLSearchParams({ format });
    switch (selectedId) {
      case "catalog":
        if (q.trim()) p.set("q", q.trim());
        p.set("kind", catalogKind);
        p.set("active", activeFilter);
        break;
      case "customers":
        if (q.trim()) p.set("q", q.trim());
        p.set("active", activeFilter);
        p.set("onlyWithDebt", onlyWithDebt);
        break;
      case "fiscal-products":
        if (q.trim()) p.set("q", q.trim());
        p.set("status", fiscalStatus);
        break;
      case "sales-period":
      case "abc-products":
      case "dre":
        p.set("from", from);
        p.set("to", to);
        break;
      case "stock-position":
        if (q.trim()) p.set("q", q.trim());
        p.set("status", stockStatus);
        p.set("onlyControlled", onlyControlled);
        break;
      case "fiado-aging":
      case "payables-aging":
        p.set("referenceDate", referenceDate);
        break;
      case "fiscal-books":
        p.set("from", from);
        p.set("to", to);
        p.set("kind", booksKind);
        break;
      case "accountant-package":
        p.set("month", month);
        break;
      case "recipes":
      case "suppliers":
        if (q.trim()) p.set("q", q.trim());
        break;
      case "team-terminals":
        break;
      case "payment-reconciliation":
      case "shift-performance":
      case "purchases-cost":
      case "sales-hourly-operator":
      case "production-orders":
        p.set("from", from);
        p.set("to", to);
        break;
      case "stock-movements":
        p.set("from", from);
        p.set("to", to);
        p.set("kind", movementKind);
        if (q.trim()) p.set("q", q.trim());
        break;
      case "inventory-cutoff":
        p.set("cutoffDate", cutoffDate);
        p.set("onlyPositive", onlyPositive);
        break;
      case "audit-trail":
        p.set("from", from);
        p.set("to", to);
        if (auditAction.trim()) p.set("action", auditAction.trim());
        if (q.trim()) p.set("q", q.trim());
        break;
    }
    return p.toString();
  }

  async function loadReport() {
    if (!currentMeta) return;
    setLoading(true);
    setError("");
    try {
      const qs = buildQueryParams("json");
      const res = await api<ReportPayload>(`reports/${selectedId}?${qs}`);
      setData(res);
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : "Erro ao carregar relatório.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  function downloadUrl(format: "csv" | "xlsx" | "pdf" | "zip") {
    return `/v1/reports/${selectedId}?${buildQueryParams(format)}`;
  }

  function handlePrint() {
    document.body.classList.add("printing-report");
    const cleanup = () => {
      document.body.classList.remove("printing-report");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  }

  function openPrintPreview() {
    setPreviewOpen(true);
    if (autoPrint) {
      setTimeout(() => handlePrint(), 180);
    }
  }

  function toggleAutoPrint(next: boolean) {
    setAutoPrint(next);
    try {
      localStorage.setItem("fecho:reports:autoPrint", next ? "1" : "0");
    } catch {
      // ignore storage errors
    }
  }

  if (!availableReports.length) {
    return (
      <section className="bento-card">
        <p className="empty">Seu perfil não possui acesso aos relatórios.</p>
      </section>
    );
  }

  return (
    <div className="reports-layout">
      <aside className="bento-card reports-sidebar">
        <div className="bento-card-head">
          <div>
            <p className="bento-eyebrow">CENTRAL DE RELATÓRIOS</p>
            <h2>Pacote Fechô</h2>
          </div>
        </div>

        <div className="reports-category-tabs" role="tablist">
          {(["cadastrais", "gerenciais", "contabeis"] as ReportCategory[]).map(
            (cat) => {
              const count = availableReports.filter(
                (r) => r.category === cat,
              ).length;
              if (!count) return null;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={category === cat}
                  className={
                    category === cat
                      ? "reports-cat-btn active"
                      : "reports-cat-btn"
                  }
                  onClick={() => selectCategory(cat)}
                >
                  {CATEGORY_SHORT_LABELS[cat]}
                </button>
              );
            },
          )}
        </div>

        <div className="reports-nav-list" role="navigation" aria-label="Lista de relatórios">
          {categoryReports.map((item) => (
            <button
              key={item.id}
              type="button"
              className={
                selectedId === item.id
                  ? "reports-nav-item active"
                  : "reports-nav-item"
              }
              onClick={() => setSelectedId(item.id)}
            >
              <strong>{item.title}</strong>
              <span className="muted">{item.subtitle}</span>
            </button>
          ))}
        </div>
      </aside>

      <section className="reports-main reports-printable">
        {data && (
          <div className="reports-print-header">
            <div>
              <strong>{data.site.name}</strong>
              {data.site.issuer_cnpj && <span> · CNPJ {fmtCnpj(data.site.issuer_cnpj)}</span>}
            </div>
            <h1>{currentMeta.title}</h1>
            <p>
              {currentMeta.subtitle} · Emitido em{" "}
              {new Date(data.generatedAt).toLocaleString("pt-BR")}
            </p>
          </div>
        )}
        <div className="bento-card reports-header-card no-print">
          <div className="bento-card-head">
            <div>
              <p className="bento-eyebrow">
                {CATEGORY_LABELS[currentMeta.category].toUpperCase()}
              </p>
              <h2>{currentMeta.title}</h2>
              <p className="muted">{currentMeta.subtitle}</p>
            </div>
            <div className="reports-export-actions">
              {currentMeta.supportsZip ? (
                <>
                  <button
                    type="button"
                    className="secondary"
                    disabled={!data || loading}
                    onClick={openPrintPreview}
                  >
                    Visualizar / Imprimir
                  </button>
                  <a
                    className="button-link"
                    href={downloadUrl("zip")}
                    download
                  >
                    Baixar Pacote ZIP
                  </a>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!data || loading}
                    onClick={openPrintPreview}
                  >
                    Visualizar / Imprimir
                  </button>
                  <a
                    className="button-link secondary"
                    href={downloadUrl("pdf")}
                    download
                  >
                    Salvar PDF
                  </a>
                  <a
                    className="button-link secondary"
                    href={downloadUrl("xlsx")}
                    download
                  >
                    Excel (.xlsx)
                  </a>
                  <a
                    className="button-link secondary"
                    href={downloadUrl("csv")}
                    download
                  >
                    CSV
                  </a>
                </>
              )}
            </div>
          </div>

          <form
            className="reports-filter-bar"
            onSubmit={(e) => {
              e.preventDefault();
              void loadReport();
            }}
          >
            {[
              "sales-period",
              "abc-products",
              "dre",
              "fiscal-books",
              "payment-reconciliation",
              "shift-performance",
              "stock-movements",
              "purchases-cost",
              "sales-hourly-operator",
              "production-orders",
              "audit-trail",
            ].includes(selectedId) && (
              <>
                <label>
                  <span>De</span>
                  <input
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label>
                  <span>Até</span>
                  <input
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
              </>
            )}

            {selectedId === "fiscal-books" && (
              <label>
                <span>Livro</span>
                <select
                  value={booksKind}
                  onChange={(e) =>
                    setBooksKind(e.target.value as "all" | "saidas" | "entradas")
                  }
                >
                  <option value="all">Saídas e Entradas</option>
                  <option value="saidas">Somente Saídas (NFC-e)</option>
                  <option value="entradas">Somente Entradas (NF-e)</option>
                </select>
              </label>
            )}

            {selectedId === "accountant-package" && (
              <label>
                <span>Competência (Mês/Ano)</span>
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                />
              </label>
            )}

            {(selectedId === "fiado-aging" ||
              selectedId === "payables-aging") && (
              <label>
                <span>Data-base</span>
                <input
                  type="date"
                  value={referenceDate}
                  onChange={(e) => setReferenceDate(e.target.value)}
                />
              </label>
            )}

            {[
              "catalog",
              "customers",
              "fiscal-products",
              "stock-position",
              "recipes",
              "suppliers",
              "stock-movements",
              "audit-trail",
            ].includes(selectedId) && (
              <label>
                <span>Busca</span>
                <input
                  type="search"
                  placeholder="Nome ou código..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </label>
            )}

            {selectedId === "catalog" && (
              <>
                <label>
                  <span>Tipo</span>
                  <select
                    value={catalogKind}
                    onChange={(e) => setCatalogKind(e.target.value)}
                  >
                    <option value="all">Todos</option>
                    <option value="revenda">Revenda</option>
                    <option value="preparado">Preparado</option>
                    <option value="insumo">Insumo</option>
                    <option value="servico">Serviço</option>
                  </select>
                </label>
                <label>
                  <span>Status</span>
                  <select
                    value={activeFilter}
                    onChange={(e) => setActiveFilter(e.target.value)}
                  >
                    <option value="all">Todos</option>
                    <option value="true">Ativos</option>
                    <option value="false">Inativos</option>
                  </select>
                </label>
              </>
            )}

            {selectedId === "customers" && (
              <>
                <label>
                  <span>Status</span>
                  <select
                    value={activeFilter}
                    onChange={(e) => setActiveFilter(e.target.value)}
                  >
                    <option value="all">Todos</option>
                    <option value="true">Ativos</option>
                    <option value="false">Inativos</option>
                  </select>
                </label>
                <label>
                  <span>Saldo</span>
                  <select
                    value={onlyWithDebt}
                    onChange={(e) => setOnlyWithDebt(e.target.value)}
                  >
                    <option value="false">Todos</option>
                    <option value="true">Somente com dívida</option>
                  </select>
                </label>
              </>
            )}

            {selectedId === "fiscal-products" && (
              <label>
                <span>Enquadramento</span>
                <select
                  value={fiscalStatus}
                  onChange={(e) => setFiscalStatus(e.target.value)}
                >
                  <option value="all">Todos</option>
                  <option value="approved">Aprovados</option>
                  <option value="draft">Rascunhos</option>
                  <option value="pending">Sem perfil</option>
                </select>
              </label>
            )}

            {selectedId === "stock-position" && (
              <>
                <label>
                  <span>Situação</span>
                  <select
                    value={stockStatus}
                    onChange={(e) => setStockStatus(e.target.value)}
                  >
                    <option value="all">Todas</option>
                    <option value="ruptura">Ruptura (Zerado)</option>
                    <option value="baixo">Abaixo do mínimo</option>
                    <option value="ok">Regular</option>
                  </select>
                </label>
                <label>
                  <span>Escopo</span>
                  <select
                    value={onlyControlled}
                    onChange={(e) => setOnlyControlled(e.target.value)}
                  >
                    <option value="true">Somente controlados</option>
                    <option value="false">Todos os produtos</option>
                  </select>
                </label>
              </>
            )}

            {selectedId === "stock-movements" && (
              <label>
                <span>Tipo de movimento</span>
                <select
                  value={movementKind}
                  onChange={(e) => setMovementKind(e.target.value)}
                >
                  <option value="all">Todos</option>
                  <option value="venda">Venda</option>
                  <option value="entrada">Entrada</option>
                  <option value="ajuste">Ajuste</option>
                  <option value="inventario">Inventário</option>
                  <option value="perda">Perda</option>
                  <option value="estorno">Estorno</option>
                </select>
              </label>
            )}

            {selectedId === "inventory-cutoff" && (
              <>
                <label>
                  <span>Data de corte</span>
                  <input
                    type="date"
                    value={cutoffDate}
                    onChange={(e) => setCutoffDate(e.target.value)}
                  />
                </label>
                <label>
                  <span>Saldo</span>
                  <select
                    value={onlyPositive}
                    onChange={(e) => setOnlyPositive(e.target.value)}
                  >
                    <option value="true">Somente saldo positivo</option>
                    <option value="false">Incluir zerados</option>
                  </select>
                </label>
              </>
            )}

            {selectedId === "audit-trail" && (
              <label>
                <span>Ação</span>
                <input
                  type="text"
                  placeholder="Ex.: sale.reverse, stock..."
                  value={auditAction}
                  onChange={(e) => setAuditAction(e.target.value)}
                />
              </label>
            )}

            <button type="submit" disabled={loading}>
              {loading ? "Atualizando..." : "Atualizar"}
            </button>
          </form>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>

        {data && <ReportContent data={data} />}

        {previewOpen && data && (
          <TaskWindow
            open
            wide
            confirmDiscard={false}
            title={`Pré-visualização A4 — ${currentMeta.title}`}
            onClose={() => setPreviewOpen(false)}
          >
            <div className="report-preview-toolbar no-print">
              <div className="report-preview-actions">
                <button type="button" onClick={handlePrint}>
                  Imprimir agora
                </button>
                {!currentMeta.supportsZip && (
                  <a
                    className="button-link secondary"
                    href={downloadUrl("pdf")}
                    download
                  >
                    Salvar PDF
                  </a>
                )}
              </div>
              <label className="check report-autoprint-check">
                <input
                  type="checkbox"
                  checked={autoPrint}
                  onChange={(e) => toggleAutoPrint(e.target.checked)}
                />
                Abrir impressão automaticamente ao visualizar
              </label>
            </div>
            <div className="report-preview-stage">
              <article className="report-preview-sheet">
                <header className="report-preview-sheet-head">
                  <div>
                    <strong>{data.site.name}</strong>
                    {data.site.issuer_cnpj && (
                      <span> · CNPJ {fmtCnpj(data.site.issuer_cnpj)}</span>
                    )}
                  </div>
                  <h2>{currentMeta.title}</h2>
                  <p>
                    {currentMeta.subtitle} · Emitido em{" "}
                    {new Date(data.generatedAt).toLocaleString("pt-BR")}
                  </p>
                </header>
                <div className="report-preview-body">
                  <ReportContent data={data} />
                </div>
              </article>
            </div>
          </TaskWindow>
        )}
      </section>
    </div>
  );
}

function KpiGrid({ items }: { items: Array<{ label: string; value: string; note?: string }> }) {
  return (
    <div className="reports-kpi-grid">
      {items.map((item) => (
        <div className="bento-card reports-kpi-card" key={item.label}>
          <span className="bento-eyebrow">{item.label}</span>
          <strong className="reports-kpi-val">{item.value}</strong>
          {item.note && <span className="muted">{item.note}</span>}
        </div>
      ))}
    </div>
  );
}

function ReportContent({ data }: { data: ReportPayload }) {
  switch (data.reportId) {
    case "catalog":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Total de Produtos", value: String(data.summary.totalProducts) },
              { label: "Ativos", value: String(data.summary.activeProducts) },
              { label: "Sem Custo Informado", value: String(data.summary.zeroCostCount) },
              { label: "Margem Média", value: fmtPct(data.summary.averageMarginPct) },
            ]}
          />
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Cód.</th>
                    <th>Produto</th>
                    <th>Tipo</th>
                    <th>Un</th>
                    <th className="num">Preço</th>
                    <th className="num">Custo</th>
                    <th className="num">Margem</th>
                    <th className="num">Estoque</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id}>
                      <td>{r.code}</td>
                      <td><strong>{r.name}</strong></td>
                      <td>{r.kind}</td>
                      <td>{r.unit}</td>
                      <td className="num">{brl(r.priceCents)}</td>
                      <td className="num">{brl(r.costCents)}</td>
                      <td className="num">
                        {brl(r.marginCents)} ({fmtPct(r.marginPct)})
                      </td>
                      <td className="num">
                        {r.stockControl ? fmtMilli(r.quantityMilli) : "—"}
                      </td>
                      <td>
                        <span className={r.active ? "nfce-badge-ok" : "badge-muted"}>
                          {r.active ? "Ativo" : "Inativo"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "customers":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Clientes", value: String(data.summary.totalCustomers) },
              { label: "Com Saldo Devedor", value: String(data.summary.customersWithDebt) },
              { label: "Limite Total", value: brl(data.summary.totalLimitCents) },
              {
                label: "Saldo Devedor Total",
                value: brl(data.summary.totalDebtCents),
                note: `${data.summary.overLimitCount} acima do limite`,
              },
            ]}
          />
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Telefone</th>
                    <th className="num">Limite</th>
                    <th className="num">Saldo Devedor</th>
                    <th className="num">Disponível</th>
                    <th className="num">Uso</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id}>
                      <td><strong>{r.name}</strong></td>
                      <td>{r.phone || "—"}</td>
                      <td className="num">{brl(r.creditLimitCents)}</td>
                      <td className="num">{brl(r.debtCents)}</td>
                      <td className="num">{brl(r.availableCreditCents)}</td>
                      <td className="num">{fmtPct(r.utilizationPct)}</td>
                      <td>
                        <span className={r.active ? "nfce-badge-ok" : "badge-muted"}>
                          {r.active ? "Ativo" : "Inativo"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "fiscal-products":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Total Avaliados", value: String(data.summary.totalProducts) },
              { label: "Aprovados", value: String(data.summary.approvedCount) },
              { label: "Rascunhos", value: String(data.summary.draftCount) },
              { label: "Sem Perfil Fiscal", value: String(data.summary.pendingCount) },
            ]}
          />
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Cód.</th>
                    <th>Produto</th>
                    <th>Status</th>
                    <th>NCM</th>
                    <th>CEST</th>
                    <th>GTIN</th>
                    <th>Origem</th>
                    <th>Vigência</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.productId}>
                      <td>{r.code}</td>
                      <td><strong>{r.name}</strong></td>
                      <td>
                        <span
                          className={
                            r.profileStatus === "approved"
                              ? "nfce-badge-ok"
                              : r.profileStatus === "draft"
                                ? "report-badge-warn"
                                : "report-badge-danger"
                          }
                        >
                          {r.profileStatus === "approved"
                            ? "Aprovado"
                            : r.profileStatus === "draft"
                              ? "Rascunho"
                              : "Pendente"}
                        </span>
                      </td>
                      <td>{r.ncm || "—"}</td>
                      <td>{r.cest || "—"}</td>
                      <td>{r.gtin || "—"}</td>
                      <td>{r.origin || "—"}</td>
                      <td>{r.effectiveFrom ? formatDateBr(r.effectiveFrom) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "sales-period":
      return (
        <>
          <KpiGrid
            items={[
              {
                label: "Total Vendido",
                value: brl(data.summary.totalCents),
                note: `${data.summary.salesCount} venda(s) válida(s)`,
              },
              { label: "Ticket Médio", value: brl(data.summary.avgTicketCents) },
              { label: "Serviço 10%", value: brl(data.summary.serviceCents) },
              {
                label: "Estornos",
                value: brl(data.summary.reversedCents),
                note: `${data.summary.reversedCount} estornada(s)`,
              },
            ]}
          />
          <div className="reports-charts-grid">
            <div className="bento-card">
              <BarTrendChart
                title="Evolução Diária de Vendas"
                items={data.days.map((d) => ({
                  label: d.date.slice(5).split("-").reverse().join("/"),
                  value: d.totalCents,
                  hint: `${d.salesCount} vendas`,
                }))}
              />
            </div>
            <div className="bento-card">
              <HorizontalDistributionChart
                title="Distribuição por Meio de Pagamento"
                items={[
                  { label: "Dinheiro", value: data.summary.cashCents, tone: "primary" },
                  { label: "Cartão", value: data.summary.cardCents, tone: "primary" },
                  { label: "Pix", value: data.summary.pixCents, tone: "warn" },
                  { label: "Fiado", value: data.summary.creditCents, tone: "muted" },
                ]}
              />
            </div>
          </div>
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th className="num">Vendas</th>
                    <th className="num">Bruto</th>
                    <th className="num">Desc.</th>
                    <th className="num">Serviço</th>
                    <th className="num">Total Líq.</th>
                    <th className="num">Ticket</th>
                    <th className="num">Dinheiro</th>
                    <th className="num">Cartão</th>
                    <th className="num">Pix</th>
                    <th className="num">Fiado</th>
                  </tr>
                </thead>
                <tbody>
                  {data.days.map((d) => (
                    <tr key={d.date}>
                      <td><strong>{formatDateBr(d.date)}</strong></td>
                      <td className="num">{d.salesCount}</td>
                      <td className="num">{brl(d.grossCents)}</td>
                      <td className="num">{brl(d.discountCents)}</td>
                      <td className="num">{brl(d.serviceCents)}</td>
                      <td className="num"><strong>{brl(d.totalCents)}</strong></td>
                      <td className="num">{brl(d.avgTicketCents)}</td>
                      <td className="num">{brl(d.cashCents)}</td>
                      <td className="num">{brl(d.cardCents)}</td>
                      <td className="num">{brl(d.pixCents)}</td>
                      <td className="num">{brl(d.creditCents)}</td>
                    </tr>
                  ))}
                  {!data.days.length && (
                    <tr>
                      <td colSpan={11} className="empty">
                        Nenhuma venda registrada neste período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "abc-products":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Receita de Itens", value: brl(data.summary.totalRevenueCents) },
              { label: "CMV Estimado", value: brl(data.summary.totalCmvCents) },
              {
                label: "Margem Bruta",
                value: brl(data.summary.totalMarginCents),
                note: fmtPct(data.summary.marginPct),
              },
              {
                label: "Classes A / B / C",
                value: `${data.summary.classACount} / ${data.summary.classBCount} / ${data.summary.classCCount}`,
              },
            ]}
          />
          {data.rows.length > 0 && (
            <div className="bento-card">
              <ParetoAbcChart
                title="Gráfico de Pareto — Curva ABC de Produtos"
                items={data.rows.map((r) => ({
                  label: r.name,
                  value: r.revenueCents,
                  cumulativePct: r.cumulativeSharePct,
                  abcClass: r.abcClass,
                }))}
              />
            </div>
          )}
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Classe</th>
                    <th>Cód.</th>
                    <th>Produto</th>
                    <th className="num">Qtd.</th>
                    <th className="num">Faturamento</th>
                    <th className="num">CMV</th>
                    <th className="num">Margem</th>
                    <th className="num">Part. %</th>
                    <th className="num">Acum. %</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.productId}>
                      <td>{r.rank}</td>
                      <td>
                        <span
                          className={
                            r.abcClass === "A"
                              ? "nfce-badge-ok"
                              : r.abcClass === "B"
                                ? "report-badge-warn"
                                : "badge-muted"
                          }
                        >
                          {r.abcClass}
                        </span>
                      </td>
                      <td>{r.code}</td>
                      <td><strong>{r.name}</strong></td>
                      <td className="num">{fmtMilli(r.quantityMilli)}</td>
                      <td className="num">{brl(r.revenueCents)}</td>
                      <td className="num">{brl(r.cmvCents)}</td>
                      <td className="num">
                        {brl(r.marginCents)} ({fmtPct(r.marginPct)})
                      </td>
                      <td className="num">{fmtPct(r.sharePct)}</td>
                      <td className="num">{fmtPct(r.cumulativeSharePct)}</td>
                    </tr>
                  ))}
                  {!data.rows.length && (
                    <tr>
                      <td colSpan={10} className="empty">
                        Nenhum item vendido neste período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "stock-position":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Valor em Estoque", value: brl(data.summary.totalStockValueCents) },
              { label: "Em Ruptura (Zerado)", value: String(data.summary.rupturaCount) },
              { label: "Abaixo do Mínimo", value: String(data.summary.baixoCount) },
              { label: "Inventários Abertos", value: String(data.summary.openInventoryCount) },
            ]}
          />
          <div className="bento-card">
            <HorizontalDistributionChart
              title="Situação dos Itens de Estoque"
              formatValue={(v) => `${v} item(ns)`}
              items={[
                { label: "Regular", value: data.summary.okCount, tone: "primary" },
                { label: "Abaixo do mínimo", value: data.summary.baixoCount, tone: "warn" },
                { label: "Ruptura (zerado)", value: data.summary.rupturaCount, tone: "danger" },
              ]}
            />
          </div>
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Cód.</th>
                    <th>Produto</th>
                    <th>Un</th>
                    <th className="num">Saldo</th>
                    <th className="num">Mínimo</th>
                    <th className="num">Custo Unit.</th>
                    <th className="num">Valor Estoque</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.productId}>
                      <td>{r.code}</td>
                      <td>
                        <strong>{r.name}</strong>
                        {r.openInventory && (
                          <span className="report-badge-warn"> Inv. aberto</span>
                        )}
                      </td>
                      <td>{r.unit}</td>
                      <td className="num">{fmtMilli(r.quantityMilli)}</td>
                      <td className="num">{fmtMilli(r.minimumQuantityMilli)}</td>
                      <td className="num">{brl(r.costCents)}</td>
                      <td className="num"><strong>{brl(r.stockValueCents)}</strong></td>
                      <td>
                        <span
                          className={
                            r.status === "ok"
                              ? "nfce-badge-ok"
                              : r.status === "baixo"
                                ? "report-badge-warn"
                                : r.status === "ruptura"
                                  ? "report-badge-danger"
                                  : "badge-muted"
                          }
                        >
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "fiado-aging":
      return (
        <>
          <KpiGrid
            items={[
              {
                label: "Total a Receber",
                value: brl(data.summary.totalDebtCents),
                note: `${data.summary.customersWithDebt} cliente(s)`,
              },
              { label: "0–15 dias", value: brl(data.summary.bucket0to15Cents) },
              {
                label: "16–60 dias",
                value: brl(
                  data.summary.bucket16to30Cents + data.summary.bucket31to60Cents,
                ),
              },
              { label: "Acima de 60 dias", value: brl(data.summary.bucket60PlusCents) },
            ]}
          />
          <div className="bento-card">
            <HorizontalDistributionChart
              title="Composição da Carteira de Fiado por Faixa de Atraso"
              items={[
                { label: "0–15 dias", value: data.summary.bucket0to15Cents, tone: "primary" },
                { label: "16–30 dias", value: data.summary.bucket16to30Cents, tone: "muted" },
                { label: "31–60 dias", value: data.summary.bucket31to60Cents, tone: "warn" },
                { label: "60+ dias", value: data.summary.bucket60PlusCents, tone: "danger" },
              ]}
            />
          </div>
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Telefone</th>
                    <th className="num">Total Aberto</th>
                    <th className="num">0–15d</th>
                    <th className="num">16–30d</th>
                    <th className="num">31–60d</th>
                    <th className="num">60+d</th>
                    <th>Mais Antigo</th>
                    <th className="num">Dias</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.customerId}>
                      <td><strong>{r.customerName}</strong></td>
                      <td>{r.phone || "—"}</td>
                      <td className="num"><strong>{brl(r.totalDebtCents)}</strong></td>
                      <td className="num">{brl(r.bucket0to15Cents)}</td>
                      <td className="num">{brl(r.bucket16to30Cents)}</td>
                      <td className="num">{brl(r.bucket31to60Cents)}</td>
                      <td className="num">{brl(r.bucket60PlusCents)}</td>
                      <td>{r.oldestSaleDate ? formatDateBr(r.oldestSaleDate) : "—"}</td>
                      <td className="num">{r.maxDaysOpen}</td>
                    </tr>
                  ))}
                  {!data.rows.length && (
                    <tr>
                      <td colSpan={9} className="empty">
                        Nenhum saldo de fiado em aberto.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "dre":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Receita Líquida", value: brl(data.summary.netRevenueCents) },
              { label: "CMV", value: brl(data.summary.cmvCents) },
              { label: "Lucro Bruto", value: brl(data.summary.grossProfitCents) },
              { label: "Margem Bruta", value: fmtPct(data.summary.grossMarginPct) },
            ]}
          />
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Conta</th>
                    <th>Descrição</th>
                    <th className="num">Valor (R$)</th>
                    <th className="num">AV %</th>
                  </tr>
                </thead>
                <tbody>
                  {data.lines.map((line) => (
                    <tr
                      key={line.code}
                      className={
                        line.kind === "result"
                          ? "dre-row-result"
                          : line.kind === "subtotal"
                            ? "dre-row-subtotal"
                            : line.kind === "memo"
                              ? "dre-row-memo"
                              : ""
                      }
                    >
                      <td>{line.code}</td>
                      <td>{line.label}</td>
                      <td className="num">{brl(line.amountCents)}</td>
                      <td className="num">{fmtPct(line.pctOfGross)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "fiscal-books":
      return (
        <>
          <KpiGrid
            items={[
              {
                label: "Saídas Autorizadas",
                value: brl(data.summary.exitsAuthorizedTotalCents),
                note: `${data.summary.exitsAuthorizedCount} doc(s)`,
              },
              {
                label: "Vendas sem Doc. Fiscal",
                value: String(data.summary.exitsWithoutDocCount),
              },
              {
                label: "Entradas NF-e",
                value: brl(data.summary.entriesTotalCents),
                note: `${data.summary.entriesCount} nota(s)`,
              },
              {
                label: "Inutilizações / Conting.",
                value: `${data.summary.inutilizationsCount} / ${data.summary.exitsContingencyCount}`,
              },
            ]}
          />
          {data.exits.length > 0 && (
            <div className="bento-card reports-table-card">
              <div className="bento-card-head">
                <h3>Saídas Fiscais (NFC-e e Conferências)</h3>
                <span className="muted">{data.exits.length} registro(s)</span>
              </div>
              <div className="reports-table-wrap">
                <table className="reports-table">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Origem</th>
                      <th>Série/Nº</th>
                      <th>Status</th>
                      <th>cStat</th>
                      <th>Chave de Acesso</th>
                      <th className="num">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.exits.map((e) => (
                      <tr key={e.saleId}>
                        <td>{formatDateBr(e.businessDate)}</td>
                        <td>{e.source}</td>
                        <td>
                          {e.series !== null && e.number !== null
                            ? `${e.series}/${e.number}`
                            : "—"}
                        </td>
                        <td>{e.status}</td>
                        <td>{e.cstat || "—"}</td>
                        <td className="mono">{e.accessKey || "—"}</td>
                        <td className="num">{brl(e.totalCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {data.entries.length > 0 && (
            <div className="bento-card reports-table-card">
              <div className="bento-card-head">
                <h3>Entradas Fiscais (NF-e de Compras)</h3>
                <span className="muted">{data.entries.length} nota(s)</span>
              </div>
              <div className="reports-table-wrap">
                <table className="reports-table">
                  <thead>
                    <tr>
                      <th>Emissão</th>
                      <th>Fornecedor</th>
                      <th>CNPJ</th>
                      <th className="num">Itens</th>
                      <th className="num">Revisados</th>
                      <th>Chave de Acesso</th>
                      <th className="num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.entries.map((e) => (
                      <tr key={e.purchaseId}>
                        <td>{formatDateBr(e.issuedDate)}</td>
                        <td><strong>{e.supplierName}</strong></td>
                        <td className="mono">{e.issuerCnpj}</td>
                        <td className="num">{e.linesCount}</td>
                        <td className="num">{e.reviewedLinesCount}</td>
                        <td className="mono">{e.accessKey}</td>
                        <td className="num">{brl(e.totalCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      );

    case "accountant-package":
      return (
        <>
          <KpiGrid
            items={[
              {
                label: "Receita Líquida do Mês",
                value: brl(data.summary.netRevenueCents),
                note: `${data.summary.salesCount} vendas válidas`,
              },
              {
                label: "XMLs NFC-e (Saídas)",
                value: String(
                  data.summary.nfceXmlCount + data.summary.externalDocXmlCount,
                ),
                note: `${data.summary.nfceCancelledXmlCount} canc. · ${data.summary.inutilizationXmlCount} inut.`,
              },
              {
                label: "XMLs NF-e (Entradas)",
                value: String(data.summary.purchaseXmlCount),
              },
              {
                label: "Turnos Fechados",
                value: String(data.summary.closedShiftsCount),
                note: `${data.summary.auditEventsCount} eventos de auditoria`,
              },
            ]}
          />
          <div className="bento-card">
            <h3>Conteúdo do Pacote Mensal ({data.month})</h3>
            <ul className="reports-checklist">
              <li>
                <code>/xml-nfce/</code> — XMLs autorizados, cancelamentos, contingências, documentos externos e inutilizações.
              </li>
              <li>
                <code>/xml-nfe-entradas/</code> — XMLs das notas fiscais de compra importadas no mês.
              </li>
              <li>
                <code>/planilhas/</code> — Vendas por período, DRE simplificado e Livros Fiscais em <strong>.xlsx</strong> e <strong>.csv</strong>.
              </li>
              <li>
                <code>manifest.json</code> — Índice completo com hash <strong>SHA-256</strong> de cada arquivo incluído no pacote.
              </li>
            </ul>
            {data.warnings.length > 0 && (
              <div className="reports-warnings">
                <strong>Pontos de atenção antes de enviar à contabilidade:</strong>
                <ul>
                  {data.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </>
      );

    default:
      return <ReportPhase2Content data={data} />;
  }
}
