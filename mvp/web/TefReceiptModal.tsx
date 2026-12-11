import { useState } from "react";
import { TaskWindow } from "./Workspace.js";

export interface TefReceiptItem {
  title: string;
  receiptCustomer: string;
  receiptMerchant: string;
}

export function TefReceiptModal({
  open,
  receipts,
  onClose,
}: {
  open: boolean;
  receipts: TefReceiptItem[];
  onClose: () => void;
}) {
  const [view, setView] = useState<"both" | "customer" | "merchant">("both");

  if (!open || receipts.length === 0) return null;

  function printReceipts() {
    const htmlParts = receipts.map((r) => {
      const blocks: string[] = [];
      if (view === "both" || view === "customer") {
        if (r.receiptCustomer) {
          blocks.push(
            `<pre class="slip">${escapeHtml(r.receiptCustomer)}</pre>`,
          );
        }
      }
      if (view === "both" || view === "merchant") {
        if (r.receiptMerchant) {
          blocks.push(
            `<pre class="slip">${escapeHtml(r.receiptMerchant)}</pre>`,
          );
        }
      }
      return blocks.join('<hr class="cut" />');
    });
    const win = window.open("", "_blank", "width=420,height=640");
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Comprovante TEF PayGo</title>
  <style>
    body { font-family: "Courier New", Courier, monospace; font-size: 12px; margin: 12px; color: #000; }
    .slip { white-space: pre; margin: 0 0 12px; line-height: 1.3; }
    .cut { border: 0; border-top: 1px dashed #333; margin: 14px 0; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>${htmlParts.join('<hr class="cut" />')}</body>
</html>`);
    win.document.close();
    win.focus();
    win.print();
  }

  return (
    <TaskWindow
      open={open}
      title={`Comprovante TEF (${receipts.length})`}
      onClose={onClose}
    >
      <div className="tef-receipt-toolbar">
        <div className="inv-filter-chips">
          <button
            type="button"
            className={`inv-filter-chip ${view === "both" ? "active" : ""}`}
            onClick={() => setView("both")}
          >
            2 Vias (Cliente + Loja)
          </button>
          <button
            type="button"
            className={`inv-filter-chip ${view === "customer" ? "active" : ""}`}
            onClick={() => setView("customer")}
          >
            Via do Cliente
          </button>
          <button
            type="button"
            className={`inv-filter-chip ${view === "merchant" ? "active" : ""}`}
            onClick={() => setView("merchant")}
          >
            Via do Estabelecimento
          </button>
        </div>
        <button type="button" onClick={printReceipts}>
          Imprimir comprovante
        </button>
      </div>

      <div className="tef-receipts-scroll">
        {receipts.map((r, idx) => (
          <div key={idx} className="tef-receipt-group">
            <p className="bento-eyebrow">{r.title}</p>
            <div className="tef-receipt-columns">
              {(view === "both" || view === "customer") && r.receiptCustomer && (
                <div className="tef-slip-box">
                  <span className="tef-slip-label">Via do Cliente</span>
                  <pre className="tef-slip-pre">{r.receiptCustomer}</pre>
                </div>
              )}
              {(view === "both" || view === "merchant") && r.receiptMerchant && (
                <div className="tef-slip-box">
                  <span className="tef-slip-label">Via do Estabelecimento</span>
                  <pre className="tef-slip-pre">{r.receiptMerchant}</pre>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="modal-actions">
        <button type="button" className="secondary" onClick={onClose}>
          Fechar
        </button>
      </div>
    </TaskWindow>
  );
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
