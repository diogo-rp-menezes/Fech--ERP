import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { ensure } from "../../shared/domain.js";
import { hasPermission } from "../../shared/rbac.js";
import { AuthService } from "../services/authService.js";
import { BaseController } from "./BaseController.js";
export class AuthController extends BaseController {
  constructor(
    private auth: AuthService,
    private secure: boolean,
  ) {
    super();
  }
  async login(request: FastifyRequest, reply: FastifyReply) {
    const input = z
      .object({
        username: z.string().min(1).max(80),
        credential: z.string().min(1).max(200),
        pin: z.boolean().default(false),
      })
      .strict()
      .parse(request.body);
    ensure(
      !input.pin || request.cookies.fecho_terminal,
      "PIN exige terminal cadastrado.",
      401,
    );
    if (request.cookies.fecho) await this.auth.logout(request.cookies.fecho);
    const result = await this.auth.login(
      input.username,
      input.credential,
      input.pin ? request.cookies.fecho_terminal : undefined,
    );
    ensure(
      !input.pin || result.actor.terminalId,
      "PIN exige terminal cadastrado.",
      401,
    );
    reply.setCookie("fecho", result.token, {
      path: "/",
      httpOnly: true,
      secure: this.secure,
      sameSite: "strict",
      maxAge: 43200,
    });
    return this.success(reply, result.actor);
  }
  async logout(request: FastifyRequest, reply: FastifyReply) {
    if (request.cookies.fecho) await this.auth.logout(request.cookies.fecho);
    reply.clearCookie("fecho", { path: "/" });
    return this.success(reply, { ok: true });
  }
  async createUser(request: FastifyRequest, reply: FastifyReply) {
    const actor = await this.auth.actor(request.cookies.fecho);
    ensure(
      hasPermission(actor, "team.manage"),
      "Perfil sem permissão para criar usuários.",
      403,
    );
    return this.success(
      reply,
      await this.auth.createUser(request.body, actor),
      201,
    );
  }
  async terminal(request: FastifyRequest, reply: FastifyReply) {
    const { name } = z
      .object({ name: z.string().trim().min(1).max(80) })
      .strict()
      .parse(request.body);
    const result = await this.auth.registerTerminal(
      await this.auth.actor(request.cookies.fecho),
      name,
    );
    reply.setCookie("fecho_terminal", result.token, {
      path: "/",
      httpOnly: true,
      secure: this.secure,
      sameSite: "strict",
      maxAge: 31536000,
    });
    return this.success(reply, { id: result.id }, 201);
  }
}
