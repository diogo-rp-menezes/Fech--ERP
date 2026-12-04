import type { FastifyReply, FastifyRequest } from "fastify";
import { BaseController } from "./BaseController.js";
import { AuthService } from "../services/authService.js";
import { OperationService } from "../services/operationService.js";
import {
  QueryService,
  salesCSV,
  receiptsCSV,
} from "../services/queryService.js";
import { envelopeSchema } from "../../shared/commands.js";
import { z } from "zod";
export class OperationController extends BaseController {
  constructor(
    private auth: AuthService,
    private operations: OperationService,
    private queries: QueryService,
  ) {
    super();
  }
  private actor(request: FastifyRequest) {
    return this.auth.actor(request.cookies.fecho);
  }
  async state(request: FastifyRequest, reply: FastifyReply) {
    return this.success(
      reply,
      await this.queries.state(await this.actor(request)),
    );
  }
  async execute(request: FastifyRequest, reply: FastifyReply) {
    return this.success(
      reply,
      await this.operations.execute(
        await this.actor(request),
        envelopeSchema.parse(request.body),
      ),
    );
  }
  async report(request: FastifyRequest, reply: FastifyReply) {
    const query = z
      .object({
        date: z.iso.date(),
        format: z.enum(["json", "csv", "receipts-csv"]).default("json"),
      })
      .parse(request.query);
    const report = await this.queries.report(
      await this.actor(request),
      query.date,
    );
    if (query.format === "csv" || query.format === "receipts-csv") {
      reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header(
          "Content-Disposition",
          `attachment; filename="fecho-${query.format === "csv" ? "vendas" : "recebimentos"}-${query.date}.csv"`,
        );
      return reply.send(
        query.format === "csv" ? salesCSV(report) : receiptsCSV(report),
      );
    }
    return this.success(reply, report);
  }
  async audit(request: FastifyRequest, reply: FastifyReply) {
    return this.success(
      reply,
      await this.queries.audit(await this.actor(request)),
    );
  }
  async users(request: FastifyRequest, reply: FastifyReply) {
    return this.success(
      reply,
      await this.queries.users(await this.actor(request)),
    );
  }
}
