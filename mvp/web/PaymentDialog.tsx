import { useEffect, useMemo, useRef, useState } from "react";
import type { Order, State } from "../shared/views.js";
import { totals, paymentTotals, type Payment } from "../shared/domain.js";
import {
  CARD_BRANDS,
  CARD_BRAND_LABELS,
  isCardPaymentType,
  type CardBrand,
  type IntegrationMode,
  type PaymentMethodRow,
  type PaymentType,
} from "../shared/paymentMethods.js";
import type { TefConfigRow, TefTransactionRow } from "../shared/tef.js";
import { api, brl, decimal } from "./api.js";
import { type Submit, type FormHandler } from "./components.js";
import {
  CashReview,
  useCashReview,
  reviewedShiftFields,
} from "./CashReview.js";
import { LookupControl, LookupModal } from "./LookupModal.js";
import { TefReceiptModal, type TefReceiptItem } from "./TefReceiptModal.js";

type PaymentLine = {
  uid: string;
  paymentMethodId?: string;
  method: Payment["method"];
  paymentType?: PaymentType;
  integrationMode: IntegrationMode;
  label: string;
  isCard: boolean;
  allowsInstallments: boolean;
  maxInstallments: number;
  requiresReference: boolean;
  amount: string;
  reference: string;
  brand: CardBrand | "";
  installments: number;
  tefTx?: TefTransactionRow;
};

function centsToInput(cents: number): string {
  return (Math.max(0, cents) / 100).toFixed(2).replace(".", ",");
}

function decimalSafe(raw: string): number {
  try {
    return decimal(raw || "0");
  } catch {
    return 0;
  }
}

const FALLBACK_METHODS: PaymentMethodRow[] = [
  {
    id: "",
    name: "Dinheiro",
    base_method: "dinheiro",
    payment_type: "dinheiro",
    sefaz_tpag: "01",
    acquirer: "",
    acquirer_cnpj: "",
    destination_account_id: null,
    integration_mode: "nenhum",
    requires_reference: false,
    allows_installments: false,
    max_installments: 1,
    default_fee_bps: 0,
    default_fixed_fee_cents: 0,
    default_settlement_days: 0,
    sort_order: 10,
    active: true,
    version: 1,
    rates: [],
  },
  {
    id: "",
    name: "PIX",
    base_method: "pix",
    payment_type: "pix",
    sefaz_tpag: "17",
    acquirer: "",
    acquirer_cnpj: "",
    destination_account_id: null,
    integration_mode: "pos",
    requires_reference: true,
    allows_installments: false,
    max_installments: 1,
    default_fee_bps: 0,
    default_fixed_fee_cents: 0,
    default_settlement_days: 0,
    sort_order: 20,
    active: true,
    version: 1,
    rates: [],
  },
  {
    id: "",
    name: "Cartão",
    base_method: "cartao",
    payment_type: "credito",
    sefaz_tpag: "03",
    acquirer: "",
    acquirer_cnpj: "",
    destination_account_id: null,
    integration_mode: "pos",
    requires_reference: true,
    allows_installments: true,
    max_installments: 6,
    default_fee_bps: 0,
    default_fixed_fee_cents: 0,
    default_settlement_days: 30,
    sort_order: 30,
    active: true,
    version: 1,
    rates: [],
  },
  {
    id: "",
    name: "Fiado",
    base_method: "fiado",
    payment_type: "fiado",
    sefaz_tpag: "05",
    acquirer: "",
    acquirer_cnpj: "",
    destination_account_id: null,
    integration_mode: "nenhum",
    requires_reference: false,
    allows_installments: false,
    max_installments: 1,
    default_fee_bps: 0,
    default_fixed_fee_cents: 0,
    default_settlement_days: 0,
    sort_order: 50,
    active: true,
    version: 1,
    rates: [],
  },
];

