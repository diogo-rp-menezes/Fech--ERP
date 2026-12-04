import { useEffect, useState } from "react";
import type { ClosedShiftReport, Report, Shift } from "../shared/views.js";
import { api, brl } from "./api.js";
import { TaskWindow } from "./Workspace.js";

const amount = (cents: number | null) =>
  cents === null ? "Não registrado" : brl(cents);

const movementLabels = [
  ["Fundo inicial", "opening_cents"],
  ["Vendas em dinheiro, líquido de troco", "sales_cash_cents"],
  ["Fiado recebido em dinheiro", "credit_receipts_cash_cents"],
  ["Estornos em dinheiro", "reversal_cash_cents"],
  ["Suprimentos", "supply_cents"],
  ["Sangrias", "withdrawal_cents"],
  ["Outros movimentos", "other_cash_cents"],
  ["Saldo pelos movimentos", "computed_expected_cents"],
] as const;
const closingLabels = [
  ["Esperado no fechamento", "expected_cents"],
  ["Contado", "counted_cents"],
  ["Diferença registrada", "difference_cents"],
  ["Fundo retido", "retained_cents"],
  ["Recolhimento", "remitted_cents"],
] as const;

export function ClosedShiftReconciliation({
  shifts,
}: {
  shifts: ClosedShiftReport[];
}) {
  return (
    <>
      {shifts.length === 0 && (
        <p className="empty">Nenhum caixa fechado nesta data operacional.</p>
      )}
      {shifts.map((shift) => (
        <article className="list-row" key={shift.id}>
          <h3>
            Caixa {shift.id.slice(0, 8)} · {shift.operator_name}
          </h3>
          <p className="muted">
            {new Date(shift.opened_at).toLocaleString("pt-BR")} até{" "}
            {new Date(shift.closed_at).toLocaleString("pt-BR")}
          </p>
          <dl className="financial-totals">
            {closingLabels.map(([label, key]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{amount(shift[key])}</dd>
              </div>
            ))}
          </dl>
          {shift.reason && <p>Justificativa: {shift.reason}</p>}
          {shift.handover && <p>Passagem de turno: {shift.handover}</p>}
          {shift.expected_cents !== null &&
            shift.expected_cents !== shift.computed_expected_cents && (
              <p className="notice">
                O saldo calculado pelos movimentos (
                {brl(shift.computed_expected_cents)}) difere do esperado
                registrado. Confira a origem dos movimentos.
              </p>
            )}
          <details>
            <summary>Ver composição da gaveta</summary>
            <dl className="financial-totals">
              {movementLabels.map(([label, key]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{brl(shift[key])}</dd>
                </div>
              ))}
            </dl>
          </details>
        </article>
      ))}
    </>
  );
}

export function ClosedShiftModal({
  shift,
  onClose,
}: {
  shift: Shift | null;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<ClosedShiftReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!shift) {
      setDetail(null);
      setError("");
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    api<Report>(`reports/daily?date=${shift.business_date}`)
      .then((report) => {
        if (!active) return;
        const found =
          report.closedShifts.find((c) => c.id === shift.id) ?? null;
        if (!found) setError("Conferência deste fechamento não encontrada.");
        setDetail(found);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shift?.id, shift?.business_date]);

  if (!shift) return null;
  return (
    <TaskWindow
      open
      title={`Conferência do caixa ${shift.id.slice(0, 8)}`}
      onClose={onClose}
    >
      {loading && <p className="muted">Carregando composição da gaveta…</p>}
      {error && <p role="alert">{error}</p>}
      {detail && <ClosedShiftReconciliation shifts={[detail]} />}
    </TaskWindow>
  );
}
