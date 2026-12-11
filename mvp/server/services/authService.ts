import { createHash, randomBytes, randomUUID } from "node:crypto";
import argon2 from "argon2";
import { z } from "zod";
import { Database } from "../repositories/Database.js";
import { ensure, type Actor } from "../../shared/domain.js";
import { ALL_PERMISSION_KEYS, hasPermission } from "../../shared/rbac.js";
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export const userSchema = z
  .object({
    username: z.string().trim().min(3).max(80),
    name: z.string().trim().min(1).max(120),
    password: z.string().min(12).max(200),
    pin: z.string().regex(/^\d{6,12}$/),
    role: z.string().trim().min(2).max(40),
  })
  .strict();
export const resetCredentialsSchema = z
  .object({
    password: z.string().min(12).max(200).optional(),
    pin: z.string().regex(/^\d{6,12}$/).optional(),
  })
  .strict()
  .refine(
    (d) => Boolean(d.password || d.pin),
    "Informe uma nova senha e/ou um novo PIN.",
  );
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
          hasPermission(actor, "team.manage") &&
            (
              await c.query(
                `SELECT 1 FROM users u
                   LEFT JOIN rbac_roles r ON r.name = u.role
                  WHERE u.id=$1 AND u.active AND (r.is_admin = true OR 'team.manage' = ANY(r.permissions))`,
                [actor.id],
              )
            ).rowCount,
          "Acesso de administração revogado.",
          403,
        );
      ensure(
        (
          await c.query("SELECT 1 FROM rbac_roles WHERE name=$1", [data.role])
        ).rowCount,
        `Papel "${data.role}" não encontrado.`,
        422,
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
    const roleRow = (
      await this.db.pool.query(
        "SELECT is_admin, permissions FROM rbac_roles WHERE name=$1",
        [user.role],
      )
    ).rows[0];
    const permissions: string[] = roleRow?.is_admin
      ? [...ALL_PERMISSION_KEYS]
      : Array.isArray(roleRow?.permissions)
        ? roleRow.permissions
        : [];
    return {
      token,
      actor: {
        id: user.id,
        name: user.name,
        role: user.role,
        terminalId,
        permissions,
      } as Actor,
    };
  }
  async actor(token?: string): Promise<Actor> {
    ensure(token, "Entre para continuar.", 401);
    const { rows } = await this.db.pool.query(
      `SELECT u.id,u.name,u.role,s.terminal_id,r.is_admin,r.permissions
         FROM sessions s
         JOIN users u ON u.id=s.user_id
         LEFT JOIN rbac_roles r ON r.name=u.role
         LEFT JOIN terminals t ON t.id=s.terminal_id
        WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active AND (s.terminal_id IS NULL OR t.active)`,
      [digest(token)],
    );
    ensure(rows[0], "Sessão encerrada. Entre novamente.", 401);
    const permissions: string[] = rows[0].is_admin
      ? [...ALL_PERMISSION_KEYS]
      : Array.isArray(rows[0].permissions)
        ? rows[0].permissions
        : [];
    return {
      id: rows[0].id,
      name: rows[0].name,
      role: rows[0].role,
      terminalId: rows[0].terminal_id,
      permissions,
    };
  }
  async logout(token: string) {
    await this.db.pool.query("DELETE FROM sessions WHERE token_hash=$1", [
      digest(token),
    ]);
  }
  async registerTerminal(actor: Actor, name: string) {
    ensure(
      hasPermission(actor, "team.manage"),
      "Perfil sem permissão para cadastrar terminais.",
      403,
    );
    const token = randomBytes(32).toString("base64url");
    const id = randomUUID();
    await this.db.transaction(async (c) => {
      ensure(
        (
          await c.query(
            `SELECT 1 FROM users u LEFT JOIN rbac_roles r ON r.name=u.role
              WHERE u.id=$1 AND u.active AND (r.is_admin=true OR 'team.manage' = ANY(r.permissions))`,
            [actor.id],
          )
        ).rowCount,
        "Acesso de administração revogado.",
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
  async listTerminals(actor: Actor) {
    ensure(
      hasPermission(actor, "team.manage"),
      "Perfil sem permissão para listar terminais.",
      403,
    );
    return (
      await this.db.pool.query(
        `SELECT t.id, t.name, t.active,
                COUNT(s.token_hash) FILTER (WHERE s.expires_at > now())::int AS active_sessions
           FROM terminals t
           LEFT JOIN sessions s ON s.terminal_id = t.id
          GROUP BY t.id
          ORDER BY t.active DESC, t.name ASC`,
      )
    ).rows;
  }
  async revokeTerminal(actor: Actor, terminalId: string) {
    ensure(
      hasPermission(actor, "team.manage"),
      "Perfil sem permissão para revogar terminais.",
      403,
    );
    await this.db.transaction(async (c) => {
      const term = (
        await c.query("SELECT id, name, active FROM terminals WHERE id=$1 FOR UPDATE", [
          terminalId,
        ])
      ).rows[0];
      ensure(term, "Terminal não encontrado.", 404);
      await c.query("UPDATE terminals SET active=false WHERE id=$1", [
        terminalId,
      ]);
      await c.query("DELETE FROM sessions WHERE terminal_id=$1", [terminalId]);
      await c.query(
        "INSERT INTO audit(actor_id,command_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)",
        [
          actor.id,
          randomUUID(),
          "terminal.revoke",
          terminalId,
          JSON.stringify({ name: term.name }),
        ],
      );
    });
    return { id: terminalId, active: false };
  }
  async resetUserCredentials(actor: Actor, userId: string, input: unknown) {
    ensure(
      hasPermission(actor, "team.manage"),
      "Perfil sem permissão para redefinir credenciais.",
      403,
    );
    const data = resetCredentialsSchema.parse(input);
    const passwordHash = data.password
      ? await argon2.hash(data.password, { type: argon2.argon2id })
      : null;
    const pinHash = data.pin
      ? await argon2.hash(data.pin, { type: argon2.argon2id })
      : null;
    await this.db.transaction(async (c) => {
      const user = (
        await c.query(
          "SELECT id, username, name FROM users WHERE id=$1 FOR UPDATE",
          [userId],
        )
      ).rows[0];
      ensure(user, "Usuário não encontrado.", 404);
      if (passwordHash) {
        await c.query("UPDATE users SET password_hash=$2 WHERE id=$1", [
          user.id,
          passwordHash,
        ]);
        await c.query("DELETE FROM sessions WHERE user_id=$1", [user.id]);
      }
      if (pinHash) {
        await c.query("UPDATE users SET pin_hash=$2 WHERE id=$1", [
          user.id,
          pinHash,
        ]);
      }
      await c.query("DELETE FROM login_attempts WHERE username=$1", [
        user.username,
      ]);
      await c.query(
        "INSERT INTO audit(actor_id,command_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)",
        [
          actor.id,
          randomUUID(),
          "user.resetCredentials",
          user.id,
          JSON.stringify({
            username: user.username,
            passwordReset: Boolean(passwordHash),
            pinReset: Boolean(pinHash),
          }),
        ],
      );
    });
    return {
      id: userId,
      passwordReset: Boolean(passwordHash),
      pinReset: Boolean(pinHash),
    };
  }
  async unlockUser(actor: Actor, userId: string) {
    ensure(
      hasPermission(actor, "team.manage"),
      "Perfil sem permissão para desbloquear usuários.",
      403,
    );
    await this.db.transaction(async (c) => {
      const user = (
        await c.query("SELECT id, username FROM users WHERE id=$1", [userId])
      ).rows[0];
      ensure(user, "Usuário não encontrado.", 404);
      await c.query("DELETE FROM login_attempts WHERE username=$1", [
        user.username,
      ]);
      await c.query(
        "INSERT INTO audit(actor_id,command_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)",
        [
          actor.id,
          randomUUID(),
          "user.unlock",
          user.id,
          JSON.stringify({ username: user.username }),
        ],
      );
    });
    return { id: userId, unlocked: true };
  }
}
