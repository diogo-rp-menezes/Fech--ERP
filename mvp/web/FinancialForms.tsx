import { WorkspaceForm } from "./Workspace.js";
import { useState } from "react";
import type { Shift, Sale } from "../shared/views.js";
import { field, type Submit, type FormHandler } from "./components.js";
import { decimal } from "./api.js";
import {
  CashReview,
  useCashReview,
  reviewedShiftFields,
} from "./CashReview.js";
type Props = {
  shift: Shift | undefined;
  locked: boolean;
  submit: Submit;
  form: FormHandler;
};
export function CashMovementForm({ shift, locked, submit, form }: Props) {
  const cash = useCashReview(shift),
    [complete, setComplete] = useState(false);
  if (complete)
    return (
      <div>
        <p role="status">Movimento registrado.</p>
        <button
          type="button"
          className="secondary"
          disabled={locked || !shift}
          onClick={() => {
            cash.confirmCurrent();
            setComplete(false);
          }}
        >
          Novo movimento
        </button>
      </div>
    );
  return (
    <WorkspaceForm
      onSubmit={form(async (d) => {
        if (cash.stale)
          throw Error(
            "Confira o caixa atualizado antes de registrar o movimento.",
          );
        if (
          await submit({
            type: "cash.move",
            ...reviewedShiftFields(cash.review),
            kind: d.get("kind") as "sangria" | "suprimento",
            amountCents: decimal(d.get("amount")),
            reason: String(d.get("reason")),
          })
        )
          setComplete(true);
      })}
    >
      <CashReview
        review={cash.review}
        current={shift}
        onReview={cash.confirmCurrent}
        disabled={locked}
      />
      <label>
        Movimento
        <select name="kind">
          <option value="sangria">Sangria</option>
          <option value="suprimento">Suprimento</option>
        </select>
      </label>
      {field("Valor em reais", "amount")}
      {field("Motivo", "reason")}
      <button disabled={locked || cash.stale}>Registrar movimento</button>
    </WorkspaceForm>
  );
}
export function ReversalForm({
  sale,
  shift,
  locked,
  submit,
  form,
}: Props & { sale: Sale }) {
  const cash = useCashReview(shift),
    sameShift = shift?.id === sale.shift_id,
    creditReceivedCents = sale.credit_cents - sale.credit_remaining_cents,
    isException = !sameShift || creditReceivedCents > 0;
  return (
    <WorkspaceForm
      onSubmit={form(async (d) => {
        if (cash.stale || !shift)
          throw Error("Confira o caixa atual aberto antes de confirmar.");
        if (isException) {
          await submit({
            type: "sale.compensate",
            ...reviewedShiftFields(cash.review),
            saleId: sale.id,
            reason: String(d.get("reason")),
            returnStock: d.get("returnStock") === "on",
            ...(creditReceivedCents > 0
              ? {
                  creditRefundMethod: String(d.get("creditRefundMethod")) as
                    | "dinheiro"
                    | "externo",
                }
              : {}),
            externalRefundReference: String(d.get("refund") ?? ""),
          });
          return;
        }
        await submit({
          type: "sale.reverse",
          ...reviewedShiftFields(cash.review),
          saleId: sale.id,
          reason: String(d.get("reason")),
          returnStock: d.get("returnStock") === "on",
          externalRefundReference: String(d.get("refund") ?? ""),
        });
      })}
    >
      <CashReview
        review={cash.review}
        current={shift}
        onReview={cash.confirmCurrent}
        disabled={locked}
      />
      {!sameShift && (
        <p className="notice">
          Turno original fechado: será registrado um evento compensatório no
          turno atual aberto, preservando o fechamento anterior (somente
          Gerente).
        </p>
      )}
      {creditReceivedCents > 0 && (
        <>
          <p className="notice">
            Esta venda já teve fiado recebido. Escolha como a parcela recebida
            será restituída ao cliente.
          </p>
          <label>
            Restituição do fiado já recebido
            <select name="creditRefundMethod" defaultValue="dinheiro">
              <option value="dinheiro">Dinheiro (sai da gaveta atual)</option>
              <option value="externo">
                Externo (PIX/transferência com referência)
              </option>
            </select>
          </label>
        </>
      )}
      {field("Motivo do estorno e restituição externa", "reason")}
      {field(
        "Referência da restituição externa (cartão/PIX)",
        "refund",
        "text",
        "",
        false,
      )}
      <label className="check">
        <input name="returnStock" type="checkbox" /> Revenda retornou
        fisicamente ao estoque
      </label>
      <button className="danger" disabled={locked || cash.stale || !shift}>
        {isException ? "Confirmar estorno compensatório" : "Confirmar estorno"}
      </button>
    </WorkspaceForm>
  );
}

export function ShiftCloseForm({ shift, locked, submit, form }: Props) {
  const [review, setReview] = useState(shift);
  if (!review) return <p>Abra o caixa antes de contar.</p>;
  return (
    <>
      <p>
        Turno contado:{" "}
        <strong>
          {review.id.slice(0, 8)} · {review.operator_name}
        </strong>
      </p>
      {(!shift ||
        shift.id !== review.id ||
        shift.version !== review.version) && (
        <p role="status" className="notice">
          O caixa mudou. Confira o turno atual e inicie uma nova contagem.
        </p>
      )}
      <WorkspaceForm
        onSubmit={form(async (d, f) => {
          await submit({
            type: "shift.close",
            shiftId: f.dataset.expectedShiftId ?? review.id,
            expectedVersion: Number(
              f.dataset.expectedVersion ?? review.version,
            ),
            countedCents: decimal(d.get("counted")),
            retainedCents: decimal(d.get("retained")),
            reason: String(d.get("reason")),
            handover: String(d.get("handover")),
          });
        })}
      >
        <p>
          Conte o dinheiro da gaveta. O valor esperado será mostrado após a
          confirmação. Comandas abertas serão preservadas.
        </p>
        <label>
          Dinheiro contado em reais
          <input
            name="counted"
            required
            onFocus={(e) => {
              e.currentTarget.form!.dataset.expectedShiftId ??= review.id;
              e.currentTarget.form!.dataset.expectedVersion ??= String(
                review.version,
              );
            }}
          />
        </label>
        <button
          type="button"
          className="secondary"
          onClick={(e) => {
            if (!shift) return;
            setReview({ ...shift });
            const f = e.currentTarget.form!;
            f.dataset.expectedShiftId = shift.id;
            f.dataset.expectedVersion = String(shift.version);
            const input = f.elements.namedItem("counted") as HTMLInputElement;
            input.value = "";
            input.focus();
          }}
        >
          Iniciar nova contagem
        </button>
        {field(
          "Justificativa de diferença, se houver",
          "reason",
          "text",
          "",
          false,
        )}
        {field(
          "Passagem para o próximo operador",
          "handover",
          "text",
          "",
          false,
        )}
        {field(
          "Fundo que fica para o próximo turno em reais",
          "retained",
          "text",
          "0,00",
        )}
        <p>
          O restante do dinheiro contado será registrado como recolhimento. O
          próximo operador deve conferir o fundo recebido.
        </p>
        <button disabled={locked || !shift}>Confirmar fechamento</button>
      </WorkspaceForm>
    </>
  );
}
