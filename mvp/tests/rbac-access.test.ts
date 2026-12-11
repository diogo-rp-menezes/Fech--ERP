import { after, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Command } from "../shared/commands.js";
import { AuthService } from "../server/services/authService.js";
import { OperationService } from "../server/services/operationService.js";
import { QueryService, auditCSV } from "../server/services/queryService.js";
import { fixture } from "./helpers.js";

const f = await fixture();
after(() => f.close());

const auth = new AuthService(f.db);
const ops = new OperationService(f.db);
const queries = new QueryService(f.db);

const run = (actor: (typeof f.actors)["Gerente"], command: Command) =>
  ops.execute(actor, { commandId: randomUUID(), command });

test("RBAC: papéis nativos protegidos, papel personalizado, enforcement em tempo real e proteção ao excluir", async () => {
  const initialRoles = await queries.roles(f.actors.Gerente);
  const roleNames = initialRoles.map((r) => r.name);
  for (const native of ["Gerente", "Caixa", "Garçom", "Cozinha", "Contador"]) {
    assert.ok(roleNames.includes(native), `Papel nativo ${native} deve existir`);
  }

  // Não permite alterar ou excluir Gerente
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "role.update",
        name: "Gerente",
        description: "Tentativa",
        permissions: ["salao.view"],
      }),
    /administrador|Gerente/i,
  );
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "role.delete",
        name: "Gerente",
      }),
    /nativo|sistema/i,
  );

  // Cria papel personalizado com acesso restrito ao salão
  await run(f.actors.Gerente, {
    type: "role.create",
    name: "Supervisor de Salão",
    description: "Coordena mesas e cancelamentos",
    permissions: ["salao.view", "order.manage", "order.cancel"],
  });

  // Cria usuário atribuído ao papel personalizado
  const createdUser = await auth.createUser(
    {
      username: "supervisor_teste",
      name: "Carlos Supervisor",
      password: "SenhaForte#2026!",
      pin: "456789",
      role: "Supervisor de Salão",
    },
    f.actors.Gerente,
  );

  // Login e conferência das permissões carregadas no ator
  const loginRes = await auth.login("supervisor_teste", "SenhaForte#2026!");
  assert.equal(loginRes.actor.role, "Supervisor de Salão");
  assert.deepEqual(
    [...(loginRes.actor.permissions ?? [])].sort(),
    ["order.cancel", "order.manage", "salao.view"],
  );

  // Comando permitido (order.open) funciona
  const opened = await run(loginRes.actor, {
    type: "order.open",
    tableNumber: 1,
    guestName: "Mesa RBAC 1",
  });
  assert.ok(opened.id);

  // Comando não permitido (shift.open) falha com 403
  await assert.rejects(
    () =>
      run(loginRes.actor, {
        type: "shift.open",
        openingCents: 10_000,
      }),
    (err: unknown) => {
      const e = err as { status?: number; message?: string };
      assert.equal(e.status, 403);
      return true;
    },
  );

  // Atualiza permissões do papel em tempo real adicionando shift.operate
  await run(f.actors.Gerente, {
    type: "role.update",
    name: "Supervisor de Salão",
    description: "Coordena salão e abertura de caixa",
    permissions: ["salao.view", "order.manage", "order.cancel", "shift.operate"],
  });

  // Agora shift.open funciona imediatamente sem precisar refazer login
  const shiftRes = await run(loginRes.actor, {
    type: "shift.open",
    openingCents: 10_000,
  });
  assert.ok(shiftRes.id);

  // Bloqueia exclusão do papel enquanto houver usuário vinculado
  await assert.rejects(
    () =>
      run(f.actors.Gerente, {
        type: "role.delete",
        name: "Supervisor de Salão",
      }),
    /usuário|vinculado/i,
  );

  // Altera usuário para Garçom → deve encerrar a sessão ativa do usuário
  await run(f.actors.Gerente, {
    type: "user.update",
    userId: createdUser.id,
    name: "Carlos Reatribuído",
    role: "Garçom",
    active: true,
  });
  await assert.rejects(
    () => auth.actor(loginRes.token),
    (err: unknown) => (err as { status?: number }).status === 401,
  );

  // Agora permite excluir o papel personalizado sem vínculos
  await run(f.actors.Gerente, {
    type: "role.delete",
    name: "Supervisor de Salão",
  });
  const rolesAfterDelete = await queries.roles(f.actors.Gerente);
  assert.ok(!rolesAfterDelete.some((r) => r.name === "Supervisor de Salão"));
});

test("Gestão de usuários, redefinição segura de credenciais, terminais de PIN e auditoria filtrada + CSV", async () => {
  const user = await auth.createUser(
    {
      username: "operador_cred",
      name: "Marina Operadora",
      password: "SenhaInicial#2026!",
      pin: "123456",
      role: "Caixa",
    },
    f.actors.Gerente,
  );

  // Faz login e confere sessão ativa listada em queries.users()
  const sess = await auth.login("operador_cred", "SenhaInicial#2026!");
  const userList1 = await queries.users(f.actors.Gerente);
  const marina = userList1.find((u) => u.id === user.id);
  assert.ok(marina);
  assert.equal(marina.active_sessions, 1);

  // Redefine senha e PIN; sessão anterior deve cair e nova senha deve funcionar
  await auth.resetUserCredentials(f.actors.Gerente, user.id, {
    password: "NovaSenhaForte#2026!",
    pin: "654321",
  });
  await assert.rejects(
    () => auth.actor(sess.token),
    (err: unknown) => (err as { status?: number }).status === 401,
  );
  const sess2 = await auth.login("operador_cred", "NovaSenhaForte#2026!");
  assert.equal(sess2.actor.id, user.id);

  // Encerra sessões manualmente via comando user.revokeSessions
  await run(f.actors.Gerente, {
    type: "user.revokeSessions",
    userId: user.id,
  });
  await assert.rejects(
    () => auth.actor(sess2.token),
    (err: unknown) => (err as { status?: number }).status === 401,
  );

  // Registra e revoga terminal de PIN
  const term = await auth.registerTerminal(f.actors.Gerente, "Balcão Principal");
  const termsBefore = await auth.listTerminals(f.actors.Gerente);
  assert.ok(termsBefore.some((t) => t.id === term.id && t.active === true));

  await auth.revokeTerminal(f.actors.Gerente, term.id);
  const termsAfter = await auth.listTerminals(f.actors.Gerente);
  const revoked = termsAfter.find((t) => t.id === term.id);
  assert.ok(revoked && revoked.active === false);

  // Auditoria filtrada por categoria 'acessos' e busca textual
  const auditAcessos = await queries.audit(f.actors.Gerente, {
    category: "acessos",
    q: "terminal.revoke",
    limit: 50,
    offset: 0,
  });
  assert.ok(auditAcessos.total >= 1);
  assert.ok(
    auditAcessos.events.some((e) => e.action === "terminal.revoke"),
    "Evento terminal.revoke deve aparecer no filtro de acessos",
  );

  // Confere que a auditoria de reset de credenciais não vazou a senha
  const auditReset = await queries.audit(f.actors.Gerente, {
    category: "acessos",
    q: "user.resetCredentials",
  });
  assert.ok(auditReset.events.length >= 1);
  const serialized = JSON.stringify(auditReset.events);
  assert.ok(!serialized.includes("NovaSenhaForte#2026!"));
  assert.ok(!serialized.includes("654321"));

  // Exportação CSV da auditoria
  const csv = auditCSV(auditAcessos.events);
  assert.ok(csv.includes("terminal.revoke"));
  assert.ok(csv.includes("Balcão Principal"));
});
