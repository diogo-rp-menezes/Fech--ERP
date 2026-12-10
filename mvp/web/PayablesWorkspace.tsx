import { useEffect, useMemo, useState, type FormEvent } from "react";
import { businessDate, type Role } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import type { FinancialAccountRow } from "../shared/banking.js";
import type { Shift } from "../shared/views.js";
import {
  addDaysIso,
  buildInstallments,
  formatCnpj,
  PAYABLE_CATEGORIES,
  PAYABLE_CATEGORY_LABELS,
  PAYABLE_METHOD_LABELS,
  PAYABLE_METHODS,
  PAYABLE_STATUS_LABELS,
  type PayableCategory,
  type PayableDetailResponse,
  type PayableMethod,
  type PayablePaymentRow,
  type PayableRow,
  type PayablesListResponse,
  type PurchasePayableCandidate,
  type SupplierRow,
} from "../shared/payables.js";
import { api, brl, decimal, formatDateBr } from "./api.js";
import { TaskWindow } from "./Workspace.js";

type StatusFilter =
  | "em_aberto"
  | "vencidas"
  | "vence_7d"
  | "pago"
  | "cancelado"
  | "all";

function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function safeDecimal(raw: string): number {
  try {
    return decimal(raw || "0");
  } catch {
    return 0;
  }
}

function digitsOnly(raw: string): string {
  return raw.replace(/\D/g, "");
}

function dueBadge(row: PayableRow): { label: string; className: string } | null {
  if (row.status === "pago") return { label: "Pago", className: "nfce-badge-ok" };
  if (row.status === "cancelado")
    return { label: "Cancelado", className: "payable-badge-muted" };
  if (row.is_overdue)
    return {
      label: `Vencido há ${Math.abs(row.days_until_due)}d`,
      className: "payable-badge-danger",
    };
  if (row.is_due_today)
    return { label: "Vence hoje", className: "stock-warn-badge" };
  if (row.is_due_soon)
    return {
      label: `Vence em ${row.days_until_due}d`,
      className: "stock-warn-badge",
    };
  return null;
}

