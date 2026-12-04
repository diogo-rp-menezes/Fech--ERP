import { useState } from "react";
import type { Order } from "../shared/views.js";
import { orderDisplayName } from "../shared/order-search.js";
import type { FormHandler, Submit } from "./components.js";
import { TaskWindow, WorkspaceForm } from "./Workspace.js";
export function OrderIdentity({
  order,
  locked,
  form,
  submit,
}: {
  order: Order;
  locked: boolean;
  form: FormHandler;
  submit: Submit;
}) {
  const [editing, setEditing] = useState<{
    version: number;
    name: string;
  } | null>(null);
  const stale = editing && editing.version !== order.version;
  return (
    <section className="order-identity" aria-label="Identificação da comanda">
      <div className="row">
        <div>
          <span className="muted">Nome na comanda</span>
          <strong className="order-identity-name">
            {orderDisplayName(order)}
          </strong>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={locked}
          onClick={() =>
            setEditing({ version: order.version, name: order.guest_name })
          }
        >
          {order.guest_name ? "Editar nome" : "Identificar comanda"}
        </button>
      </div>
      {editing && (
        <TaskWindow
          open
          title={`Nome na comanda · Mesa ${order.table_number} · Comanda #${order.order_number}`}
          onClose={() => setEditing(null)}
          compact
        >
          <p className="muted">
            Identificação desta comanda, sem cadastro de cliente.
          </p>
          {order.customer_name && (
            <p className="notice">
              Cliente cadastrado vinculado:{" "}
              <strong>{order.customer_name}</strong>. O nome digitado não altera
              esse vínculo.
            </p>
          )}
          <WorkspaceForm
            onSubmit={form(async (data) => {
              if (stale || locked) return;
              if (
                await submit({
                  type: "order.name",
                  orderId: order.id,
                  expectedVersion: editing.version,
                  guestName: String(data.get("guestName") ?? ""),
                })
              )
                setEditing(null);
            })}
          >
            <label>
              Nome na comanda (opcional)
              <input
                name="guestName"
                value={editing.name}
                maxLength={120}
                placeholder="Ex.: João do balcão"
                onChange={(event) =>
                  setEditing({ ...editing, name: event.target.value })
                }
              />
            </label>
            <p className="muted">
              Deixe vazio para remover o nome livre. Fiado utiliza um cliente
              cadastrado no caixa.
            </p>
            {stale && (
              <div className="notice" role="alert">
                <p>
                  A comanda foi alterada em outro terminal. Nome atual:{" "}
                  <strong>{orderDisplayName(order)}</strong>.
                </p>
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    setEditing({ ...editing, version: order.version })
                  }
                >
                  Conferi a comanda; manter meu nome digitado
                </button>
              </div>
            )}
            <button disabled={locked || !!stale}>Salvar nome</button>
          </WorkspaceForm>
        </TaskWindow>
      )}
    </section>
  );
}
