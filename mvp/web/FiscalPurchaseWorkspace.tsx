import { useEffect, useRef, useState } from "react";
import type {
  FiscalPurchase,
  FiscalPurchaseLine,
} from "../shared/fiscalCatalog.js";
import type { Product, State } from "../shared/views.js";
import { api, brl, decimal, envelope } from "./api.js";
import { field, Panel, type FormHandler, type Submit } from "./components.js";
import { TaskLauncher, WorkspaceForm } from "./Workspace.js";
import { LookupControl, LookupModal } from "./LookupModal.js";

type Detail = Pick<FiscalPurchase, "id" | "key" | "supplier" | "issuedDate"> & {
  lines: FiscalPurchaseLine[];
  products: {
    id: string;
    name: string;
    unit: string;
    stockControl: boolean;
    profileId: string | null;
  }[];
};

type NoteFilter = "all" | "open" | "done";

function noteOpenCount(note: FiscalPurchase) {
  return note.pending + (note.awaitingReceipt ?? 0);
}

export function EntriesWorkspace({
  state,
  active = true,
  training = false,
  locked,
  form,
  submit,
}: {
  state: State;
  active?: boolean;
  training?: boolean;
  locked: boolean;
  form: FormHandler;
  submit: Submit;
}) {
  const [notes, setNotes] = useState<FiscalPurchase[]>();
  const [selected, setSelected] = useState("");
  const [detail, setDetail] = useState<Detail>();
  const [noteFilter, setNoteFilter] = useState<NoteFilter>("all");
  const [noteQuery, setNoteQuery] = useState("");
  const [lineFilter, setLineFilter] = useState("open");
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!active || training) return;
    let current = true;
    setError("");
    api<FiscalPurchase[]>("fiscal/purchases")
      .then((data) => {
        if (!current) return;
        setNotes(data);
        setSelected((prev) => {
          if (prev && data.some((n) => n.id === prev)) return prev;
          const firstOpen = data.find((n) => noteOpenCount(n) > 0);
          return firstOpen?.id ?? data[0]?.id ?? "";
        });
      })
      .catch((err) => {
        if (current) setError(err.message);
      });
    return () => {
      current = false;
    };
  }, [active, training, state.revision, reload]);

  useEffect(() => {
    if (!active || training || !selected) return;
    let current = true;
    api<Detail>(`fiscal/purchases/${selected}`)
      .then((data) => {
        if (current) setDetail(data);
      })
      .catch((err) => {
        if (current) setError(err.message);
      });
    return () => {
      current = false;
    };
  }, [active, training, selected, state.revision, reload]);

  const stockProducts = state.products.filter(
    (p) => p.active && p.stock_control,
  );
  const allNotes = notes ?? [];
  const totalNotes = allNotes.length;
  const openNotesCount = allNotes.filter((n) => noteOpenCount(n) > 0).length;
  const doneNotesCount = totalNotes - openNotesCount;
  const totalOpenItems = allNotes.reduce((sum, n) => sum + noteOpenCount(n), 0);

  const filteredNotes = allNotes.filter((n) => {
    const isOpen = noteOpenCount(n) > 0;
    if (noteFilter === "open" && !isOpen) return false;
    if (noteFilter === "done" && isOpen) return false;
    const q = noteQuery.trim().toLocaleLowerCase();
    if (!q) return true;
    return (
      n.supplier.toLocaleLowerCase().includes(q) ||
      n.issuedDate.includes(q) ||
      n.key.includes(q)
    );
  });

  const current = detail?.id === selected ? detail : undefined;

  const importModal = (
    <TaskLauncher
      title="Importar XML de compra"
      label="Importar XML de compra"
      className="primary"
      disabled={locked || training}
    >
      <WorkspaceForm
        onSubmit={form(async (data) => {
          const file = data.get("xml");
          if (!(file instanceof File) || !file.size || file.size > 500_000)
            throw Error("Selecione um XML de até 500 KB.");
          const imported = await api<{ id: string }>(
            "commands",
            envelope({
              type: "fiscal.purchaseImport",
              xml: await file.text(),
            }),
          );
          setNoteFilter("all");
          setNoteQuery("");
          setSelected(imported.id);
          setLineFilter("open");
          setReload((n) => n + 1);
        })}
      >
        <p>
          Importe uma NF-e modelo 55 de produção emitida para o CNPJ da loja (
          {state.site.issuer_cnpj || "configure o CNPJ no Estabelecimento"}). A
          conferência vincula ou cadastra produtos novos e libera o recebimento
          no estoque.
        </p>
        <label>
          XML da nota de compra
          <input
            name="xml"
            type="file"
            accept=".xml,text/xml,application/xml"
            required
          />
        </label>
        <button disabled={locked}>Importar nota</button>
      </WorkspaceForm>
    </TaskLauncher>
  );

  return (
    <div className="entries-bento-workspace">
      <div className="entries-bento-top">
        <section className="bento-card bento-hero-open entries-bento-hero">
          <div className="bento-card-head">
            <div>
              <p className="bento-eyebrow">RECEBIMENTO DE MERCADORIAS</p>
              <h2>Entrada por NF-e ou avulsa</h2>
            </div>
            <span
              className={
                training
                  ? "badge-muted"
                  : state.site.issuer_cnpj
                    ? "nfce-badge-ok"
                    : "stock-warn-badge"
              }
            >
              {training
                ? "Modo treinamento"
                : state.site.issuer_cnpj
                  ? `CNPJ ${state.site.issuer_cnpj}`
                  : "CNPJ pendente"}
            </span>
          </div>
          <p className="muted">
            Importe o XML da NF-e (modelo 55) para conferir itens, cadastrar
            produtos novos na hora e alimentar o estoque, ou lance uma entrada
            avulsa.
          </p>
          <div className="bento-hero-actions">
            {!training && importModal}
            <TaskLauncher
              title="Entrada avulsa no estoque"
              label="Entrada avulsa (sem XML)"
              className={training ? "primary" : "secondary"}
              disabled={locked || !stockProducts.length}
            >
              <ManualStockEntryModal
                products={stockProducts}
                locked={locked}
                submit={submit}
                form={form}
              />
            </TaskLauncher>
          </div>
        </section>

        <section className="bento-card entries-bento-kpis">
          <p className="bento-eyebrow">RESUMO DAS NOTAS</p>
          <div className="entries-mini-grid">
            <div className="catalog-mini-stat">
              <span>Notas importadas</span>
              <strong>{totalNotes}</strong>
            </div>
            <button
              type="button"
              className={`catalog-mini-stat catalog-mini-btn ${openNotesCount > 0 ? "catalog-mini-warn" : ""}`}
              onClick={() =>
                setNoteFilter(noteFilter === "open" ? "all" : "open")
              }
              title="Filtrar notas com itens pendentes"
            >
              <span>Notas em aberto</span>
              <strong>{openNotesCount}</strong>
            </button>
            <div
              className={`catalog-mini-stat ${totalOpenItems > 0 ? "catalog-mini-warn" : ""}`}
            >
              <span>Itens pendentes</span>
              <strong>{totalOpenItems}</strong>
            </div>
          </div>
          <p className="muted">
            {doneNotesCount} nota(s) 100% concluída(s) · {stockProducts.length}{" "}
            produto(s) com controle de estoque
          </p>
        </section>

        <section className="bento-card entries-bento-filters">
          <p className="bento-eyebrow">FILTRAR NOTAS FISCAIS</p>
          <label className="entries-search-label">
            Fornecedor, data ou chave
            <input
              value={noteQuery}
              onChange={(e) => setNoteQuery(e.target.value)}
              placeholder="Buscar nota de compra…"
              disabled={training}
            />
          </label>
          <div
            className="catalog-chips"
            role="group"
            aria-label="Filtrar notas por situação"
          >
            {(
              [
                { key: "all", label: `Todas (${totalNotes})` },
                {
                  key: "open",
                  label: `Em aberto (${openNotesCount})`,
                  warn: openNotesCount > 0,
                },
                { key: "done", label: `Concluídas (${doneNotesCount})` },
              ] as { key: NoteFilter; label: string; warn?: boolean }[]
            ).map((c) => (
              <button
                key={c.key}
                type="button"
                disabled={training}
                className={[
                  "chip",
                  noteFilter === c.key ? "chip-active" : "",
                  c.warn && noteFilter !== c.key ? "chip-warn" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-pressed={noteFilter === c.key}
                onClick={() => setNoteFilter(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </section>
      </div>

      {training ? (
        <Panel title="Compras fiscais no modo treinamento">
          <p className="empty report-empty">
            A importação de XML de NF-e modelo 55 fica desativada no modo
            treinamento. Utilize <strong>Entrada avulsa (sem XML)</strong> acima
            para simular reposições de estoque.
          </p>
        </Panel>
      ) : (
        <div className="entries-bento-main">
          <Panel title="Notas de compra">
            {error && <p role="alert">{error}</p>}
            <div className="purchase-notes-list">
              {filteredNotes.map((note) => {
                const openCount = noteOpenCount(note);
                const isSelected = selected === note.id;
                return (
                  <button
                    type="button"
                    className={`secondary list-row purchase-note-card ${isSelected ? "purchase-note-selected" : ""}`}
                    key={note.id}
                    aria-pressed={isSelected}
                    onClick={() => setSelected(note.id)}
                  >
                    <div className="purchase-note-top">
                      <strong>{note.supplier}</strong>
                      <span
                        className={
                          openCount === 0 ? "nfce-badge-ok" : "stock-warn-badge"
                        }
                      >
                        {openCount === 0
                          ? "100% concluída"
                          : `${openCount}/${note.count} pendentes`}
                      </span>
                    </div>
                    <span className="purchase-note-meta">
                      Emissão {note.issuedDate} · {note.count} item(ns)
                    </span>
                  </button>
                );
              })}
            </div>
            {notes?.length === 0 && (
              <p className="empty report-empty">
                Nenhuma nota de compra importada ainda. Clique em{" "}
                <strong>Importar XML de compra</strong> acima para começar.
              </p>
            )}
            {(notes?.length ?? 0) > 0 && filteredNotes.length === 0 && (
              <p className="empty report-empty">
                Nenhuma nota encontrada para o filtro atual.
              </p>
            )}
          </Panel>

          {current ? (
            <PurchaseDetailPanel
              current={current}
              lineFilter={lineFilter}
              onLineFilterChange={setLineFilter}
              locked={locked}
              form={form}
              submit={submit}
              onReload={() => setReload((n) => n + 1)}
            />
          ) : (
            <Panel title="Itens da nota">
              <p className="empty report-empty">
                {notes?.length
                  ? "Selecione uma nota de compra ao lado para conferir os itens e dar entrada no estoque."
                  : "Importe um XML de NF-e modelo 55 para visualizar, cadastrar produtos novos e receber mercadorias no estoque."}
              </p>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}

export function FiscalPurchaseWorkspace({
  locked,
  revision,
  form,
  submit,
}: {
  locked: boolean;
  revision: number;
  form: FormHandler;
  submit: Submit;
}) {
  const [notes, setNotes] = useState<FiscalPurchase[]>();
  const [selected, setSelected] = useState("");
  const [detail, setDetail] = useState<Detail>();
  const [lineFilter, setLineFilter] = useState("open");
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    setError("");
    api<FiscalPurchase[]>("fiscal/purchases")
      .then((data) => {
        if (current) setNotes(data);
      })
      .catch((err) => {
        if (current) setError(err.message);
      });
    return () => {
      current = false;
    };
  }, [revision, reload]);
  useEffect(() => {
    if (!selected) return;
    let current = true;
    api<Detail>(`fiscal/purchases/${selected}`)
      .then((data) => {
        if (current) setDetail(data);
      })
      .catch((err) => {
        if (current) setError(err.message);
      });
    return () => {
      current = false;
    };
  }, [selected, revision, reload]);
  const current = detail?.id === selected ? detail : undefined;

  return (
    <div className="purchase-workspace">
      <Panel
        title="Notas de compra"
        toolbar={
          <TaskLauncher title="Importar XML de compra" disabled={locked}>
            <WorkspaceForm
              onSubmit={form(async (data) => {
                const file = data.get("xml");
                if (
                  !(file instanceof File) ||
                  !file.size ||
                  file.size > 500_000
                )
                  throw Error("Selecione um XML de até 500 KB.");
                const imported = await api<{ id: string }>(
                  "commands",
                  envelope({
                    type: "fiscal.purchaseImport",
                    xml: await file.text(),
                  }),
                );
                setSelected(imported.id);
                setReload((n) => n + 1);
              })}
            >
              <p>
                Importe uma NF-e modelo 55 de produção emitida para o CNPJ da
                loja. A conferência é local e separada dos movimentos de estoque
                e da escrituração.
              </p>
              <label>
                XML da nota de compra
                <input
                  name="xml"
                  type="file"
                  accept=".xml,text/xml,application/xml"
                  required
                />
              </label>
              <button disabled={locked}>Importar nota</button>
            </WorkspaceForm>
          </TaskLauncher>
        }
      >
        {error && <p role="alert">{error}</p>}
        <div className="purchase-notes-list">
          {notes?.map((note) => (
            <button
              type="button"
              className="secondary list-row"
              key={note.id}
              aria-pressed={selected === note.id}
              onClick={() => setSelected(note.id)}
            >
              {note.supplier} · {note.issuedDate} · {noteOpenCount(note)}/
              {note.count} pendentes
            </button>
          ))}
        </div>
        {notes?.length === 0 && <p>Nenhuma nota de compra importada.</p>}
      </Panel>
      {current && (
        <PurchaseDetailPanel
          current={current}
          lineFilter={lineFilter}
          onLineFilterChange={setLineFilter}
          locked={locked}
          form={form}
          submit={submit}
          onReload={() => setReload((n) => n + 1)}
        />
      )}
    </div>
  );
}

function PurchaseDetailPanel({
  current,
  lineFilter,
  onLineFilterChange,
  locked,
  form,
  submit,
  onReload,
}: {
  current: Detail;
  lineFilter: string;
  onLineFilterChange: (next: string) => void;
  locked: boolean;
  form: FormHandler;
  submit: Submit;
  onReload: () => void;
}) {
  const lineProgress = current.lines.reduce(
    (acc, line) => {
      const linkedProduct = line.review?.productId
        ? current.products.find(({ id }) => id === line.review?.productId)
        : undefined;
      const needsStockReceipt =
        Boolean(linkedProduct?.stockControl) &&
        Number(line.remainingCommercial) > 0;
      acc.total += 1;
      if (!line.review) {
        acc.unreviewed += 1;
      } else if (needsStockReceipt) {
        acc.awaitingReceipt += 1;
      } else {
        acc.completed += 1;
      }
      return acc;
    },
    { total: 0, unreviewed: 0, awaitingReceipt: 0, completed: 0 },
  );
  const pendingTotal = lineProgress.unreviewed + lineProgress.awaitingReceipt;
  const progressPct =
    lineProgress.total > 0
      ? Math.round((lineProgress.completed / lineProgress.total) * 100)
      : 0;

  const shown = current.lines.filter((line) => {
    if (lineFilter === "all") return true;
    if (lineFilter === "open") {
      if (!line.review) return true;
      const linkedProduct = line.review.productId
        ? current.products.find(({ id }) => id === line.review?.productId)
        : undefined;
      return (
        Boolean(linkedProduct?.stockControl) &&
        Number(line.remainingCommercial) > 0
      );
    }
    if (lineFilter === "pending") return !line.review;
    return !line.review && !line.suggestedProductId;
  });

  return (
    <Panel
      title={`Itens da nota · ${current.supplier}`}
      filters={
        <label>
          Exibir itens
          <select
            value={lineFilter}
            onChange={(event) => onLineFilterChange(event.target.value)}
          >
            <option value="open">
              Pendentes (conferir ou receber) ({pendingTotal})
            </option>
            <option value="pending">
              Somente sem conferência ({lineProgress.unreviewed})
            </option>
            <option value="exceptions">Só exceções sem sugestão</option>
            <option value="all">Todos os itens ({lineProgress.total})</option>
          </select>
        </label>
      }
    >
      <div
        className={`purchase-progress-banner ${pendingTotal === 0 ? "purchase-progress-done" : "purchase-progress-open"}`}
        role="status"
      >
        <div className="purchase-progress-row">
          <strong>
            {pendingTotal === 0
              ? `Entrada concluída 100%! Todos os ${lineProgress.total} itens foram conferidos e recebidos.`
              : `Progresso da entrada: ${lineProgress.completed}/${lineProgress.total} concluído(s) (${progressPct}%)`}
          </strong>
          {pendingTotal > 0 && (
            <span>
              Faltam <strong>{pendingTotal}</strong> item(ns)
              {lineProgress.unreviewed > 0
                ? ` · ${lineProgress.unreviewed} sem vínculo`
                : ""}
              {lineProgress.awaitingReceipt > 0
                ? ` · ${lineProgress.awaitingReceipt} aguardando recebimento`
                : ""}
            </span>
          )}
        </div>
        <div className="purchase-progress-track" aria-hidden="true">
          <div
            className="purchase-progress-fill"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      <p className="muted">Chave {current.key}</p>
      {!shown.length && (
        <p className="empty report-empty">
          {pendingTotal === 0
            ? "Nenhum item pendente — entrada da NF-e 100% finalizada."
            : "Nenhum item neste filtro."}
        </p>
      )}
      {shown.map((line) => {
        const linkedProduct = line.review?.productId
          ? current.products.find(({ id }) => id === line.review?.productId)
          : undefined;
        const canReceive =
          Boolean(linkedProduct?.stockControl) &&
          Number(line.remainingCommercial) > 0;
        const unitValText = formatUnitValue(line.unitValue);
        return (
          <article className="list-row purchase-line-card" key={line.number}>
            <div className="purchase-line-head">
              <strong>
                {line.number} · {line.description}
              </strong>
              <span
                className={
                  !line.review
                    ? "stock-warn-badge"
                    : canReceive
                      ? "stock-warn-badge"
                      : "nfce-badge-ok"
                }
              >
                {!line.review
                  ? "Aguardando conferência"
                  : canReceive
                    ? "Falta receber no estoque"
                    : "Concluído"}
              </span>
            </div>
            <p>
              {line.quantity} {line.unit}
              {unitValText ? ` · Valor unit. R$ ${unitValText}` : ""} · NCM{" "}
              {line.ncm} · CEST {line.cest ?? "ausente"} · GTIN{" "}
              {line.gtin ?? "ausente"}
            </p>
            {line.review ? (
              <>
                <p>
                  Conferido por {line.review.actor} ·{" "}
                  {line.review.productName ?? "Sem vínculo"} ·{" "}
                  {line.review.reason}
                </p>
                {line.review.differences.map((reason) => (
                  <p key={reason} className="muted">
                    {reason}
                  </p>
                ))}
              </>
            ) : (
              <p>
                {line.suggestedProductId
                  ? "Correspondência encontrada no cadastro vigente."
                  : "Requer conferência manual."}
              </p>
            )}
            {line.review?.productId && (
              <p>
                Recebido: {line.receivedCommercial} de {line.quantity}{" "}
                {line.unit} (restante: {line.remainingCommercial} {line.unit})
              </p>
            )}
            {line.receipts.map((receipt) => (
              <p key={receipt.id} className="muted">
                Lote recebido por {receipt.actor}: {receipt.commercialQuantity}{" "}
                {line.unit} × {receipt.conversionFactor} ={" "}
                {(receipt.stockQuantityMilli / 1000).toLocaleString("pt-BR")}{" "}
                {linkedProduct?.unit ?? ""}
                {receipt.unitCostCents !== null
                  ? ` · Custo ${brl(receipt.unitCostCents)}`
                  : ""}
                {" · "}
                {receipt.reason}
              </p>
            ))}
            <div className="row-actions">
              <TaskLauncher
                title={`Conferir item ${line.number}`}
                label={line.review ? "Revisar novamente" : "Conferir item"}
                className="secondary small"
                disabled={locked}
              >
                <PurchaseLineForm
                  purchase={current}
                  line={line}
                  locked={locked}
                  form={form}
                  submit={submit}
                />
              </TaskLauncher>
              {!line.review?.productId && (
                <TaskLauncher
                  title={`Cadastrar produto · Item ${line.number}`}
                  label="+ Cadastrar produto novo"
                  className="secondary small"
                  disabled={locked}
                >
                  <PurchaseCreateProductForm
                    purchase={current}
                    line={line}
                    locked={locked}
                    form={form}
                    submit={submit}
                    onCreated={onReload}
                  />
                </TaskLauncher>
              )}
              {canReceive && linkedProduct && line.review && (
                <TaskLauncher
                  title={`Receber item ${line.number} no estoque`}
                  label="Receber no estoque"
                  className="primary small"
                  disabled={locked}
                >
                  <PurchaseReceiveForm
                    purchaseId={current.id}
                    line={line}
                    reviewRevision={line.review.revision}
                    product={linkedProduct}
                    locked={locked}
                    form={form}
                    submit={submit}
                  />
                </TaskLauncher>
              )}
            </div>
          </article>
        );
      })}
    </Panel>
  );
}

function ManualStockEntryModal({
  products,
  locked,
  submit,
  form,
}: {
  products: Product[];
  locked: boolean;
  submit: Submit;
  form: FormHandler;
}) {
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [lookupOpen, setLookupOpen] = useState(false);
  const selectRef = useRef<HTMLSelectElement>(null);
  const selectedProduct =
    products.find((p) => p.id === productId) ?? products[0];

  return (
    <>
      <WorkspaceForm
        onSubmit={form(async (d) => {
          if (!selectedProduct) throw Error("Selecione um produto.");
          await submit({
            type: "stock.adjust",
            productId: selectedProduct.id,
            expectedVersion: selectedProduct.version,
            kind: "entrada",
            quantityMilli: decimal(d.get("quantity"), 3),
            ...(String(d.get("cost") ?? "").trim()
              ? { unitCostCents: decimal(d.get("cost")) }
              : {}),
            reason: String(d.get("reason")),
          });
        })}
      >
        <p className="muted">
          Registre uma entrada direta no estoque para compras sem XML de NF-e
          modelo 55 ou reposições imediatas.
        </p>
        <label>
          Produto da entrada
          <LookupControl
            title="Produto da entrada"
            disabled={locked || !products.length}
            onOpen={() => setLookupOpen(true)}
          >
            <select
              ref={selectRef}
              name="productId"
              value={selectedProduct?.id ?? ""}
              onChange={(e) => setProductId(e.target.value)}
              required
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name} ({p.unit})
                </option>
              ))}
            </select>
          </LookupControl>
        </label>
        {selectedProduct && (
          <p className="muted">
            Saldo atual: <strong>{selectedProduct.quantity}</strong>{" "}
            {selectedProduct.unit} · Custo atual:{" "}
            {brl(selectedProduct.cost_cents ?? 0)}
          </p>
        )}
        {field(
          `Quantidade recebida (${selectedProduct?.unit ?? "UN"})`,
          "quantity",
        )}
        {field(
          "Custo unitário da entrada em R$ (opcional)",
          "cost",
          "text",
          "",
          false,
        )}
        {field("Motivo ou documento de origem", "reason")}
        <button disabled={locked || !selectedProduct}>
          Confirmar entrada no estoque
        </button>
      </WorkspaceForm>
      <LookupModal
        open={lookupOpen}
        title="Consultar produto para entrada (F2)"
        placeholder="Buscar por código ou nome…"
        selectedValue={selectedProduct?.id ?? ""}
        items={products.map((p) => ({
          value: p.id,
          code: p.code,
          label: p.name,
          meta: `Saldo ${p.quantity} ${p.unit} · Custo ${brl(p.cost_cents ?? 0)}`,
        }))}
        onSelect={(val) => setProductId(val)}
        onClose={() => {
          setLookupOpen(false);
          requestAnimationFrame(() => selectRef.current?.focus());
        }}
      />
    </>
  );
}

function PurchaseLineForm({
  purchase,
  line,
  locked,
  form,
  submit,
}: {
  purchase: Detail;
  line: FiscalPurchaseLine;
  locked: boolean;
  form: FormHandler;
  submit: Submit;
}) {
  const [reviewed] = useState({ products: purchase.products, line });
  const item = reviewed.line;
  const [selectedProduct, setSelectedProduct] = useState(
    item.review
      ? (item.review.productId ?? "none")
      : (item.suggestedProductId ?? ""),
  );
  const [lookupOpen, setLookupOpen] = useState(false);
  return (
    <>
      <WorkspaceForm
        onSubmit={form(async (data) => {
          const choice = String(data.get("product"));
          const product = reviewed.products.find(({ id }) => id === choice);
          if (!product && choice !== "none")
            throw Error(
              "Selecione um produto ou indique a conferência sem vínculo.",
            );
          await submit({
            type: "fiscal.purchaseReview",
            purchaseId: purchase.id,
            line: item.number,
            productId: product?.id ?? null,
            expectedProfileId: product?.profileId ?? null,
            expectedReviewRevision: item.review?.revision ?? 0,
            reason: String(data.get("reason")),
          });
        })}
      >
        <p>
          {item.description} · {item.quantity} {item.unit} · NCM {item.ncm} ·
          CEST {item.cest ?? "ausente"}
        </p>
        <label>
          Produto da loja
          <LookupControl
            title="Produto da loja"
            disabled={locked}
            onOpen={() => setLookupOpen(true)}
          >
            <select
              name="product"
              required
              value={selectedProduct}
              onChange={(e) => setSelectedProduct(e.target.value)}
            >
              <option value="">Selecione</option>
              <option value="none">Conferir sem vínculo com produto</option>
              {reviewed.products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} · {product.unit}
                </option>
              ))}
            </select>
          </LookupControl>
        </label>
        {field("Justificativa da conferência", "reason")}
        <button disabled={locked}>Salvar conferência</button>
      </WorkspaceForm>
      <LookupModal
        open={lookupOpen}
        title="Consultar produto da loja (F2)"
        placeholder="Buscar por nome ou unidade…"
        selectedValue={selectedProduct}
        items={[
          {
            value: "none",
            label: "Conferir sem vínculo com produto",
            meta: "Sem vínculo",
          },
          ...reviewed.products.map((product) => ({
            value: product.id,
            label: product.name,
            meta: product.unit,
          })),
        ]}
        onSelect={(val) => setSelectedProduct(val)}
        onClose={() => setLookupOpen(false)}
      />
    </>
  );
}

function formatUnitValue(raw?: string | null): string {
  if (!raw) return "";
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return "";
  return num.toFixed(2).replace(".", ",");
}

function inferStoreUnit(nfeUnit: string): "UN" | "KG" | "L" {
  const u = nfeUnit.trim().toUpperCase();
  if (u === "KG") return "KG";
  if (u === "L" || u === "LT") return "L";
  return "UN";
}

function PurchaseCreateProductForm({
  purchase,
  line,
  locked,
  form,
  submit,
  onCreated,
}: {
  purchase: Detail;
  line: FiscalPurchaseLine;
  locked: boolean;
  form: FormHandler;
  submit: Submit;
  onCreated: () => void;
}) {
  const defaultUnit = inferStoreUnit(line.unit);
  const [kind, setKind] = useState<"revenda" | "insumo">("revenda");
  const [route, setRoute] = useState<"balcao" | "cozinha" | "nenhum">("balcao");
  const defaultCost = formatUnitValue(line.unitValue);
  const suggestedPrice =
    line.unitValue && Number(line.unitValue) > 0
      ? (Number(line.unitValue) * 2).toFixed(2).replace(".", ",")
      : "0,00";

  return (
    <WorkspaceForm
      onSubmit={form(async (data) => {
        const name = String(data.get("name") ?? "").trim();
        const unit = String(data.get("unit") ?? defaultUnit) as
          | "UN"
          | "KG"
          | "L";
        const selectedKind = String(data.get("kind") ?? "revenda") as
          | "revenda"
          | "insumo";
        const selectedRoute = String(data.get("route") ?? "balcao") as
          | "balcao"
          | "cozinha"
          | "nenhum";
        const costCents = decimal(data.get("cost") || "0");
        const priceCents =
          selectedKind === "insumo" ? 0 : decimal(data.get("price") || "0");
        const minimumMilli = decimal(data.get("minimum") || "0", 3);
        const stockControl = data.get("stock") === "on";

        const created = await api<{ id: string }>(
          "commands",
          envelope({
            type: "product.create",
            name,
            priceCents,
            costCents,
            unit,
            stockControl,
            kind: selectedKind,
            route: selectedRoute,
            minimumMilli,
          }),
        );

        let approvedProfileId: string | null = null;
        if (/^\d{8}$/.test(line.ncm)) {
          try {
            await api(
              "commands",
              envelope({
                type: "fiscal.productDraft",
                productId: created.id,
                expectedRevision: 0,
                expectedProduct: { name, unit, kind: selectedKind },
                effectiveFrom: purchase.issuedDate,
                data: {
                  ncm: line.ncm,
                  ...(line.gtin ? { gtin: line.gtin } : {}),
                  cestStatus: line.cest ? "informed" : "notApplicable",
                  ...(line.cest ? { cest: line.cest } : {}),
                  origin: "0",
                  taxUnit: unit,
                  taxFactor: "1",
                },
              }),
            );
            try {
              const approved = await api<{ id?: string }>(
                "commands",
                envelope({
                  type: "fiscal.productApprove",
                  productId: created.id,
                  expectedRevision: 1,
                  reviewReference: `Cadastro via NF-e ${purchase.key.slice(25, 34)}`,
                }),
              );
              approvedProfileId = approved.id ?? null;
            } catch {
              // Mantém rascunho se Classif não estiver carregado
            }
          } catch {
            // Prossegue com vínculo mesmo sem rascunho fiscal
          }
        }

        if (!approvedProfileId) {
          try {
            const refreshed = await api<Detail>(
              `fiscal/purchases/${purchase.id}`,
            );
            approvedProfileId =
              refreshed.products.find((p) => p.id === created.id)?.profileId ??
              null;
          } catch {
            approvedProfileId = null;
          }
        }

        await submit({
          type: "fiscal.purchaseReview",
          purchaseId: purchase.id,
          line: line.number,
          productId: created.id,
          expectedProfileId: approvedProfileId,
          expectedReviewRevision: line.review?.revision ?? 0,
          reason: `Produto cadastrado e vinculado na entrada da NF-e (${line.supplierCode})`,
        });
        onCreated();
      })}
    >
      <p className="muted">
        Item {line.number} da NF-e: <strong>{line.description}</strong> ·{" "}
        {line.quantity} {line.unit} · NCM {line.ncm}
        {line.cest ? ` · CEST ${line.cest}` : ""}
        {line.gtin ? ` · GTIN ${line.gtin}` : ""}
      </p>
      {field("Nome do produto na loja", "name", "text", line.description)}
      <div className="est-grid est-grid-2">
        <label>
          Tipo operacional
          <select
            name="kind"
            value={kind}
            onChange={(e) => {
              const next = e.target.value as "revenda" | "insumo";
              setKind(next);
              setRoute(next === "insumo" ? "nenhum" : "balcao");
            }}
          >
            <option value="revenda">Revenda</option>
            <option value="insumo">Insumo</option>
          </select>
        </label>
        <label>
          Destino do pedido
          <select
            name="route"
            value={route}
            onChange={(e) =>
              setRoute(e.target.value as "balcao" | "cozinha" | "nenhum")
            }
          >
            {kind === "revenda" && (
              <>
                <option value="balcao">Balcão</option>
                <option value="cozinha">Cozinha</option>
              </>
            )}
            <option value="nenhum">Sem produção</option>
          </select>
        </label>
      </div>
      <div className="est-grid est-grid-sefaz">
        <label>
          Unidade na loja
          <select name="unit" defaultValue={defaultUnit}>
            <option value="UN">UN</option>
            <option value="KG">KG</option>
            <option value="L">L</option>
          </select>
        </label>
        {field("Custo unitário (R$)", "cost", "text", defaultCost || "0,00")}
        {kind === "revenda" &&
          field("Preço de venda (R$)", "price", "text", suggestedPrice)}
      </div>
      {field("Estoque mínimo", "minimum", "text", "0")}
      <label className="check">
        <input type="checkbox" name="stock" defaultChecked /> Controlar saldo
        direto no estoque
      </label>
      <p className="muted">
        O produto será criado com os dados fiscais do XML (NCM {line.ncm}
        {line.gtin ? `, GTIN ${line.gtin}` : ""}) e já ficará vinculado a este
        item para recebimento imediato no estoque.
      </p>
      <button disabled={locked}>Cadastrar e vincular à nota</button>
    </WorkspaceForm>
  );
}

function parseOptionalCents(raw: string): number | undefined {
  const clean = raw.trim().replace(",", ".");
  if (!clean) return undefined;
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(clean))
    throw Error("Informe o custo unitário em reais (ex: 12,50).");
  const [whole, frac = ""] = clean.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

function PurchaseReceiveForm({
  purchaseId,
  line,
  reviewRevision,
  product,
  locked,
  form,
  submit,
}: {
  purchaseId: string;
  line: FiscalPurchaseLine;
  reviewRevision: number;
  product: Detail["products"][number];
  locked: boolean;
  form: FormHandler;
  submit: Submit;
}) {
  const [commercialQty, setCommercialQty] = useState(line.remainingCommercial);
  const [factor, setFactor] = useState(
    line.unit.toUpperCase() === product.unit ? "1" : "",
  );
  const preview =
    /^\d+(?:\.\d{1,4})?$/.test(commercialQty) &&
    /^\d+(?:\.\d{1,6})?$/.test(factor)
      ? (Number(commercialQty) * Number(factor)).toLocaleString("pt-BR", {
          maximumFractionDigits: 3,
        })
      : "—";

  return (
    <WorkspaceForm
      onSubmit={form(async (data) => {
        const qty = String(data.get("commercialQuantity"))
          .trim()
          .replace(",", ".");
        const conv = String(data.get("conversionFactor"))
          .trim()
          .replace(",", ".");
        const costCents = parseOptionalCents(String(data.get("unitCost") ?? ""));
        await submit({
          type: "fiscal.purchaseReceive",
          purchaseId,
          line: line.number,
          expectedReviewRevision: reviewRevision,
          expectedReceivedCommercial: line.receivedCommercial,
          commercialQuantity: qty,
          conversionFactor: conv,
          ...(costCents !== undefined ? { unitCostCents: costCents } : {}),
          reason: String(data.get("reason")),
        });
      })}
    >
      <p>
        Item: {line.description} · Saldo restante na nota:{" "}
        {line.remainingCommercial} {line.unit} → Estoque em {product.name} (
        {product.unit})
      </p>
      <label>
        Quantidade comercial recebida ({line.unit})
        <input
          name="commercialQuantity"
          type="text"
          value={commercialQty}
          onChange={(e) => setCommercialQty(e.target.value)}
          required
        />
      </label>
      <label>
        Fator de conversão ({product.unit} por {line.unit})
        <input
          name="conversionFactor"
          type="text"
          value={factor}
          onChange={(e) => setFactor(e.target.value)}
          placeholder={line.unit.toUpperCase() === product.unit ? "1" : "Ex: 12"}
          required
        />
      </label>
      <p className="muted">
        Entrada prevista no estoque: {preview} {product.unit}
      </p>
      {field(
        `Custo unitário por ${product.unit} (R$, opcional)`,
        "unitCost",
        "text",
        line.unit.toUpperCase() === product.unit
          ? formatUnitValue(line.unitValue)
          : "",
        false,
      )}
      {field(
        "Observação do recebimento",
        "reason",
        "text",
        `Recebimento NF-e item ${line.number}`,
      )}
      <button disabled={locked}>Confirmar recebimento</button>
    </WorkspaceForm>
  );
}