export function PayablesWorkspace({
  active,
  role,
  openShift,
  revision,
  locked,
  submit,
}: {
  active: boolean;
  role: Role;
  openShift: Shift | undefined;
  revision: number;
  locked: boolean;
  submit: (command: Command) => Promise<boolean>;
}) {
  const isManager = role === "Gerente";
  const canPay = role === "Gerente" || role === "Caixa";
  const today = businessDate(new Date());

  // Filtros
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("em_aberto");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [query, setQuery] = useState<string>("");

  // Dados principais
  const [listData, setListData] = useState<PayablesListResponse | null>(null);
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // Modais
  const [formOpen, setFormOpen] = useState(false);
  const [editingPayable, setEditingPayable] = useState<PayableRow | null>(null);
  const [payingPayable, setPayingPayable] = useState<PayableRow | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<PayableDetailResponse | null>(
    null,
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [suppliersOpen, setSuppliersOpen] = useState(false);
  const [nfeOpen, setNfeOpen] = useState(false);

  // Carrega lista de contas a pagar
  useEffect(() => {
    if (!active) return;
    let obsolete = false;
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    params.set("status", statusFilter);
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (query.trim()) params.set("q", query.trim());

    void api<PayablesListResponse>(`payables?${params.toString()}`)
      .then((res) => {
        if (!obsolete) setListData(res);
      })
      .catch((e) => {
        if (!obsolete)
          setError(
            e instanceof Error
              ? e.message
              : "Falha ao carregar contas a pagar.",
          );
      })
      .finally(() => {
        if (!obsolete) setLoading(false);
      });
    return () => {
      obsolete = true;
    };
  }, [
    active,
    statusFilter,
    categoryFilter,
    fromDate,
    toDate,
    query,
    revision,
    reloadTick,
  ]);

  // Carrega fornecedores
  useEffect(() => {
    if (!active) return;
    let obsolete = false;
    void api<{ suppliers: SupplierRow[] }>("payables/suppliers")
      .then((res) => {
        if (!obsolete) setSuppliers(res.suppliers);
      })
      .catch(() => {});
    return () => {
      obsolete = true;
    };
  }, [active, revision, reloadTick]);

  // Carrega detalhes de um título selecionado
  useEffect(() => {
    if (!detailId) {
      setDetailData(null);
      return;
    }
    let obsolete = false;
    setDetailLoading(true);
    void api<PayableDetailResponse>(`payables/${detailId}`)
      .then((res) => {
        if (!obsolete) setDetailData(res);
      })
      .catch((e) => {
        if (!obsolete)
          setError(
            e instanceof Error ? e.message : "Falha ao carregar detalhes.",
          );
      })
      .finally(() => {
        if (!obsolete) setDetailLoading(false);
      });
    return () => {
      obsolete = true;
    };
  }, [detailId, revision, reloadTick]);

  const summary = listData?.summary;
  const rows = listData?.rows ?? [];

  function triggerReload(msg?: string) {
    setReloadTick((n) => n + 1);
    if (msg) setNotice(msg);
  }

  return (
    <div className="payables-workspace">
      {/* KPIs */}
      <div className="payables-kpi-grid">
        <button
          type="button"
          className={`bento-card payables-kpi-card${summary && summary.overdueCount > 0 ? " payables-kpi-danger" : ""}${statusFilter === "vencidas" ? " is-selected" : ""}`}
          onClick={() => setStatusFilter("vencidas")}
        >
          <span className="bento-eyebrow">VENCIDAS</span>
          <strong className="payables-kpi-val">
            {brl(summary?.overdueTotalCents ?? 0)}
          </strong>
          <span className="muted">
            {summary?.overdueCount ?? 0} título(s) em atraso
          </span>
        </button>

        <button
          type="button"
          className={`bento-card payables-kpi-card${summary && summary.dueNext7DaysCount > 0 ? " payables-kpi-warn" : ""}${statusFilter === "vence_7d" ? " is-selected" : ""}`}
          onClick={() => setStatusFilter("vence_7d")}
        >
          <span className="bento-eyebrow">PRÓXIMOS 7 DIAS</span>
          <strong className="payables-kpi-val">
            {brl(summary?.dueNext7DaysTotalCents ?? 0)}
          </strong>
          <span className="muted">
            {summary?.dueNext7DaysCount ?? 0} título(s) ·{" "}
            {summary?.dueTodayCount ?? 0} hoje
          </span>
        </button>

        <button
          type="button"
          className={`bento-card payables-kpi-card${statusFilter === "em_aberto" ? " is-selected" : ""}`}
          onClick={() => setStatusFilter("em_aberto")}
        >
          <span className="bento-eyebrow">TOTAL EM ABERTO</span>
          <strong className="payables-kpi-val">
            {brl(summary?.openTotalCents ?? 0)}
          </strong>
          <span className="muted">
            {summary?.openCount ?? 0} título(s) a liquidar
          </span>
        </button>

        <button
          type="button"
          className={`bento-card payables-kpi-card${statusFilter === "pago" ? " is-selected" : ""}`}
          onClick={() => setStatusFilter("pago")}
        >
          <span className="bento-eyebrow">PAGO NO MÊS</span>
          <strong className="payables-kpi-val">
            {brl(summary?.paidThisMonthCents ?? 0)}
          </strong>
          <span className="muted">
            {summary?.paidThisMonthCount ?? 0} baixa(s) confirmada(s)
          </span>
        </button>
      </div>

      {/* Cabeçalho operacional + ações + filtros */}
      <section className="bento-card payables-toolbar-card">
        <div className="bento-card-head">
          <div>
            <p className="bento-eyebrow">FINANCEIRO · COMPROMISSOS</p>
            <h2>Carteira de Contas a Pagar</h2>
          </div>
          <div className="row">
            {isManager && (
              <>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    setEditingPayable(null);
                    setFormOpen(true);
                  }}
                >
                  + Nova conta
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={locked}
                  onClick={() => setNfeOpen(true)}
                >
                  Importar de NF-e
                </button>
              </>
            )}
            <button
              type="button"
              className="secondary"
              onClick={() => setSuppliersOpen(true)}
            >
              Fornecedores ({suppliers.length})
            </button>
          </div>
        </div>

        <div className="payables-filter-chips">
          {(
            [
              ["em_aberto", "Em aberto"],
              ["vencidas", "Vencidas"],
              ["vence_7d", "Próx. 7 dias"],
              ["pago", "Pagas"],
              ["cancelado", "Canceladas"],
              ["all", "Todas"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`small ${statusFilter === key ? "" : "secondary"}`}
              onClick={() => setStatusFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="payables-filter-row">
          <label>
            <span>Busca</span>
            <input
              type="search"
              placeholder="Fornecedor, descrição, NF ou CNPJ..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label>
            <span>Categoria</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">Todas</option>
              {PAYABLE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {PAYABLE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Vencimento de</span>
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
          {(fromDate || toDate || categoryFilter !== "all" || query) && (
            <button
              type="button"
              className="secondary small"
              onClick={() => {
                setFromDate("");
                setToDate("");
                setCategoryFilter("all");
                setQuery("");
              }}
            >
              Limpar
            </button>
          )}
        </div>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="success" role="status">
            {notice}
          </p>
        )}
      </section>

      {/* Tabela de títulos */}
      <section className="bento-card payables-table-card">
        <div className="reports-table-wrap">
          <table className="reports-table payables-table">
            <thead>
              <tr>
                <th>Vencimento</th>
                <th>Fornecedor / Documento</th>
                <th>Descrição</th>
                <th>Categoria</th>
                <th className="num">Original</th>
                <th className="num">Saldo</th>
                <th>Situação</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading && !rows.length && (
                <tr>
                  <td colSpan={8} className="empty">
                    Carregando contas a pagar…
                  </td>
                </tr>
              )}
              {!loading && !rows.length && (
                <tr>
                  <td colSpan={8} className="empty">
                    Nenhum título encontrado para os filtros selecionados.
                  </td>
                </tr>
              )}
              {rows.map((row) => {
                const badge = dueBadge(row);
                const isOpen =
                  row.status === "aberto" || row.status === "parcial";
                return (
                  <tr
                    key={row.id}
                    className={row.is_overdue ? "payable-row-overdue" : ""}
                  >
                    <td>
                      <strong>{formatDateBr(row.due_date)}</strong>
                      {badge && (
                        <div>
                          <span className={badge.className}>{badge.label}</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <strong>{row.supplier_name}</strong>
                      <div className="muted mono">
                        {row.document_number || "Sem doc."}
                        {row.purchase_id ? " · NF-e" : ""}
                      </div>
                    </td>
                    <td>
                      {row.description}
                      {row.installment_total > 1 && (
                        <span className="payable-installment-tag">
                          {row.installment_number}/{row.installment_total}
                        </span>
                      )}
                    </td>
                    <td>{PAYABLE_CATEGORY_LABELS[row.category]}</td>
                    <td className="num">{brl(row.amount_cents)}</td>
                    <td className="num">
                      <strong>{brl(row.remaining_cents)}</strong>
                      {row.paid_cents > 0 && isOpen && (
                        <div className="muted">
                          Pago: {brl(row.paid_cents)}
                        </div>
                      )}
                    </td>
                    <td>{PAYABLE_STATUS_LABELS[row.status]}</td>
                    <td>
                      <div className="row">
                        {canPay && isOpen && (
                          <button
                            type="button"
                            className="small"
                            disabled={locked}
                            onClick={() => setPayingPayable(row)}
                          >
                            Baixar
                          </button>
                        )}
                        <button
                          type="button"
                          className="secondary small"
                          onClick={() => setDetailId(row.id)}
                        >
                          Detalhes
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal: Nova / Editar Conta */}
      <PayableFormModal
        open={formOpen}
        editing={editingPayable}
        suppliers={suppliers}
        today={today}
        locked={locked}
        onClose={() => {
          setFormOpen(false);
          setEditingPayable(null);
        }}
        submit={submit}
        onSaved={(msg) => {
          setFormOpen(false);
          setEditingPayable(null);
          triggerReload(msg);
        }}
      />

      {/* Modal: Baixar Pagamento */}
      <PayablePayModal
        payable={payingPayable}
        openShift={openShift}
        today={today}
        locked={locked}
        onClose={() => setPayingPayable(null)}
        submit={submit}
        onPaid={(msg) => {
          setPayingPayable(null);
          triggerReload(msg);
        }}
      />

      {/* Modal: Detalhes, Estorno e Cancelamento */}
      <PayableDetailModal
        open={!!detailId}
        loading={detailLoading}
        detail={detailData}
        isManager={isManager}
        canPay={canPay}
        openShift={openShift}
        locked={locked}
        onClose={() => setDetailId(null)}
        onOpenPay={(p) => {
          setDetailId(null);
          setPayingPayable(p);
        }}
        onOpenEdit={(p) => {
          setDetailId(null);
          setEditingPayable(p);
          setFormOpen(true);
        }}
        submit={submit}
        onChanged={(msg) => triggerReload(msg)}
      />

      {/* Modal: Fornecedores */}
      <SuppliersModal
        open={suppliersOpen}
        suppliers={suppliers}
        isManager={isManager}
        locked={locked}
        onClose={() => setSuppliersOpen(false)}
        submit={submit}
        onSaved={(msg) => triggerReload(msg)}
      />

      {/* Modal: Importar de NF-e */}
      <ImportFromNfeModal
        open={nfeOpen}
        locked={locked}
        onClose={() => setNfeOpen(false)}
        submit={submit}
        onImported={(msg) => {
          setNfeOpen(false);
          triggerReload(msg);
        }}
      />
    </div>
  );
}

function PayableFormModal({
  open,
  editing,
  suppliers,
  today,
  locked,
  onClose,
  submit,
  onSaved,
}: {
  open: boolean;
  editing: PayableRow | null;
  suppliers: SupplierRow[];
  today: string;
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onSaved: (msg: string) => void;
}) {
  const [supplierId, setSupplierId] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [supplierCnpj, setSupplierCnpj] = useState("");
  const [documentNumber, setDocumentNumber] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<PayableCategory>("fornecedores");
  const [issueDate, setIssueDate] = useState(today);
  const [dueDate, setDueDate] = useState(addDaysIso(today, 30));
  const [amountRaw, setAmountRaw] = useState("");
  const [installments, setInstallments] = useState("1");
  const [intervalDays, setIntervalDays] = useState("30");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!open) return;
    setFormError("");
    if (editing) {
      setSupplierId(editing.supplier_id ?? "");
      setSupplierName(editing.supplier_name);
      setSupplierCnpj(editing.supplier_cnpj ?? "");
      setDocumentNumber(editing.document_number);
      setDescription(editing.description);
      setCategory(editing.category);
      setIssueDate(editing.issue_date);
      setDueDate(editing.due_date);
      setAmountRaw(centsToInput(editing.amount_cents));
      setInstallments("1");
      setIntervalDays("30");
      setNotes(editing.notes);
    } else {
      setSupplierId("");
      setSupplierName("");
      setSupplierCnpj("");
      setDocumentNumber("");
      setDescription("");
      setCategory("fornecedores");
      setIssueDate(today);
      setDueDate(addDaysIso(today, 30));
      setAmountRaw("");
      setInstallments("1");
      setIntervalDays("30");
      setNotes("");
    }
  }, [open, editing, today]);

  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.active || s.id === supplierId),
    [suppliers, supplierId],
  );

  const previewInstallments = useMemo(() => {
    if (editing) return [];
    const count = Math.max(1, Math.min(36, Number(installments) || 1));
    const total = safeDecimal(amountRaw);
    if (count <= 1 || total <= 0 || !dueDate) return [];
    return buildInstallments(
      total,
      count,
      dueDate,
      Math.max(1, Number(intervalDays) || 30),
    );
  }, [editing, installments, amountRaw, dueDate, intervalDays]);

  function handleSupplierChange(nextId: string) {
    setSupplierId(nextId);
    const sup = suppliers.find((s) => s.id === nextId);
    if (sup) {
      setSupplierName(sup.name);
      setSupplierCnpj(sup.cnpj ?? "");
      if (!editing) {
        setDueDate(addDaysIso(issueDate || today, sup.default_term_days));
      }
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    try {
      const amountCents = decimal(amountRaw);
      if (amountCents <= 0) throw Error("Informe um valor maior que zero.");
      const cnpjClean = digitsOnly(supplierCnpj);
      setSubmitting(true);
      if (editing) {
        await submit({
          type: "payable.update",
          payableId: editing.id,
          expectedVersion: editing.version,
          supplierId: supplierId || null,
          supplierName: supplierName.trim(),
          supplierCnpj: cnpjClean || undefined,
          documentNumber: documentNumber.trim() || undefined,
          description: description.trim(),
          category,
          issueDate,
          dueDate,
          amountCents,
          notes: notes.trim() || undefined,
        });
        onSaved("Conta a pagar atualizada.");
      } else {
        const count = Math.max(1, Math.min(36, Number(installments) || 1));
        await submit({
          type: "payable.create",
          supplierId: supplierId || null,
          supplierName: supplierName.trim(),
          supplierCnpj: cnpjClean || undefined,
          documentNumber: documentNumber.trim() || undefined,
          description: description.trim(),
          category,
          issueDate,
          dueDate,
          amountCents,
          installments: count,
          intervalDays: Math.max(1, Number(intervalDays) || 30),
          notes: notes.trim() || undefined,
        });
        onSaved(
          count > 1
            ? `${count} parcelas lançadas no contas a pagar.`
            : "Conta a pagar lançada com sucesso.",
        );
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Falha ao salvar conta a pagar.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={open}
      title={editing ? "Editar conta a pagar" : "Nova conta a pagar"}
      onClose={onClose}
      wide
    >
      <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="window-form-body payables-form-grid">
          {formError && (
            <p className="error payables-full-col" role="alert">
              {formError}
            </p>
          )}
          <label>
            <span>Fornecedor cadastrado (opcional)</span>
            <select
              value={supplierId}
              onChange={(e) => handleSupplierChange(e.target.value)}
            >
              <option value="">— Informar manualmente —</option>
              {activeSuppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.cnpj ? ` · ${formatCnpj(s.cnpj)}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Nome do fornecedor / credor *</span>
            <input
              required
              maxLength={120}
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder="Ex.: Distribuidora Cerrado, Cemig, Aluguel..."
            />
          </label>
          <label>
            <span>CNPJ (opcional, 14 dígitos)</span>
            <input
              maxLength={18}
              value={supplierCnpj}
              onChange={(e) => setSupplierCnpj(e.target.value)}
              placeholder="Somente números"
            />
          </label>
          <label>
            <span>Nº documento / boleto / NF</span>
            <input
              maxLength={60}
              value={documentNumber}
              onChange={(e) => setDocumentNumber(e.target.value)}
              placeholder="Ex.: NF 4821, Boleto 01"
            />
          </label>
          <label className="payables-full-col">
            <span>Descrição da despesa *</span>
            <input
              required
              maxLength={200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Compra de carnes e bebidas da semana"
            />
          </label>
          <label>
            <span>Categoria *</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PayableCategory)}
            >
              {PAYABLE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {PAYABLE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Valor total (R$) *</span>
            <input
              required
              inputMode="decimal"
              value={amountRaw}
              onChange={(e) => setAmountRaw(e.target.value)}
              placeholder="0,00"
            />
          </label>
          <label>
            <span>Data de emissão *</span>
            <input
              type="date"
              required
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
            />
          </label>
          <label>
            <span>{editing ? "Vencimento *" : "1º Vencimento *"}</span>
            <input
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
          {!editing && (
            <>
              <label>
                <span>Parcelas (1 a 36)</span>
                <input
                  type="number"
                  min={1}
                  max={36}
                  value={installments}
                  onChange={(e) => setInstallments(e.target.value)}
                />
              </label>
              <label>
                <span>Intervalo entre parcelas (dias)</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(e.target.value)}
                  disabled={(Number(installments) || 1) <= 1}
                />
              </label>
            </>
          )}
          {previewInstallments.length > 0 && (
            <div className="payables-full-col payables-preview-box">
              <strong>Prévia do parcelamento ({previewInstallments.length}x)</strong>
              <div className="payables-preview-list">
                {previewInstallments.slice(0, 6).map((p) => (
                  <span key={p.installmentNumber} className="payable-installment-pill">
                    {p.installmentNumber}/{p.installmentTotal}:{" "}
                    {formatDateBr(p.dueDate)} · {brl(p.amountCents)}
                  </span>
                ))}
                {previewInstallments.length > 6 && (
                  <span className="muted">
                    +{previewInstallments.length - 6} parcela(s)…
                  </span>
                )}
              </div>
            </div>
          )}
          <label className="payables-full-col">
            <span>Observações</span>
            <input
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Informações adicionais ou código de barras"
            />
          </label>
        </div>
        <div className="window-form-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={locked || submitting}>
            {submitting
              ? "Salvando…"
              : editing
                ? "Salvar alterações"
                : "Lançar conta"}
          </button>
        </div>
      </form>
    </TaskWindow>
  );
}

function PayablePayModal({
  payable,
  openShift,
  today,
  locked,
  onClose,
  submit,
  onPaid,
}: {
  payable: PayableRow | null;
  openShift: Shift | undefined;
  today: string;
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onPaid: (msg: string) => void;
}) {
  const [amountRaw, setAmountRaw] = useState("");
  const [method, setMethod] = useState<PayableMethod>("pix");
  const [paidDate, setPaidDate] = useState(today);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [source, setSource] = useState<string>("none"); // "drawer" | "account:<uuid>" | "none"
  const [accounts, setAccounts] = useState<FinancialAccountRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState("");

  useEffect(() => {
    if (!payable) return;
    setAmountRaw(centsToInput(payable.remaining_cents));
    setMethod("pix");
    setPaidDate(today);
    setReference("");
    setNotes("");
    setPayError("");
    let active = true;
    api<{ accounts: FinancialAccountRow[] }>("banking/accounts")
      .then((res) => {
        if (!active) return;
        setAccounts(res.accounts);
        const def =
          res.accounts.find((a) => a.is_default) ?? res.accounts[0];
        setSource(def ? `account:${def.id}` : "none");
      })
      .catch(() => {
        if (active) {
          setAccounts([]);
          setSource("none");
        }
      });
    return () => {
      active = false;
    };
  }, [payable, today]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!payable) return;
    setPayError("");
    try {
      const amountCents = decimal(amountRaw);
      if (amountCents <= 0) throw Error("Informe um valor maior que zero.");
      if (amountCents > payable.remaining_cents)
        throw Error("O valor informado excede o saldo em aberto.");
      const useDrawer = method === "dinheiro" && source === "drawer";
      const financialAccountId = source.startsWith("account:")
        ? source.slice("account:".length)
        : undefined;
      if (useDrawer && !openShift)
        throw Error("Não há turno de caixa aberto para retirar dinheiro da gaveta.");

      setSubmitting(true);
      await submit({
        type: "payable.pay",
        payableId: payable.id,
        expectedVersion: payable.version,
        amountCents,
        method,
        paidDate,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
        fromCashDrawer: useDrawer,
        ...(financialAccountId ? { financialAccountId } : {}),
        ...(useDrawer && openShift
          ? { shiftId: openShift.id, expectedShiftVersion: openShift.version }
          : {}),
      });
      onPaid(
        amountCents === payable.remaining_cents
          ? "Título quitado com sucesso."
          : `Pagamento parcial de ${brl(amountCents)} registrado.`,
      );
    } catch (err) {
      setPayError(
        err instanceof Error ? err.message : "Falha ao registrar pagamento.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={!!payable}
      title="Baixar conta a pagar"
      onClose={onClose}
      compact
    >
      {payable && (
        <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="window-form-body">
            <div className="payables-summary-strip">
              <div>
                <strong>{payable.supplier_name}</strong>
                <div className="muted">{payable.description}</div>
              </div>
              <div className="num">
                <span className="muted">Saldo em aberto</span>
                <div>
                  <strong>{brl(payable.remaining_cents)}</strong>
                </div>
              </div>
            </div>
            {payError && (
              <p className="error" role="alert">
                {payError}
              </p>
            )}
            <label>
              <span>Valor a pagar (R$) *</span>
              <input
                required
                inputMode="decimal"
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value)}
              />
            </label>
            <label>
              <span>Forma de pagamento *</span>
              <select
                value={method}
                onChange={(e) => {
                  const next = e.target.value as PayableMethod;
                  setMethod(next);
                  if (next !== "dinheiro" && source === "drawer") {
                    const def =
                      accounts.find((a) => a.is_default) ?? accounts[0];
                    setSource(def ? `account:${def.id}` : "none");
                  }
                }}
              >
                {PAYABLE_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYABLE_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Origem do recurso *</span>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                {method === "dinheiro" && (
                  <option value="drawer" disabled={!openShift}>
                    Gaveta do caixa atual
                    {openShift
                      ? ` (Turno de ${openShift.operator_name})`
                      : " — sem turno aberto"}
                  </option>
                )}
                {accounts.map((acc) => (
                  <option key={acc.id} value={`account:${acc.id}`}>
                    {acc.name} — Saldo {brl(acc.current_balance_cents)}
                  </option>
                ))}
                <option value="none">Sem conta vinculada (externo)</option>
              </select>
            </label>
            <label>
              <span>Data do pagamento *</span>
              <input
                type="date"
                required
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
              />
            </label>
            <label>
              <span>Comprovante / Referência</span>
              <input
                maxLength={120}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="ID PIX, nº autenticação, recibo..."
              />
            </label>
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
              {submitting ? "Registrando…" : "Confirmar pagamento"}
            </button>
          </div>
        </form>
      )}
    </TaskWindow>
  );
}

function PayableDetailModal({
  open,
  loading,
  detail,
  isManager,
  canPay,
  openShift,
  locked,
  onClose,
  onOpenPay,
  onOpenEdit,
  submit,
  onChanged,
}: {
  open: boolean;
  loading: boolean;
  detail: PayableDetailResponse | null;
  isManager: boolean;
  canPay: boolean;
  openShift: Shift | undefined;
  locked: boolean;
  onClose: () => void;
  onOpenPay: (p: PayableRow) => void;
  onOpenEdit: (p: PayableRow) => void;
  submit: (command: Command) => Promise<boolean>;
  onChanged: (msg: string) => void;
}) {
  const [reversing, setReversing] = useState<PayablePaymentRow | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [returnToDrawer, setReturnToDrawer] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setReversing(null);
    setReverseReason("");
    setReturnToDrawer(false);
    setCancelling(false);
    setCancelReason("");
    setActionError("");
  }, [detail?.payable.id, open]);

  const p = detail?.payable;
  const isOpen = p ? p.status === "aberto" || p.status === "parcial" : false;

  async function confirmReverse(e: FormEvent) {
    e.preventDefault();
    if (!p || !reversing) return;
    setActionError("");
    try {
      setBusy(true);
      const useDrawer = reversing.method === "dinheiro" && returnToDrawer;
      await submit({
        type: "payable.reversePayment",
        payableId: p.id,
        paymentId: reversing.id,
        expectedVersion: p.version,
        reason: reverseReason.trim(),
        returnToCashDrawer: useDrawer,
        ...(useDrawer && openShift
          ? { shiftId: openShift.id, expectedShiftVersion: openShift.version }
          : {}),
      });
      setReversing(null);
      setReverseReason("");
      onChanged("Pagamento estornado com sucesso.");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Falha ao estornar pagamento.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmCancel(e: FormEvent) {
    e.preventDefault();
    if (!p) return;
    setActionError("");
    try {
      setBusy(true);
      await submit({
        type: "payable.cancel",
        payableId: p.id,
        expectedVersion: p.version,
        reason: cancelReason.trim(),
      });
      setCancelling(false);
      setCancelReason("");
      onChanged("Título cancelado.");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Falha ao cancelar título.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <TaskWindow
      open={open}
      title="Detalhes da conta a pagar"
      onClose={onClose}
      wide
      confirmDiscard={false}
    >
      {loading && <p className="muted">Carregando detalhes…</p>}
      {!loading && p && (
        <div className="stack">
          {actionError && (
            <p className="error" role="alert">
              {actionError}
            </p>
          )}
          <div className="payables-detail-grid">
            <div>
              <span className="bento-eyebrow">FORNECEDOR</span>
              <div>
                <strong>{p.supplier_name}</strong>
              </div>
              {p.supplier_cnpj && (
                <div className="muted mono">{formatCnpj(p.supplier_cnpj)}</div>
              )}
            </div>
            <div>
              <span className="bento-eyebrow">DOCUMENTO / PARCELA</span>
              <div className="mono">{p.document_number || "—"}</div>
              <div className="muted">
                Parcela {p.installment_number} de {p.installment_total}
              </div>
            </div>
            <div>
              <span className="bento-eyebrow">DATAS</span>
              <div>Vencimento: <strong>{formatDateBr(p.due_date)}</strong></div>
              <div className="muted">Emissão: {formatDateBr(p.issue_date)}</div>
            </div>
            <div>
              <span className="bento-eyebrow">VALORES</span>
              <div>
                Original: <strong>{brl(p.amount_cents)}</strong>
              </div>
              <div className="muted">
                Pago: {brl(p.paid_cents)} · Saldo:{" "}
                <strong>{brl(p.remaining_cents)}</strong>
              </div>
            </div>
          </div>

          <div>
            <strong>{p.description}</strong> ·{" "}
            <span className="muted">{PAYABLE_CATEGORY_LABELS[p.category]}</span>{" "}
            · <span>{PAYABLE_STATUS_LABELS[p.status]}</span>
            {p.notes && <p className="muted">{p.notes}</p>}
            {p.cancel_reason && (
              <p className="error">
                Cancelado em {p.cancelled_at ? new Date(p.cancelled_at).toLocaleString("pt-BR") : ""} — {p.cancel_reason}
              </p>
            )}
          </div>

          <div className="row">
            {canPay && isOpen && (
              <button
                type="button"
                disabled={locked}
                onClick={() => onOpenPay(p)}
              >
                Baixar pagamento
              </button>
            )}
            {isManager && p.status === "aberto" && p.paid_cents === 0 && (
              <>
                <button
                  type="button"
                  className="secondary"
                  disabled={locked}
                  onClick={() => onOpenEdit(p)}
                >
                  Editar título
                </button>
                <button
                  type="button"
                  className="danger"
                  disabled={locked}
                  onClick={() => setCancelling(true)}
                >
                  Cancelar título
                </button>
              </>
            )}
          </div>

          {cancelling && (
            <form
              className="payables-inline-box"
              onSubmit={(e) => void confirmCancel(e)}
            >
              <strong>Confirmar cancelamento do título</strong>
              <label>
                <span>Motivo (mín. 5 caracteres)</span>
                <input
                  required
                  minLength={5}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Ex.: Lançamento duplicado"
                />
              </label>
              <div className="row">
                <button
                  type="button"
                  className="secondary small"
                  onClick={() => setCancelling(false)}
                >
                  Voltar
                </button>
                <button type="submit" className="danger small" disabled={busy}>
                  {busy ? "Cancelando…" : "Confirmar cancelamento"}
                </button>
              </div>
            </form>
          )}

          {reversing && (
            <form
              className="payables-inline-box"
              onSubmit={(e) => void confirmReverse(e)}
            >
              <strong>
                Estornar pagamento de {brl(reversing.amount_cents)} (
                {PAYABLE_METHOD_LABELS[reversing.method]})
              </strong>
              <label>
                <span>Motivo do estorno (mín. 5 caracteres)</span>
                <input
                  required
                  minLength={5}
                  value={reverseReason}
                  onChange={(e) => setReverseReason(e.target.value)}
                  placeholder="Ex.: Pagamento lançado no título errado"
                />
              </label>
              {reversing.method === "dinheiro" && (
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={returnToDrawer}
                    disabled={!openShift}
                    onChange={(e) => setReturnToDrawer(e.target.checked)}
                  />
                  <span>
                    Devolver valor à gaveta do caixa atual
                    {openShift ? "" : " (sem turno aberto)"}
                  </span>
                </label>
              )}
              <div className="row">
                <button
                  type="button"
                  className="secondary small"
                  onClick={() => setReversing(null)}
                >
                  Voltar
                </button>
                <button type="submit" className="danger small" disabled={busy}>
                  {busy ? "Estornando…" : "Confirmar estorno"}
                </button>
              </div>
            </form>
          )}

          <div>
            <h3>Histórico de baixas e estornos</h3>
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Forma</th>
                  <th>Referência</th>
                  <th>Operador</th>
                  <th className="num">Valor</th>
                  <th>Situação</th>
                  {isManager && <th>Ação</th>}
                </tr>
              </thead>
              <tbody>
                {!detail?.payments.length && (
                  <tr>
                    <td colSpan={isManager ? 7 : 6} className="empty">
                      Nenhum pagamento registrado para este título.
                    </td>
                  </tr>
                )}
                {detail?.payments.map((pay) => (
                  <tr key={pay.id}>
                    <td>{formatDateBr(pay.paid_date)}</td>
                    <td>
                      {PAYABLE_METHOD_LABELS[pay.method]}
                      {pay.cash_movement_id && (
                        <div className="muted">Saiu da gaveta</div>
                      )}
                      {pay.financial_account_name && (
                        <div className="muted">
                          Conta: {pay.financial_account_name}
                        </div>
                      )}
                    </td>
                    <td className="mono">{pay.reference || "—"}</td>
                    <td>{pay.actor_name}</td>
                    <td className="num">
                      <strong>{brl(pay.amount_cents)}</strong>
                    </td>
                    <td>
                      {pay.reversed_at ? (
                        <span className="payable-badge-danger">
                          Estornado ({pay.reversal_reason})
                        </span>
                      ) : (
                        <span className="nfce-badge-ok">Confirmado</span>
                      )}
                    </td>
                    {isManager && (
                      <td>
                        {!pay.reversed_at && (
                          <button
                            type="button"
                            className="danger small"
                            disabled={locked}
                            onClick={() => {
                              setReversing(pay);
                              setReverseReason("");
                              setReturnToDrawer(!!pay.cash_movement_id && !!openShift);
                            }}
                          >
                            Estornar
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </TaskWindow>
  );
}

function SuppliersModal({
  open,
  suppliers,
  isManager,
  locked,
  onClose,
  submit,
  onSaved,
}: {
  open: boolean;
  suppliers: SupplierRow[];
  isManager: boolean;
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onSaved: (msg: string) => void;
}) {
  const [editing, setEditing] = useState<SupplierRow | null>(null);
  const [name, setName] = useState("");
  const [tradeName, setTradeName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [defaultTermDays, setDefaultTermDays] = useState("30");
  const [notes, setNotes] = useState("");
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function resetForm() {
    setEditing(null);
    setName("");
    setTradeName("");
    setCnpj("");
    setPhone("");
    setEmail("");
    setDefaultTermDays("30");
    setNotes("");
    setActive(true);
    setFormError("");
  }

  useEffect(() => {
    if (open) resetForm();
  }, [open]);

  function startEdit(s: SupplierRow) {
    setEditing(s);
    setName(s.name);
    setTradeName(s.trade_name);
    setCnpj(s.cnpj ?? "");
    setPhone(s.phone);
    setEmail(s.email);
    setDefaultTermDays(String(s.default_term_days));
    setNotes(s.notes);
    setActive(s.active);
    setFormError("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    try {
      setSubmitting(true);
      const cleanCnpj = digitsOnly(cnpj);
      if (editing) {
        await submit({
          type: "supplier.update",
          supplierId: editing.id,
          expectedVersion: editing.version,
          name: name.trim(),
          tradeName: tradeName.trim() || undefined,
          cnpj: cleanCnpj || undefined,
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          defaultTermDays: Number(defaultTermDays) || 0,
          notes: notes.trim() || undefined,
          active,
        });
        onSaved("Fornecedor atualizado.");
      } else {
        await submit({
          type: "supplier.create",
          name: name.trim(),
          tradeName: tradeName.trim() || undefined,
          cnpj: cleanCnpj || undefined,
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          defaultTermDays: Number(defaultTermDays) || 30,
          notes: notes.trim() || undefined,
        });
        onSaved("Fornecedor cadastrado.");
      }
      resetForm();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Falha ao salvar fornecedor.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={open}
      title="Fornecedores"
      onClose={onClose}
      wide
      confirmDiscard={false}
    >
      <div className="stack">
        {isManager && (
          <form
            className="payables-inline-box"
            onSubmit={(e) => void handleSubmit(e)}
          >
            <strong>
              {editing ? `Editar: ${editing.name}` : "Novo fornecedor"}
            </strong>
            {formError && (
              <p className="error" role="alert">
                {formError}
              </p>
            )}
            <div className="payables-form-grid">
              <label>
                <span>Razão social / Nome *</span>
                <input
                  required
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                <span>Nome fantasia</span>
                <input
                  maxLength={120}
                  value={tradeName}
                  onChange={(e) => setTradeName(e.target.value)}
                />
              </label>
              <label>
                <span>CNPJ (14 dígitos)</span>
                <input
                  maxLength={18}
                  value={cnpj}
                  onChange={(e) => setCnpj(e.target.value)}
                  placeholder="Somente números"
                />
              </label>
              <label>
                <span>Prazo padrão (dias)</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={defaultTermDays}
                  onChange={(e) => setDefaultTermDays(e.target.value)}
                />
              </label>
              <label>
                <span>Telefone</span>
                <input
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </label>
              <label>
                <span>E-mail</span>
                <input
                  type="email"
                  maxLength={200}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              {editing && (
                <label className="checkbox-row payables-full-col">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                  />
                  <span>Fornecedor ativo</span>
                </label>
              )}
            </div>
            <div className="row">
              {editing && (
                <button
                  type="button"
                  className="secondary small"
                  onClick={resetForm}
                >
                  Novo
                </button>
              )}
              <button
                type="submit"
                className="small"
                disabled={locked || submitting}
              >
                {submitting
                  ? "Salvando…"
                  : editing
                    ? "Salvar fornecedor"
                    : "Cadastrar fornecedor"}
              </button>
            </div>
          </form>
        )}

        <table className="reports-table">
          <thead>
            <tr>
              <th>Fornecedor</th>
              <th>CNPJ</th>
              <th>Prazo</th>
              <th className="num">Em aberto</th>
              <th>Status</th>
              {isManager && <th>Ação</th>}
            </tr>
          </thead>
          <tbody>
            {!suppliers.length && (
              <tr>
                <td colSpan={isManager ? 6 : 5} className="empty">
                  Nenhum fornecedor cadastrado.
                </td>
              </tr>
            )}
            {suppliers.map((s) => (
              <tr key={s.id}>
                <td>
                  <strong>{s.name}</strong>
                  {s.trade_name && <div className="muted">{s.trade_name}</div>}
                </td>
                <td className="mono">{s.cnpj ? formatCnpj(s.cnpj) : "—"}</td>
                <td>{s.default_term_days}d</td>
                <td className="num">
                  {brl(s.open_balance_cents ?? 0)}
                  <div className="muted">
                    {s.open_payables_count ?? 0} título(s)
                  </div>
                </td>
                <td>
                  <span
                    className={
                      s.active ? "nfce-badge-ok" : "payable-badge-muted"
                    }
                  >
                    {s.active ? "Ativo" : "Inativo"}
                  </span>
                </td>
                {isManager && (
                  <td>
                    <button
                      type="button"
                      className="secondary small"
                      onClick={() => startEdit(s)}
                    >
                      Editar
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </TaskWindow>
  );
}

function ImportFromNfeModal({
  open,
  locked,
  onClose,
  submit,
  onImported,
}: {
  open: boolean;
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onImported: (msg: string) => void;
}) {
  const [candidates, setCandidates] = useState<PurchasePayableCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [nfeFilter, setNfeFilter] = useState<"pendentes" | "geradas" | "todas">(
    "pendentes",
  );
  const [nfeSearch, setNfeSearch] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [category, setCategory] = useState<PayableCategory>("fornecedores");
  const [notes, setNotes] = useState("");
  const [installments, setInstallments] = useState<
    Array<{ dueDate: string; amountRaw: string; documentNumber: string }>
  >([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError("");
    setSelectedId("");
    setInstallments([]);
    setNfeFilter("pendentes");
    setNfeSearch("");
    setLoading(true);
    void api<{ purchases: PurchasePayableCandidate[] }>(
      "payables/purchases-available",
    )
      .then((res) => setCandidates(res.purchases))
      .catch((e) =>
        setError(
          e instanceof Error ? e.message : "Falha ao carregar NF-e de entrada.",
        ),
      )
      .finally(() => setLoading(false));
  }, [open]);

  const pendingCount = useMemo(
    () => candidates.filter((c) => !c.alreadyLinked).length,
    [candidates],
  );
  const linkedCount = candidates.length - pendingCount;

  const visibleCandidates = useMemo(() => {
    const q = nfeSearch.trim().toLowerCase();
    return candidates.filter((c) => {
      if (nfeFilter === "pendentes" && c.alreadyLinked) return false;
      if (nfeFilter === "geradas" && !c.alreadyLinked) return false;
      if (!q) return true;
      return (
        c.supplierName.toLowerCase().includes(q) ||
        c.documentNumber.toLowerCase().includes(q) ||
        c.issuerCnpj.includes(q) ||
        c.accessKey.includes(q)
      );
    });
  }, [candidates, nfeFilter, nfeSearch]);

  function selectCandidate(c: PurchasePayableCandidate) {
    setSelectedId(c.purchaseId);
    setInstallments(
      c.installments.map((inst) => ({
        dueDate: inst.dueDate,
        amountRaw: centsToInput(inst.amountCents),
        documentNumber: inst.documentNumber,
      })),
    );
    setError("");
  }

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setError("");
    try {
      const parsed = installments.map((inst) => ({
        dueDate: inst.dueDate,
        amountCents: decimal(inst.amountRaw),
        documentNumber: inst.documentNumber.trim() || undefined,
      }));
      if (!parsed.length) throw Error("Adicione ao menos uma parcela.");
      setSubmitting(true);
      await submit({
        type: "payable.importFromPurchase",
        purchaseId: selectedId,
        category,
        notes: notes.trim() || undefined,
        installments: parsed,
      });
      onImported(
        `${parsed.length} título(s) gerado(s) a partir da NF-e de entrada.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Falha ao gerar contas da NF-e.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const selected = candidates.find((c) => c.purchaseId === selectedId);

  return (
    <TaskWindow
      open={open}
      title="Gerar contas a pagar de NF-e de entrada"
      onClose={onClose}
      wide
      confirmDiscard={false}
    >
      <div className="stack">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {loading && <p className="muted">Carregando NF-e importadas…</p>}
        {!loading && !candidates.length && (
          <p className="empty">
            Nenhuma NF-e de compra importada. Importe XMLs na aba Entradas.
          </p>
        )}
        {!loading && candidates.length > 0 && (
          <>
            <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <div className="payables-filter-chips">
                <button
                  type="button"
                  className={`small ${nfeFilter === "pendentes" ? "" : "secondary"}`}
                  onClick={() => setNfeFilter("pendentes")}
                >
                  Pendentes ({pendingCount})
                </button>
                <button
                  type="button"
                  className={`small ${nfeFilter === "geradas" ? "" : "secondary"}`}
                  onClick={() => setNfeFilter("geradas")}
                >
                  Já geradas ({linkedCount})
                </button>
                <button
                  type="button"
                  className={`small ${nfeFilter === "todas" ? "" : "secondary"}`}
                  onClick={() => setNfeFilter("todas")}
                >
                  Todas ({candidates.length})
                </button>
              </div>
              <input
                type="search"
                placeholder="Buscar fornecedor, nº NF ou CNPJ…"
                value={nfeSearch}
                onChange={(e) => setNfeSearch(e.target.value)}
                style={{ minWidth: 230 }}
              />
            </div>
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Emissão</th>
                  <th>Fornecedor</th>
                  <th>Documento</th>
                  <th className="num">Valor NF</th>
                  <th>Situação</th>
                  <th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {!visibleCandidates.length && (
                  <tr>
                    <td colSpan={6} className="empty">
                      {nfeFilter === "pendentes" && !nfeSearch
                        ? "Todas as NF-e importadas já tiveram contas a pagar geradas."
                        : "Nenhuma NF-e encontrada para este filtro."}
                    </td>
                  </tr>
                )}
                {visibleCandidates.map((c) => (
                  <tr key={c.purchaseId}>
                    <td>{formatDateBr(c.issuedDate)}</td>
                    <td>
                      <strong>{c.supplierName}</strong>
                      <div className="muted mono">{formatCnpj(c.issuerCnpj)}</div>
                    </td>
                    <td className="mono">{c.documentNumber || "NF-e"}</td>
                    <td className="num">{brl(c.totalCents)}</td>
                    <td>
                      {c.alreadyLinked ? (
                        <span className="nfce-badge-ok">Já gerada</span>
                      ) : (
                        <span className="stock-warn-badge">Pendente</span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="small secondary"
                        disabled={c.alreadyLinked}
                        onClick={() => selectCandidate(c)}
                      >
                        {selectedId === c.purchaseId ? "Selecionada" : "Selecionar"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {selected && (
          <form
            className="payables-inline-box"
            onSubmit={(e) => void handleConfirm(e)}
          >
            <strong>
              Parcelas da {selected.documentNumber || "NF-e"} —{" "}
              {selected.supplierName}
            </strong>
            <div className="payables-form-grid">
              <label>
                <span>Categoria</span>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as PayableCategory)
                  }
                >
                  {PAYABLE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {PAYABLE_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Observações</span>
                <input
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
            </div>
            {installments.map((inst, idx) => (
              <div key={idx} className="payables-nfe-inst-row">
                <label>
                  <span>Parcela {idx + 1} · Vencimento</span>
                  <input
                    type="date"
                    required
                    value={inst.dueDate}
                    onChange={(e) =>
                      setInstallments((prev) =>
                        prev.map((it, i) =>
                          i === idx ? { ...it, dueDate: e.target.value } : it,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  <span>Valor (R$)</span>
                  <input
                    required
                    inputMode="decimal"
                    value={inst.amountRaw}
                    onChange={(e) =>
                      setInstallments((prev) =>
                        prev.map((it, i) =>
                          i === idx ? { ...it, amountRaw: e.target.value } : it,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  <span>Documento / Duplicata</span>
                  <input
                    maxLength={60}
                    value={inst.documentNumber}
                    onChange={(e) =>
                      setInstallments((prev) =>
                        prev.map((it, i) =>
                          i === idx
                            ? { ...it, documentNumber: e.target.value }
                            : it,
                        ),
                      )
                    }
                  />
                </label>
                {installments.length > 1 && (
                  <button
                    type="button"
                    className="danger small"
                    aria-label={`Remover parcela ${idx + 1}`}
                    onClick={() =>
                      setInstallments((prev) =>
                        prev.filter((_, i) => i !== idx),
                      )
                    }
                  >
                    Remover
                  </button>
                )}
              </div>
            ))}
            <div className="row">
              <button
                type="button"
                className="secondary small"
                onClick={() =>
                  setInstallments((prev) => [
                    ...prev,
                    {
                      dueDate: addDaysIso(
                        prev.at(-1)?.dueDate ?? selected.issuedDate,
                        30,
                      ),
                      amountRaw: "0,00",
                      documentNumber: selected.documentNumber,
                    },
                  ])
                }
              >
                + Adicionar parcela
              </button>
              <button type="submit" disabled={locked || submitting}>
                {submitting ? "Gerando…" : "Gerar contas a pagar"}
              </button>
            </div>
          </form>
        )}
      </div>
    </TaskWindow>
  );
}