export function PaymentDialog({
  quote,
  currentVersion,
  state,
  locked,
  error,
  submit,
  form,
  close,
  hasDraft,
}: {
  quote: Order;
  currentVersion: number;
  state: State;
  locked: boolean;
  error: string;
  submit: Submit;
  form: FormHandler;
  close: () => void;
  hasDraft: () => boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const customerSelectRef = useRef<HTMLSelectElement>(null);
  const [customerLookupOpen, setCustomerLookupOpen] = useState(false);
  const [edited, setEdited] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [availableMethods, setAvailableMethods] =
    useState<PaymentMethodRow[]>(FALLBACK_METHODS);
  const [tefConfig, setTefConfig] = useState<TefConfigRow | null>(null);
  const [tefBusyUid, setTefBusyUid] = useState("");
  const [tefError, setTefError] = useState("");
  const [tefReceipts, setTefReceipts] = useState<TefReceiptItem[]>([]);
  const [discountRaw, setDiscountRaw] = useState("0,00");
  const [service, setService] = useState(false);
  const [customerId, setCustomerId] = useState(quote.customer_id ?? "");
  const [externalConfirmed, setExternalConfirmed] = useState(false);
  const [lines, setLines] = useState<PaymentLine[]>(() => [
    {
      uid: "init-cash",
      method: "dinheiro",
      paymentType: "dinheiro",
      integrationMode: "nenhum",
      label: "Dinheiro",
      isCard: false,
      allowsInstallments: false,
      maxInstallments: 1,
      requiresReference: false,
      amount: centsToInput(totals(quote.items).totalCents),
      reference: "",
      brand: "",
      installments: 1,
    },
  ]);

  const requestClose = () => {
    if (edited) setDiscard(true);
    else close();
  };
  const currentShift = state.shifts.find((s) => !s.closed_at);
  const cash = useCashReview(currentShift);

  useEffect(() => {
    dialog.current?.showModal();
    let mounted = true;
    api<{ config: TefConfigRow }>("tef/config")
      .then((res) => {
        if (mounted) setTefConfig(res.config);
      })
      .catch(() => {});
    api<{ paymentMethods: PaymentMethodRow[] }>("payment-methods")
      .then((res) => {
        if (!mounted || !res.paymentMethods.length) return;
        setAvailableMethods(res.paymentMethods);
        const cashMethod = res.paymentMethods.find(
          (m) => m.base_method === "dinheiro",
        );
        if (cashMethod) {
          setLines((prev) =>
            prev.map((l) =>
              l.uid === "init-cash"
                ? { ...l, paymentMethodId: cashMethod.id, label: cashMethod.name }
                : l,
            ),
          );
        }
      })
      .catch(() => {
        // Fallback padrão já está ativo
      });
    return () => {
      mounted = false;
    };
  }, []);

  const stale = currentVersion !== quote.version;

  const computed = useMemo(() => {
    let amounts = totals(quote.items);
    let paid = 0;
    let change = 0;
    let issue = "";
    let validPayments: Payment[] = [];
    try {
      amounts = totals(quote.items, decimal(discountRaw || "0"), service);
      validPayments = lines
        .map((l) => {
          const amountCents = decimal(l.amount || "0");
          const p: Payment = {
            method: l.method,
            amountCents,
            ...(l.reference.trim() ? { reference: l.reference.trim() } : {}),
            ...(l.paymentMethodId
              ? { paymentMethodId: l.paymentMethodId }
              : {}),
            ...(l.isCard && l.brand ? { brand: l.brand } : {}),
            ...(l.allowsInstallments && l.installments > 1
              ? { installments: l.installments }
              : {}),
            ...(l.tefTx ? { tefTransactionId: l.tefTx.id } : {}),
          };
          return p;
        })
        .filter((p) => p.amountCents > 0);
      paid = validPayments.reduce((sum, p) => sum + p.amountCents, 0);
      change = paymentTotals(amounts.totalCents, validPayments).changeCents;
      const debt =
        validPayments.find((p) => p.method === "fiado")?.amountCents ?? 0;
      if (debt) {
        const customer = state.customers.find((c) => c.id === customerId);
        if (!customer) issue = "Identifique o cliente para fiado.";
        else if (customer.debt_cents + debt > customer.credit_limit_cents)
          issue = "Limite de fiado excedido.";
      }
    } catch (e) {
      issue = (e as Error).message;
    }
    return { amounts, paid, change, issue, validPayments };
  }, [quote.items, discountRaw, service, lines, customerId, state.customers]);

  const tefActive = Boolean(tefConfig && tefConfig.provider !== "disabled");
  const remainingCents = Math.max(0, computed.amounts.totalCents - computed.paid);
  const hasManualExternal = lines.some(
    (l) =>
      (l.method === "cartao" || l.method === "pix") &&
      decimalSafe(l.amount) > 0 &&
      !(tefActive && l.integrationMode === "tef" && l.tefTx),
  );
  const hasUnapprovedTef = lines.some(
    (l) =>
      tefActive &&
      l.integrationMode === "tef" &&
      decimalSafe(l.amount) > 0 &&
      !l.tefTx,
  );
  const authorizedTefLines = lines.filter((l) => Boolean(l.tefTx));
  const hasFiado = lines.some(
    (l) => l.method === "fiado" && decimalSafe(l.amount) > 0,
  );

  async function authorizeLineTef(line: PaymentLine) {
    const amountCents = decimalSafe(line.amount);
    if (amountCents <= 0) {
      setTefError("Informe um valor maior que zero antes de acionar o TEF.");
      return;
    }
    setTefBusyUid(line.uid);
    setTefError("");
    try {
      const preferredType =
        line.paymentType &&
        ["debito", "credito", "pix", "vale_alimentacao", "vale_refeicao"].includes(
          line.paymentType,
        )
          ? (line.paymentType as
              | "debito"
              | "credito"
              | "pix"
              | "vale_alimentacao"
              | "vale_refeicao")
          : undefined;
      const res = await api<{ transaction: TefTransactionRow }>("tef/authorize", {
        orderId: quote.id,
        shiftId: currentShift?.id,
        paymentMethodId: line.paymentMethodId,
        amountCents,
        preferredType,
        installments: line.installments,
        documentNumber: String(quote.order_number),
      });
      const tx = res.transaction;
      if (tx.status !== "authorized_pending_confirm" && tx.status !== "confirmed") {
        setTefError(tx.status_message || "Transação TEF não autorizada.");
        return;
      }
      setLines((prev) =>
        prev.map((l) =>
          l.uid === line.uid
            ? {
                ...l,
                tefTx: tx,
                brand: (tx.card_brand as CardBrand | null) ?? l.brand,
                installments: tx.installments || l.installments,
                reference: tx.nsu_host
                  ? `TEF NSU ${tx.nsu_host}`
                  : tx.auth_code
                    ? `TEF AUT ${tx.auth_code}`
                    : "TEF",
              }
            : l,
        ),
      );
    } catch (e) {
      setTefError(e instanceof Error ? e.message : "Erro ao comunicar com o TEF.");
    } finally {
      setTefBusyUid("");
    }
  }

  async function undoLineTef(line: PaymentLine) {
    if (!line.tefTx) return;
    setTefBusyUid(line.uid);
    setTefError("");
    try {
      await api("tef/undo", {
        transactionId: line.tefTx.id,
        reason: "Desistência / remoção da linha no checkout (NCN)",
      });
      setLines((prev) =>
        prev.map((l) =>
          l.uid === line.uid ? { ...l, tefTx: undefined, reference: "" } : l,
        ),
      );
    } catch (e) {
      setTefError(
        e instanceof Error ? e.message : "Erro ao desfazer transação TEF (NCN).",
      );
    } finally {
      setTefBusyUid("");
    }
  }

  async function discardAndUndoAllTef() {
    setTefError("");
    for (const l of authorizedTefLines) {
      if (l.tefTx) {
        try {
          await api("tef/undo", {
            transactionId: l.tefTx.id,
            reason: "Desistência do recebimento no PDV (NCN)",
          });
        } catch {
          // Mantém visível no banner de pendências do Caixa se PayGo estiver offline
        }
      }
    }
    close();
  }

  function addPaymentMethod(pm: PaymentMethodRow) {
    setEdited(true);
    // Se só existe a linha inicial sem edição manual do usuário, substitui por esta modalidade
    if (
      lines.length === 1 &&
      lines[0].uid === "init-cash" &&
      !edited &&
      pm.base_method !== "dinheiro"
    ) {
      setLines([
        {
          uid: crypto.randomUUID(),
          paymentMethodId: pm.id || undefined,
          method: pm.base_method,
          paymentType: pm.payment_type,
          integrationMode: pm.integration_mode,
          label: pm.name,
          isCard: isCardPaymentType(pm.payment_type),
          allowsInstallments: pm.allows_installments,
          maxInstallments: pm.max_installments,
          requiresReference: pm.requires_reference,
          amount: centsToInput(computed.amounts.totalCents),
          reference: "",
          brand: "",
          installments: 1,
        },
      ]);
      return;
    }
    // Dinheiro e Fiado são únicos: foca/atualiza se já existe
    if (pm.base_method === "dinheiro" || pm.base_method === "fiado") {
      const existing = lines.find((l) => l.method === pm.base_method);
      if (existing) {
        if (remainingCents > 0) {
          setLines((prev) =>
            prev.map((l) =>
              l.uid === existing.uid
                ? {
                    ...l,
                    amount: centsToInput(
                      decimalSafe(l.amount) + remainingCents,
                    ),
                  }
                : l,
            ),
          );
        }
        return;
      }
    }
    setLines((prev) => [
      ...prev,
      {
        uid: crypto.randomUUID(),
        paymentMethodId: pm.id || undefined,
        method: pm.base_method,
        paymentType: pm.payment_type,
        integrationMode: pm.integration_mode,
        label: pm.name,
        isCard: isCardPaymentType(pm.payment_type),
        allowsInstallments: pm.allows_installments,
        maxInstallments: pm.max_installments,
        requiresReference: pm.requires_reference,
        amount: centsToInput(remainingCents),
        reference: "",
        brand: "",
        installments: 1,
      },
    ]);
  }

  function updateLine(uid: string, patch: Partial<PaymentLine>) {
    setEdited(true);
    setLines((prev) =>
      prev.map((l) => {
        if (l.uid !== uid) return l;
        // Transação TEF já autorizada não pode ter valor ou parcelas alterados
        if (l.tefTx) {
          const { amount: _a, installments: _i, ...safePatch } = patch;
          return { ...l, ...safePatch };
        }
        return { ...l, ...patch };
      }),
    );
  }

  function removeLine(uid: string) {
    setEdited(true);
    setLines((prev) => prev.filter((l) => l.uid !== uid));
  }

  return (
    <dialog
      ref={dialog}
      className="payment-dialog"
      aria-labelledby="payment-title"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
    >
      <div className="payment-heading">
        {locked && (
          <p className="task-progress" role="status">
            Aguarde a confirmação do servidor. Se necessário, volte à comanda
            para consultar o pedido pendente.
          </p>
        )}
        <p className="eyebrow">RECEBIMENTO</p>
        <div className="payment-title-row">
          <h2 id="payment-title">
            Mesa {quote.table_number} · Comanda #{quote.order_number}
          </h2>
          <button
            type="button"
            className="window-close"
            aria-label="Fechar recebimento"
            onClick={requestClose}
          >
            ×
          </button>
        </div>
        {discard && (
          <div className="task-discard" role="alert">
            <strong>Descartar os dados deste recebimento?</strong>
            <p>
              Fechar a janela não cancela pagamentos já realizados no
              equipamento externo. Confirmações enviadas permanecem no pedido
              pendente.
            </p>
            <div className="row">
              <button
                type="button"
                className="secondary"
                autoFocus
                onClick={() => setDiscard(false)}
              >
                Continuar recebimento
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => void discardAndUndoAllTef()}
              >
                {authorizedTefLines.length > 0
                  ? `Desfazer ${authorizedTefLines.length} TEF (NCN) e voltar`
                  : "Descartar dados e voltar"}
              </button>
            </div>
          </div>
        )}
        <div className="payment-summary" role="status" aria-live="polite">
          <p>
            Subtotal {brl(computed.amounts.grossCents)} · Desconto{" "}
            {brl(computed.amounts.discountCents)} · Serviço{" "}
            {brl(computed.amounts.serviceCents)}
          </p>
          <strong>Total {brl(computed.amounts.totalCents)}</strong>
          <p>
            Informado {brl(computed.paid)} · Falta {brl(remainingCents)} · Troco{" "}
            {brl(computed.change)}
          </p>
        </div>
      </div>
      <form
        inert={discard}
        onSubmit={form(async () => {
          if (discard || locked || stale || cash.stale)
            throw Error(
              "A conta mudou ou há confirmação pendente. Volte e confira antes de receber.",
            );
          if (hasDraft())
            throw Error(
              "Envie ou descarte explicitamente o rascunho antes de receber.",
            );
          if (computed.issue) throw Error(computed.issue);
          if (hasUnapprovedTef)
            throw Error(
              "Passe todos os pagamentos TEF no PinPad antes de confirmar o recebimento.",
            );
          if (hasManualExternal && !externalConfirmed)
            throw Error(
              "Confirme que o pagamento foi aprovado no equipamento externo.",
            );
          const tefIds = authorizedTefLines
            .map((l) => l.tefTx?.id)
            .filter((x): x is string => Boolean(x));
          if (
            await submit({
              type: "sale.pay",
              ...reviewedShiftFields(cash.review),
              orderId: quote.id,
              expectedVersion: quote.version,
              discountCents: decimal(discountRaw || "0"),
              service,
              ...(customerId ? { customerId } : {}),
              payments: computed.validPayments.map((p) => ({
                method: p.method,
                amountCents: p.amountCents,
                reference: p.reference ?? "",
                ...(p.paymentMethodId
                  ? { paymentMethodId: p.paymentMethodId }
                  : {}),
                ...(p.brand ? { brand: p.brand as CardBrand } : {}),
                ...(p.installments ? { installments: p.installments } : {}),
                ...(p.tefTransactionId
                  ? { tefTransactionId: p.tefTransactionId }
                  : {}),
              })),
            })
          ) {
            if (tefIds.length > 0 && tefConfig?.auto_confirm !== false) {
              try {
                await api("tef/confirm", { transactionIds: tefIds });
              } catch {
                // Fica listado no TefPendingBanner do Caixa para resolução CNF/NCN
              }
            }
            const receipts: TefReceiptItem[] = authorizedTefLines
              .filter(
                (l) =>
                  l.tefTx &&
                  (l.tefTx.receipt_customer || l.tefTx.receipt_merchant),
              )
              .map((l) => ({
                title: `${l.label} · ${brl(l.tefTx!.amount_cents)} · NSU ${l.tefTx!.nsu_host || "-"}`,
                receiptCustomer: l.tefTx!.receipt_customer,
                receiptMerchant: l.tefTx!.receipt_merchant,
              }));
            if (receipts.length > 0 && tefConfig?.print_two_copies !== false) {
              setTefReceipts(receipts);
            } else {
              close();
            }
          }
        })}
      >
        <div className="payment-fields">
          <CashReview
            review={cash.review}
            current={currentShift}
            onReview={cash.confirmCurrent}
            disabled={locked}
          />
          <div className="payment-items">
            {quote.items.map((item, i) => (
              <p key={i}>
                {item.quantityMilli / 1000} × {item.name}
              </p>
            ))}
          </div>

          {/* Desconto e Serviço */}
          <div className="pm-dialog-adjust">
            <label>
              <span>Desconto (R$)</span>
              <input
                name="discount"
                inputMode="decimal"
                value={discountRaw}
                onChange={(e) => {
                  setEdited(true);
                  setDiscountRaw(e.target.value);
                }}
              />
            </label>
            <label className="check">
              <input
                name="service"
                type="checkbox"
                checked={service}
                onChange={(e) => {
                  setEdited(true);
                  setService(e.target.checked);
                }}
              />
              Incluir serviço de 10%
            </label>
          </div>

          {/* Botões rápidos de formas de pagamento */}
          <div className="pm-quick-bar">
            <span className="pm-quick-label">
              {remainingCents > 0 &&
              authorizedTefLines.length > 0 &&
              lines.every((l) => Boolean(l.tefTx))
                ? `Faltam ${brl(remainingCents)} — selecione outra forma de pagamento para completar:`
                : "Adicionar forma de pagamento:"}
            </span>
            <div className="pm-quick-buttons">
              {availableMethods.map((pm) => (
                <button
                  key={pm.id || pm.name}
                  type="button"
                  className="secondary small"
                  disabled={locked}
                  onClick={() => addPaymentMethod(pm)}
                >
                  + {pm.name}
                </button>
              ))}
            </div>
          </div>

          {/* Linhas de recebimento (suporta múltiplos cartões) */}
          <div className="pm-lines-list">
            {lines.length === 0 && (
              <p className="muted">
                Clique em uma forma de pagamento acima para informar o valor.
              </p>
            )}
            {lines.map((line, idx) => (
              <div className="pm-line-card" key={line.uid}>
                <div className="pm-line-head">
                  <strong>{line.label}</strong>
                  <div className="pm-line-head-actions">
                    {remainingCents > 0 && !line.tefTx && (
                      <button
                        type="button"
                        className="ncm-link-btn"
                        onClick={() =>
                          updateLine(line.uid, {
                            amount: centsToInput(
                              decimalSafe(line.amount) + remainingCents,
                            ),
                          })
                        }
                      >
                        Completar {brl(remainingCents)}
                      </button>
                    )}
                    {lines.length > 1 && !line.tefTx && (
                      <button
                        type="button"
                        className="secondary small"
                        onClick={() => removeLine(line.uid)}
                      >
                        Remover
                      </button>
                    )}
                  </div>
                </div>
                <div className="pm-line-fields">
                  <label>
                    <span>Valor (R$)</span>
                    <input
                      autoFocus={idx === 0}
                      inputMode="decimal"
                      value={line.amount}
                      disabled={Boolean(line.tefTx)}
                      onChange={(e) =>
                        updateLine(line.uid, { amount: e.target.value })
                      }
                      required
                    />
                  </label>
                  {(line.method === "cartao" || line.method === "pix") &&
                    !(tefActive && line.integrationMode === "tef") && (
                      <label>
                        <span>
                          {line.method === "pix"
                            ? "Referência / ID PIX *"
                            : "NSU / Autorização *"}
                        </span>
                        <input
                          value={line.reference}
                          placeholder={
                            line.method === "pix"
                              ? "Ex.: comprovante PIX"
                              : "Ex.: NSU ou nº autorização"
                          }
                          required={decimalSafe(line.amount) > 0}
                          onChange={(e) =>
                            updateLine(line.uid, { reference: e.target.value })
                          }
                        />
                      </label>
                    )}
                  {line.isCard && !(tefActive && line.integrationMode === "tef") && (
                    <label>
                      <span>Bandeira (opcional)</span>
                      <select
                        value={line.brand}
                        onChange={(e) =>
                          updateLine(line.uid, {
                            brand: e.target.value as CardBrand | "",
                          })
                        }
                      >
                        <option value="">Padrão (taxa geral)</option>
                        {CARD_BRANDS.map((b) => (
                          <option key={b} value={b}>
                            {CARD_BRAND_LABELS[b]}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {line.allowsInstallments && (
                    <label>
                      <span>Parcelas</span>
                      <select
                        value={line.installments}
                        disabled={Boolean(line.tefTx)}
                        onChange={(e) =>
                          updateLine(line.uid, {
                            installments: Number(e.target.value) || 1,
                          })
                        }
                      >
                        {Array.from(
                          { length: line.maxInstallments },
                          (_, i) => i + 1,
                        ).map((n) => (
                          <option key={n} value={n}>
                            {n}x
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                {tefActive && line.integrationMode === "tef" && (
                  <div
                    className={`tef-line-bar ${line.tefTx ? "" : "pending-auth"}`}
                  >
                    {line.tefTx ? (
                      <>
                        <div className="tef-line-meta">
                          <strong>✓ TEF Aprovado</strong> ·{" "}
                          {line.tefTx.brand_raw || line.label} ·{" "}
                          {line.tefTx.installments}x · NSU{" "}
                          {line.tefTx.nsu_host || "-"} · Aut.{" "}
                          {line.tefTx.auth_code || "-"}
                        </div>
                        <button
                          type="button"
                          className="secondary small"
                          disabled={tefBusyUid !== ""}
                          onClick={() => void undoLineTef(line)}
                        >
                          {tefBusyUid === line.uid
                            ? "Desfazendo…"
                            : "Desfazer (NCN)"}
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="tef-line-meta muted">
                          Modalidade, bandeira e autorização serão preenchidos
                          automaticamente pelo PayGo.
                        </div>
                        <button
                          type="button"
                          className="small"
                          disabled={
                            locked ||
                            tefBusyUid !== "" ||
                            decimalSafe(line.amount) <= 0
                          }
                          onClick={() => void authorizeLineTef(line)}
                        >
                          {tefBusyUid === line.uid
                            ? "Aguardando PinPad / PayGo…"
                            : "Passar no PinPad (TEF)"}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Cliente para fiado */}
          {(hasFiado || customerId) && (
            <label>
              Cliente para fiado
              <LookupControl
                title="Cliente para fiado"
                disabled={locked}
                onOpen={() => setCustomerLookupOpen(true)}
              >
                <select
                  ref={customerSelectRef}
                  name="customer"
                  value={customerId}
                  onChange={(e) => {
                    setEdited(true);
                    setCustomerId(e.target.value);
                  }}
                  required={hasFiado}
                >
                  <option value="">Sem fiado</option>
                  {state.customers
                    .filter((c) => c.active)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · disponível{" "}
                        {brl(c.credit_limit_cents - c.debt_cents)}
                      </option>
                    ))}
                </select>
              </LookupControl>
            </label>
          )}
          <LookupModal
            open={customerLookupOpen}
            title="Consultar cliente para fiado (F2)"
            placeholder="Buscar por nome ou telefone…"
            selectedValue={customerId}
            allowClear
            clearLabel="Sem fiado"
            items={state.customers
              .filter((c) => c.active)
              .map((c) => ({
                value: c.id,
                label: c.name,
                meta: `Disponível ${brl(c.credit_limit_cents - c.debt_cents)}${c.phone ? ` · ${c.phone}` : ""}`,
                searchText: `${c.phone} ${c.email}`,
              }))}
            onSelect={(val) => {
              setEdited(true);
              setCustomerId(val);
            }}
            onClose={() => {
              setCustomerLookupOpen(false);
              requestAnimationFrame(() => customerSelectRef.current?.focus());
            }}
          />

          {tefError && (
            <p role="alert" className="error">
              {tefError}
            </p>
          )}
          {hasManualExternal && (
            <label className="check">
              <input
                type="checkbox"
                checked={externalConfirmed}
                onChange={(e) => setExternalConfirmed(e.target.checked)}
                required
              />{" "}
              Confirmei o pagamento no equipamento externo
            </label>
          )}
          {stale && (
            <p role="alert">
              A conta mudou em outro terminal. Volte à comanda e confira
              novamente.
            </p>
          )}
          {computed.issue && <p className="error">{computed.issue}</p>}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {locked && (
            <p>
              Se houver confirmação pendente, volte à comanda para consultar a
              operação antes de tentar outro recebimento.
            </p>
          )}
        </div>
        <div className="payment-actions">
          <button type="button" className="secondary" onClick={requestClose}>
            Voltar à comanda
          </button>
          <button
            type="submit"
            disabled={
              locked ||
              stale ||
              cash.stale ||
              !!computed.issue ||
              hasUnapprovedTef ||
              tefBusyUid !== ""
            }
          >
            Confirmar recebimento
          </button>
        </div>
      </form>
      <TefReceiptModal
        open={tefReceipts.length > 0}
        receipts={tefReceipts}
        onClose={() => {
          setTefReceipts([]);
          close();
        }}
      />
    </dialog>
  );
}
