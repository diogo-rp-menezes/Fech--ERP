import type { Report } from "../shared/views.js";
import { Panel } from "./components.js";
import { brl } from "./api.js";
const labels = {
  dinheiro: "Dinheiro",
  cartao: "Cartão externo",
  pix: "PIX externo",
  fiado: "Fiado novo",
};
export function DailyReconciliation({ report }: { report: Report }) {
  return (
    <div className="financial-reconciliation">
      <Panel title="Conferência dos recebimentos">
        <dl className="financial-totals">
          <div>
            <dt>Total recebido</dt>
            <dd>{brl(report.summary.receivedCents)}</dd>
          </div>
          <div>
            <dt>Fiado recebido</dt>
            <dd>{brl(report.summary.creditReceiptsCents)}</dd>
          </div>
          <div>
            <dt>Fiado novo a receber</dt>
            <dd>{brl(report.summary.newCreditCents)}</dd>
          </div>
        </dl>
        <p>
          Recebimentos de fiado quitam dívidas e não aumentam as vendas do dia.
          Fiado novo continua a receber.
        </p>
        <p className="table-hint">
          Deslize a tabela para ver todas as colunas.
        </p>
        <div
          className="table-scroll"
          role="region"
          tabIndex={0}
          aria-label="Composição por forma, com rolagem horizontal"
        >
          <table className="reconciliation-table">
            <caption>Valores por forma de recebimento</caption>
            <thead>
              <tr>
                <th scope="col">Forma</th>
                <th scope="col">Nas vendas (líquido de troco)</th>
                <th scope="col">Fiado recebido</th>
                <th scope="col">Total recebido</th>
              </tr>
            </thead>
            <tbody>
              {(["dinheiro", "cartao", "pix"] as const).map((method) => (
                <tr key={method}>
                  <th scope="row">{labels[method]}</th>
                  <td>{brl(report.summary.salesByMethod[method])}</td>
                  <td>{brl(report.summary.receiptsByMethod[method])}</td>
                  <td>{brl(report.summary.receivedByMethod[method])}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td>
                  {brl(
                    report.summary.totalCents - report.summary.newCreditCents,
                  )}
                </td>
                <td>{brl(report.summary.creditReceiptsCents)}</td>
                <td>{brl(report.summary.receivedCents)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p>
          <strong>
            Fiado novo nas vendas: {brl(report.summary.newCreditCents)}
          </strong>
        </p>
        <p className="muted">
          Totais excluem vendas estornadas. Recebimentos e referências de
          cartão/PIX são registros manuais e precisam ser conferidos com os
          comprovantes externos. Sangrias, suprimentos e fundo inicial são
          conferidos no Caixa.
        </p>
      </Panel>
      {report.adjustments.length > 0 && (
        <Panel title="Ajustes e estornos pós-fechamento">
          {report.adjustments.map((adj) => (
            <article className="sale" key={adj.id}>
              <strong>
                {adj.kind === "estorno_com_fiado_recebido"
                  ? "Estorno com fiado recebido"
                  : "Estorno pós-fechamento"}{" "}
                · Venda {brl(adj.sale_total_cents)}
              </strong>
              <p>
                Registrado por {adj.actor_name} · Saída de gaveta{" "}
                {brl(adj.cash_refund_cents)} · Fiado cancelado{" "}
                {brl(adj.credit_cancelled_cents)} · Fiado restituído{" "}
                {brl(adj.credit_refunded_cents)}
                {adj.credit_refund_method
                  ? ` (${adj.credit_refund_method})`
                  : ""}
              </p>
              <p className="muted">
                Turno original {adj.original_shift_id.slice(0, 8)} preservado ·
                Compensado no turno {adj.adjustment_shift_id.slice(0, 8)} ·{" "}
                {adj.reason}
              </p>
            </article>
          ))}
        </Panel>
      )}
      <Panel title="Fiado recebido nesta data">
        <div className="row-actions">
          <a
            className="button secondary"
            href={`/v1/reports/daily?date=${report.date}&format=receipts-csv`}
            download={`fecho-recebimentos-${report.date}.csv`}
          >
            Recebimentos (CSV)
          </a>
          <a
            className="button secondary"
            href={`/v1/reports/daily?date=${report.date}&format=shifts-csv`}
            download={`fecho-turnos-${report.date}.csv`}
          >
            Turnos fechados (CSV)
          </a>
          <a
            className="button secondary"
            href={`/v1/reports/daily?date=${report.date}&format=package`}
            download={`fecho-pacote-diario-${report.date}.json`}
          >
            Pacote diário verificável (JSON + SHA-256)
          </a>
        </div>
        {report.receipts.map((r) => (
          <article className="sale" key={r.id}>
            <div className="row">
              <strong>{r.customer_name}</strong>
              <b>{brl(r.amount_cents)}</b>
              <span>{labels[r.method]}</span>
            </div>
            <p>
              Recebimento {r.id.slice(0, 8)} · Caixa {r.shift_id.slice(0, 8)} ·{" "}
              {new Date(r.created_at).toLocaleString("pt-BR")}
            </p>
            {r.reference && <p>Referência externa: {r.reference}</p>}
            <p>
              Abatimentos:{" "}
              {r.allocations
                .map(
                  (a) =>
                    `venda ${a.saleId.slice(0, 8)} (${brl(a.amountCents)})`,
                )
                .join(" · ")}
            </p>
          </article>
        ))}
        {!report.receipts.length && (
          <p className="empty">Nenhum recebimento de fiado nesta data.</p>
        )}
      </Panel>
    </div>
  );
}
export function SaleReceipts({ sale }: { sale: Report["sales"][number] }) {
  return (
    <div className="sale-payments">
      <p>
        Mesa {sale.snapshot.tableNumber} · Comanda{" "}
        {sale.snapshot.orderNumber ?? "—"} · Caixa {sale.shift_id.slice(0, 8)} ·{" "}
        {new Date(sale.created_at).toLocaleString("pt-BR")}
      </p>
      {sale.payments.map((p) => (
        <p key={p.method}>
          {labels[p.method]}: {brl(p.amountCents)}
          {p.reference && <> · Referência: {p.reference}</>}
        </p>
      ))}
      {sale.change_cents > 0 && (
        <p>
          Troco: {brl(sale.change_cents)} · Dinheiro líquido na venda:{" "}
          {brl(sale.cash_cents)}
        </p>
      )}
    </div>
  );
}
