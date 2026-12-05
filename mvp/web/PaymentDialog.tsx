import { useEffect, useRef, useState } from "react";
import type { Order, State } from "../shared/views.js";
import { totals, paymentTotals } from "../shared/domain.js";
import { brl, decimal } from "./api.js";
import { field, type Submit, type FormHandler } from "./components.js";
import {
  CashReview,
  useCashReview,
  reviewedShiftFields,
} from "./CashReview.js";
import { LookupControl, LookupModal } from "./LookupModal.js";
const methods = ["dinheiro", "cartao", "pix", "fiado"] as const;
const labels = {
  dinheiro: "Dinheiro recebido (R$)",
  cartao: "Cartão externo (R$)",
  pix: "PIX externo (R$)",
  fiado: "Fiado (R$)",
};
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
  const [edited, setEdited] = useState(false),
    [discard, setDiscard] = useState(false);
  const requestClose = () => {
    if (edited) setDiscard(true);
    else close();
  };
  const currentShift = state.shifts.find((s) => !s.closed_at),
    cash = useCashReview(currentShift);
  const [values, setValues] = useState<Record<string, string>>({
      discount: "0,00",
      dinheiro: "0,00",
      cartao: "0,00",
      pix: "0,00",
      fiado: "0,00",
      customer: quote.customer_id ?? "",
    }),
    [service, setService] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const stale = currentVersion !== quote.version;
  let amounts = totals(quote.items),
    paid = 0,
    change = 0,
    issue = "";
  try {
    amounts = totals(quote.items, decimal(values.discount || "0"), service);
    const payments = methods
      .map((method) => ({
        method,
        amountCents: decimal(values[method] || "0"),
        reference: values["ref_" + method] ?? "",
      }))
      .filter((p) => p.amountCents > 0);
    paid = payments.reduce((sum, p) => sum + p.amountCents, 0);
    change = paymentTotals(amounts.totalCents, payments).changeCents;
    const debt = payments.find((p) => p.method === "fiado")?.amountCents ?? 0;
    if (debt) {
      const customer = state.customers.find((c) => c.id === values.customer);
      if (!customer) issue = "Identifique o cliente para fiado.";
      else if (customer.debt_cents + debt > customer.credit_limit_cents)
        issue = "Limite de fiado excedido.";
    }
  } catch (e) {
    issue = (e as Error).message;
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
              <button type="button" className="danger" onClick={close}>
                Descartar dados e voltar
              </button>
            </div>
          </div>
        )}
        <div className="payment-summary" role="status" aria-live="polite">
          <p>
            Subtotal {brl(amounts.grossCents)} · Desconto{" "}
            {brl(amounts.discountCents)} · Serviço {brl(amounts.serviceCents)}
          </p>
          <strong>Total {brl(amounts.totalCents)}</strong>
          <p>
            Informado {brl(paid)} · Falta{" "}
            {brl(Math.max(0, amounts.totalCents - paid))} · Troco {brl(change)}
          </p>
        </div>
      </div>
      <form
        inert={discard}
        onInput={(e) => {
          setEdited(true);
          const data = new FormData(e.currentTarget);
          setValues(
            Object.fromEntries([...data].map(([k, v]) => [k, String(v)])),
          );
          setService(data.get("service") === "on");
        }}
        onSubmit={form(async (d) => {
          if (discard || locked || stale || cash.stale)
            throw Error(
              "A conta mudou ou há confirmação pendente. Volte e confira antes de receber.",
            );
          if (hasDraft())
            throw Error(
              "Envie ou descarte explicitamente o rascunho antes de receber.",
            );
          if (issue) throw Error(issue);
          const payments = methods
            .map((method) => ({
              method,
              amountCents: decimal(d.get(method) || "0"),
              reference: String(d.get("ref_" + method) ?? ""),
            }))
            .filter((p) => p.amountCents > 0);
          if (
            await submit({
              type: "sale.pay",
              ...reviewedShiftFields(cash.review),
              orderId: quote.id,
              expectedVersion: quote.version,
              discountCents: decimal(d.get("discount") || "0"),
              service: d.get("service") === "on",
              ...(d.get("customer")
                ? { customerId: String(d.get("customer")) }
                : {}),
              payments,
            })
          )
            close();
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
          <div className="payment-grid">
            {field("Desconto em reais", "discount", "text", "0,00")}
            <label className="check">
              <input name="service" type="checkbox" /> Incluir serviço de 10%
              sobre subtotal
            </label>
            {methods.map((method) => (
              <label key={method}>
                {labels[method]}
                <input
                  autoFocus={method === "dinheiro"}
                  name={method}
                  defaultValue="0,00"
                  inputMode="decimal"
                  required
                />
              </label>
            ))}
            {(["cartao", "pix"] as const).map((method) => (
              <label key={method}>
                Referência externa{" "}
                {method === "cartao" ? "do cartão" : "do PIX"}
                <input
                  name={"ref_" + method}
                  required={decimalSafe(values[method]) > 0}
                />
              </label>
            ))}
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
                  value={values.customer ?? quote.customer_id ?? ""}
                  onChange={(e) => {
                    setEdited(true);
                    setValues((prev) => ({
                      ...prev,
                      customer: e.target.value,
                    }));
                  }}
                  required={decimalSafe(values.fiado) > 0}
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
            <LookupModal
              open={customerLookupOpen}
              title="Consultar cliente para fiado (F2)"
              placeholder="Buscar por nome ou telefone…"
              selectedValue={values.customer ?? quote.customer_id ?? ""}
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
                setValues((prev) => ({ ...prev, customer: val }));
              }}
              onClose={() => {
                setCustomerLookupOpen(false);
                requestAnimationFrame(() => customerSelectRef.current?.focus());
              }}
            />
          </div>
          {(decimalSafe(values.cartao) > 0 || decimalSafe(values.pix) > 0) && (
            <label className="check">
              <input type="checkbox" required /> Confirmei o pagamento no
              equipamento externo
            </label>
          )}
          <p>
            Cartão e PIX são confirmados externamente. Dinheiro informado inclui
            o troco.
          </p>
          {stale && (
            <p role="alert">
              A conta mudou em outro terminal. Volte à comanda e confira
              novamente.
            </p>
          )}
          {issue && <p className="error">{issue}</p>}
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
            disabled={discard || locked || stale || cash.stale || !!issue}
          >
            Confirmar recebimento
          </button>
        </div>
      </form>
    </dialog>
  );
}
function decimalSafe(value: string | undefined) {
  try {
    return decimal(value || "0");
  } catch {
    return 0;
  }
}
