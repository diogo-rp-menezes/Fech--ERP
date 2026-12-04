import { useEffect, useState } from "react";
import type {
  FiscalPurchase,
  FiscalPurchaseLine,
} from "../shared/fiscalCatalog.js";
import { api, envelope } from "./api.js";
import { field, Panel, type FormHandler, type Submit } from "./components.js";
import { TaskLauncher, WorkspaceForm } from "./Workspace.js";

type Detail = Pick<FiscalPurchase, "id" | "key" | "supplier" | "issuedDate"> & {
  lines: FiscalPurchaseLine[];
  products: {
    id: string;
    name: string;
    unit: string;
    profileId: string | null;
  }[];
};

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
  const [lineFilter, setLineFilter] = useState("pending");
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    setError("");
    api<FiscalPurchase[]>("fiscal/purchases")
      .then((data) => {
        if (current) setNotes(data);
      })
      .catch((error) => {
        if (current) setError(error.message);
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
      .catch((error) => {
        if (current) setError(error.message);
      });
    return () => {
      current = false;
    };
  }, [selected, revision, reload]);
  const current = detail?.id === selected ? detail : undefined;
  const shown =
    current?.lines.filter(
      (line) =>
        lineFilter === "all" ||
        (!line.review &&
          (lineFilter === "pending" || !line.suggestedProductId)),
    ) ?? [];

  return (
    <>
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
        {notes?.map((note) => (
          <button
            type="button"
            className="secondary list-row"
            key={note.id}
            aria-pressed={selected === note.id}
            onClick={() => setSelected(note.id)}
          >
            {note.supplier} · {note.issuedDate} · {note.pending}/{note.count}{" "}
            pendentes
          </button>
        ))}
        {notes?.length === 0 && <p>Nenhuma nota de compra importada.</p>}
      </Panel>
      {current && (
        <Panel
          title={`Itens da nota · ${current.supplier}`}
          filters={
            <label>
              Exibir itens
              <select
                value={lineFilter}
                onChange={(event) => setLineFilter(event.target.value)}
              >
                <option value="pending">Pendentes</option>
                <option value="exceptions">Só exceções pendentes</option>
                <option value="all">Todos</option>
              </select>
            </label>
          }
        >
          <p className="muted">Chave {current.key}</p>
          {!shown.length && <p>Nenhum item neste filtro.</p>}
          {shown.map((line) => (
            <article className="list-row" key={line.number}>
              <strong>
                {line.number} · {line.description}
              </strong>
              <p>
                {line.quantity} {line.unit} · NCM {line.ncm} · CEST{" "}
                {line.cest ?? "ausente"} · GTIN {line.gtin ?? "ausente"}
              </p>
              {line.review ? (
                <>
                  <p>
                    Conferido por {line.review.actor} ·{" "}
                    {line.review.productName ?? "Sem vínculo"} ·{" "}
                    {line.review.reason}
                  </p>
                  {line.review.differences.map((reason) => (
                    <p key={reason}>{reason}</p>
                  ))}
                </>
              ) : (
                <p>
                  {line.suggestedProductId
                    ? "Correspondência encontrada no cadastro vigente."
                    : "Requer conferência manual."}
                </p>
              )}
              <TaskLauncher
                title={`Conferir item ${line.number}`}
                label={line.review ? "Revisar novamente" : "Conferir item"}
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
            </article>
          ))}
        </Panel>
      )}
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
  return (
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
        {item.description} · {item.quantity} {item.unit} · NCM {item.ncm} · CEST{" "}
        {item.cest ?? "ausente"}
      </p>
      <label>
        Produto da loja
        <select
          name="product"
          required
          defaultValue={
            item.review
              ? (item.review.productId ?? "none")
              : (item.suggestedProductId ?? "")
          }
        >
          <option value="">Selecione</option>
          <option value="none">Conferir sem vínculo com produto</option>
          {reviewed.products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} · {product.unit}
            </option>
          ))}
        </select>
      </label>
      {field("Justificativa da conferência", "reason")}
      <button disabled={locked}>Salvar conferência</button>
    </WorkspaceForm>
  );
}
