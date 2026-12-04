import { OperationRepository } from "../repositories/OperationRepository.js";
import { ensure, type Actor } from "../../shared/domain.js";
import type { Command } from "../../shared/commands.js";
import { validCnpj } from "../../shared/fiscalIdentity.js";
export async function handleAccess(
  repo: OperationRepository,
  actor: Actor,
  command: Extract<Command, { type: "site.configure" | "user.active" }>,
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
  }
}
