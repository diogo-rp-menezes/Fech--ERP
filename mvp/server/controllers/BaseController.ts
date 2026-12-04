import type { FastifyReply } from "fastify";
export class BaseController {
  protected success(reply: FastifyReply, data: unknown, status = 200) {
    return reply.code(status).send(data);
  }
}
