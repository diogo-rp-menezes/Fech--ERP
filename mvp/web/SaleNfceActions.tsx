import { useEffect, useState, type FormEvent } from "react";
import type { Sale } from "../shared/views.js";
import { api, brl } from "./api.js";
import { TaskWindow } from "./Workspace.js";

type DanfeData = {
  saleId: string;
  tradeName: string;
  legalName: string;
  cnpj: string;
  ie: string;
  address: string;
  cityUf: string;
  cep: string;
  environment: "homologacao" | "producao";
  series: number;
  number: number;
  accessKey: string;
  formattedKey: string;
  status: string;
  tpEmis?: number;
  cstat: string | null;
  protocol: string | null;
  cancelProtocol?: string | null;
  xmotivo: string | null;
  emittedAt: string;
  qrUrl: string;
  qrSvg: string;
  items: {
    index: number;
    name: string;
    qty: string;
    unitCents: number;
    totalCents: number;
  }[];
  discountCents: number;
  serviceCents: number;
  totalCents: number;
  changeCents: number;
  payments: { label: string; amountCents: number }[];
  customerEmail: string;
};

export function DanfeNfceModal({
  saleId,
  title,
  onClose,
}: {
  saleId: string;
  title: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<DanfeData | null>(null);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [emailStatus, setEmailStatus] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

  useEffect(() => {
    let active = true;
    setError("");
    api<DanfeData>(`fiscal/nfce/${saleId}/danfe-data`)
      .then((res) => {
        if (!active) return;
        setData(res);
        setEmail(res.customerEmail ?? "");
      })
      .catch((err) => {
        if (active)
          setError(
            err instanceof Error ? err.message : "Erro ao carregar DANFE.",
          );
      });
    return () => {
      active = false;
    };
  }, [saleId]);

  async function sendEmail(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setSendingEmail(true);
    setEmailStatus("");
    try {
      const res = await api<{
        sent: boolean;
        mailtoUrl?: string;
        body?: string;
        message: string;
      }>(`fiscal/nfce/${saleId}/email`, { email: email.trim() });
      setEmailStatus(res.message);
      if (!res.sent && res.mailtoUrl) {
        window.location.href = res.mailtoUrl;
      }
    } catch (err) {
      setEmailStatus(
        err instanceof Error ? err.message : "Falha ao preparar e-mail.",
      );
    } finally {
      setSendingEmail(false);
    }
  }

  return (
    <TaskWindow open title={title} onClose={onClose}>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p className="muted">Carregando DANFE NFC-e…</p>}
      {data && (
        <div className="danfe-modal-wrap">
          <div className="danfe-actions no-print">
            <button type="button" onClick={() => window.print()}>
              Imprimir DANFE 80mm
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                void navigator.clipboard?.writeText(data.qrUrl);
                setEmailStatus("Link de consulta da NFC-e copiado.");
              }}
            >
              Copiar link QR
            </button>
            <a
              className="button secondary"
              href={`/v1/fiscal/nfce/${saleId}/xml`}
              download={`nfce-${data.accessKey}.xml`}
            >
              Baixar XML
            </a>
          </div>

          <form className="danfe-email-form no-print" onSubmit={sendEmail}>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-mail do cliente para envio do DANFE"
              required
            />
            <button
              type="submit"
              className="secondary"
              disabled={sendingEmail || !email.trim()}
            >
              {sendingEmail ? "Preparando…" : "Enviar por e-mail"}
            </button>
          </form>
          {emailStatus && (
            <p role="status" className="muted no-print">
              {emailStatus}
            </p>
          )}

          <div className="danfe-receipt">
            <div className="danfe-c danfe-b">{data.tradeName}</div>
            <div className="danfe-c">{data.legalName}</div>
            <div className="danfe-c">
              CNPJ: {data.cnpj} · IE: {data.ie}
            </div>
            <div className="danfe-c">{data.address}</div>
            <div className="danfe-c">
              {data.cityUf} · CEP {data.cep}
            </div>
            <div className="danfe-hr" />
            <div className="danfe-c danfe-b">
              DANFE NFC-e — Documento Auxiliar da Nota Fiscal de Consumidor
              Eletrônica
            </div>
            {data.environment === "homologacao" && (
              <div className="danfe-homolog">
                EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO — SEM VALOR FISCAL
              </div>
            )}
            {data.tpEmis === 9 && data.status === "contingency" && (
              <div className="danfe-homolog">
                EMITIDA EM CONTINGÊNCIA OFFLINE — PENDENTE DE AUTORIZAÇÃO SEFAZ
              </div>
            )}
            {data.status === "cancelled" && (
              <div className="danfe-homolog">
                NFC-e CANCELADA NA SEFAZ
                {data.cancelProtocol ? ` · Protocolo ${data.cancelProtocol}` : ""}
              </div>
            )}
            <div className="danfe-hr" />
            <table className="danfe-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Descrição</th>
                  <th className="danfe-r">Qtd</th>
                  <th className="danfe-r">Un</th>
                  <th className="danfe-r">Total</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.index}>
                    <td>{String(item.index).padStart(2, "0")}</td>
                    <td>{item.name}</td>
                    <td className="danfe-r">{item.qty}</td>
                    <td className="danfe-r">{brl(item.unitCents)}</td>
                    <td className="danfe-r">{brl(item.totalCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="danfe-hr" />
            <div className="danfe-kv">
              <span>Qtd. total de itens</span>
              <span>{data.items.length}</span>
            </div>
            {data.discountCents > 0 && (
              <div className="danfe-kv">
                <span>Desconto</span>
                <span>- {brl(data.discountCents)}</span>
              </div>
            )}
            {data.serviceCents > 0 && (
              <div className="danfe-kv">
                <span>Serviço</span>
                <span>{brl(data.serviceCents)}</span>
              </div>
            )}
            <div className="danfe-kv danfe-b">
              <span>VALOR A PAGAR</span>
              <span>{brl(data.totalCents)}</span>
            </div>
            <div className="danfe-hr" />
            <div className="danfe-b">FORMA DE PAGAMENTO</div>
            {data.payments.map((p, idx) => (
              <div className="danfe-kv" key={idx}>
                <span>{p.label}</span>
                <span>{brl(p.amountCents)}</span>
              </div>
            ))}
            {data.changeCents > 0 && (
              <div className="danfe-kv">
                <span>Troco</span>
                <span>{brl(data.changeCents)}</span>
              </div>
            )}
            <div className="danfe-hr" />
            <div className="danfe-c">Consulte pela Chave de Acesso em</div>
            <div className="danfe-c danfe-b">
              www.fazenda.df.gov.br/nfce/consulta
            </div>
            <div className="danfe-c danfe-key">{data.formattedKey}</div>
            <div
              className="danfe-qr"
              dangerouslySetInnerHTML={{ __html: data.qrSvg }}
            />
            <div className="danfe-hr" />
            <div className="danfe-c danfe-b">
              NFC-e nº {data.number} · Série {data.series}
            </div>
            <div className="danfe-c">Emissão: {data.emittedAt}</div>
            {data.protocol && (
              <div className="danfe-c danfe-b">Protocolo: {data.protocol}</div>
            )}
            {data.xmotivo && <div className="danfe-c">{data.xmotivo}</div>}
          </div>
        </div>
      )}
    </TaskWindow>
  );
}

