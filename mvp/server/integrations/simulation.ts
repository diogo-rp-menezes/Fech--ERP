import { isDeepStrictEqual } from "node:util";
import {
  ensure,
  safeInt,
  totals,
  type OrderItem,
} from "../../shared/domain.js";
import type { Database } from "../repositories/Database.js";
import { OperationRepository } from "../repositories/OperationRepository.js";
import type {
  IntegrationResult,
  NfceRequest,
  PixRequest,
  SimulationGateway,
} from "./contracts.js";

type Job<Request> = {
  id: string;
  kind: "pix" | "nfce";
  provider: string;
  request: Request;
  status: "prepared" | "pending" | "completed" | "rejected" | "review";
  external_id: string | null;
  outcome: IntegrationResult | { reason: string } | null;
};

export class IntegrationSimulation {
  constructor(private readonly db: Database) {}

  // A sprint só executa no banco efêmero de teste. O servidor não expõe
  // esta classe por HTTP, nem usa resultados daqui para fechar vendas.
  private async assertTestDatabase() {
    const { rows } = await this.db.pool.query(
      "SELECT current_database() AS name",
    );
    ensure(
      /^fecho_test_[a-f0-9]{32}$/.test(rows[0].name),
      "Simulação exclusiva para banco temporário de teste.",
    );
  }

  async preparePix(input: {
    id: string;
    orderId: string;
    expectedVersion: number;
    amountCents: number;
    discountCents: number;
    service: boolean;
    accountRef: string;
    provider: string;
  }) {
    await this.assertTestDatabase();
    return this.db.transaction(async (client) => {
      const repo = new OperationRepository(client);
      const order = await repo.one("orders", input.orderId);
      repo.version(order, input.expectedVersion);
      const items: OrderItem[] = order.items;
      ensure(
        order.status === "aberta" && items.length,
        "Comanda vazia ou encerrada.",
      );
      const { totalCents } = totals(items, input.discountCents, input.service);
      const amountCents = safeInt(input.amountCents);
      ensure(
        amountCents > 0 && amountCents <= totalCents,
        "Valor PIX incompatível com a comanda.",
      );
      const request: PixRequest = {
        orderId: input.orderId,
        orderVersion: input.expectedVersion,
        amountCents,
        totalCents,
        accountRef: input.accountRef,
      };
      const existing = (
        await client.query<Job<PixRequest>>(
          "SELECT * FROM integration_jobs WHERE id=$1 OR (kind='pix' AND order_id=$2 AND status<>'rejected')",
          [input.id, input.orderId],
        )
      ).rows;
      if (existing.length) {
        const [job] = existing;
        ensure(
          existing.length === 1 &&
            job.id === input.id &&
            job.kind === "pix" &&
            job.provider === input.provider &&
            isDeepStrictEqual(job.request, request),
          "Já existe tentativa PIX para conferir nesta comanda.",
          409,
        );
        return job;
      }
      return (
        await client.query<Job<PixRequest>>(
          "INSERT INTO integration_jobs(id,kind,environment,order_id,provider,request) VALUES($1,'pix','simulation',$2,$3,$4) RETURNING *",
          [input.id, input.orderId, input.provider, JSON.stringify(request)],
        )
      ).rows[0];
    });
  }

  async prepareNfce(input: { id: string; saleId: string; provider: string }) {
    await this.assertTestDatabase();
    return this.db.transaction(async (client) => {
      const sale = await new OperationRepository(client).one(
        "sales",
        input.saleId,
      );
      ensure(!sale.reversed_at, "Venda estornada.");
      const linked = await client.query(
        "SELECT 1 FROM fiscal_documents WHERE sale_id=$1",
        [input.saleId],
      );
      ensure(
        !linked.rowCount,
        "Venda já possui documento fiscal vinculado.",
        409,
      );
      const existing = (
        await client.query<Job<NfceRequest>>(
          "SELECT * FROM integration_jobs WHERE id=$1 OR (kind='nfce' AND sale_id=$2)",
          [input.id, input.saleId],
        )
      ).rows;
      if (existing.length) {
        const [job] = existing;
        ensure(
          existing.length === 1 &&
            job.id === input.id &&
            job.kind === "nfce" &&
            job.provider === input.provider &&
            job.request.saleId === input.saleId,
          "Venda já possui trabalho fiscal.",
          409,
        );
        return job;
      }
      const request: NfceRequest = {
        saleId: input.saleId,
        target: { uf: "DF", model: 65, environment: "simulation" },
        totalCents: sale.total_cents,
        snapshot: sale.snapshot,
        payments: sale.payments,
      };
      return (
        await client.query<Job<NfceRequest>>(
          "INSERT INTO integration_jobs(id,kind,environment,sale_id,provider,request) VALUES($1,'nfce','simulation',$2,$3,$4) RETURNING *",
          [input.id, input.saleId, input.provider, JSON.stringify(request)],
        )
      ).rows[0];
    });
  }

