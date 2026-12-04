import { useState } from "react";
import type { Product } from "../shared/views.js";
import { FiscalClassificationLab } from "./FiscalClassificationLab.js";
import { Panel, type FormHandler, type Submit } from "./components.js";
import { TaskLauncher, WorkspaceForm } from "./Workspace.js";

export function TrainingFiscalLab({
  products,
  locked,
  form,
  submit,
}: {
  products: Product[];
  locked: boolean;
  form: FormHandler;
  submit: Submit;
}) {
  const [selected, setSelected] = useState("");
  const options = products.filter(
    ({ kind }) => kind === "revenda" || kind === "preparado",
  );
  const product = options.find(({ id }) => id === selected) ?? options[0];
  return (
    <div className="workspace catalog-workspace">
      <Panel
        title="Laboratório fiscal"
        toolbar={
          <TaskLauncher title="Produtos para ensaio" disabled={locked}>
            <p>
              Carrega quatro produtos fictícios. Repetir preserva os saldos e
              cadastros existentes.
            </p>
            <WorkspaceForm
              onSubmit={form(async () =>
                submit({ type: "catalog.seedDemo", confirm: true }),
              )}
            >
              <label className="check">
                <input type="checkbox" required /> Quero adicionar produtos
                fictícios para testar esta instalação
              </label>
              <button disabled={locked}>Carregar produtos de ensaio</button>
            </WorkspaceForm>
          </TaskLauncher>
        }
      >
        <p>
          Use dados fictícios para testar classificação e revisão de
          fornecedores.
        </p>
        {product && (
          <>
            <label>
              Produto do ensaio
              <select
                value={product.id}
                onChange={(event) => setSelected(event.target.value)}
              >
                {options.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </select>
            </label>
            <TaskLauncher
              title="Simular classificação fiscal"
              disabled={locked}
            >
              <FiscalClassificationLab product={product} />
            </TaskLauncher>
          </>
        )}
      </Panel>
    </div>
  );
}
