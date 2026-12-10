import QRCode from "qrcode";
import type { Pool } from "pg";
import { ensure, lineTotal, type OrderItem, type Payment } from "../../shared/domain.js";
import { CARD_BRAND_LABELS, type CardBrand } from "../../shared/paymentMethods.js";

const esc = (v: unknown) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const brl = (cents: number) =>
  "R$ " + (cents / 100).toFixed(2).replace(".", ",");

const fmtKey = (key: string) => key.replace(/(.{4})/g, "$1 ").trim();

const paymentLabel: Record<Payment["method"], string> = {
  dinheiro: "Dinheiro",
  cartao: "Cartão",
  pix: "PIX",
  fiado: "Crédito loja (Fiado)",
};

export async function getDanfeNfceData(pool: Pool, saleId: string) {
  const emission = (
    await pool.query(
      `SELECT e.*, s.total_cents, s.change_cents, s.snapshot, s.payments,
              c.email AS customer_email,
              i.legal_name, i.trade_name, i.ie, i.street, i.street_number,
              i.neighborhood, i.city_name, i.uf, i.cep,
              st.issuer_cnpj AS cnpj
         FROM fiscal_nfce_emissions e
         JOIN sales s ON s.id = e.sale_id
         LEFT JOIN customers c ON c.id = s.customer_id
         JOIN fiscal_issuer_config i ON i.site_id = 1
         JOIN site st ON st.id = 1
        WHERE e.sale_id = $1`,
      [saleId],
    )
  ).rows[0];
  ensure(emission, "NFC-e não encontrada para esta venda.", 404);

  const qrSvg = await QRCode.toString(emission.qr_url, {
    type: "svg",
    margin: 1,
    width: 180,
  });

  const items: OrderItem[] = emission.snapshot.items ?? [];
  const payments: Payment[] = emission.payments ?? [];

  return {
    saleId,
    tradeName: String(emission.trade_name),
    legalName: String(emission.legal_name),
    cnpj: String(emission.cnpj),
    ie: String(emission.ie),
    address: `${emission.street}, ${emission.street_number} - ${emission.neighborhood}`,
    cityUf: `${emission.city_name}/${emission.uf}`,
    cep: String(emission.cep),
    environment: emission.environment as "homologacao" | "producao",
    series: Number(emission.series),
    number: Number(emission.number),
    accessKey: String(emission.access_key),
    formattedKey: fmtKey(String(emission.access_key)),
    status: String(emission.status),
    tpEmis: Number(emission.tp_emis ?? 1),
    cstat: emission.cstat ? String(emission.cstat) : null,
    protocol: emission.protocol ? String(emission.protocol) : null,
    cancelProtocol: emission.cancel_protocol
      ? String(emission.cancel_protocol)
      : null,
    xmotivo: emission.xmotivo ? String(emission.xmotivo) : null,
    emittedAt: new Date(emission.created_at).toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
    }),
    qrUrl: String(emission.qr_url),
    qrSvg,
    items: items.map((item, idx) => ({
      index: idx + 1,
      name: item.name,
      qty: (item.quantityMilli / 1000).toLocaleString("pt-BR", {
        maximumFractionDigits: 3,
      }),
      unitCents: item.unitCents,
      totalCents: lineTotal(item.unitCents, item.quantityMilli),
    })),
    discountCents: Number(emission.snapshot.discountCents ?? 0),
    serviceCents: Number(emission.snapshot.serviceCents ?? 0),
    totalCents: Number(emission.total_cents),
    changeCents: Number(emission.change_cents ?? 0),
    payments: payments.map((p) => {
      const base = p.paymentMethodName ?? paymentLabel[p.method] ?? p.method;
      const extras: string[] = [];
      if (p.brand) {
        extras.push(CARD_BRAND_LABELS[p.brand as CardBrand] ?? p.brand);
      }
      if (p.installments && p.installments > 1) {
        extras.push(`${p.installments}x`);
      }
      return {
        label: extras.length ? `${base} (${extras.join(" ")})` : base,
        amountCents: p.amountCents,
      };
    }),
    customerEmail: emission.customer_email ? String(emission.customer_email) : "",
  };
}

