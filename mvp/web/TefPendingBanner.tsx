import { useEffect, useState } from "react";
import type { TefTransactionRow } from "../shared/tef.js";
import { api, brl } from "./api.js";

/**
 * Alerta operacional exibido no Caixa quando existe transação TEF em estado
 * `authorized_pending_confirm` (ex.: queda de energia antes do CNF).
 * Permite resolver via Desfazimento (NCN) ou Confirmação (CNF) conforme o roteiro PayGo.
 */
export function TefPendingBanner({
  revision,
  onResolved,
}: {
  revision: number;
  onResolved?: () => void;
}) {
  const [pending, setPending] = useState<TefTransactionRow[]>([]);
  const [busyId, setBusyId] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    try {
      const res = await api<{ pending: TefTransactionRow[] }>("tef/pending");
      setPending(res.pending);
    } catch {
      // Perfil sem acesso ou TEF ainda não inicializado
    }
  }

  useEffect(() => {
    void load();
  }, [revision]);

  if (pending.length === 0 && !msg) return null;

  async function undoTx(tx: TefTransactionRow) {
    setBusyId(tx.id);
    setErr("");
    setMsg("");
    try {
      await api("tef/undo", {
        transactionId: tx.id,
        reason: "Desfazimento de pendência no caixa (NCN)",
      });
      setMsg(`Transação NSU ${tx.nsu_host || tx.req_id} desfeita via NCN.`);
      await load();
      onResolved?.();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro ao desfazer pendência TEF.");
    } finally {
      setBusyId("");
    }
  }

  async function confirmTx(tx: TefTransactionRow) {
    setBusyId(tx.id);
    setErr("");
    setMsg("");
    try {
      await api("tef/confirm", { transactionIds: [tx.id] });
      setMsg(`Transação NSU ${tx.nsu_host || tx.req_id} confirmada via CNF.`);
      await load();
      onResolved?.();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro ao confirmar pendência TEF.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="tef-pending-banner" role="alert">
      {pending.length > 0 && (
        <>
          <div className="tef-pending-head">
            <strong>
              Atenção · {pending.length} transação(ões) TEF pendente(s) de
              confirmação (recuperação pós-queda)
            </strong>
            <span className="muted">
              Resolva com Desfazer (NCN) ou Confirmar (CNF) para liberar o Ponto
              de Captura (PayGo).
            </span>
          </div>
          <div className="tef-pending-list">
            {pending.map((tx) => (
              <div key={tx.id} className="tef-pending-item">
                <div>
                  <strong>{brl(tx.amount_cents)}</strong> ·{" "}
                  <span>
                    {tx.brand_raw || tx.payment_type || "Cartão"} · NSU{" "}
                    {tx.nsu_host || "-"} · Aut. {tx.auth_code || "-"}
                  </span>
                  <div className="muted" style={{ fontSize: "11.5px" }}>
                    027-000: {tx.finalization_key || "-"} ·{" "}
                    {new Date(tx.created_at).toLocaleString("pt-BR")}
                  </div>
                </div>
                <div className="team-row-actions">
                  <button
                    type="button"
                    className="secondary small"
                    disabled={busyId === tx.id}
                    onClick={() => void undoTx(tx)}
                  >
                    Desfazer (NCN)
                  </button>
                  <button
                    type="button"
                    className="small"
                    disabled={busyId === tx.id}
                    onClick={() => void confirmTx(tx)}
                  >
                    Confirmar (CNF)
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {err && <p className="notice">{err}</p>}
      {msg && <p className="inv-success-banner">{msg}</p>}
    </div>
  );
}
