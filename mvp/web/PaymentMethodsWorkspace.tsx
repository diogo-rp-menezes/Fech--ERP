import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Role } from "../shared/domain.js";
import type { Command } from "../shared/commands.js";
import type { FinancialAccountRow } from "../shared/banking.js";
import {
  calculatePaymentFee,
  CARD_BRANDS,
  CARD_BRAND_LABELS,
  defaultSefazTpag,
  formatBps,
  INTEGRATION_MODES,
  INTEGRATION_MODE_LABELS,
  isCardPaymentType,
  parsePercentToBps,
  PAYMENT_TYPES,
  PAYMENT_TYPE_LABELS,
  SEFAZ_TPAG_CODES,
  SEFAZ_TPAG_LABELS,
  type CardBrand,
  type IntegrationMode,
  type PaymentMethodRow,
  type PaymentType,
  type SefazTpag,
} from "../shared/paymentMethods.js";
import { api, brl, decimal } from "./api.js";
import { TaskWindow } from "./Workspace.js";
import { TefAdminPanel } from "./TefAdminPanel.js";

function bpsToInput(bps: number): string {
  return (bps / 100).toFixed(2).replace(".", ",");
}

function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function PaymentMethodsWorkspace({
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
  const [subTab, setSubTab] = useState<"methods" | "tef">("methods");
  const [methods, setMethods] = useState<PaymentMethodRow[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccountRow[]>([]);
  const [showInactive, setShowInactive] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | "cards" | "instant" | "credit"
  >("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const [editingMethod, setEditingMethod] = useState<
    PaymentMethodRow | "new" | null
  >(null);
  const [ratesTarget, setRatesTarget] = useState<PaymentMethodRow | null>(null);

  useEffect(() => {
    if (!active) return;
    let mounted = true;
    setLoading(true);
    setError("");
    Promise.all([
      api<{ paymentMethods: PaymentMethodRow[] }>(
        `payment-methods?includeInactive=${showInactive ? "true" : "false"}`,
      ),
      api<{ accounts: FinancialAccountRow[] }>("banking/accounts"),
    ])
      .then(([pmRes, accRes]) => {
        if (!mounted) return;
        setMethods(pmRes.paymentMethods);
        setAccounts(accRes.accounts);
      })
      .catch((err) => {
        if (mounted)
          setError(
            err instanceof Error
              ? err.message
              : "Falha ao carregar formas de pagamento.",
          );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [active, revision, reloadTick, showInactive]);

  function notifyAndRefresh(msg: string) {
    setNotice(msg);
    setReloadTick((t) => t + 1);
  }

  const stats = useMemo(() => {
    const active = methods.filter((m) => m.active);
    const linked = active.filter((m) => Boolean(m.destination_account_id)).length;
    const cards = active.filter((m) => isCardPaymentType(m.payment_type));
    const avgCardBps = cards.length
      ? Math.round(
          cards.reduce((s, m) => s + m.default_fee_bps, 0) / cards.length,
        )
      : 0;
    const totalBrandRules = active.reduce((s, m) => s + m.rates.length, 0);
    const tefCount = active.filter((m) => m.integration_mode === "tef").length;
    const posCount = active.filter((m) => m.integration_mode === "pos").length;
    return {
      activeCount: active.length,
      linked,
      cardsCount: cards.length,
      avgCardBps,
      totalBrandRules,
      tefCount,
      posCount,
    };
  }, [methods]);

  const filteredMethods = useMemo(() => {
    return methods.filter((m) => {
      if (categoryFilter === "cards") return isCardPaymentType(m.payment_type);
      if (categoryFilter === "instant")
        return m.payment_type === "dinheiro" || m.payment_type === "pix";
      if (categoryFilter === "credit") return m.payment_type === "fiado";
      return true;
    });
  }, [methods, categoryFilter]);

  return (
    <div className="workspace pm-workspace">
      {/* Faixa de KPIs em largura total */}
      <div className="payables-kpi-grid">
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">FORMAS ATIVAS NO PDV</span>
          <strong>{stats.activeCount}</strong>
          <span className="muted">
            {stats.linked} vinculada(s) a conta bancária
          </span>
        </div>
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">TAXA MÉDIA CARTÕES (MDR)</span>
          <strong>{formatBps(stats.avgCardBps)}</strong>
          <span className="muted">
            {stats.cardsCount} modalidade(s) de cartão/vale
          </span>
        </div>
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">REGRAS POR BANDEIRA</span>
          <strong>{stats.totalBrandRules}</strong>
          <span className="muted">Tarifas diferenciadas por bandeira/parcela</span>
        </div>
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">MODO DE INTEGRAÇÃO</span>
          <strong>
            {stats.tefCount > 0 ? `${stats.tefCount} TEF` : `${stats.posCount} POS`}
          </strong>
          <span className="muted">
            {stats.tefCount} TEF · {stats.posCount} POS avulso
          </span>
        </div>
      </div>

      <div className="team-tabs-bar" role="tablist" aria-label="Formas e TEF">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "methods"}
          className={`inv-filter-chip ${subTab === "methods" ? "active" : ""}`}
          onClick={() => setSubTab("methods")}
        >
          Formas, Bandeiras &amp; Taxas ({methods.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "tef"}
          className={`inv-filter-chip ${subTab === "tef" ? "active" : ""}`}
          onClick={() => setSubTab("tef")}
        >
          TEF PayGo · Homologação &amp; Logs
        </button>
      </div>

      {subTab === "tef" && (
        <TefAdminPanel active={active && subTab === "tef"} locked={locked} revision={revision} />
      )}

      {subTab === "methods" && (
      <section className="bento-card">
        <div className="banking-section-head">
          <div>
            <p className="bento-eyebrow">CADASTROS · MEIOS DE RECEBIMENTO</p>
            <h2>Formas de pagamento, bandeiras e taxas (MDR)</h2>
            <p className="muted">
              Configure modalidades do PDV, taxas por bandeira/parcelas, prazo
              de liquidação (D+N), conta bancária de destino e código fiscal
              SEFAZ (tPag / tBand).
            </p>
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
              <button
                type="button"
                disabled={locked}
                onClick={() => setEditingMethod("new")}
              >
                Nova forma de pagamento
              </button>
            )}
          </div>
        </div>

        <div className="inv-filter-chips" style={{ marginBottom: 12 }}>
          {(
            [
              ["all", `Todas (${methods.length})`],
              [
                "cards",
                `Cartões & Vales (${methods.filter((m) => isCardPaymentType(m.payment_type)).length})`,
              ],
              [
                "instant",
                `Dinheiro & PIX (${methods.filter((m) => m.payment_type === "dinheiro" || m.payment_type === "pix").length})`,
              ],
              [
                "credit",
                `Fiado (${methods.filter((m) => m.payment_type === "fiado").length})`,
              ],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={`inv-filter-chip ${categoryFilter === k ? "active" : ""}`}
              onClick={() => setCategoryFilter(k)}
            >
              {lbl}
            </button>
          ))}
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
        {loading && <p className="muted">Atualizando…</p>}

        <div className="pm-cards-grid">
          {filteredMethods.map((pm) => {
            const sample = calculatePaymentFee(
              10_000,
              pm.default_fee_bps,
              pm.default_fixed_fee_cents,
            );
            const isCard = isCardPaymentType(pm.payment_type);
            return (
              <article
                key={pm.id}
                className={`pm-card ${!pm.active ? "inactive" : ""}`}
              >
                <div className="pm-card-top">
                  <div>
                    <span className="pm-card-type">
                      {PAYMENT_TYPE_LABELS[pm.payment_type]} · tPag{" "}
                      {pm.sefaz_tpag}
                    </span>
                    <h3 className="pm-card-title">{pm.name}</h3>
                  </div>
                  <div className="pm-card-badges">
                    <span
                      className={`inv-status-pill ${
                        pm.integration_mode === "tef"
                          ? "inv-status-ok"
                          : "inv-tone-neutral"
                      }`}
                    >
                      {pm.integration_mode === "tef"
                        ? "TEF"
                        : pm.integration_mode === "pos"
                          ? "POS"
                          : "Direto"}
                    </span>
                    {!pm.active && <span className="badge-muted">Inativa</span>}
                  </div>
                </div>

                <div className="pm-card-metrics">
                  <div>
                    <span>Taxa padrão</span>
                    <strong>{formatBps(pm.default_fee_bps)}</strong>
                    {pm.default_fixed_fee_cents > 0 && (
                      <small className="pm-fixed-fee">
                        +{brl(pm.default_fixed_fee_cents)}
                      </small>
                    )}
                  </div>
                  <div>
                    <span>Liquidação</span>
                    <strong>D+{pm.default_settlement_days}</strong>
                  </div>
                  <div>
                    <span>Líq. em R$ 100</span>
                    <strong>{brl(sample.netCents)}</strong>
                  </div>
                </div>

                <div className="pm-card-meta">
                  <div>
                    <strong>Conta destino:</strong>{" "}
                    {pm.destination_account_name ||
                      (pm.base_method === "dinheiro"
                        ? "Gaveta do caixa"
                        : "Não vinculada")}
                  </div>
                  {pm.acquirer && (
                    <div>
                      <strong>Adquirente:</strong> {pm.acquirer}
                    </div>
                  )}
                  {pm.allows_installments && (
                    <div>
                      <strong>Parcelamento:</strong> até {pm.max_installments}x
                    </div>
                  )}
                  {isCard && pm.rates.length > 0 && (
                    <div className="pm-brand-pills">
                      {pm.rates.slice(0, 4).map((r) => (
                        <span key={r.id} className="pm-brand-pill">
                          {CARD_BRAND_LABELS[r.brand]} {formatBps(r.fee_bps)}
                        </span>
                      ))}
                      {pm.rates.length > 4 && (
                        <span className="pm-brand-pill">
                          +{pm.rates.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {isManager && (
                  <div className="pm-card-actions">
                    {isCard && (
                      <button
                        type="button"
                        className="secondary small"
                        disabled={locked}
                        onClick={() => setRatesTarget(pm)}
                      >
                        Taxas por bandeira ({pm.rates.length})
                      </button>
                    )}
                    <button
                      type="button"
                      className="secondary small"
                      disabled={locked}
                      onClick={() => setEditingMethod(pm)}
                    >
                      Editar
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
      )}

      <PaymentMethodFormModal
        target={editingMethod}
        accounts={accounts}
        locked={locked}
        onClose={() => setEditingMethod(null)}
        submit={submit}
        onSaved={(msg) => {
          setEditingMethod(null);
          notifyAndRefresh(msg);
        }}
      />

      <BrandRatesModal
        method={ratesTarget}
        locked={locked}
        onClose={() => setRatesTarget(null)}
        submit={submit}
        onSaved={(msg) => {
          setRatesTarget(null);
          notifyAndRefresh(msg);
        }}
      />
    </div>
  );
}

function PaymentMethodFormModal({
  target,
  accounts,
  locked,
  onClose,
  submit,
  onSaved,
}: {
  target: PaymentMethodRow | "new" | null;
  accounts: FinancialAccountRow[];
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onSaved: (msg: string) => void;
}) {
  const isNew = target === "new";
  const editing = target && target !== "new" ? target : null;

  const [name, setName] = useState("");
  const [paymentType, setPaymentType] = useState<PaymentType>("debito");
  const [sefazTpag, setSefazTpag] = useState<SefazTpag>("04");
  const [acquirer, setAcquirer] = useState("");
  const [acquirerCnpj, setAcquirerCnpj] = useState("");
  const [destinationAccountId, setDestinationAccountId] = useState("");
  const [integrationMode, setIntegrationMode] =
    useState<IntegrationMode>("pos");
  const [requiresReference, setRequiresReference] = useState(true);
  const [allowsInstallments, setAllowsInstallments] = useState(false);
  const [maxInstallments, setMaxInstallments] = useState("6");
  const [feePct, setFeePct] = useState("1,49");
  const [fixedFee, setFixedFee] = useState("0,00");
  const [settlementDays, setSettlementDays] = useState("1");
  const [sortOrder, setSortOrder] = useState("60");
  const [active, setActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!target) return;
    setErr("");
    if (target === "new") {
      setName("");
      setPaymentType("debito");
      setSefazTpag("04");
      setAcquirer("C6 Pay");
      setAcquirerCnpj("");
      setDestinationAccountId(
        accounts.find((a) => a.type === "conta_corrente")?.id ?? "",
      );
      setIntegrationMode("pos");
      setRequiresReference(true);
      setAllowsInstallments(false);
      setMaxInstallments("1");
      setFeePct("1,49");
      setFixedFee("0,00");
      setSettlementDays("1");
      setSortOrder("60");
      setActive(true);
    } else {
      setName(target.name);
      setPaymentType(target.payment_type);
      setSefazTpag(target.sefaz_tpag);
      setAcquirer(target.acquirer);
      setAcquirerCnpj(target.acquirer_cnpj);
      setDestinationAccountId(target.destination_account_id ?? "");
      setIntegrationMode(target.integration_mode);
      setRequiresReference(target.requires_reference);
      setAllowsInstallments(target.allows_installments);
      setMaxInstallments(String(target.max_installments));
      setFeePct(bpsToInput(target.default_fee_bps));
      setFixedFee(centsToInput(target.default_fixed_fee_cents));
      setSettlementDays(String(target.default_settlement_days));
      setSortOrder(String(target.sort_order));
      setActive(target.active);
    }
  }, [target, accounts]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    setErr("");
    try {
      const defaultFeeBps = parsePercentToBps(feePct);
      const defaultFixedFeeCents = decimal(fixedFee || "0");
      const defaultSettlementDays = Math.max(0, Number(settlementDays) || 0);
      const maxInst = allowsInstallments
        ? Math.min(24, Math.max(1, Number(maxInstallments) || 1))
        : 1;
      const orderNum = Math.max(0, Number(sortOrder) || 100);
      const cleanCnpj = acquirerCnpj.replace(/[^0-9A-Za-z]/g, "").toUpperCase();

      setSubmitting(true);
      if (isNew) {
        const ok = await submit({
          type: "paymentMethod.create",
          name: name.trim(),
          paymentType,
          sefazTpag,
          acquirer: acquirer.trim(),
          acquirerCnpj: cleanCnpj,
          destinationAccountId: destinationAccountId || null,
          integrationMode,
          requiresReference,
          allowsInstallments,
          maxInstallments: maxInst,
          defaultFeeBps,
          defaultFixedFeeCents,
          defaultSettlementDays,
          sortOrder: orderNum,
        });
        if (ok) onSaved(`Forma "${name.trim()}" cadastrada.`);
      } else if (editing) {
        const ok = await submit({
          type: "paymentMethod.update",
          paymentMethodId: editing.id,
          expectedVersion: editing.version,
          name: name.trim(),
          paymentType,
          sefazTpag,
          acquirer: acquirer.trim(),
          acquirerCnpj: cleanCnpj,
          destinationAccountId: destinationAccountId || null,
          integrationMode,
          requiresReference,
          allowsInstallments,
          maxInstallments: maxInst,
          defaultFeeBps,
          defaultFixedFeeCents,
          defaultSettlementDays,
          sortOrder: orderNum,
          active,
        });
        if (ok) onSaved(`Forma "${name.trim()}" atualizada.`);
      }
    } catch (error) {
      setErr(
        error instanceof Error
          ? error.message
          : "Erro ao salvar forma de pagamento.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={!!target}
      title={
        isNew
          ? "Nova forma de pagamento"
          : `Editar · ${editing?.name ?? ""}`
      }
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
            <span>Nome exibido no PDV *</span>
            <input
              required
              maxLength={80}
              placeholder="Ex.: Débito C6 Pay, Crédito C6 Pay, Vale Refeição"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="row">
            <label>
              <span>Modalidade *</span>
              <select
                value={paymentType}
                onChange={(e) => {
                  const next = e.target.value as PaymentType;
                  setPaymentType(next);
                  setSefazTpag(defaultSefazTpag(next));
                  setAllowsInstallments(next === "credito");
                  if (next === "dinheiro" || next === "fiado") {
                    setIntegrationMode("nenhum");
                    setRequiresReference(false);
                    setFeePct("0,00");
                    setSettlementDays("0");
                  }
                }}
              >
                {PAYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {PAYMENT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Código SEFAZ (tPag) *</span>
              <select
                value={sefazTpag}
                onChange={(e) => setSefazTpag(e.target.value as SefazTpag)}
              >
                {SEFAZ_TPAG_CODES.map((c) => (
                  <option key={c} value={c}>
                    {SEFAZ_TPAG_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="row">
            <label>
              <span>Modo de operação</span>
              <select
                value={integrationMode}
                onChange={(e) =>
                  setIntegrationMode(e.target.value as IntegrationMode)
                }
              >
                {INTEGRATION_MODES.map((m) => (
                  <option key={m} value={m}>
                    {INTEGRATION_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Conta bancária de destino</span>
              <select
                value={destinationAccountId}
                onChange={(e) => setDestinationAccountId(e.target.value)}
              >
                <option value="">Sem conta vinculada</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="row">
            <label>
              <span>Adquirente / Maquininha</span>
              <input
                maxLength={60}
                placeholder="Ex.: C6 Pay, Stone, Rede"
                value={acquirer}
                onChange={(e) => setAcquirer(e.target.value)}
              />
            </label>
            <label>
              <span>CNPJ Credenciadora (NFC-e/TEF)</span>
              <input
                maxLength={18}
                placeholder="Opcional (14 dígitos)"
                value={acquirerCnpj}
                onChange={(e) => setAcquirerCnpj(e.target.value)}
              />
            </label>
          </div>
          <div className="row">
            <label>
              <span>Taxa padrão MDR (%)</span>
              <input
                inputMode="decimal"
                value={feePct}
                onChange={(e) => setFeePct(e.target.value)}
              />
            </label>
            <label>
              <span>Taxa fixa (R$)</span>
              <input
                inputMode="decimal"
                value={fixedFee}
                onChange={(e) => setFixedFee(e.target.value)}
              />
            </label>
            <label>
              <span>Prazo (D+N dias)</span>
              <input
                type="number"
                min={0}
                max={365}
                value={settlementDays}
                onChange={(e) => setSettlementDays(e.target.value)}
              />
            </label>
          </div>
          <div className="row">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={allowsInstallments}
                onChange={(e) => setAllowsInstallments(e.target.checked)}
              />
              <span>Permite parcelamento</span>
            </label>
            {allowsInstallments && (
              <label>
                <span>Máx. parcelas</span>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={maxInstallments}
                  onChange={(e) => setMaxInstallments(e.target.value)}
                />
              </label>
            )}
            <label>
              <span>Ordem no PDV</span>
              <input
                type="number"
                min={0}
                max={9999}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
              />
            </label>
          </div>
          {!isNew && (
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
              <span>Forma de pagamento ativa</span>
            </label>
          )}
        </div>
        <div className="window-form-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={locked || submitting}>
            {submitting ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </TaskWindow>
  );
}

type DraftRate = {
  brand: CardBrand;
  minInstallments: string;
  maxInstallments: string;
  feePct: string;
  fixedFee: string;
  settlementDays: string;
};

function BrandRatesModal({
  method,
  locked,
  onClose,
  submit,
  onSaved,
}: {
  method: PaymentMethodRow | null;
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onSaved: (msg: string) => void;
}) {
  const [rows, setRows] = useState<DraftRate[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!method) return;
    setErr("");
    setRows(
      method.rates.map((r) => ({
        brand: r.brand,
        minInstallments: String(r.min_installments),
        maxInstallments: String(r.max_installments),
        feePct: bpsToInput(r.fee_bps),
        fixedFee: centsToInput(r.fixed_fee_cents),
        settlementDays: String(r.settlement_days),
      })),
    );
  }, [method]);

  function addRow() {
    if (!method) return;
    const used = new Set(rows.map((r) => r.brand));
    const nextBrand =
      CARD_BRANDS.find((b) => !used.has(b)) ?? ("visa" as CardBrand);
    setRows((prev) => [
      ...prev,
      {
        brand: nextBrand,
        minInstallments: "1",
        maxInstallments: "1",
        feePct: bpsToInput(method.default_fee_bps),
        fixedFee: "0,00",
        settlementDays: String(method.default_settlement_days),
      },
    ]);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!method) return;
    setErr("");
    try {
      const rates = rows.map((r) => ({
        brand: r.brand,
        minInstallments: Math.max(1, Number(r.minInstallments) || 1),
        maxInstallments: Math.max(1, Number(r.maxInstallments) || 1),
        feeBps: parsePercentToBps(r.feePct),
        fixedFeeCents: decimal(r.fixedFee || "0"),
        settlementDays: Math.max(0, Number(r.settlementDays) || 0),
      }));
      setSubmitting(true);
      const ok = await submit({
        type: "paymentMethod.setRates",
        paymentMethodId: method.id,
        expectedVersion: method.version,
        rates,
      });
      if (ok) onSaved(`Taxas por bandeira de "${method.name}" atualizadas.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Erro ao salvar taxas.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={!!method}
      title={`Taxas por bandeira · ${method?.name ?? ""}`}
      onClose={onClose}
      wide
    >
      {method && (
        <form className="window-form" onSubmit={(e) => void handleSave(e)}>
          <div className="window-form-body">
            <p className="muted">
              Quando a bandeira for informada (automaticamente via TEF ou
              manualmente no PDV), o sistema aplica a taxa abaixo. Caso não haja
              regra específica, usa a taxa padrão (
              <strong>{formatBps(method.default_fee_bps)}</strong> · D+
              {method.default_settlement_days}).
            </p>
            {err && (
              <p className="error" role="alert">
                {err}
              </p>
            )}
            <div className="pm-rates-list">
              {rows.length === 0 && (
                <div className="inv-empty-state">
                  Nenhuma taxa específica por bandeira. Clique em{" "}
                  <strong>Adicionar regra</strong> abaixo para diferenciar Visa,
                  Mastercard, Elo, etc.
                </div>
              )}
              {rows.map((row, idx) => (
                <div className="pm-rate-row" key={idx}>
                  <label>
                    <span>Bandeira</span>
                    <select
                      value={row.brand}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, brand: e.target.value as CardBrand }
                              : x,
                          ),
                        )
                      }
                    >
                      {CARD_BRANDS.map((b) => (
                        <option key={b} value={b}>
                          {CARD_BRAND_LABELS[b]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>De (x)</span>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={row.minInstallments}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, minInstallments: e.target.value }
                              : x,
                          ),
                        )
                      }
                    />
                  </label>
                  <label>
                    <span>Até (x)</span>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={row.maxInstallments}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, maxInstallments: e.target.value }
                              : x,
                          ),
                        )
                      }
                    />
                  </label>
                  <label>
                    <span>Taxa (%)</span>
                    <input
                      inputMode="decimal"
                      value={row.feePct}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, feePct: e.target.value } : x,
                          ),
                        )
                      }
                    />
                  </label>
                  <label>
                    <span>Prazo (D+)</span>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={row.settlementDays}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, settlementDays: e.target.value }
                              : x,
                          ),
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="secondary small"
                    onClick={() =>
                      setRows((prev) => prev.filter((_, i) => i !== idx))
                    }
                  >
                    Remover
                  </button>
                </div>
              ))}
            </div>
            <div>
              <button
                type="button"
                className="secondary"
                onClick={addRow}
              >
                + Adicionar regra de bandeira
              </button>
            </div>
          </div>
          <div className="window-form-actions">
            <button type="button" className="secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" disabled={locked || submitting}>
              {submitting ? "Salvando…" : "Salvar taxas"}
            </button>
          </div>
        </form>
      )}
    </TaskWindow>
  );
}