export function SaleNfceActions({
  sale,
  locked,
  canCancel = false,
  onUpdated,
}: {
  sale: Sale;
  locked: boolean;
  canCancel?: boolean;
  onUpdated: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showDanfe, setShowDanfe] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  if (sale.reversed_at || sale.document_id) return null;

  async function emit() {
    setBusy(true);
    setError("");
    try {
      const res = await api<{ status: string; xmotivo?: string }>(
        "fiscal/nfce/emit",
        { saleId: sale.id },
      );
      if (
        res.status !== "authorized" &&
        res.status !== "contingency" &&
        res.xmotivo
      ) {
        setError(res.xmotivo);
      }
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao emitir NFC-e.");
    } finally {
      setBusy(false);
    }
  }

  async function submitCancel(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`fiscal/nfce/${sale.id}/cancel`, {
        reason: cancelReason.trim(),
      });
      setShowCancel(false);
      setCancelReason("");
      onUpdated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Falha ao cancelar NFC-e na SEFAZ.",
      );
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
          <a
            className="button secondary small"
            href={`/v1/fiscal/nfce/${sale.id}/xml`}
            download={`nfce-${sale.nfce_access_key ?? sale.id}.xml`}
          >
            Baixar XML
          </a>
          {canCancel && (
            <button
              type="button"
              className="secondary small"
              disabled={locked || busy}
              onClick={() => {
                setError("");
                setShowCancel(true);
              }}
            >
              Cancelar NFC-e
            </button>
          )}
        </div>
      ) : sale.nfce_status === "contingency" ? (
        <div className="nfce-sale-row">
          <span className="stock-warn-badge">
            NFC-e {sale.nfce_series}/{sale.nfce_number} · Contingência offline
          </span>
          <button
            type="button"
            className="secondary small"
            onClick={() => setShowDanfe(true)}
          >
            Ver / Imprimir DANFE
          </button>
          <button
            type="button"
            className="secondary small"
            disabled={locked || busy}
            onClick={() => void emit()}
          >
            {busy ? "Retransmitindo…" : "Retransmitir à SEFAZ"}
          </button>
        </div>
      ) : sale.nfce_status === "cancelled" ? (
        <div className="nfce-sale-row">
          <span className="badge-muted">
            NFC-e {sale.nfce_series}/{sale.nfce_number} · Cancelada
            {sale.nfce_cancel_protocol
              ? ` · Protocolo ${sale.nfce_cancel_protocol}`
              : ""}
          </span>
          <button
            type="button"
            className="secondary small"
            onClick={() => setShowDanfe(true)}
          >
            Ver DANFE
          </button>
          <a
            className="button secondary small"
            href={`/v1/fiscal/nfce/${sale.id}/xml`}
            download={`nfce-${sale.nfce_access_key ?? sale.id}.xml`}
          >
            Baixar XML
          </a>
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
        <DanfeNfceModal
          saleId={sale.id}
          title={`DANFE NFC-e ${sale.nfce_series}/${sale.nfce_number}`}
          onClose={() => setShowDanfe(false)}
        />
      )}
      {showCancel && (
        <TaskWindow
          open
          title={`Cancelar NFC-e ${sale.nfce_series}/${sale.nfce_number}`}
          onClose={() => setShowCancel(false)}
        >
          <form className="stack" onSubmit={(e) => void submitCancel(e)}>
            <p className="muted">
              O cancelamento transmite o evento oficial 110111 à SEFAZ-DF (prazo
              legal de até 30 minutos após a autorização).
            </p>
            <label>
              Justificativa do cancelamento (mínimo 15 caracteres)
              <textarea
                rows={3}
                minLength={15}
                maxLength={255}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Ex.: Erro de digitação no item da venda solicitado pelo cliente"
                required
              />
            </label>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <div className="row">
              <button
                type="button"
                className="secondary"
                onClick={() => setShowCancel(false)}
              >
                Voltar
              </button>
              <button
                type="submit"
                className="danger"
                disabled={busy || cancelReason.trim().length < 15}
              >
                {busy ? "Cancelando na SEFAZ…" : "Confirmar cancelamento NFC-e"}
              </button>
            </div>
          </form>
        </TaskWindow>
      )}
    </div>
  );
}
