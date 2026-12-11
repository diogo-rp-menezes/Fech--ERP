import { createHash } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { BaseController } from "./BaseController.js";
import { AuthService } from "../services/authService.js";
import { OperationService } from "../services/operationService.js";
import {
  QueryService,
  auditCSV,
  salesCSV,
  receiptsCSV,
  shiftsCSV,
  dailyPackage,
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
  async closedShifts(request: FastifyRequest, reply: FastifyReply) {
    const query = z
      .object({
        from: z.iso.date(),
        to: z.iso.date(),
      })
      .parse(request.query);
    return this.success(
      reply,
      await this.queries.closedShiftsRange(
        await this.actor(request),
        query.from,
        query.to,
      ),
    );
  }
  async createShiftConference(request: FastifyRequest, reply: FastifyReply) {
    const { shiftId } = z.object({ shiftId: z.uuid() }).parse(request.params);
    const body = z
      .strictObject({
        status: z.enum([
          "conferido",
          "conferido_com_ajuste",
          "divergencia_pendente",
        ]),
        cashCountedCents: z.number().int().min(0),
        retainedCents: z.number().int().min(0),
        remittedCents: z.number().int().min(0),
        cardCents: z.number().int().min(0),
        pixCents: z.number().int().min(0),
        creditCents: z.number().int().min(0),
        notes: z.string().max(500).default(""),
      })
      .parse(request.body);
    return this.success(
      reply,
      await this.queries.recordShiftConference(
        await this.actor(request),
        shiftId,
        body,
      ),
    );
  }
  async sales(request: FastifyRequest, reply: FastifyReply) {
    const query = z
      .object({
        from: z.iso.date(),
        to: z.iso.date(),
      })
      .parse(request.query);
    return this.success(
      reply,
      await this.queries.salesRange(
        await this.actor(request),
        query.from,
        query.to,
      ),
    );
  }
  async report(request: FastifyRequest, reply: FastifyReply) {
    const query = z
      .object({
        date: z.iso.date(),
        format: z
          .enum(["json", "csv", "receipts-csv", "shifts-csv", "package"])
          .default("json"),
      })
      .parse(request.query);
    const report = await this.queries.report(
      await this.actor(request),
      query.date,
    );
    if (query.format === "package") {
      const pkg = dailyPackage(report);
      reply
        .header("Content-Type", "application/json; charset=utf-8")
        .header("X-Fecho-SHA256", pkg.packageSha256)
        .header(
          "Content-Disposition",
          `attachment; filename="fecho-pacote-diario-${query.date}.json"`,
        );
      return reply.send(pkg);
    }
    if (
      query.format === "csv" ||
      query.format === "receipts-csv" ||
      query.format === "shifts-csv"
    ) {
      const content =
        query.format === "csv"
          ? salesCSV(report)
          : query.format === "receipts-csv"
            ? receiptsCSV(report)
            : shiftsCSV(report);
      const name =
        query.format === "csv"
          ? "vendas"
          : query.format === "receipts-csv"
            ? "recebimentos"
            : "turnos";
      const sha256 = createHash("sha256").update(content).digest("hex");
      reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header("X-Fecho-SHA256", sha256)
        .header(
          "Content-Disposition",
          `attachment; filename="fecho-${name}-${query.date}.csv"`,
        );
      return reply.send(content);
    }
    return this.success(reply, report);
  }
  async audit(request: FastifyRequest, reply: FastifyReply) {
    const query = z
      .object({
        from: z.iso.date().optional(),
        to: z.iso.date().optional(),
        actorId: z.uuid().optional(),
        category: z.string().trim().max(40).optional(),
        q: z.string().trim().max(120).optional(),
        limit: z.coerce.number().int().min(1).max(1000).optional(),
        offset: z.coerce.number().int().min(0).max(100_000).optional(),
        format: z.enum(["json", "csv"]).optional(),
      })
      .parse(request.query);
    const data = await this.queries.audit(await this.actor(request), {
      ...query,
      limit: query.format === "csv" ? 1000 : query.limit,
      offset: query.format === "csv" ? 0 : query.offset,
    });
    if (query.format === "csv") {
      const content = auditCSV(data.events);
      reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header(
          "Content-Disposition",
          `attachment; filename="fecho-auditoria-${query.from ?? "inicio"}-a-${query.to ?? "hoje"}.csv"`,
        );
      return reply.send(content);
    }
    return this.success(reply, data);
  }
  async users(request: FastifyRequest, reply: FastifyReply) {
    return this.success(
      reply,
      await this.queries.users(await this.actor(request)),
    );
  }
  async roles(request: FastifyRequest, reply: FastifyReply) {
    return this.success(
      reply,
      await this.queries.roles(await this.actor(request)),
    );
  }
}
