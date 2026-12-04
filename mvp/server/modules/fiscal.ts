import { randomUUID } from "node:crypto";
import { OperationRepository } from "../repositories/OperationRepository.js";
import { ensure, type Actor } from "../../shared/domain.js";
import type { Command } from "../../shared/commands.js";
import { readExternalDocument } from "../services/fiscalService.js";
export async function handleFiscal(
  repo: OperationRepository,
  _actor: Actor,
  command: Extract<
    Command,
    { type: "fiscal.import" | "fiscal.review" | "fiscal.cancelExternal" }
  >,
): Promise<{ id: string; [key: string]: unknown }> {
  const c = repo.client;
  const id = randomUUID();
  switch (command.type) {
    case "fiscal.import": {
      const sale = await repo.one("sales", command.saleId);
      ensure(!sale.reversed_at, "Venda estornada.");
      const doc = readExternalDocument(command.xml);
      ensure(
        doc.totalCents ===
          sale.total_cents -
            (command.basis === "sem_servico" ? sale.snapshot.serviceCents : 0),
        "Total do documento difere da venda.",
      );
      const site = (await c.query("SELECT issuer_cnpj FROM site WHERE id=1"))
        .rows[0];
      ensure(
        site.issuer_cnpj && site.issuer_cnpj === doc.issuerCnpj,
        "Configure o CNPJ da loja e confira o emitente do XML.",
      );
      ensure(
        !(
          await c.query(
            "SELECT 1 FROM fiscal_documents WHERE sale_id=$1 OR access_key=$2",
            [sale.id, doc.key],
          )
        ).rowCount,
        "Venda ou chave já vinculada.",
        409,
      );
      await c.query(
        "INSERT INTO fiscal_documents(id,sale_id,access_key,total_cents,protocol,xml,basis) VALUES($1,$2,$3,$4,$5,$6,$7)",
        [
          id,
          sale.id,
          doc.key,
          doc.totalCents,
          doc.protocol,
          command.xml,
          command.basis ?? "conta",
        ],
      );
      return { id, status: "informado_pelo_xml" };
    }

    case "fiscal.review": {
      const doc = await repo.one("fiscal_documents", command.documentId);
      ensure(
        doc.status !== "cancelado_no_emissor",
        "Documento já marcado como cancelado no emissor.",
      );
      await c.query(
        "UPDATE fiscal_documents SET status='conferido_manualmente',reviewed_at=now(),reason=$2 WHERE id=$1",
        [doc.id, command.reason],
      );
      return { id: doc.id };
    }

    case "fiscal.cancelExternal": {
      const doc = await repo.one("fiscal_documents", command.documentId);
      ensure(
        doc.status !== "cancelado_no_emissor",
        "Cancelamento externo já registrado.",
        409,
      );
      await c.query(
        "UPDATE fiscal_documents SET status='cancelado_no_emissor',reviewed_at=now(),reason=$2 WHERE id=$1",
        [
          doc.id,
          command.reason + " · Referência externa: " + command.reference,
        ],
      );
      return { id: doc.id };
    }
  }
}
