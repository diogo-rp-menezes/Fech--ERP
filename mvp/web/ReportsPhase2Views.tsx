import type {
  AuditTrailReportResponse,
  InventoryCutoffReportResponse,
  PayablesAgingReportResponse,
  PaymentReconciliationReportResponse,
  ProductionOrdersReportResponse,
  PurchasesCostReportResponse,
  RecipesReportResponse,
  SalesHourlyOperatorReportResponse,
  ShiftPerformanceReportResponse,
  StockMovementsReportResponse,
  SuppliersReportResponse,
  TeamTerminalsReportResponse,
} from "../shared/reports.js";
import { brl, formatDateBr } from "./api.js";
import { actionLabel } from "./labels.js";
import {
  BarTrendChart,
  HorizontalDistributionChart,
} from "./ReportCharts.js";

export type Phase2ReportPayload =
  | RecipesReportResponse
  | TeamTerminalsReportResponse
  | SuppliersReportResponse
  | PayablesAgingReportResponse
  | ProductionOrdersReportResponse
  | PaymentReconciliationReportResponse
  | ShiftPerformanceReportResponse
  | StockMovementsReportResponse
  | PurchasesCostReportResponse
  | SalesHourlyOperatorReportResponse
  | InventoryCutoffReportResponse
  | AuditTrailReportResponse;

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

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR");
}

