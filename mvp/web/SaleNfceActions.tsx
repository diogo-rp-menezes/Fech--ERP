import { useState } from "react";
import type { Sale } from "../shared/views.js";
import { api } from "./api.js";
import { TaskWindow } from "./Workspace.js";

export function SaleNfceActions({
  sale,
  locked,
  onUpdated,
}: {
  sale: Sale;
  locked: boolean;
  onUpdated: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showDanfe, setShowDanfe] = useState(false);

  if (sale.reversed_at || sale.document_id) return null;

  async function emit() {
    setBusy(true);
    setError("");
    try {
      const res = await api<{ status: string; xmotivo?: string }>(
        "fiscal/nfce/emit",
        { saleId: sale.id },
      );
      if (res.status !== "authorized" && res.xmotivo) {
        setError(res.xmotivo);
      }
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao emitir NFC-e.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nfce-sale-box">
      {sale.nfce_status === "authorized" ? (
        <div className="nfce-sale-row">
          <span className="nfce-badge-ok">
            NFC-e {sale.nfce_series}/{sale.nfce_number} (
            {sale.nfce_environment === "homologacao"
              ? "Homologação"
              : "Produção"}
            ) · Protocolo {sale.nfce_protocol}
          </span>
          <button
            type="button"
            className="secondary small"
            onClick={() => setShowDanfe(true)}
          >
            Ver / Imprimir DANFE
          </button>
        </div>
      ) : (
        <div className="nfce-sale-row">
          <button
            type="button"
            className="secondary small"
            disabled={locked || busy}
            onClick={() => void emit()}
          >
            {busy
              ? "Transmitindo SVRS…"
              : sale.nfce_status === "pending"
                ? "Consultar NFC-e pendente"
                : "Emitir NFC-e"}
          </button>
          {sale.nfce_status && (
            <span className="muted">
              {sale.nfce_status === "rejected"
                ? `Rejeitada: ${sale.nfce_xmotivo ?? ""}`
                : `Status: ${sale.nfce_status}`}
            </span>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {showDanfe && (
        <TaskWindow
          open
          title={`DANFE NFC-e ${sale.nfce_series}/${sale.nfce_number}`}
          onClose={() => setShowDanfe(false)}
        >
          <iframe
            title={`DANFE NFC-e ${sale.nfce_number}`}
            src={`/v1/fiscal/nfce/${sale.id}/danfe`}
            style={{
              width: "100%",
              height: "70vh",
              border: "1px solid var(--line)",
              borderRadius: "8px",
              background: "#fff",
            }}
          />
        </TaskWindow>
      )}
    </div>
  );
}
