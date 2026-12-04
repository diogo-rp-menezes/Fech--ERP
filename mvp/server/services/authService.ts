import { createHash, randomBytes, randomUUID } from "node:crypto";
import argon2 from "argon2";
import { z } from "zod";
import { Database } from "../repositories/Database.js";
import { ensure, roles, type Actor } from "../../shared/domain.js";
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export const userSchema = z
  .object({
    username: z.string().trim().min(3).max(80),
    name: z.string().trim().min(1).max(120),
    password: z.string().min(12).max(200),
    pin: z.string().regex(/^\d{6,12}$/),
    role: z.enum(roles),
  })
  .strict();
export class AuthService {
  constructor(private db: Database) {}
  async createUser(input: unknown, actor?: Actor) {
    const data = userSchema.parse(input);
    const password = await argon2.hash(data.password, {
      type: argon2.argon2id,
    });
    const pin = await argon2.hash(data.pin, { type: argon2.argon2id });
    const id = randomUUID();
    await this.db.transaction(async (c) => {
      if (actor)
        ensure(
          (
            await c.query(
              "SELECT 1 FROM users WHERE id=$1 AND active AND role='Gerente'",
              [actor.id],
            )
          ).rowCount,
          "Acesso de gerente revogado.",
          403,
        );
      await c.query(
        "INSERT INTO users(id,username,name,role,password_hash,pin_hash) VALUES($1,$2,$3,$4,$5,$6)",
        [id, data.username, data.name, data.role, password, pin],
      );
      if (actor)
        await c.query(
          "INSERT INTO audit(actor_id,command_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)",
          [
            actor.id,
            randomUUID(),
            "user.create",
            id,
            JSON.stringify({ username: data.username, role: data.role }),
          ],
        );
    });
    return { id, username: data.username, name: data.name, role: data.role };
  }
  async login(username: string, credential: string, terminalToken?: string) {
    const attempt = (
      await this.db.pool.query(
        "SELECT locked_until>now() AS locked FROM login_attempts WHERE username=$1",
        [username],
      )
    ).rows[0];
    ensure(
      !attempt?.locked,
      "Usuário ou credencial inválida; acesso temporariamente bloqueado após tentativas.",
      401,
    );
    const result = await this.db.pool.query(
      "SELECT * FROM users WHERE username=$1 AND active=true",
      [username],
    );
    const user = result.rows[0];
    let terminalId: string | undefined;
    if (terminalToken) {
      terminalId = (
        await this.db.pool.query(
          "SELECT id FROM terminals WHERE token_hash=$1 AND active=true",
          [digest(terminalToken)],
        )
      ).rows[0]?.id;
      ensure(terminalId, "Terminal não cadastrado.", 401);
    }
    // Verificação fictícia mantém custo semelhante mesmo quando o usuário não existe.
    const hash = user
      ? terminalToken
        ? user.pin_hash
        : user.password_hash
      : await argon2.hash(randomBytes(24), { type: argon2.argon2id });
    const valid = await argon2.verify(hash, credential);
    if (!user || !valid) {
      await this.db.transaction(async (c) => {
        await c.query(
          `INSERT INTO login_attempts(username,failures,locked_until) VALUES($1,1,NULL) ON CONFLICT(username) DO UPDATE
        SET failures=CASE WHEN login_attempts.locked_until<now() THEN 1 ELSE login_attempts.failures+1 END,
        locked_until=CASE WHEN login_attempts.locked_until<now() THEN NULL WHEN login_attempts.failures>=4 THEN now()+interval '10 minutes' ELSE NULL END`,
          [username],
        );
      });
      ensure(false, "Usuário ou credencial inválida.", 401);
    }
    const token = randomBytes(32).toString("base64url");
    await this.db.transaction(async (c) => {
      ensure(
        (await c.query("SELECT 1 FROM users WHERE id=$1 AND active", [user.id]))
          .rowCount,
        "Acesso revogado.",
        401,
      );
      ensure(
        !(
          await c.query(
            "SELECT 1 FROM login_attempts WHERE username=$1 AND locked_until>now()",
            [username],
          )
        ).rowCount,
        "Acesso temporariamente bloqueado.",
        401,
      );
      await c.query("DELETE FROM login_attempts WHERE username=$1", [username]);
      await c.query(
        "INSERT INTO sessions(token_hash,user_id,terminal_id,expires_at) VALUES($1,$2,$3,now()+interval '12 hours')",
        [digest(token), user.id, terminalId],
      );
    });
    return {
      token,
      actor: {
        id: user.id,
        name: user.name,
        role: user.role,
        terminalId,
      } as Actor,
    };
  }
  async actor(token?: string): Promise<Actor> {
    ensure(token, "Entre para continuar.", 401);
    const { rows } = await this.db.pool.query(
      `SELECT u.id,u.name,u.role,s.terminal_id FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN terminals t ON t.id=s.terminal_id
      WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active AND (s.terminal_id IS NULL OR t.active)`,
      [digest(token)],
    );
    ensure(rows[0], "Sessão encerrada. Entre novamente.", 401);
    return {
      id: rows[0].id,
      name: rows[0].name,
      role: rows[0].role,
      terminalId: rows[0].terminal_id,
    };
  }
  async logout(token: string) {
    await this.db.pool.query("DELETE FROM sessions WHERE token_hash=$1", [
      digest(token),
    ]);
  }
  async registerTerminal(actor: Actor, name: string) {
    ensure(
      actor.role === "Gerente",
      "Apenas o gerente cadastra terminais.",
      403,
    );
    const token = randomBytes(32).toString("base64url");
    const id = randomUUID();
    await this.db.transaction(async (c) => {
      ensure(
        (
          await c.query(
            "SELECT 1 FROM users WHERE id=$1 AND active AND role='Gerente'",
            [actor.id],
          )
        ).rowCount,
        "Acesso de gerente revogado.",
        403,
      );
      await c.query(
        "INSERT INTO terminals(id,name,token_hash) VALUES($1,$2,$3)",
        [id, name, digest(token)],
      );
      await c.query(
        "INSERT INTO audit(actor_id,command_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)",
        [
          actor.id,
          randomUUID(),
          "terminal.register",
          id,
          JSON.stringify({ name }),
        ],
      );
    });
    return { id, token };
  }
}