function KpiGrid({
  items,
}: {
  items: Array<{ label: string; value: string; note?: string }>;
}) {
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

export function ReportPhase2Content({ data }: { data: Phase2ReportPayload }) {
  switch (data.reportId) {
    case "recipes":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Produtos Preparados", value: String(data.summary.preparedProductsCount) },
              { label: "Linhas de Ficha", value: String(data.summary.recipeLinesCount) },
              { label: "Insumos Sem Custo", value: String(data.summary.zeroCostComponentsCount) },
              { label: "Insumos Inativos", value: String(data.summary.inactiveComponentsCount) },
            ]}
          />
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Cód.</th>
                    <th>Preparado</th>
                    <th className="num">Preço</th>
                    <th>Insumo</th>
                    <th className="num">Qtd.</th>
                    <th>Un</th>
                    <th className="num">Custo Linha</th>
                    <th className="num">Custo Ficha</th>
                    <th className="num">Margem</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r, i) => (
                    <tr key={`${r.productId}-${r.componentCode}-${i}`}>
                      <td>{r.productCode}</td>
                      <td><strong>{r.productName}</strong></td>
                      <td className="num">{brl(r.productPriceCents)}</td>
                      <td>
                        {r.componentName}
                        {!r.componentActive && (
                          <span className="report-badge-danger"> Inativo</span>
                        )}
                      </td>
                      <td className="num">{fmtMilli(r.quantityMilli)}</td>
                      <td>{r.componentUnit}</td>
                      <td className="num">{brl(r.lineCostCents)}</td>
                      <td className="num">{brl(r.recipeTotalCostCents)}</td>
                      <td className="num">{fmtPct(r.marginPct)}</td>
                    </tr>
                  ))}
                  {!data.rows.length && (
                    <tr>
                      <td colSpan={9} className="empty">
                        Nenhuma ficha técnica cadastrada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "team-terminals":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Usuários", value: String(data.summary.totalUsers) },
              { label: "Usuários Ativos", value: String(data.summary.activeUsers) },
              { label: "Terminais", value: String(data.summary.totalTerminals) },
              { label: "Terminais Ativos", value: String(data.summary.activeTerminals) },
            ]}
          />
          <div className="bento-card reports-table-card">
            <div className="bento-card-head">
              <h3>Usuários e Perfis</h3>
              <span className="muted">{data.users.length} usuário(s)</span>
            </div>
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>Usuário</th>
                    <th>Perfil</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.name}</strong></td>
                      <td className="mono">@{u.username}</td>
                      <td>{u.role}</td>
                      <td>
                        <span className={u.active ? "nfce-badge-ok" : "badge-muted"}>
                          {u.active ? "Ativo" : "Inativo"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="bento-card reports-table-card">
            <div className="bento-card-head">
              <h3>Terminais Autorizados</h3>
              <span className="muted">{data.terminals.length} terminal(is)</span>
            </div>
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Terminal</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.terminals.map((t) => (
                    <tr key={t.id}>
                      <td><strong>{t.name}</strong></td>
                      <td>
                        <span className={t.active ? "nfce-badge-ok" : "badge-muted"}>
                          {t.active ? "Ativo" : "Inativo"}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!data.terminals.length && (
                    <tr>
                      <td colSpan={2} className="empty">
                        Nenhum terminal cadastrado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "suppliers":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Fornecedores", value: String(data.summary.totalSuppliers) },
              { label: "Notas Importadas", value: String(data.summary.totalNotes) },
              { label: "Total Comprado", value: brl(data.summary.totalPurchasedCents) },
              {
                label: "Ticket Médio/Nota",
                value: brl(
                  data.summary.totalNotes > 0
                    ? Math.round(data.summary.totalPurchasedCents / data.summary.totalNotes)
                    : 0,
                ),
              },
            ]}
          />
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Fornecedor</th>
                    <th>CNPJ</th>
                    <th className="num">Notas</th>
                    <th className="num">Itens</th>
                    <th className="num">Total Comprado</th>
                    <th>1ª Compra</th>
                    <th>Última Compra</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.issuerCnpj}>
                      <td><strong>{r.supplierName}</strong></td>
                      <td className="mono">{r.issuerCnpj}</td>
                      <td className="num">{r.notesCount}</td>
                      <td className="num">{r.linesCount}</td>
                      <td className="num"><strong>{brl(r.totalPurchasedCents)}</strong></td>
                      <td>{formatDateBr(r.firstIssuedDate)}</td>
                      <td>{formatDateBr(r.lastIssuedDate)}</td>
                    </tr>
                  ))}
                  {!data.rows.length && (
                    <tr>
                      <td colSpan={7} className="empty">
                        Nenhuma nota fiscal de entrada importada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "payment-reconciliation":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Total Recebido", value: brl(data.summary.totalReceivedCents) },
              { label: "Dinheiro Líquido", value: brl(data.summary.totalCashInCents) },
              {
                label: "Cartão + Pix",
                value: brl(data.summary.totalCardCents + data.summary.totalPixCents),
                note: `Cartão ${brl(data.summary.totalCardCents)} · Pix ${brl(data.summary.totalPixCents)}`,
              },
              {
                label: "Fiado Novo / Recebido",
                value: brl(data.summary.totalNewCreditCents),
                note: `Recebido: ${brl(data.summary.totalCreditReceiptsCents)}`,
              },
            ]}
          />
          <div className="bento-card">
            <HorizontalDistributionChart
              title="Recebimentos Consolidados por Meio"
              items={[
                { label: "Dinheiro Líquido", value: Math.max(0, data.summary.totalCashInCents), tone: "primary" },
                { label: "Cartão", value: data.summary.totalCardCents, tone: "primary" },
                { label: "Pix", value: data.summary.totalPixCents, tone: "warn" },
                { label: "Fiado Novo (A Receber)", value: data.summary.totalNewCreditCents, tone: "muted" },
              ]}
            />
          </div>
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th className="num">Vendas Din.</th>
                    <th className="num">Fiado Din.</th>
                    <th className="num">Ajustes</th>
                    <th className="num">Líq. Dinheiro</th>
                    <th className="num">Cartão</th>
                    <th className="num">Pix</th>
                    <th className="num">Fiado Novo</th>
                    <th className="num">Total Recebido</th>
                  </tr>
                </thead>
                <tbody>
                  {data.days.map((d) => (
                    <tr key={d.date}>
                      <td><strong>{formatDateBr(d.date)}</strong></td>
                      <td className="num">{brl(d.salesCashCents)}</td>
                      <td className="num">{brl(d.receiptsCashCents)}</td>
                      <td className="num">{brl(d.adjustmentsCashCents)}</td>
                      <td className="num">{brl(d.totalCashInCents)}</td>
                      <td className="num">{brl(d.totalCardCents)}</td>
                      <td className="num">{brl(d.totalPixCents)}</td>
                      <td className="num">{brl(d.salesCreditCents)}</td>
                      <td className="num"><strong>{brl(d.totalReceivedCents)}</strong></td>
                    </tr>
                  ))}
                  {!data.days.length && (
                    <tr>
                      <td colSpan={9} className="empty">
                        Sem movimentações financeiras neste período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "shift-performance":
      return (
        <>
          <KpiGrid
            items={[
              {
                label: "Turnos Fechados",
                value: String(data.summary.closedShiftsCount),
                note: `${data.summary.conferredShiftsCount} conferido(s)`,
              },
              { label: "Sem Divergência", value: String(data.summary.exactShiftsCount) },
              {
                label: "Diferença Líquida",
                value: brl(data.summary.netDifferenceCents),
                note: `${data.summary.shortageShiftsCount} falta(s) · ${data.summary.surplusShiftsCount} sobra(s)`,
              },
              { label: "Total Recolhido", value: brl(data.summary.totalRemittedCents) },
            ]}
          />
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Operador</th>
                    <th className="num">Abertura</th>
                    <th className="num">Esperado</th>
                    <th className="num">Contado</th>
                    <th className="num">Diferença</th>
                    <th className="num">Sangrias</th>
                    <th className="num">Recolhido</th>
                    <th>Conferência</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.shiftId}>
                      <td>{formatDateBr(r.businessDate)}</td>
                      <td><strong>{r.operatorName}</strong></td>
                      <td className="num">{brl(r.openingCents)}</td>
                      <td className="num">{brl(r.expectedCents)}</td>
                      <td className="num">{brl(r.countedCents)}</td>
                      <td className="num">
                        <span
                          className={
                            r.differenceCents === 0
                              ? "nfce-badge-ok"
                              : r.differenceCents < 0
                                ? "report-badge-danger"
                                : "report-badge-warn"
                          }
                        >
                          {brl(r.differenceCents)}
                        </span>
                      </td>
                      <td className="num">{brl(r.withdrawalCents)}</td>
                      <td className="num">{brl(r.remittedCents)}</td>
                      <td>{r.conferenceStatus}</td>
                    </tr>
                  ))}
                  {!data.rows.length && (
                    <tr>
                      <td colSpan={9} className="empty">
                        Nenhum turno fechado neste período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "stock-movements":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Movimentações", value: String(data.summary.totalMovements) },
              { label: "Valor de Entradas", value: brl(data.summary.inValueCents) },
              { label: "Valor de Saídas", value: brl(data.summary.outValueCents) },
              { label: "Ajustes / Perdas", value: String(data.summary.adjustmentsCount) },
            ]}
          />
          {data.byKind.length > 0 && (
            <div className="bento-card">
              <HorizontalDistributionChart
                title="Ocorrências por Tipo de Movimento"
                formatValue={(v) => `${v} mov.`}
                items={data.byKind.map((k) => ({
                  label: k.kind,
                  value: k.count,
                  tone:
                    k.kind === "perda" || k.kind === "quebra"
                      ? "danger"
                      : k.kind === "ajuste"
                        ? "warn"
                        : "primary",
                }))}
              />
            </div>
          )}
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Seq.</th>
                    <th>Data/Hora</th>
                    <th>Produto</th>
                    <th>Tipo</th>
                    <th className="num">Qtd.</th>
                    <th className="num">Valor</th>
                    <th>Usuário</th>
                    <th>Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id}>
                      <td>{r.ledgerNumber}</td>
                      <td>{fmtDateTime(r.recordedAt)}</td>
                      <td><strong>{r.productName}</strong></td>
                      <td>{r.kind}</td>
                      <td className="num">
                        {fmtMilli(r.quantityMilli)} {r.unit}
                      </td>
                      <td className="num">{brl(r.valueCents)}</td>
                      <td>{r.actorName}</td>
                      <td>{r.reason || "—"}</td>
                    </tr>
                  ))}
                  {!data.rows.length && (
                    <tr>
                      <td colSpan={8} className="empty">
                        Nenhuma movimentação de estoque neste período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "purchases-cost":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Notas de Entrada", value: String(data.summary.notesCount) },
              { label: "Itens Distintos", value: String(data.summary.distinctItemsCount) },
              { label: "Total Comprado", value: brl(data.summary.totalSpentCents) },
              { label: "Com Alta de Custo", value: String(data.summary.itemsWithIncreaseCount) },
            ]}
          />
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Item na NF-e</th>
                    <th>NCM</th>
                    <th className="num">Compras</th>
                    <th className="num">Qtd.</th>
                    <th className="num">1º Custo</th>
                    <th className="num">Últ. Custo</th>
                    <th className="num">Var. %</th>
                    <th className="num">Total Gasto</th>
                    <th>Últ. Fornecedor</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.itemKey}>
                      <td><strong>{r.description}</strong></td>
                      <td className="mono">{r.ncm || "—"}</td>
                      <td className="num">{r.occurrences}</td>
                      <td className="num">{fmtMilli(r.totalQuantityMilli)}</td>
                      <td className="num">{brl(r.firstUnitCents)}</td>
                      <td className="num">{brl(r.lastUnitCents)}</td>
                      <td className="num">
                        <span
                          className={
                            r.variationPct > 0
                              ? "report-badge-danger"
                              : r.variationPct < 0
                                ? "nfce-badge-ok"
                                : "badge-muted"
                          }
                        >
                          {fmtPct(r.variationPct)}
                        </span>
                      </td>
                      <td className="num"><strong>{brl(r.totalSpentCents)}</strong></td>
                      <td>{r.lastSupplier}</td>
                    </tr>
                  ))}
                  {!data.rows.length && (
                    <tr>
                      <td colSpan={9} className="empty">
                        Nenhuma compra importada neste período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "sales-hourly-operator":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Total Vendido", value: brl(data.summary.totalCents) },
              { label: "Vendas Válidas", value: String(data.summary.totalSalesCount) },
              {
                label: "Horário de Pico",
                value: data.summary.peakHourLabel,
                note: brl(data.summary.peakHourCents),
              },
              { label: "Operadores Ativos", value: String(data.summary.activeOperatorsCount) },
            ]}
          />
          {data.hours.length > 0 && (
            <div className="bento-card">
              <BarTrendChart
                title="Faturamento por Faixa Horária"
                items={data.hours.map((h) => ({
                  label: h.hourLabel,
                  value: h.totalCents,
                  hint: `${h.salesCount} vendas`,
                }))}
              />
            </div>
          )}
          <div className="bento-card reports-table-card">
            <div className="bento-card-head">
              <h3>Desempenho por Operador de Caixa</h3>
              <span className="muted">{data.operators.length} operador(es)</span>
            </div>
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Operador</th>
                    <th className="num">Vendas</th>
                    <th className="num">Estornos</th>
                    <th className="num">Faturamento</th>
                    <th className="num">Serviço 10%</th>
                    <th className="num">Ticket Médio</th>
                  </tr>
                </thead>
                <tbody>
                  {data.operators.map((o) => (
                    <tr key={o.operatorId}>
                      <td><strong>{o.operatorName}</strong></td>
                      <td className="num">{o.salesCount}</td>
                      <td className="num">{o.reversedCount}</td>
                      <td className="num"><strong>{brl(o.totalCents)}</strong></td>
                      <td className="num">{brl(o.serviceCents)}</td>
                      <td className="num">{brl(o.avgTicketCents)}</td>
                    </tr>
                  ))}
                  {!data.operators.length && (
                    <tr>
                      <td colSpan={6} className="empty">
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

    case "inventory-cutoff":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Data de Corte", value: formatDateBr(data.cutoffDate) },
              { label: "Itens no Inventário", value: String(data.summary.itemsCount) },
              { label: "Com Saldo Positivo", value: String(data.summary.totalQuantityItems) },
              { label: "Valor Total (Bloco H)", value: brl(data.summary.totalInventoryValueCents) },
            ]}
          />
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Cód.</th>
                    <th>Produto</th>
                    <th>NCM</th>
                    <th>Un</th>
                    <th className="num">Saldo na Data</th>
                    <th className="num">Custo Unit.</th>
                    <th className="num">Valor Total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.productId}>
                      <td>{r.code}</td>
                      <td><strong>{r.name}</strong></td>
                      <td className="mono">{r.ncm || "—"}</td>
                      <td>{r.unit}</td>
                      <td className="num">{fmtMilli(r.quantityMilliAtCutoff)}</td>
                      <td className="num">{brl(r.costCents)}</td>
                      <td className="num"><strong>{brl(r.totalValueCents)}</strong></td>
                    </tr>
                  ))}
                  {!data.rows.length && (
                    <tr>
                      <td colSpan={7} className="empty">
                        Nenhum item com saldo nesta data de corte.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "audit-trail":
      return (
        <>
          <KpiGrid
            items={[
              { label: "Eventos Auditados", value: String(data.summary.totalEvents) },
              { label: "Usuários Distintos", value: String(data.summary.distinctActors) },
              { label: "Tipos de Ação", value: String(data.summary.distinctActions) },
              { label: "Período", value: `${formatDateBr(data.from)} a ${formatDateBr(data.to)}` },
            ]}
          />
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Data/Hora</th>
                    <th>Usuário</th>
                    <th>Perfil</th>
                    <th>Ação</th>
                    <th>Detalhes</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id}>
                      <td>{r.id}</td>
                      <td>{fmtDateTime(r.createdAt)}</td>
                      <td><strong>{r.actorName}</strong></td>
                      <td>{r.actorRole}</td>
                      <td>{actionLabel(r.action)}</td>
                      <td className="mono">{r.detailSummary}</td>
                    </tr>
                  ))}
                  {!data.rows.length && (
                    <tr>
                      <td colSpan={6} className="empty">
                        Nenhum evento de auditoria encontrado neste período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "payables-aging":
      return (
        <>
          <KpiGrid
            items={[
              {
                label: "Títulos em Aberto",
                value: String(data.summary.openCount),
                note: `Ref. ${formatDateBr(data.referenceDate)}`,
              },
              {
                label: "Total a Pagar",
                value: brl(data.summary.totalRemainingCents),
              },
              {
                label: "Vencidos",
                value: brl(data.summary.overdueCents),
              },
              {
                label: "Próximos 7 dias",
                value: brl(data.summary.due7DaysCents),
              },
              {
                label: "8 a 30 dias",
                value: brl(data.summary.due8To30DaysCents),
              },
            ]}
          />
          {data.byCategory.length > 0 && (
            <HorizontalDistributionChart
              title="Saldo a pagar por categoria"
              items={data.byCategory.map((c) => ({
                label: `${c.label} (${c.count})`,
                value: c.remainingCents,
              }))}
              formatValue={brl}
            />
          )}
          <div className="bento-card reports-table-card">
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>Vencimento</th>
                    <th>Faixa</th>
                    <th>Fornecedor</th>
                    <th>Documento</th>
                    <th>Descrição</th>
                    <th>Categoria</th>
                    <th className="num">Original</th>
                    <th className="num">Pago</th>
                    <th className="num">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id}>
                      <td>{formatDateBr(r.dueDate)}</td>
                      <td>
                        <span
                          className={
                            r.daysUntilDue < 0
                              ? "stock-warn-badge"
                              : r.daysUntilDue <= 7
                                ? "stock-warn-badge"
                                : "nfce-badge-ok"
                          }
                        >
                          {r.bucket}
                        </span>
                      </td>
                      <td>
                        <strong>{r.supplierName}</strong>
                      </td>
                      <td className="mono">{r.documentNumber || "—"}</td>
                      <td>{r.description}</td>
                      <td>{r.categoryLabel}</td>
                      <td className="num">{brl(r.amountCents)}</td>
                      <td className="num">{brl(r.paidCents)}</td>
                      <td className="num">
                        <strong>{brl(r.remainingCents)}</strong>
                      </td>
                    </tr>
                  ))}
                  {!data.rows.length && (
                    <tr>
                      <td colSpan={9} className="empty">
                        Nenhum título a pagar em aberto nesta data de referência.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      );

    case "production-orders":
      return (
        <>
          <KpiGrid
            items={[
              {
                label: "OPs Confirmadas",
                value: String(data.summary.activeOrdersCount),
                note:
                  data.summary.reversedOrdersCount > 0
                    ? `${data.summary.reversedOrdersCount} estornada(s)`
                    : undefined,
              },
              {
                label: "Entregue / Perda",
                value: fmtMilli(data.summary.totalProducedUnitsMilli),
                note:
                  data.summary.totalLossUnitsMilli > 0
                    ? `Perda: ${fmtMilli(data.summary.totalLossUnitsMilli)}`
                    : "100% de rendimento",
              },
              {
                label: "Estoque Acabado",
                value: brl(data.summary.totalGoodCostCents),
              },
              {
                label: "Perdas na Produção",
                value: brl(data.summary.totalLossCostCents),
              },
            ]}
          />
          <div className="bento-card reports-table-card">
            <h3 style={{ padding: "12px 14px 0" }}>
              K230 · Ordens de Produção (Itens Produzidos)
            </h3>
            <div className="reports-table-wrap">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>OP</th>
                    <th>Data</th>
                    <th>Lote</th>
                    <th>Produto Acabado</th>
                    <th>NCM</th>
                    <th className="num">Plan. / Entr.</th>
                    <th className="num">Perda</th>
                    <th className="num">Custo Unit.</th>
                    <th className="num">Acabado / Perda</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {data.orders.map((o) => (
                    <tr key={o.id}>
                      <td className="mono">{o.opNumber}</td>
                      <td>{formatDateBr(o.productionDate)}</td>
                      <td className="mono">{o.batchCode || "—"}</td>
                      <td>
                        <strong>{o.productName}</strong>
                      </td>
                      <td className="mono">{o.productNcm || "—"}</td>
                      <td className="num">
                        {fmtMilli(o.plannedQuantityMilli)} →{" "}
                        <strong>{fmtMilli(o.quantityMilli)}</strong>{" "}
                        {o.productUnit}
                      </td>
                      <td className="num">
                        {o.lossQuantityMilli > 0 ? (
                          <span className="payable-badge-danger">
                            {fmtMilli(o.lossQuantityMilli)} ({fmtPct(100 - o.yieldPct)})
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="num">{brl(o.unitCostCents)}</td>
                      <td className="num">
                        <strong>{brl(o.goodCostCents)}</strong>
                        {o.lossCostCents > 0 && (
                          <div className="muted">Perda: {brl(o.lossCostCents)}</div>
                        )}
                      </td>
                      <td>
                        <span
                          className={
                            o.status === "Confirmada"
                              ? "nfce-badge-ok"
                              : "payable-badge-danger"
                          }
                        >
                          {o.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!data.orders.length && (
                    <tr>
                      <td colSpan={9} className="empty">
                        Nenhuma ordem de produção registrada neste período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {data.consumptions.length > 0 && (
            <div className="bento-card reports-table-card">
              <h3 style={{ padding: "12px 14px 0" }}>
                K235 · Insumos Consumidos na Produção
              </h3>
              <div className="reports-table-wrap">
                <table className="reports-table">
                  <thead>
                    <tr>
                      <th>OP</th>
                      <th>Produto Acabado</th>
                      <th>Insumo</th>
                      <th>NCM</th>
                      <th className="num">Previsto</th>
                      <th className="num">Real</th>
                      <th className="num">Custo Unit.</th>
                      <th className="num">Custo Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.consumptions.map((c, idx) => (
                      <tr key={`${c.opNumber}-${idx}`}>
                        <td className="mono">{c.opNumber}</td>
                        <td>{c.productName}</td>
                        <td>
                          <strong>{c.componentName}</strong>
                        </td>
                        <td className="mono">{c.componentNcm || "—"}</td>
                        <td className="num">
                          {fmtMilli(c.plannedQuantityMilli)} {c.componentUnit}
                        </td>
                        <td className="num">
                          {fmtMilli(c.actualQuantityMilli)} {c.componentUnit}
                        </td>
                        <td className="num">{brl(c.unitCostCents)}</td>
                        <td className="num">{brl(c.totalCostCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {data.accounting.length > 0 && (
            <div className="bento-card reports-table-card">
              <h3 style={{ padding: "12px 14px 0" }}>
                Partidas Contábeis (Reclassificação de Estoque)
              </h3>
              <div className="reports-table-wrap">
                <table className="reports-table">
                  <thead>
                    <tr>
                      <th>OP</th>
                      <th>Data</th>
                      <th>Débito</th>
                      <th>Crédito</th>
                      <th className="num">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.accounting.map((a, idx) => (
                      <tr key={`${a.opNumber}-${idx}`}>
                        <td className="mono">{a.opNumber}</td>
                        <td>{formatDateBr(a.productionDate)}</td>
                        <td>{a.debitAccount}</td>
                        <td>{a.creditAccount}</td>
                        <td className="num">
                          <strong>{brl(a.amountCents)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      );
  }
}