export async function renderDanfeNfceHtml(
  pool: Pool,
  saleId: string,
): Promise<string> {
  const emission = (
    await pool.query(
      `SELECT e.*, s.total_cents, s.change_cents, s.snapshot, s.payments,
              i.legal_name, i.trade_name, i.ie, i.street, i.street_number,
              i.neighborhood, i.city_name, i.uf, i.cep,
              st.issuer_cnpj AS cnpj
         FROM fiscal_nfce_emissions e
         JOIN sales s ON s.id = e.sale_id
         JOIN fiscal_issuer_config i ON i.site_id = 1
         JOIN site st ON st.id = 1
        WHERE e.sale_id = $1`,
      [saleId],
    )
  ).rows[0];
  ensure(emission, "NFC-e não encontrada para esta venda.", 404);

  const qrSvg = await QRCode.toString(emission.qr_url, {
    type: "svg",
    margin: 1,
    width: 180,
  });

  const items: OrderItem[] = emission.snapshot.items ?? [];
  const payments: Payment[] = emission.payments ?? [];
  const discountCents = Number(emission.snapshot.discountCents ?? 0);
  const serviceCents = Number(emission.snapshot.serviceCents ?? 0);
  const changeCents = Number(emission.change_cents ?? 0);
  const isHomolog = emission.environment === "homologacao";
  const emittedAt = new Date(emission.created_at).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
  });

  const itemRows = items
    .map((item, idx) => {
      const total = lineTotal(item.unitCents, item.quantityMilli);
      const qty = (item.quantityMilli / 1000).toLocaleString("pt-BR", {
        maximumFractionDigits: 3,
      });
      return `<tr>
        <td>${String(idx + 1).padStart(2, "0")}</td>
        <td>${esc(item.name)}</td>
        <td class="r">${qty}</td>
        <td class="r">${brl(item.unitCents)}</td>
        <td class="r">${brl(total)}</td>
      </tr>`;
    })
    .join("");

  const payRows = payments
    .map(
      (p) =>
        `<div class="kv"><span>${paymentLabel[p.method] ?? p.method}</span><span>${brl(p.amountCents)}</span></div>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>DANFE NFC-e ${esc(emission.series)}/${esc(emission.number)}</title>
<style>
  @page { size: 80mm auto; margin: 2mm; }
  body { font-family: ui-monospace, "Cascadia Mono", Consolas, monospace; font-size: 11px; color: #111; background: #f4f5f3; margin: 0; padding: 12px; }
  .toolbar { max-width: 80mm; margin: 0 auto 10px; display: flex; justify-content: space-between; gap: 8px; }
  .toolbar button { padding: 8px 14px; border: 0; border-radius: 6px; background: #173d31; color: #fff; font-weight: 600; cursor: pointer; }
  .receipt { width: 76mm; margin: 0 auto; background: #fff; padding: 10px 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.08); }
  .c { text-align: center; }
  .r { text-align: right; }
  .b { font-weight: 700; }
  .hr { border-top: 1px dashed #444; margin: 6px 0; }
  .homolog { background: #fef3c7; border: 1px solid #d97706; padding: 4px; font-weight: 700; text-align: center; margin: 6px 0; font-size: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; }
  th, td { padding: 2px 1px; vertical-align: top; }
  th { border-bottom: 1px dashed #666; text-align: left; }
  .kv { display: flex; justify-content: space-between; margin: 2px 0; }
  .key { font-size: 10px; word-break: break-all; letter-spacing: 0.4px; margin: 4px 0; }
  .qr { display: flex; justify-content: center; margin: 8px 0; }
  .qr svg { width: 150px; height: 150px; }
  @media print {
    body { background: #fff; padding: 0; }
    .no-print { display: none !important; }
    .receipt { box-shadow: none; width: 100%; padding: 0; }
  }
</style>
</head>
<body>
  <div class="toolbar no-print">
    <button onclick="window.print()">Imprimir DANFE 80mm</button>
    <button onclick="window.close()" style="background:#55685f">Fechar</button>
  </div>
  <main class="receipt">
    <div class="c b">${esc(emission.trade_name)}</div>
    <div class="c">${esc(emission.legal_name)}</div>
    <div class="c">CNPJ: ${esc(emission.cnpj)} · IE: ${esc(emission.ie)}</div>
    <div class="c">${esc(emission.street)}, ${esc(emission.street_number)} - ${esc(emission.neighborhood)}</div>
    <div class="c">${esc(emission.city_name)}/${esc(emission.uf)} · CEP ${esc(emission.cep)}</div>
    <div class="hr"></div>
    <div class="c b">DANFE NFC-e — Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica</div>
    ${isHomolog ? `<div class="homolog">EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO — SEM VALOR FISCAL</div>` : ""}
    <div class="hr"></div>
    <table>
      <thead>
        <tr><th>#</th><th>Descrição</th><th class="r">Qtd</th><th class="r">Un</th><th class="r">Total</th></tr>
      </thead>
      <tbody>${itemRows}</tbody>
    </table>
    <div class="hr"></div>
    <div class="kv"><span>Qtd. total de itens</span><span>${items.length}</span></div>
    ${discountCents > 0 ? `<div class="kv"><span>Desconto</span><span>- ${brl(discountCents)}</span></div>` : ""}
    ${serviceCents > 0 ? `<div class="kv"><span>Serviço</span><span>${brl(serviceCents)}</span></div>` : ""}
    <div class="kv b"><span>VALOR A PAGAR</span><span>${brl(Number(emission.total_cents))}</span></div>
    <div class="hr"></div>
    <div class="b">FORMA DE PAGAMENTO</div>
    ${payRows}
    ${changeCents > 0 ? `<div class="kv"><span>Troco</span><span>${brl(changeCents)}</span></div>` : ""}
    <div class="hr"></div>
    <div class="c">Consulte pela Chave de Acesso em</div>
    <div class="c b">www.fazenda.df.gov.br/nfce/consulta</div>
    <div class="c key">${esc(fmtKey(emission.access_key))}</div>
    <div class="qr">${qrSvg}</div>
    <div class="hr"></div>
    <div class="c b">NFC-e nº ${esc(emission.number)} · Série ${esc(emission.series)}</div>
    <div class="c">Emissão: ${esc(emittedAt)}</div>
    <div class="c">Status: ${esc(emission.status.toUpperCase())} ${emission.cstat ? `(cStat ${esc(emission.cstat)})` : ""}</div>
    ${emission.protocol ? `<div class="c b">Protocolo: ${esc(emission.protocol)}</div>` : ""}
    ${emission.xmotivo ? `<div class="c">${esc(emission.xmotivo)}</div>` : ""}
  </main>
</body>
</html>`;
}