  pix(
    id: string,
    gateway: SimulationGateway<PixRequest>,
    action: "submit" | "lookup",
  ) {
    return this.execute("pix", id, gateway, action);
  }

  nfce(
    id: string,
    gateway: SimulationGateway<NfceRequest>,
    action: "submit" | "lookup",
  ) {
    return this.execute("nfce", id, gateway, action);
  }

  private async execute<Request extends PixRequest | NfceRequest>(
    kind: Job<Request>["kind"],
    id: string,
    gateway: SimulationGateway<Request>,
    action: "submit" | "lookup",
  ) {
    await this.assertTestDatabase();
    const job = await this.db.transaction(async (client) => {
      const { rows } = await client.query<Job<Request>>(
        "SELECT * FROM integration_jobs WHERE id=$1 AND kind=$2 AND provider=$3 AND environment='simulation' FOR UPDATE",
        [id, kind, gateway.provider],
      );
      const [current] = rows;
      ensure(current, "Trabalho ou adaptador não encontrado.", 404);
      if (action !== "submit" || current.status !== "prepared")
        return {
          current,
          dispatch: action === "lookup" && current.status === "pending",
        };
      const repo = new OperationRepository(client);
      let refusal: string | undefined;
      if ("orderId" in current.request) {
        const order = await repo.one("orders", current.request.orderId);
        if (
          order.status !== "aberta" ||
          order.version !== current.request.orderVersion
        )
          refusal =
            "A comanda mudou antes do envio. Confira o valor novamente.";
      } else {
        const sale = await repo.one("sales", current.request.saleId);
        const linked = await client.query(
          "SELECT 1 FROM fiscal_documents WHERE sale_id=$1",
          [current.request.saleId],
        );
        if (sale.reversed_at || linked.rowCount)
          refusal = "A situação fiscal da venda mudou antes do envio.";
      }
      if (refusal) {
        const rejected = (
          await client.query<Job<Request>>(
            "UPDATE integration_jobs SET status='rejected', outcome=$2, updated_at=now() WHERE id=$1 RETURNING *",
            [id, JSON.stringify({ reason: refusal })],
          )
        ).rows[0];
        return { current: rejected, dispatch: false };
      }
      const claimed = (
        await client.query<Job<Request>>(
          "UPDATE integration_jobs SET status='pending', updated_at=now() WHERE id=$1 RETURNING *",
          [id],
        )
      ).rows[0];
      return { current: claimed, dispatch: true };
    });
    if (!job.dispatch) return job.current;

    // Erro de transporte deixa o trabalho pendente para consulta. Nunca há
    // reenvio automático de uma operação que pode ter sido aceita.
    const result = await gateway[action](id, job.current.request);
    return this.db.transaction(async (client) => {
      const current = (
        await client.query<Job<Request>>(
          "SELECT * FROM integration_jobs WHERE id=$1 FOR UPDATE",
          [id],
        )
      ).rows[0];
      if (current.status !== "pending") return current;
      let status: Job<Request>["status"] = "review";
      let externalId: string | null = null;
      if (result.reference === id) {
        if (result.status === "pending" || result.status === "rejected")
          status = result.status;
        if (
          result.status === "confirmed" &&
          "accountRef" in current.request &&
          result.accountRef === current.request.accountRef &&
          result.amountCents === current.request.amountCents &&
          result.paymentId.trim()
        ) {
          status = "completed";
          externalId = result.paymentId;
        }
        if (
          result.status === "authorized" &&
          "target" in current.request &&
          result.totalCents === current.request.totalCents &&
          result.protocol.trim()
        ) {
          status = "completed";
          externalId = result.protocol;
        }
      }
      if (
        externalId &&
        (
          await client.query(
            "SELECT 1 FROM integration_jobs WHERE id<>$1 AND kind=$2 AND provider=$3 AND environment='simulation' AND external_id=$4",
            [id, kind, gateway.provider, externalId],
          )
        ).rowCount
      ) {
        status = "review";
        externalId = null;
      }
      return (
        await client.query<Job<Request>>(
          "UPDATE integration_jobs SET status=$2, external_id=$3, outcome=$4, updated_at=now() WHERE id=$1 RETURNING *",
          [
            id,
            status,
            externalId,
            JSON.stringify(
              status === "review"
                ? { reason: "Resultado incompatível ou repetido." }
                : result,
            ),
          ],
        )
      ).rows[0];
    });
  }
}
