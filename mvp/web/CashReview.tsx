import { useState } from "react";
import type { Shift } from "../shared/views.js";
import { formatDateBr } from "./api.js";
export function reviewedShiftFields(shift: Shift | undefined) {
  if (!shift) throw Error("Abra o caixa antes de confirmar valores.");
  return { shiftId: shift.id, expectedShiftVersion: shift.version };
}
export function useCashReview(current: Shift | undefined) {
  const [review, setReview] = useState<Shift | undefined>(() =>
    current ? { ...current } : undefined,
  );
  const stale =
    !review || review.id !== current?.id || review.version !== current?.version;
  return {
    review,
    stale,
    confirmCurrent: () => setReview(current ? { ...current } : undefined),
  };
}
export function CashReview({
  review,
  current,
  onReview,
  disabled,
}: {
  review: Shift | undefined;
  current: Shift | undefined;
  onReview: () => void;
  disabled: boolean;
}) {
  const stale =
    !review || review.id !== current?.id || review.version !== current?.version;
  return (
    <div className={"cash-review" + (stale ? " cash-review-stale" : "")}>
      {review && (
        <p>
          <strong>Caixa conferido · {review.id.slice(0, 8)}</strong>
          <br />
          {review.operator_name} · data operacional {formatDateBr(review.business_date)}
        </p>
      )}
      {!current ? (
        <p role="status">
          Não há caixa aberto. Abra um turno antes de confirmar valores.
        </p>
      ) : stale ? (
        <>
          <p role="status">
            O caixa mudou desde a conferência. Confira o turno atual antes de
            confirmar.
          </p>
          <p>
            Caixa atual:{" "}
            <strong>
              {current.id.slice(0, 8)} · {current.operator_name}
            </strong>{" "}
            · {formatDateBr(current.business_date)}
          </p>
          <button
            type="button"
            className="secondary"
            disabled={disabled}
            onClick={onReview}
          >
            Conferir caixa atualizado
          </button>
        </>
      ) : (
        <small>Esta confirmação será registrada neste turno.</small>
      )}
    </div>
  );
}
