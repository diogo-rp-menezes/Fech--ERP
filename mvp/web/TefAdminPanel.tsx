import { useEffect, useState, type FormEvent } from "react";
import {
  TEF_PROVIDERS,
  TEF_PROVIDER_LABELS,
  TEF_STATUS_LABELS,
  type TefConfigRow,
  type TefEnvironment,
  type TefProvider,
  type TefTransactionRow,
} from "../shared/tef.js";
import { api, brl } from "./api.js";
import { TefReceiptModal, type TefReceiptItem } from "./TefReceiptModal.js";

export function TefAdminPanel({
  active,
  locked,
  revision,
}: {
  active: boolean;
  locked: boolean;
  revision: number;
}) {
  const [cfg, setCfg] = useState<TefConfigRow | null>(null);
  const [txs, setTxs] = useState<TefTransactionRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [receiptModal, setReceiptModal] = useState<TefReceiptItem[]>([]);

  // Form state
  const [provider, setProvider] = useState<TefProvider>("disabled");
  const [environment, setEnvironment] = useState<TefEnvironment>("homologacao");
  const [reqDir, setReqDir] = useState("C:\\PAYGO\\Req");
  const [respDir, setRespDir] = useState("C:\\PAYGO\\Resp");
  const [timeoutMs, setTimeoutMs] = useState("120000");
  const [autoConfirm, setAutoConfirm] = useState(true);
  const [printTwoCopies, setPrintTwoCopies] = useState(true);
  const [automationName, setAutomationName] = useState("Fecho ERP");
  const [automationVersion, setAutomationVersion] = useState("0.1.0");
  const [pdcCode, setPdcCode] = useState("");

  async function loadAll() {
    setLoading(true);
    setError("");
    try {
      const [cfgRes, txRes] = await Promise.all([
        api<{ config: TefConfigRow }>("tef/config"),
        api<{ transactions: TefTransactionRow[] }>(
          `tef/transactions?limit=100&status=${encodeURIComponent(statusFilter)}`,
        ),
      ]);
      const c = cfgRes.config;
      setCfg(c);
      setProvider(c.provider);
      setEnvironment(c.environment);
      setReqDir(c.req_dir);
      setRespDir(c.resp_dir);
      setTimeoutMs(String(c.timeout_ms));
      setAutoConfirm(c.auto_confirm);
      setPrintTwoCopies(c.print_two_copies);
      setAutomationName(c.automation_name);
      setAutomationVersion(c.automation_version);
      setPdcCode(c.pdc_code);
      setTxs(txRes.transactions);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Erro ao carregar configurações TEF.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (active) void loadAll();
  }, [active, revision, statusFilter]);

  async function saveConfig(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await api<{ config: TefConfigRow }>("tef/config", {
        provider,
        environment,
        reqDir: reqDir.trim(),
        respDir: respDir.trim(),
        timeoutMs: Math.max(5000, Number(timeoutMs) || 120000),
        autoConfirm,
        printTwoCopies,
        automationName: automationName.trim() || "Fecho ERP",
        automationVersion: automationVersion.trim() || "0.1.0",
        pdcCode: pdcCode.trim(),
      });
      setCfg(res.config);
      setNotice("Configurações do TEF PayGo salvas com sucesso.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar configuração TEF.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function testAtv() {
    setBusyAction("atv");
    setError("");
    setNotice("");
    try {
      const res = await api<{ online: boolean; message: string }>(
        "tef/health",
        {},
      );
      if (res.online) setNotice(res.message);
      else setError(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro no teste ATV.");
    } finally {
      setBusyAction("");
    }
  }

  async function runAdm() {
    setBusyAction("adm");
    setError("");
    setNotice("");
    try {
      const res = await api<{
        ok: boolean;
        statusMessage: string;
        receiptMerchant: string;
        receiptCustomer: string;
      }>("tef/admin", {});
      if (res.ok) setNotice(res.statusMessage);
      else setError(res.statusMessage);
      if (res.receiptCustomer || res.receiptMerchant) {
        setReceiptModal([
          {
            title: "Comprovante Administrativo TEF (ADM)",
            receiptCustomer: res.receiptCustomer || res.receiptMerchant,
            receiptMerchant: res.receiptMerchant || res.receiptCustomer,
          },
        ]);
      }
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao executar menu administrativo (ADM).",
      );
    } finally {
      setBusyAction("");
    }
  }

  async function undoPending(tx: TefTransactionRow) {
    setBusyAction(tx.id);
    setError("");
    setNotice("");
    try {
      await api("tef/undo", {
        transactionId: tx.id,
        reason: "Desfazimento manual no painel TEF (NCN)",
      });
      setNotice(`Transação NSU ${tx.nsu_host || tx.req_id} desfeita via NCN.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao desfazer (NCN).");
    } finally {
      setBusyAction("");
    }
  }

  async function cancelConfirmed(tx: TefTransactionRow) {
    if (
      !window.confirm(
        `Solicitar cancelamento (CNC) no PayGo para a transação NSU ${tx.nsu_host} de ${brl(tx.amount_cents)}?`,
      )
    ) {
      return;
    }
    setBusyAction(tx.id);
    setError("");
    setNotice("");
    try {
      const res = await api<{ transaction: TefTransactionRow }>("tef/cancel", {
        transactionId: tx.id,
        reason: "Cancelamento via painel TEF",
      });
      setNotice(`Transação NSU ${tx.nsu_host} cancelada via CNC.`);
      if (
        res.transaction.receipt_customer ||
        res.transaction.receipt_merchant
      ) {
        setReceiptModal([
          {
            title: `Estorno TEF · NSU ${tx.nsu_host}`,
            receiptCustomer: res.transaction.receipt_customer,
            receiptMerchant: res.transaction.receipt_merchant,
          },
        ]);
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao cancelar (CNC).");
    } finally {
      setBusyAction("");
    }
  }

  const pendingCount = txs.filter(
    (t) => t.status === "authorized_pending_confirm",
  ).length;
  const confirmedCount = txs.filter((t) => t.status === "confirmed").length;

  return (
    <div className="tef-admin-wrap">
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

      {/* Configuração PayGo Windows / Simulador */}
      <section className="bento-card">
        <div className="banking-section-head">
          <div>
            <p className="bento-eyebrow">INTEGRAÇÃO TEF · PAYGO WINDOWS</p>
            <h2>Configuração e Homologação TEF</h2>
          </div>
          <div className="banking-actions-bar">
            <button
              type="button"
              className="secondary small"
              disabled={locked || busyAction !== "" || provider === "disabled"}
              onClick={() => void testAtv()}
            >
              {busyAction === "atv"
                ? "Testando ATV…"
                : "Testar comunicação (ATV)"}
            </button>
            <button
              type="button"
              className="secondary small"
              disabled={locked || busyAction !== "" || provider === "disabled"}
              onClick={() => void runAdm()}
            >
              {busyAction === "adm"
                ? "Abrindo ADM…"
                : "Menu administrativo (ADM)"}
            </button>
            <a
              className="button secondary small"
              href="/v1/tef/export-logs"
              download
            >
              Exportar logs (Jira PayGo)
            </a>
          </div>
        </div>

        <form onSubmit={(e) => void saveConfig(e)} className="tef-config-form">
          <div className="form-grid-2">
            <label>
              Provedor / Modo TEF
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as TefProvider)}
              >
                {TEF_PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {TEF_PROVIDER_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Ambiente
              <select
                value={environment}
                onChange={(e) =>
                  setEnvironment(e.target.value as TefEnvironment)
                }
              >
                <option value="homologacao">Homologação (Testes / PDC)</option>
                <option value="producao">Produção</option>
              </select>
            </label>
          </div>

          <div className="form-grid-2">
            <label>
              Pasta de Requisição (Req · PayGo Windows)
              <input
                value={reqDir}
                onChange={(e) => setReqDir(e.target.value)}
                placeholder="C:\PAYGO\Req"
                required
              />
            </label>
            <label>
              Pasta de Resposta (Resp · PayGo Windows)
              <input
                value={respDir}
                onChange={(e) => setRespDir(e.target.value)}
                placeholder="C:\PAYGO\Resp"
                required
              />
            </label>
          </div>

          <div className="form-grid-3">
            <label>
              Código PDC (informativo)
              <input
                value={pdcCode}
                onChange={(e) => setPdcCode(e.target.value)}
                placeholder="Ex.: 000001"
              />
            </label>
            <label>
              Timeout de transação (ms)
              <input
                type="number"
                min={5000}
                max={300000}
                step={1000}
                value={timeoutMs}
                onChange={(e) => setTimeoutMs(e.target.value)}
              />
            </label>
            <label>
              Identificação da automação
              <input
                value={automationName}
                onChange={(e) => setAutomationName(e.target.value)}
              />
            </label>
          </div>

          <div className="tef-config-footer">
            <div className="tef-config-checks">
              <label className="check">
                <input
                  type="checkbox"
                  checked={autoConfirm}
                  onChange={(e) => setAutoConfirm(e.target.checked)}
                />
                Enviar confirmação (CNF) automaticamente após concluir venda
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={printTwoCopies}
                  onChange={(e) => setPrintTwoCopies(e.target.checked)}
                />
                Abrir comprovante em 2 vias (Cliente + Estabelecimento)
              </label>
            </div>
            <button disabled={locked || saving}>
              {saving ? "Salvando…" : "Salvar configuração TEF"}
            </button>
          </div>
        </form>

        {provider === "mock" && (
          <p className="muted" style={{ marginTop: 10 }}>
            <strong>Dica do Simulador:</strong> qualquer valor aprova
            automaticamente com bandeira, NSU, cAut e 2 vias; valores terminando
            em <strong>,99</strong> (ex.: R$ 10,99) simulam transação{" "}
            <strong>negada (51)</strong>.
          </p>
        )}
      </section>

      {/* Histórico de Transações TEF */}
      <section className="bento-card">
        <div className="banking-section-head">
          <div>
            <p className="bento-eyebrow">
              TRANSAÇÕES TEF · {confirmedCount} CONFIRMADA(S) · {pendingCount}{" "}
              PENDENTE(S)
            </p>
            <h2>Histórico de transações e comprovantes</h2>
          </div>
          <div className="banking-actions-bar">
            <select
              aria-label="Filtrar por status TEF"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Todos os status</option>
              <option value="authorized_pending_confirm">
                Pendente de confirmação (CNF/NCN)
              </option>
              <option value="confirmed">Confirmadas (CNF)</option>
              <option value="undone_ncn">Desfeitas (NCN)</option>
              <option value="cancelled_cnc">Canceladas (CNC)</option>
              <option value="denied">Negadas</option>
              <option value="error">Erro</option>
            </select>
            <button
              type="button"
              className="secondary small"
              disabled={loading}
              onClick={() => void loadAll()}
            >
              {loading ? "Atualizando…" : "Atualizar"}
            </button>
          </div>
        </div>

        <div className="table-scroll inv-table-wrap">
          <table className="inv-table">
            <thead>
              <tr>
                <th>Data / Hora</th>
                <th>Op.</th>
                <th>Bandeira / Modalidade</th>
                <th>NSU / Aut.</th>
                <th className="num">Valor</th>
                <th>Status</th>
                <th className="num">Ações</th>
              </tr>
            </thead>
            <tbody>
              {txs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="inv-table-empty">
                    Nenhuma transação TEF registrada
                    {cfg ? ` (${TEF_PROVIDER_LABELS[cfg.provider]})` : ""}.
                  </td>
                </tr>
              ) : (
                txs.map((tx) => (
                  <tr key={tx.id}>
                    <td className="inv-col-time">
                      {new Date(tx.created_at).toLocaleString("pt-BR")}
                    </td>
                    <td className="mono">{tx.operation}</td>
                    <td>
                      <strong>{tx.brand_raw || tx.payment_type || "—"}</strong>
                      <div className="inv-reason-actor">
                        {tx.acquirer_name || "PayGo"}
                        {tx.installments > 1 ? ` · ${tx.installments}x` : ""}
                      </div>
                    </td>
                    <td className="mono">
                      <div>NSU {tx.nsu_host || "—"}</div>
                      <div className="muted" style={{ fontSize: "11px" }}>
                        Aut. {tx.auth_code || "—"}
                      </div>
                    </td>
                    <td className="num">
                      <strong>{brl(tx.amount_cents)}</strong>
                    </td>
                    <td>
                      <span
                        className={
                          tx.status === "confirmed"
                            ? "nfce-badge-ok"
                            : tx.status === "authorized_pending_confirm"
                              ? "inv-status-pill inv-tone-amber"
                              : "badge-muted"
                        }
                      >
                        {TEF_STATUS_LABELS[tx.status]}
                      </span>
                    </td>
                    <td className="num">
                      <div className="team-row-actions">
                        {(tx.receipt_customer || tx.receipt_merchant) && (
                          <button
                            type="button"
                            className="secondary small"
                            onClick={() =>
                              setReceiptModal([
                                {
                                  title: `Comprovante TEF · NSU ${tx.nsu_host || tx.req_id}`,
                                  receiptCustomer: tx.receipt_customer,
                                  receiptMerchant: tx.receipt_merchant,
                                },
                              ])
                            }
                          >
                            Comprovante
                          </button>
                        )}
                        {tx.status === "authorized_pending_confirm" && (
                          <button
                            type="button"
                            className="secondary small"
                            disabled={locked || busyAction !== ""}
                            onClick={() => void undoPending(tx)}
                          >
                            Desfazer (NCN)
                          </button>
                        )}
                        {tx.status === "confirmed" && tx.operation === "CRT" && (
                          <button
                            type="button"
                            className="secondary small"
                            disabled={locked || busyAction !== ""}
                            onClick={() => void cancelConfirmed(tx)}
                          >
                            Cancelar (CNC)
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <TefReceiptModal
        open={receiptModal.length > 0}
        receipts={receiptModal}
        onClose={() => setReceiptModal([])}
      />
    </div>
  );
}
