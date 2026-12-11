import { OperationRepository } from "../repositories/OperationRepository.js";
import { ensure, type Actor } from "../../shared/domain.js";
import type { Command } from "../../shared/commands.js";
import { validCnpj } from "../../shared/fiscalIdentity.js";
import { ALL_PERMISSION_KEYS, type PermissionKey } from "../../shared/rbac.js";

const VALID_PERMISSIONS = new Set<string>(ALL_PERMISSION_KEYS);

function sanitizePermissions(input: string[]): PermissionKey[] {
  const clean: PermissionKey[] = [];
  const seen = new Set<string>();
  for (const key of input) {
    ensure(VALID_PERMISSIONS.has(key), `Permissão desconhecida: ${key}.`);
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(key as PermissionKey);
    }
  }
  return clean;
}

export async function handleAccess(
  repo: OperationRepository,
  actor: Actor,
  command: Extract<
    Command,
    {
      type:
        | "site.configure"
        | "user.active"
        | "user.update"
        | "user.revokeSessions"
        | "role.create"
        | "role.update"
        | "role.delete";
    }
  >,
): Promise<{ id: string; [key: string]: unknown }> {
  const c = repo.client;
  switch (command.type) {
    case "site.configure": {
      ensure(validCnpj(command.issuerCnpj), "CNPJ inválido.");
      await c.query("UPDATE site SET name=$1,issuer_cnpj=$2 WHERE id=1", [
        command.name,
        command.issuerCnpj,
      ]);
      return { id: actor.id };
    }

    case "user.active": {
      const user = (
        await c.query("SELECT * FROM users WHERE id=$1 FOR UPDATE", [
          command.userId,
        ])
      ).rows[0];
      ensure(user, "Usuário não encontrado.", 404);
      if (!command.active && user.role === "Gerente")
        ensure(
          (
            await c.query(
              "SELECT 1 FROM users WHERE active AND role='Gerente' AND id<>$1",
              [user.id],
            )
          ).rowCount,
          "Preserve pelo menos um gerente ativo.",
        );
      await c.query("UPDATE users SET active=$2 WHERE id=$1", [
        user.id,
        command.active,
      ]);
      if (!command.active)
        await c.query("DELETE FROM sessions WHERE user_id=$1", [user.id]);
      return { id: user.id };
    }

    case "user.update": {
      const user = (
        await c.query("SELECT * FROM users WHERE id=$1 FOR UPDATE", [
          command.userId,
        ])
      ).rows[0];
      ensure(user, "Usuário não encontrado.", 404);
      const roleRow = (
        await c.query("SELECT name FROM rbac_roles WHERE name=$1", [
          command.role,
        ])
      ).rows[0];
      ensure(roleRow, `Papel "${command.role}" não encontrado.`, 404);

      const losingAdmin =
        user.role === "Gerente" &&
        (command.role !== "Gerente" || !command.active);
      if (losingAdmin) {
        ensure(
          (
            await c.query(
              "SELECT 1 FROM users WHERE active AND role='Gerente' AND id<>$1",
              [user.id],
            )
          ).rowCount,
          "Preserve pelo menos um gerente ativo.",
        );
      }

      await c.query(
        "UPDATE users SET name=$2, role=$3, active=$4 WHERE id=$1",
        [user.id, command.name, command.role, command.active],
      );
      if (!command.active || command.role !== user.role) {
        await c.query("DELETE FROM sessions WHERE user_id=$1", [user.id]);
      }
      return {
        id: user.id,
        name: command.name,
        role: command.role,
        active: command.active,
      };
    }

    case "user.revokeSessions": {
      const user = (
        await c.query("SELECT id FROM users WHERE id=$1", [command.userId])
      ).rows[0];
      ensure(user, "Usuário não encontrado.", 404);
      const res = await c.query("DELETE FROM sessions WHERE user_id=$1", [
        user.id,
      ]);
      return { id: user.id, revokedCount: res.rowCount ?? 0 };
    }

    case "role.create": {
      const dup = await c.query(
        "SELECT 1 FROM rbac_roles WHERE lower(trim(name)) = lower(trim($1))",
        [command.name],
      );
      ensure(!dup.rowCount, "Já existe um papel cadastrado com este nome.", 409);
      const perms = sanitizePermissions(command.permissions);
      await c.query(
        `INSERT INTO rbac_roles (name, description, is_system, is_admin, permissions)
         VALUES ($1, $2, false, false, $3::text[])`,
        [command.name.trim(), command.description ?? "", perms],
      );
      return { id: actor.id, roleName: command.name.trim(), permissions: perms };
    }

    case "role.update": {
      const existing = (
        await c.query("SELECT * FROM rbac_roles WHERE name=$1 FOR UPDATE", [
          command.name,
        ])
      ).rows[0];
      ensure(existing, "Papel não encontrado.", 404);
      ensure(
        !existing.is_admin,
        "O papel Gerente mantém acesso administrativo total e não pode ter permissões removidas.",
      );
      const perms = sanitizePermissions(command.permissions);
      await c.query(
        `UPDATE rbac_roles
            SET description=$2, permissions=$3::text[]
          WHERE name=$1`,
        [command.name, command.description ?? existing.description, perms],
      );
      return { id: actor.id, roleName: command.name, permissions: perms };
    }

    case "role.delete": {
      const existing = (
        await c.query("SELECT * FROM rbac_roles WHERE name=$1 FOR UPDATE", [
          command.name,
        ])
      ).rows[0];
      ensure(existing, "Papel não encontrado.", 404);
      ensure(
        !existing.is_system,
        "Papéis nativos do sistema não podem ser excluídos.",
      );
      const assigned = (
        await c.query("SELECT 1 FROM users WHERE role=$1 LIMIT 1", [
          command.name,
        ])
      ).rowCount;
      ensure(
        !assigned,
        "Reatribua os usuários vinculados a este papel antes de excluí-lo.",
        409,
      );
      await c.query("DELETE FROM rbac_roles WHERE name=$1", [command.name]);
      return { id: actor.id, deletedRole: command.name };
    }
  }
}
