import { useEffect, useRef, useState } from "react";
import { businessDate } from "../shared/domain.js";
import type {
  FiscalPurchase,
  FiscalPurchaseLine,
} from "../shared/fiscalCatalog.js";
import type { Product, State } from "../shared/views.js";
import {
  calculateConvertedUnitCost,
  inferPurchaseConversionFactor,
  inferStoreProductKind,
  isDifferentUnit,
  suggestStoreProductName,
} from "../shared/purchaseConversion.js";
import { api, brl, decimal, envelope, formatDateBr } from "./api.js";
import { field, Panel, type FormHandler, type Submit } from "./components.js";
import { TaskLauncher, TaskWindow, WorkspaceForm } from "./Workspace.js";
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
  const [modalNoteId, setModalNoteId] = useState("");
  const [cancellingNote, setCancellingNote] = useState<FiscalPurchase | null>(
    null,
  );
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [detail, setDetail] = useState<Detail>();
  const todayIso = () => businessDate(new Date());
  const [noteFilter, setNoteFilter] = useState<NoteFilter>("all");
  const [noteQuery, setNoteQuery] = useState("");
  const [dateFrom, setDateFrom] = useState(todayIso);
  const [dateTo, setDateTo] = useState(todayIso);
  const [supplierLookupOpen, setSupplierLookupOpen] = useState(false);
  const noteQueryInputRef = useRef<HTMLInputElement>(null);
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
      })
      .catch((err) => {
        if (current) setError(err.message);
      });
    return () => {
      current = false;
    };
  }, [active, training, state.revision, reload]);

  useEffect(() => {
    if (!active || training || !modalNoteId) return;
    let current = true;
    api<Detail>(`fiscal/purchases/${modalNoteId}`)
      .then((data) => {
        if (current) setDetail(data);
      })
      .catch((err) => {
        if (current) setError(err.message);
      });
    return () => {
      current = false;
    };
  }, [active, training, modalNoteId, state.revision, reload]);

  const stockProducts = state.products.filter(
    (p) => p.active && p.stock_control,
  );
  const allNotes = notes ?? [];
  const totalNotes = allNotes.length;
  const openNotesCount = allNotes.filter((n) => noteOpenCount(n) > 0).length;
  const doneNotesCount = totalNotes - openNotesCount;
  const totalOpenItems = allNotes.reduce((sum, n) => sum + noteOpenCount(n), 0);

  const baseFilteredNotes = allNotes.filter((n) => {
    if (dateFrom && n.issuedDate < dateFrom) return false;
    if (dateTo && n.issuedDate > dateTo) return false;
    const q = noteQuery.trim().toLocaleLowerCase();
    if (!q) return true;
    return (
      n.supplier.toLocaleLowerCase().includes(q) ||
      n.key.includes(q) ||
      formatDateBr(n.issuedDate).includes(q) ||
      n.issuedDate.includes(q)
    );
  });

  const filteredTotalCount = baseFilteredNotes.length;
  const filteredOpenCount = baseFilteredNotes.filter(
    (n) => noteOpenCount(n) > 0,
  ).length;
  const filteredDoneCount = filteredTotalCount - filteredOpenCount;

  const filteredNotes = baseFilteredNotes.filter((n) => {
    const isOpen = noteOpenCount(n) > 0;
    if (noteFilter === "open" && !isOpen) return false;
    if (noteFilter === "done" && isOpen) return false;
    return true;
  });

  const supplierLookupItems = Array.from(
    allNotes.reduce((map, n) => {
      const prev = map.get(n.supplier) ?? { count: 0, open: 0 };
      prev.count += 1;
      if (noteOpenCount(n) > 0) prev.open += 1;
      map.set(n.supplier, prev);
      return map;
    }, new Map<string, { count: number; open: number }>()),
  ).map(([supplier, stats]) => ({
    value: supplier,
    label: supplier,
    detail:
      stats.open > 0
        ? `${stats.open} nota(s) com itens pendentes`
        : "Todas as notas deste fornecedor estão concluídas",
    meta: `${stats.count} nota(s)`,
  }));

  const current = detail?.id === modalNoteId ? detail : undefined;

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
          setModalNoteId(imported.id);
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
          <div className="entries-filter-head">
            <p className="bento-eyebrow">FILTRAR NOTAS FISCAIS</p>
            <div className="entries-filter-shortcuts">
              <button
                type="button"
                className="link entries-inline-link"
                disabled={training}
                onClick={() => {
                  const today = todayIso();
                  setDateFrom(today);
                  setDateTo(today);
                }}
              >
                Hoje
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                className="link entries-inline-link"
                disabled={training}
                onClick={() => {
                  setNoteQuery("");
                  setDateFrom("");
                  setDateTo("");
                }}
              >
                Limpar
              </button>
            </div>
          </div>
          <label className="entries-search-label">
            Fornecedor ou chave
            <LookupControl
              title="Fornecedor"
              disabled={training || !allNotes.length}
              onOpen={() => setSupplierLookupOpen(true)}
            >
              <input
                ref={noteQueryInputRef}
                value={noteQuery}
                onChange={(e) => setNoteQuery(e.target.value)}
                placeholder="Fornecedor (F2) ou chave…"
                disabled={training}
              />
            </LookupControl>
          </label>
          <div className="entries-period-grid">
            <label className="entries-search-label">
              De
              <input
                type="date"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(e) => setDateFrom(e.target.value)}
                disabled={training}
              />
            </label>
            <label className="entries-search-label">
              Até
              <input
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(e) => setDateTo(e.target.value)}
                disabled={training}
              />
            </label>
          </div>
          <div
            className="catalog-chips"
            role="group"
            aria-label="Filtrar notas por situação"
          >
            {(
              [
                { key: "all", label: `Todas (${filteredTotalCount})` },
                {
                  key: "open",
                  label: `Em aberto (${filteredOpenCount})`,
                  warn: filteredOpenCount > 0,
                },
                { key: "done", label: `Concluídas (${filteredDoneCount})` },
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
        <div className="entries-bento-main entries-bento-hub">
          <Panel title="Notas de compra">
            {error && <p role="alert">{error}</p>}
            <div className="purchase-notes-list purchase-notes-hub-list">
              {filteredNotes.map((note) => {
                const openCount = noteOpenCount(note);
                const doneCount = Math.max(0, note.count - openCount);
                const pct =
                  note.count > 0
                    ? Math.round((doneCount / note.count) * 100)
                    : 100;
                return (
                  <div
                    className={`purchase-note-hub-row ${openCount > 0 ? "purchase-note-hub-open" : ""}`}
                    key={note.id}
                  >
                    <div className="purchase-note-hub-info">
                      <div className="purchase-note-top">
                        <strong>{note.supplier}</strong>
                        <span
                          className={
                            openCount === 0
                              ? "nfce-badge-ok"
                              : "stock-warn-badge"
                          }
                        >
                          {openCount === 0
                            ? "100% concluída"
                            : `${openCount}/${note.count} pendentes`}
                        </span>
                      </div>
                      <span className="purchase-note-meta">
                        Emissão {formatDateBr(note.issuedDate)} · {note.count}{" "}
                        item(ns) · Progresso {pct}% · Chave …
                        {note.key.slice(-12)}
                      </span>
                    </div>
                    <div className="purchase-note-hub-action">
                      <button
                        type="button"
                        className={openCount > 0 ? "primary small" : "secondary small"}
                        onClick={() => setModalNoteId(note.id)}
                      >
                        {openCount > 0 ? "Conferir e dar entrada" : "Ver itens"}
                      </button>
                      {state.actor.role === "Gerente" && (
                        <button
                          type="button"
                          className="danger small"
                          disabled={locked}
                          onClick={() => {
                            setCancellingNote(note);
                            setCancelReason("");
                            setCancelError("");
                          }}
                        >
                          Estornar NF-e
                        </button>
                      )}
                    </div>
                  </div>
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
                Nenhuma nota encontrada para o período/filtro atual.{" "}
                {(dateFrom || dateTo || noteQuery || noteFilter !== "all") && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      setNoteQuery("");
                      setDateFrom("");
                      setDateTo("");
                      setNoteFilter("all");
                    }}
                  >
                    Ver todas as notas
                  </button>
                )}
              </p>
            )}
          </Panel>

          <TaskWindow
            open={Boolean(modalNoteId)}
            title={
              current
                ? `Conferência de NF-e · ${current.supplier}`
                : "Conferência de NF-e"
            }
            wide
            onClose={() => setModalNoteId("")}
          >
            {current ? (
              <PurchaseWizardModal
                current={current}
                locked={locked}
                submit={submit}
                onReload={() => setReload((n) => n + 1)}
                onClose={() => setModalNoteId("")}
              />
            ) : (
              <p className="muted">Carregando itens da nota…</p>
            )}
          </TaskWindow>

          <TaskWindow
            open={Boolean(cancellingNote)}
            title="Estornar / cancelar entrada de NF-e"
            compact
            confirmDiscard={false}
            onClose={() => {
              if (!cancelBusy) setCancellingNote(null);
            }}
          >
            {cancellingNote && (
              <form
                className="window-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setCancelError("");
                  const cleanReason = cancelReason.trim();
                  if (cleanReason.length < 5) {
                    setCancelError(
                      "Informe uma justificativa com pelo menos 5 caracteres.",
                    );
                    return;
                  }
                  setCancelBusy(true);
                  try {
                    await submit({
                      type: "fiscal.purchaseCancel",
                      purchaseId: cancellingNote.id,
                      reason: cleanReason,
                    });
                    if (modalNoteId === cancellingNote.id) setModalNoteId("");
                    setCancellingNote(null);
                    setCancelReason("");
                    setReload((n) => n + 1);
                  } catch (err) {
                    setCancelError(
                      err instanceof Error
                        ? err.message
                        : "Não foi possível estornar a NF-e.",
                    );
                  } finally {
                    setCancelBusy(false);
                  }
                }}
              >
                <div className="window-form-body">
                  {cancelError && (
                    <p className="error" role="alert">
                      {cancelError}
                    </p>
                  )}
                  <p>
                    <strong>{cancellingNote.supplier}</strong> · Emissão{" "}
                    {formatDateBr(cancellingNote.issuedDate)} · Chave …
                    {cancellingNote.key.slice(-12)}
                  </p>
                  <p className="muted">
                    Esta ação estorna os recebimentos de estoque desta nota,
                    cancela contas a pagar em aberto vinculadas e libera a chave
                    de acesso para você importar o XML novamente. Se algum título
                    já tiver pagamento registrado, estorne o pagamento primeiro.
                  </p>
                  <label>
                    Justificativa do estorno (mín. 5 caracteres)
                    <input
                      type="text"
                      required
                      minLength={5}
                      maxLength={500}
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Ex.: Erro de fator CX/UN, relançamento da NF-e"
                      disabled={cancelBusy}
                    />
                  </label>
                </div>
                <div className="window-form-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={cancelBusy}
                    onClick={() => setCancellingNote(null)}
                  >
                    Voltar
                  </button>
                  <button
                    type="submit"
                    className="danger"
                    disabled={locked || cancelBusy}
                  >
                    {cancelBusy ? "Estornando…" : "Confirmar estorno da NF-e"}
                  </button>
                </div>
              </form>
            )}
          </TaskWindow>

          <LookupModal
            open={supplierLookupOpen}
            title="Selecionar fornecedor (F2)"
            placeholder="Buscar fornecedor…"
            selectedValue={noteQuery}
            allowClear
            clearLabel="Todos os fornecedores"
            items={supplierLookupItems}
            onSelect={(val) => setNoteQuery(val)}
            onClose={() => {
              setSupplierLookupOpen(false);
              requestAnimationFrame(() => noteQueryInputRef.current?.focus());
            }}
          />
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
              {note.supplier} · {formatDateBr(note.issuedDate)} · {noteOpenCount(note)}/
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
  const defaultKind = inferStoreProductKind(line.unit, line.description);
  const [unit, setUnit] = useState<"UN" | "KG" | "L">(defaultUnit);
  const [name, setName] = useState(() =>
    suggestStoreProductName(line.unit, line.description, defaultUnit),
  );
  const [kind, setKind] = useState<"revenda" | "insumo">(defaultKind);
  const [route, setRoute] = useState<"balcao" | "cozinha" | "nenhum">(
    defaultKind === "insumo" ? "nenhum" : "balcao",
  );
  const [packFactor, setPackFactor] = useState(() =>
    inferPurchaseConversionFactor(line.unit, line.description, defaultUnit),
  );
  const nfeUnitPrice =
    line.unitValue && Number(line.unitValue) > 0 ? Number(line.unitValue) : 0;
  const parsedFactor = Number(packFactor.trim().replace(",", "."));
  const unitDiffers = isDifferentUnit(line.unit, unit);
  const computedCost = calculateConvertedUnitCost(
    nfeUnitPrice,
    line.unit,
    unit,
    parsedFactor,
  );
  const autoCost =
    computedCost !== null ? computedCost.toFixed(2).replace(".", ",") : "";
  const autoPrice =
    computedCost !== null
      ? (computedCost * 2).toFixed(2).replace(".", ",")
      : "";
  const [costText, setCostText] = useState(autoCost || "0,00");
  const [priceText, setPriceText] = useState(autoPrice || "0,00");
  const [costEdited, setCostEdited] = useState(false);
  const [priceEdited, setPriceEdited] = useState(false);

  useEffect(() => {
    if (!costEdited) setCostText(autoCost || "0,00");
    if (!priceEdited) setPriceText(autoPrice || "0,00");
  }, [autoCost, autoPrice, costEdited, priceEdited]);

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
        {line.quantity} {line.unit}
        {nfeUnitPrice > 0
          ? ` (R$ ${nfeUnitPrice.toFixed(2).replace(".", ",")}/${line.unit})`
          : ""}{" "}
        · NCM {line.ncm}
        {line.cest ? ` · CEST ${line.cest}` : ""}
        {line.gtin ? ` · GTIN ${line.gtin}` : ""}
      </p>
      <label>
        Nome do produto na loja
        <input
          name="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </label>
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
      {unitDiffers && (
        <div className="payables-preview-box">
          <strong>
            Conversão de embalagem: NF-e em {line.unit} → venda/estoque em{" "}
            {unit}
          </strong>
          <label>
            Quantas {unit} vêm em 1 {line.unit}? (para calcular custo por {unit})
            <input
              type="text"
              value={packFactor}
              onChange={(e) => {
                setPackFactor(e.target.value);
                setCostEdited(false);
                setPriceEdited(false);
              }}
              placeholder="Ex: 12"
            />
          </label>
          {computedCost === null && nfeUnitPrice > 0 && (
            <p className="muted">
              Informe o fator acima para dividir R${" "}
              {nfeUnitPrice.toFixed(2).replace(".", ",")}/{line.unit} em custo
              por {unit}.
            </p>
          )}
        </div>
      )}
      <div className="est-grid est-grid-sefaz">
        <label>
          Unidade na loja
          <select
            name="unit"
            value={unit}
            onChange={(e) => {
              const nextU = e.target.value as "UN" | "KG" | "L";
              setUnit(nextU);
              setPackFactor(
                inferPurchaseConversionFactor(
                  line.unit,
                  line.description,
                  nextU,
                ),
              );
              setCostEdited(false);
              setPriceEdited(false);
            }}
          >
            <option value="UN">UN</option>
            <option value="KG">KG</option>
            <option value="L">L</option>
          </select>
        </label>
        <label>
          Custo unitário (R$ / {unit})
          <input
            name="cost"
            type="text"
            value={costText}
            onChange={(e) => {
              setCostEdited(true);
              setCostText(e.target.value);
            }}
            required
          />
        </label>
        {kind === "revenda" && (
          <label>
            Preço de venda (R$ / {unit})
            <input
              name="price"
              type="text"
              value={priceText}
              onChange={(e) => {
                setPriceEdited(true);
                setPriceText(e.target.value);
              }}
              required
            />
          </label>
        )}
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
  const [factor, setFactor] = useState(() =>
    inferPurchaseConversionFactor(line.unit, line.description, product.unit),
  );
  const nfeUnitPrice =
    line.unitValue && Number(line.unitValue) > 0 ? Number(line.unitValue) : 0;
  const parsedFactor = Number(factor.trim().replace(",", "."));
  const computedCost = calculateConvertedUnitCost(
    nfeUnitPrice,
    line.unit,
    product.unit,
    parsedFactor,
  );
  const autoCost =
    computedCost !== null ? computedCost.toFixed(2).replace(".", ",") : "";
  const [unitCostText, setUnitCostText] = useState(autoCost);
  const [costEdited, setCostEdited] = useState(false);

  useEffect(() => {
    if (!costEdited) setUnitCostText(autoCost);
  }, [autoCost, costEdited]);

  const preview =
    /^\d+(?:\.\d{1,4})?$/.test(commercialQty.trim().replace(",", ".")) &&
    /^\d+(?:\.\d{1,6})?$/.test(factor.trim().replace(",", "."))
      ? (
          Number(commercialQty.trim().replace(",", ".")) *
          Number(factor.trim().replace(",", "."))
        ).toLocaleString("pt-BR", {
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
      <label>
        Custo unitário por {product.unit} (R$, opcional)
        <input
          name="unitCost"
          type="text"
          value={unitCostText}
          onChange={(e) => {
            setCostEdited(true);
            setUnitCostText(e.target.value);
          }}
          placeholder="Ex: 3,26"
        />
      </label>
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

type WizardItemMode = "existing" | "new" | "none";

function inferConversionFactor(
  line: FiscalPurchaseLine,
  targetUnit: string,
): string {
  return inferPurchaseConversionFactor(line.unit, line.description, targetUnit);
}

function lineStatus(
  line: FiscalPurchaseLine,
  products: Detail["products"],
): "unreviewed" | "awaiting_receipt" | "completed" {
  if (!line.review) return "unreviewed";
  const linked = line.review.productId
    ? products.find((p) => p.id === line.review?.productId)
    : undefined;
  if (linked?.stockControl && Number(line.remainingCommercial) > 0) {
    return "awaiting_receipt";
  }
  return "completed";
}

function PurchaseWizardModal({
  current,
  locked,
  submit,
  onReload,
  onClose,
}: {
  current: Detail;
  locked: boolean;
  submit: Submit;
  onReload: () => void;
  onClose: () => void;
}) {
  const [sidebarFilter, setSidebarFilter] = useState<"open" | "all">("open");
  const [activeLineNumber, setActiveLineNumber] = useState<number>(() => {
    const firstPending = current.lines.find(
      (l) => lineStatus(l, current.products) !== "completed",
    );
    return firstPending?.number ?? current.lines[0]?.number ?? 1;
  });
  const [reopeningLine, setReopeningLine] = useState<number | null>(null);

  const progress = current.lines.reduce(
    (acc, line) => {
      const st = lineStatus(line, current.products);
      acc.total += 1;
      if (st === "unreviewed") acc.unreviewed += 1;
      else if (st === "awaiting_receipt") acc.awaitingReceipt += 1;
      else acc.completed += 1;
      return acc;
    },
    { total: 0, unreviewed: 0, awaitingReceipt: 0, completed: 0 },
  );
  const pendingTotal = progress.unreviewed + progress.awaitingReceipt;
  const progressPct =
    progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0;

  const visibleLines = current.lines.filter((line) => {
    if (sidebarFilter === "all") return true;
    return lineStatus(line, current.products) !== "completed";
  });

  const activeLine =
    current.lines.find((l) => l.number === activeLineNumber) ??
    visibleLines[0] ??
    current.lines[0];

  const activeIndex = current.lines.findIndex(
    (l) => l.number === activeLine?.number,
  );

  function goToNextPending(afterNumber?: number) {
    const startIdx = afterNumber
      ? current.lines.findIndex((l) => l.number === afterNumber)
      : -1;
    const after = current.lines
      .slice(startIdx + 1)
      .find((l) => lineStatus(l, current.products) !== "completed");
    if (after) {
      setActiveLineNumber(after.number);
      return;
    }
    const anyPending = current.lines.find(
      (l) =>
        l.number !== afterNumber &&
        lineStatus(l, current.products) !== "completed",
    );
    if (anyPending) {
      setActiveLineNumber(anyPending.number);
    }
  }

  return (
    <div className="purchase-wizard">
      <div className="purchase-wizard-header">
        <div
          className={`purchase-progress-banner ${pendingTotal === 0 ? "purchase-progress-done" : "purchase-progress-open"}`}
          role="status"
        >
          <div className="purchase-progress-row">
            <strong>
              {pendingTotal === 0
                ? `Entrada concluída 100%! Todos os ${progress.total} itens foram conferidos e recebidos.`
                : `Progresso da entrada: ${progress.completed}/${progress.total} concluído(s) (${progressPct}%)`}
            </strong>
            {pendingTotal > 0 ? (
              <span>
                Faltam <strong>{pendingTotal}</strong> item(ns)
                {progress.unreviewed > 0
                  ? ` · ${progress.unreviewed} sem vínculo`
                  : ""}
                {progress.awaitingReceipt > 0
                  ? ` · ${progress.awaitingReceipt} aguardando estoque`
                  : ""}
              </span>
            ) : (
              <button
                type="button"
                className="primary small"
                onClick={onClose}
              >
                Concluir e voltar às notas
              </button>
            )}
          </div>
          <div className="purchase-progress-track" aria-hidden="true">
            <div
              className="purchase-progress-fill"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
        <p className="muted purchase-wizard-key">
          Emissão {formatDateBr(current.issuedDate)} · Chave {current.key}
        </p>
      </div>

      <div className="purchase-wizard-body">
        <aside className="purchase-wizard-sidebar" aria-label="Itens da nota">
          <div className="purchase-wizard-sidebar-head">
            <button
              type="button"
              className={`chip ${sidebarFilter === "open" ? "chip-active" : ""}`}
              onClick={() => setSidebarFilter("open")}
            >
              Pendentes ({pendingTotal})
            </button>
            <button
              type="button"
              className={`chip ${sidebarFilter === "all" ? "chip-active" : ""}`}
              onClick={() => setSidebarFilter("all")}
            >
              Todos ({progress.total})
            </button>
          </div>

          <div className="purchase-wizard-items">
            {visibleLines.length === 0 ? (
              <p className="muted purchase-wizard-empty-list">
                Nenhum item pendente!
              </p>
            ) : (
              visibleLines.map((line) => {
                const st = lineStatus(line, current.products);
                const isSelected = activeLine?.number === line.number;
                return (
                  <button
                    key={line.number}
                    type="button"
                    className={`purchase-wizard-item-btn ${isSelected ? "is-active" : ""} is-${st}`}
                    aria-current={isSelected ? "step" : undefined}
                    onClick={() => {
                      setActiveLineNumber(line.number);
                      setReopeningLine(null);
                    }}
                  >
                    <div className="purchase-wizard-item-top">
                      <span className="purchase-wizard-item-num">
                        #{line.number}
                      </span>
                      <span className={`purchase-wizard-dot dot-${st}`} />
                    </div>
                    <strong className="purchase-wizard-item-name">
                      {line.description}
                    </strong>
                    <span className="purchase-wizard-item-meta">
                      {line.quantity} {line.unit} ·{" "}
                      {st === "completed"
                        ? "Concluído"
                        : st === "awaiting_receipt"
                          ? "Falta estoque"
                          : line.suggestedProductId
                            ? "Sugestão pronta"
                            : "Sem vínculo"}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <section className="purchase-wizard-stage">
          {activeLine ? (
            <PurchaseWizardItemStage
              key={`${current.id}-${activeLine.number}-${activeLine.review?.revision ?? 0}-${activeLine.receivedCommercial}`}
              purchase={current}
              line={activeLine}
              itemIndex={activeIndex}
              totalItems={current.lines.length}
              pendingTotal={pendingTotal}
              forceEdit={reopeningLine === activeLine.number}
              locked={locked}
              submit={submit}
              onReload={onReload}
              onReopen={() => setReopeningLine(activeLine.number)}
              onPrev={
                activeIndex > 0
                  ? () => {
                      setActiveLineNumber(current.lines[activeIndex - 1].number);
                      setReopeningLine(null);
                    }
                  : undefined
              }
              onNext={
                activeIndex < current.lines.length - 1
                  ? () => {
                      setActiveLineNumber(current.lines[activeIndex + 1].number);
                      setReopeningLine(null);
                    }
                  : undefined
              }
              onCompletedStep={() => {
                setReopeningLine(null);
                goToNextPending(activeLine.number);
              }}
            />
          ) : (
            <p className="empty report-empty">
              Nenhum item encontrado nesta nota.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function PurchaseWizardItemStage({
  purchase,
  line,
  itemIndex,
  totalItems,
  pendingTotal,
  forceEdit,
  locked,
  submit,
  onReload,
  onReopen,
  onPrev,
  onNext,
  onCompletedStep,
}: {
  purchase: Detail;
  line: FiscalPurchaseLine;
  itemIndex: number;
  totalItems: number;
  pendingTotal: number;
  forceEdit: boolean;
  locked: boolean;
  submit: Submit;
  onReload: () => void;
  onReopen: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onCompletedStep: () => void;
}) {
  const status = lineStatus(line, purchase.products);
  const linkedProduct = line.review?.productId
    ? purchase.products.find((p) => p.id === line.review?.productId)
    : undefined;

  const initialMode: WizardItemMode = line.review
    ? line.review.productId
      ? "existing"
      : "none"
    : line.suggestedProductId
      ? "existing"
      : "existing";

  const [mode, setMode] = useState<WizardItemMode>(initialMode);
  const [selectedProductId, setSelectedProductId] = useState(
    line.review?.productId ?? line.suggestedProductId ?? "",
  );
  const [lookupOpen, setLookupOpen] = useState(false);

  // New product inline fields
  const defaultStoreUnit = inferStoreUnit(line.unit);
  const defaultStoreKind = inferStoreProductKind(line.unit, line.description);
  const [newName, setNewName] = useState(() =>
    suggestStoreProductName(line.unit, line.description, defaultStoreUnit),
  );
  const [newKind, setNewKind] = useState<"revenda" | "insumo">(
    defaultStoreKind,
  );
  const [newRoute, setNewRoute] = useState<"balcao" | "cozinha" | "nenhum">(
    defaultStoreKind === "insumo" ? "nenhum" : "balcao",
  );
  const [newUnit, setNewUnit] = useState<"UN" | "KG" | "L">(defaultStoreUnit);
  const [newStockControl, setNewStockControl] = useState(true);
  const [newMinimum, setNewMinimum] = useState("0");

  // Stock receipt fields
  const selectedExisting = purchase.products.find(
    (p) => p.id === selectedProductId,
  );
  const targetUnit =
    mode === "new" ? newUnit : (selectedExisting?.unit ?? defaultStoreUnit);

  const [commercialQty, setCommercialQty] = useState(line.remainingCommercial);
  const [factor, setFactor] = useState(() =>
    inferConversionFactor(line, targetUnit),
  );
  const [customCostEdited, setCustomCostEdited] = useState(false);
  const [customPriceEdited, setCustomPriceEdited] = useState(false);

  const nfeUnitPrice =
    line.unitValue && Number(line.unitValue) > 0 ? Number(line.unitValue) : 0;
  const parsedFactor = Number(factor.trim().replace(",", "."));
  const parsedQty = Number(commercialQty.trim().replace(",", "."));
  const validFactor = Number.isFinite(parsedFactor) && parsedFactor > 0;
  const validQty = Number.isFinite(parsedQty) && parsedQty > 0;

  const calculatedUnitCost =
    calculateConvertedUnitCost(
      nfeUnitPrice,
      line.unit,
      targetUnit,
      parsedFactor,
    ) ?? 0;
  const needsFactorForCost =
    isDifferentUnit(line.unit, targetUnit) && !validFactor && nfeUnitPrice > 0;
  const autoCostText =
    calculatedUnitCost > 0
      ? calculatedUnitCost.toFixed(2).replace(".", ",")
      : "0,00";
  const autoPriceText =
    calculatedUnitCost > 0
      ? (calculatedUnitCost * 2).toFixed(2).replace(".", ",")
      : "0,00";

  const [costText, setCostText] = useState(autoCostText);
  const [priceText, setPriceText] = useState(autoPriceText);
  const [busy, setBusy] = useState(false);
  const [stageError, setStageError] = useState("");

  useEffect(() => {
    if (!customCostEdited) setCostText(autoCostText);
    if (!customPriceEdited) setPriceText(autoPriceText);
  }, [autoCostText, autoPriceText, customCostEdited, customPriceEdited]);

  const stockQuantityPreview =
    validQty && validFactor
      ? (parsedQty * parsedFactor).toLocaleString("pt-BR", {
          maximumFractionDigits: 3,
        })
      : "—";

  const willControlStock =
    (mode === "new" && newStockControl) ||
    (mode === "existing" && Boolean(selectedExisting?.stockControl));
  const hasRemainingToReceive = Number(line.remainingCommercial) > 0;
  const showStockBlock = willControlStock && hasRemainingToReceive;

  const unitValText = formatUnitValue(line.unitValue);

  async function handleConfirm(receiveNow: boolean) {
    setStageError("");
    setBusy(true);
    try {
      let targetProductId: string | null = null;
      let targetProfileId: string | null = null;
      let nextReviewRevision = line.review?.revision ?? 0;

      if (mode === "new") {
        const cleanName = newName.trim();
        if (!cleanName) throw Error("Informe o nome do produto na loja.");
        const costCents = decimal(costText || "0");
        const priceCents =
          newKind === "insumo" ? 0 : decimal(priceText || "0");
        const minimumMilli = decimal(newMinimum || "0", 3);

        const created = await api<{ id: string }>(
          "commands",
          envelope({
            type: "product.create",
            name: cleanName,
            priceCents,
            costCents,
            unit: newUnit,
            stockControl: newStockControl,
            kind: newKind,
            route: newRoute,
            minimumMilli,
          }),
        );
        targetProductId = created.id;

        if (/^\d{8}$/.test(line.ncm)) {
          try {
            await api(
              "commands",
              envelope({
                type: "fiscal.productDraft",
                productId: created.id,
                expectedRevision: 0,
                expectedProduct: { name: cleanName, unit: newUnit, kind: newKind },
                effectiveFrom: purchase.issuedDate,
                data: {
                  ncm: line.ncm,
                  ...(line.gtin ? { gtin: line.gtin } : {}),
                  cestStatus: line.cest ? "informed" : "notApplicable",
                  ...(line.cest ? { cest: line.cest } : {}),
                  origin: "0",
                  taxUnit: newUnit,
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
              targetProfileId = approved.id ?? null;
            } catch {
              // Mantém rascunho se Classif não estiver carregado
            }
          } catch {
            // Prossegue com vínculo mesmo sem rascunho fiscal
          }
        }

        if (!targetProfileId) {
          try {
            const refreshed = await api<Detail>(
              `fiscal/purchases/${purchase.id}`,
            );
            targetProfileId =
              refreshed.products.find((p) => p.id === created.id)?.profileId ??
              null;
          } catch {
            targetProfileId = null;
          }
        }

        await submit({
          type: "fiscal.purchaseReview",
          purchaseId: purchase.id,
          line: line.number,
          productId: targetProductId,
          expectedProfileId: targetProfileId,
          expectedReviewRevision: nextReviewRevision,
          reason: `Produto cadastrado e vinculado na entrada da NF-e (${line.supplierCode})`,
        });
        nextReviewRevision += 1;
      } else if (mode === "existing") {
        if (!selectedExisting) {
          throw Error(
            "Selecione um produto existente ou escolha Cadastrar novo.",
          );
        }
        targetProductId = selectedExisting.id;
        targetProfileId = selectedExisting.profileId ?? null;

        const needsReview =
          !line.review || line.review.productId !== targetProductId;
        if (needsReview) {
          await submit({
            type: "fiscal.purchaseReview",
            purchaseId: purchase.id,
            line: line.number,
            productId: targetProductId,
            expectedProfileId: targetProfileId,
            expectedReviewRevision: nextReviewRevision,
            reason: `Conferência NF-e item ${line.number} (${line.supplierCode})`,
          });
          nextReviewRevision += 1;
        }
      } else {
        await submit({
          type: "fiscal.purchaseReview",
          purchaseId: purchase.id,
          line: line.number,
          productId: null,
          expectedProfileId: null,
          expectedReviewRevision: nextReviewRevision,
          reason: `Item ${line.number} conferido sem vínculo com estoque`,
        });
        nextReviewRevision += 1;
      }

      if (receiveNow && showStockBlock && targetProductId) {
        const qtyStr = commercialQty.trim().replace(",", ".");
        const factorStr = factor.trim().replace(",", ".");
        if (!/^\d+(?:\.\d{1,4})?$/.test(qtyStr) || Number(qtyStr) <= 0) {
          throw Error("Informe uma quantidade comercial válida para entrada.");
        }
        if (
          !/^\d+(?:\.\d{1,6})?$/.test(factorStr) ||
          Number(factorStr) <= 0
        ) {
          throw Error(
            `Informe o fator de conversão (${targetUnit} por ${line.unit}).`,
          );
        }
        const costCents = parseOptionalCents(costText);
        await submit({
          type: "fiscal.purchaseReceive",
          purchaseId: purchase.id,
          line: line.number,
          expectedReviewRevision: nextReviewRevision,
          expectedReceivedCommercial: line.receivedCommercial,
          commercialQuantity: qtyStr,
          conversionFactor: factorStr,
          ...(costCents !== undefined ? { unitCostCents: costCents } : {}),
          reason: `Recebimento NF-e item ${line.number}`,
        });
      }

      onReload();
      onCompletedStep();
    } catch (err) {
      setStageError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="purchase-wizard-stage-inner">
      <div className="purchase-wizard-item-card">
        <div className="purchase-line-head">
          <div>
            <span className="bento-eyebrow">
              ITEM {itemIndex + 1} DE {totalItems} · NF-E #{line.number}
            </span>
            <h3>{line.description}</h3>
          </div>
          <span
            className={
              status === "completed" ? "nfce-badge-ok" : "stock-warn-badge"
            }
          >
            {status === "completed"
              ? "Concluído"
              : status === "awaiting_receipt"
                ? "Falta receber no estoque"
                : "Aguardando conferência"}
          </span>
        </div>
        <div className="purchase-wizard-facts">
          <span>
            <strong>
              {line.quantity} {line.unit}
            </strong>
          </span>
          {unitValText && <span>Valor unit. NF-e: R$ {unitValText}</span>}
          <span>NCM {line.ncm}</span>
          <span>CEST {line.cest ?? "—"}</span>
          <span>GTIN {line.gtin ?? "—"}</span>
        </div>
        {line.receipts.length > 0 && (
          <div className="purchase-wizard-receipts">
            {line.receipts.map((receipt) => (
              <p key={receipt.id} className="muted">
                Recebido por {receipt.actor}: {receipt.commercialQuantity}{" "}
                {line.unit} × {receipt.conversionFactor} ={" "}
                {(receipt.stockQuantityMilli / 1000).toLocaleString("pt-BR")}{" "}
                {linkedProduct?.unit ?? ""}
                {receipt.unitCostCents !== null
                  ? ` · Custo ${brl(receipt.unitCostCents)}`
                  : ""}
              </p>
            ))}
          </div>
        )}
      </div>

      {status === "completed" && !forceEdit ? (
        <div className="purchase-wizard-done-box">
          <p>
            <strong>Item conferido e concluído.</strong>{" "}
            {line.review?.productName
              ? `Vinculado a ${line.review.productName}.`
              : "Conferido sem vínculo de estoque."}
          </p>
          <div className="row-actions">
            <button
              type="button"
              className="secondary small"
              disabled={locked}
              onClick={onReopen}
            >
              Revisar novamente
            </button>
            {onNext && (
              <button type="button" className="primary small" onClick={onNext}>
                Próximo item →
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="purchase-wizard-form">
          {stageError && <p role="alert">{stageError}</p>}

          <div className="purchase-wizard-section">
            <p className="bento-eyebrow">1. PRODUTO NA LOJA</p>
            <div
              className="catalog-chips"
              role="group"
              aria-label="Ação para o produto"
            >
              <button
                type="button"
                className={`chip ${mode === "existing" ? "chip-active" : ""}`}
                onClick={() => setMode("existing")}
              >
                Vincular existente
              </button>
              <button
                type="button"
                className={`chip ${mode === "new" ? "chip-active" : ""}`}
                onClick={() => {
                  setMode("new");
                  setFactor(inferConversionFactor(line, newUnit));
                }}
              >
                + Cadastrar novo
              </button>
              <button
                type="button"
                className={`chip ${mode === "none" ? "chip-active" : ""}`}
                onClick={() => setMode("none")}
              >
                Sem vínculo (uso interno)
              </button>
            </div>

            {mode === "existing" && (
              <div className="purchase-wizard-block">
                <label>
                  Produto cadastrado na loja
                  <LookupControl
                    title="Produto cadastrado na loja"
                    disabled={locked || busy}
                    onOpen={() => setLookupOpen(true)}
                  >
                    <select
                      value={selectedProductId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedProductId(nextId);
                        const prod = purchase.products.find(
                          (p) => p.id === nextId,
                        );
                        if (prod) {
                          setFactor(inferConversionFactor(line, prod.unit));
                        }
                      }}
                    >
                      <option value="">Selecione um produto…</option>
                      {purchase.products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name} · {product.unit}
                          {product.stockControl ? "" : " (sem estoque)"}
                        </option>
                      ))}
                    </select>
                  </LookupControl>
                </label>
                {line.suggestedProductId &&
                  selectedProductId === line.suggestedProductId && (
                    <p className="muted">
                      Sugestão automática encontrada no cadastro vigente.
                    </p>
                  )}
              </div>
            )}

            {mode === "new" && (
              <div className="purchase-wizard-block">
                <label>
                  Nome do produto na loja
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    disabled={locked || busy}
                    required
                  />
                </label>
                <div className="est-grid est-grid-3">
                  <label>
                    Tipo operacional
                    <select
                      value={newKind}
                      onChange={(e) => {
                        const next = e.target.value as "revenda" | "insumo";
                        setNewKind(next);
                        setNewRoute(next === "insumo" ? "nenhum" : "balcao");
                      }}
                      disabled={locked || busy}
                    >
                      <option value="revenda">Revenda</option>
                      <option value="insumo">Insumo</option>
                    </select>
                  </label>
                  <label>
                    Destino do pedido
                    <select
                      value={newRoute}
                      onChange={(e) =>
                        setNewRoute(
                          e.target.value as "balcao" | "cozinha" | "nenhum",
                        )
                      }
                      disabled={locked || busy}
                    >
                      {newKind === "revenda" && (
                        <>
                          <option value="balcao">Balcão</option>
                          <option value="cozinha">Cozinha</option>
                        </>
                      )}
                      <option value="nenhum">Sem produção</option>
                    </select>
                  </label>
                  <label>
                    Unidade na loja
                    <select
                      value={newUnit}
                      onChange={(e) => {
                        const nextU = e.target.value as "UN" | "KG" | "L";
                        setNewUnit(nextU);
                        setFactor(inferConversionFactor(line, nextU));
                      }}
                      disabled={locked || busy}
                    >
                      <option value="UN">UN</option>
                      <option value="KG">KG</option>
                      <option value="L">L</option>
                    </select>
                  </label>
                </div>
                {needsFactorForCost && (
                  <p className="error" role="status">
                    Nota em {line.unit} (R${" "}
                    {nfeUnitPrice.toFixed(2).replace(".", ",")}/{line.unit}) e
                    produto em {newUnit}. Informe o fator de conversão abaixo (
                    {newUnit} por {line.unit}) para calcular o custo e preço por{" "}
                    {newUnit}.
                  </p>
                )}
                <div className="est-grid est-grid-3">
                  <label>
                    Custo unitário (R$ / {newUnit})
                    <input
                      type="text"
                      value={costText}
                      onChange={(e) => {
                        setCustomCostEdited(true);
                        setCostText(e.target.value);
                      }}
                      disabled={locked || busy}
                    />
                  </label>
                  {newKind === "revenda" && (
                    <label>
                      Preço de venda (R$)
                      <input
                        type="text"
                        value={priceText}
                        onChange={(e) => {
                          setCustomPriceEdited(true);
                          setPriceText(e.target.value);
                        }}
                        disabled={locked || busy}
                      />
                    </label>
                  )}
                  <label>
                    Estoque mínimo ({newUnit})
                    <input
                      type="text"
                      value={newMinimum}
                      onChange={(e) => setNewMinimum(e.target.value)}
                      disabled={locked || busy}
                    />
                  </label>
                </div>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={newStockControl}
                    onChange={(e) => setNewStockControl(e.target.checked)}
                    disabled={locked || busy}
                  />{" "}
                  Controlar saldo direto no estoque
                </label>
              </div>
            )}

            {mode === "none" && (
              <p className="muted purchase-wizard-block">
                Este item será marcado como conferido sem gerar entrada no
                estoque (ex.: material de limpeza, embalagem ou uso interno).
              </p>
            )}
          </div>

          {showStockBlock && (
            <div className="purchase-wizard-section">
              <p className="bento-eyebrow">2. ENTRADA NO ESTOQUE</p>
              <div className="est-grid est-grid-3">
                <label>
                  Qtd. recebida ({line.unit})
                  <input
                    type="text"
                    value={commercialQty}
                    onChange={(e) => setCommercialQty(e.target.value)}
                    disabled={locked || busy}
                    required
                  />
                </label>
                <label>
                  Fator ({targetUnit} por {line.unit})
                  <input
                    type="text"
                    value={factor}
                    onChange={(e) => setFactor(e.target.value)}
                    placeholder={
                      line.unit.toUpperCase() === targetUnit ? "1" : "Ex: 6"
                    }
                    disabled={locked || busy}
                    required
                  />
                </label>
                {mode === "existing" && (
                  <label>
                    Custo unitário (R$ / {targetUnit})
                    <input
                      type="text"
                      value={costText}
                      onChange={(e) => {
                        setCustomCostEdited(true);
                        setCostText(e.target.value);
                      }}
                      disabled={locked || busy}
                    />
                  </label>
                )}
              </div>
              <div className="purchase-wizard-calc">
                <span>
                  Entrada prevista:{" "}
                  <strong>
                    {stockQuantityPreview} {targetUnit}
                  </strong>
                </span>
                {calculatedUnitCost > 0 && validFactor && (
                  <span>
                    Custo real estimado:{" "}
                    <strong>
                      R$ {calculatedUnitCost.toFixed(2).replace(".", ",")} /{" "}
                      {targetUnit}
                    </strong>
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="purchase-wizard-footer">
            <div className="purchase-wizard-nav">
              <button
                type="button"
                className="secondary small"
                disabled={!onPrev || busy}
                onClick={onPrev}
              >
                ← Anterior
              </button>
              <button
                type="button"
                className="secondary small"
                disabled={!onNext || busy}
                onClick={onNext}
              >
                Pular →
              </button>
            </div>
            <div className="purchase-wizard-submit">
              {showStockBlock && !line.review && (
                <button
                  type="button"
                  className="secondary"
                  disabled={locked || busy}
                  onClick={() => handleConfirm(false)}
                >
                  Só vincular
                </button>
              )}
              <button
                type="button"
                className="primary"
                disabled={locked || busy}
                onClick={() => handleConfirm(true)}
              >
                {busy
                  ? "Salvando…"
                  : showStockBlock
                    ? pendingTotal <= 1
                      ? "Confirmar e finalizar nota"
                      : "Confirmar e dar entrada →"
                    : pendingTotal <= 1
                      ? "Confirmar e finalizar nota"
                      : "Confirmar item →"}
              </button>
            </div>
          </div>
        </div>
      )}

      <LookupModal
        open={lookupOpen}
        title="Consultar produto da loja (F2)"
        placeholder="Buscar por nome ou unidade…"
        selectedValue={selectedProductId}
        items={purchase.products.map((product) => ({
          value: product.id,
          label: product.name,
          meta: `${product.unit}${product.stockControl ? "" : " · sem estoque"}`,
        }))}
        onSelect={(val) => {
          setSelectedProductId(val);
          const prod = purchase.products.find((p) => p.id === val);
          if (prod) setFactor(inferConversionFactor(line, prod.unit));
        }}
        onClose={() => setLookupOpen(false)}
      />
    </div>
  );
}
