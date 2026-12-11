import { Fragment, useEffect, useMemo, useState, type FormEvent } from "react";
import type { Command } from "../shared/commands.js";
import {
  PERMISSION_CATALOG,
  type PermissionKey,
  type RbacRoleRow,
} from "../shared/rbac.js";
import { api } from "./api.js";
import { actionLabel } from "./labels.js";
import { TaskWindow } from "./Workspace.js";

type UserRow = {
  id: string;
  username: string;
  name: string;
  role: string;
  active: boolean;
  active_sessions: number;
  failed_attempts: number | null;
  locked_until: string | null;
};

type TerminalRow = {
  id: string;
  name: string;
  active: boolean;
  active_sessions: number;
};

type AuditRow = {
  id: number;
  actor_id: string;
  actor_name: string;
  actor_role?: string;
  action: string;
  entity_id?: string | null;
  detail?: unknown;
  created_at: string;
};

const AUDIT_CATEGORIES: { id: string; label: string }[] = [
  { id: "all", label: "Todos os módulos" },
  { id: "vendas", label: "Vendas & Fiado" },
  { id: "caixa", label: "Caixa & Turnos" },
  { id: "estoque", label: "Estoque & Produtos" },
  { id: "financeiro", label: "Financeiro & Bancos" },
  { id: "producao", label: "Cozinha & Produção" },
  { id: "fiscal", label: "Fiscal & NF-e" },
  { id: "acessos", label: "Acessos, Usuários & RBAC" },
];

const PERMISSION_MODULES = Array.from(
  new Set(PERMISSION_CATALOG.map((p) => p.module)),
).map((mod) => ({
  module: mod,
  items: PERMISSION_CATALOG.filter((p) => p.module === mod),
}));

function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function daysAgoIso(days: number): string {
  const dt = new Date(Date.now() - days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(dt);
}

export function TeamAccessWorkspace({
  active,
  currentUserId,
  revision,
  locked,
  submit,
  onTerminalRegistered,
}: {
  active: boolean;
  currentUserId: string;
  revision: number;
  locked: boolean;
  submit: (command: Command) => Promise<boolean>;
  onTerminalRegistered?: (token: string) => void;
}) {
  const [tab, setTab] = useState<"users" | "rbac" | "audit">("users");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RbacRoleRow[]>([]);
  const [terminals, setTerminals] = useState<TerminalRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // User filters
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [showInactiveUsers, setShowInactiveUsers] = useState(true);

  // Modals (Users & Terminals)
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [credUser, setCredUser] = useState<UserRow | null>(null);
  const [registerTerminalOpen, setRegisterTerminalOpen] = useState(false);

  // RBAC state
  const [selectedRoleName, setSelectedRoleName] = useState("Caixa");
  const [draftPerms, setDraftPerms] = useState<PermissionKey[]>([]);
  const [draftDesc, setDraftDesc] = useState("");
  const [createRoleOpen, setCreateRoleOpen] = useState<
    null | { cloneFrom?: RbacRoleRow }
  >(null);
  const [savingRole, setSavingRole] = useState(false);

  // Audit state
  const [auditEvents, setAuditEvents] = useState<AuditRow[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditFrom, setAuditFrom] = useState(() => daysAgoIso(7));
  const [auditTo, setAuditTo] = useState(todayIso);
  const [auditActorId, setAuditActorId] = useState("");
  const [auditCategory, setAuditCategory] = useState("all");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditLoadingMore, setAuditLoadingMore] = useState(false);
  const [expandedAuditId, setExpandedAuditId] = useState<number | null>(null);

  // Load Users, Roles, Terminals
  useEffect(() => {
    if (!active) return;
    let mounted = true;
    setLoading(true);
    setError("");
    Promise.all([
      api<UserRow[]>("users"),
      api<RbacRoleRow[]>("rbac/roles"),
      api<{ terminals: TerminalRow[] }>("terminals"),
    ])
      .then(([uRes, rRes, tRes]) => {
        if (!mounted) return;
        setUsers(uRes);
        setRoles(rRes);
        setTerminals(tRes.terminals);
      })
      .catch((err) => {
        if (mounted)
          setError(
            err instanceof Error
              ? err.message
              : "Falha ao carregar usuários e acessos.",
          );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [active, revision, reloadTick]);

  // Sync selected role draft
  const selectedRole = useMemo(
    () => roles.find((r) => r.name === selectedRoleName) ?? roles[0] ?? null,
    [roles, selectedRoleName],
  );

  useEffect(() => {
    if (!selectedRole) return;
    setDraftPerms([...selectedRole.permissions]);
    setDraftDesc(selectedRole.description);
  }, [selectedRole?.name, selectedRole?.permissions.join(","), selectedRole?.description]);

  // Load Audit when tab === "audit"
  useEffect(() => {
    if (!active || tab !== "audit") return;
    let mounted = true;
    setAuditLoading(true);
    setError("");
    const qs = new URLSearchParams();
    if (auditFrom) qs.set("from", auditFrom);
    if (auditTo) qs.set("to", auditTo);
    if (auditActorId) qs.set("actorId", auditActorId);
    if (auditCategory !== "all") qs.set("category", auditCategory);
    if (auditSearch.trim()) qs.set("q", auditSearch.trim());
    qs.set("limit", "100");
    qs.set("offset", "0");

    api<{ events: AuditRow[]; total: number }>(`audit?${qs.toString()}`)
      .then((res) => {
        if (!mounted) return;
        setAuditEvents(res.events);
        setAuditTotal(res.total);
      })
      .catch((err) => {
        if (mounted)
          setError(
            err instanceof Error ? err.message : "Erro ao consultar auditoria.",
          );
      })
      .finally(() => {
        if (mounted) setAuditLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [
    active,
    tab,
    auditFrom,
    auditTo,
    auditActorId,
    auditCategory,
    auditSearch,
    revision,
    reloadTick,
  ]);

  const auditCsvHref = useMemo(() => {
    const qs = new URLSearchParams({ format: "csv" });
    if (auditFrom) qs.set("from", auditFrom);
    if (auditTo) qs.set("to", auditTo);
    if (auditActorId) qs.set("actorId", auditActorId);
    if (auditCategory !== "all") qs.set("category", auditCategory);
    if (auditSearch.trim()) qs.set("q", auditSearch.trim());
    return `/v1/audit?${qs.toString()}`;
  }, [auditFrom, auditTo, auditActorId, auditCategory, auditSearch]);

  async function loadMoreAudit() {
    setAuditLoadingMore(true);
    try {
      const qs = new URLSearchParams();
      if (auditFrom) qs.set("from", auditFrom);
      if (auditTo) qs.set("to", auditTo);
      if (auditActorId) qs.set("actorId", auditActorId);
      if (auditCategory !== "all") qs.set("category", auditCategory);
      if (auditSearch.trim()) qs.set("q", auditSearch.trim());
      qs.set("limit", "100");
      qs.set("offset", String(auditEvents.length));
      const res = await api<{ events: AuditRow[]; total: number }>(
        `audit?${qs.toString()}`,
      );
      setAuditEvents((prev) => [...prev, ...res.events]);
      setAuditTotal(res.total);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao carregar mais eventos.",
      );
    } finally {
      setAuditLoadingMore(false);
    }
  }

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (!showInactiveUsers && !u.active) return false;
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, roleFilter, showInactiveUsers]);

  const activeUsersCount = users.filter((u) => u.active).length;
  const activeSessionsTotal = users.reduce(
    (s, u) => s + (u.active_sessions || 0),
    0,
  );
  const activeTerminalsCount = terminals.filter((t) => t.active).length;

  function notifyAndRefresh(msg: string) {
    setNotice(msg);
    setError("");
    setReloadTick((t) => t + 1);
  }

  async function saveSelectedRole() {
    if (!selectedRole || selectedRole.is_admin) return;
    setSavingRole(true);
    setError("");
    try {
      const ok = await submit({
        type: "role.update",
        name: selectedRole.name,
        description: draftDesc.trim(),
        permissions: draftPerms,
      });
      if (ok) {
        notifyAndRefresh(
          `Permissões do papel "${selectedRole.name}" atualizadas.`,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar permissões.",
      );
    } finally {
      setSavingRole(false);
    }
  }

  async function deleteSelectedRole() {
    if (!selectedRole || selectedRole.is_system) return;
    setError("");
    try {
      const ok = await submit({
        type: "role.delete",
        name: selectedRole.name,
      });
      if (ok) {
        setSelectedRoleName("Gerente");
        notifyAndRefresh(`Papel "${selectedRole.name}" excluído.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao excluir papel.");
    }
  }

  function togglePerm(key: PermissionKey) {
    setDraftPerms((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  }

  function toggleModulePerms(keys: PermissionKey[]) {
    const allSelected = keys.every((k) => draftPerms.includes(k));
    if (allSelected) {
      setDraftPerms((prev) => prev.filter((k) => !keys.includes(k)));
    } else {
      setDraftPerms((prev) => [...new Set([...prev, ...keys])]);
    }
  }

  return (
    <div className="workspace team-workspace">
      {/* KPIs */}
      <div className="payables-kpi-grid">
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">EQUIPE ATIVA</span>
          <strong>
            {activeUsersCount} de {users.length}
          </strong>
          <span className="muted">Contas individuais de acesso</span>
        </div>
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">SESSÕES ATIVAS</span>
          <strong>{activeSessionsTotal}</strong>
          <span className="muted">Logins conectados agora</span>
        </div>
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">PAPÉIS (RBAC)</span>
          <strong>{roles.length}</strong>
          <span className="muted">
            {roles.filter((r) => !r.is_system).length} personalizado(s)
          </span>
        </div>
        <div className="bento-card payables-kpi-card">
          <span className="bento-eyebrow">TERMINAIS DE PIN</span>
          <strong>{activeTerminalsCount}</strong>
          <span className="muted">
            {terminals.length} cadastrado(s) no total
          </span>
        </div>
      </div>

      {/* Sub-navegação interna em 3 abas */}
      <div className="team-tabs-bar" role="tablist" aria-label="Equipe e acessos">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "users"}
          className={`inv-filter-chip ${tab === "users" ? "active" : ""}`}
          onClick={() => setTab("users")}
        >
          Usuários &amp; Terminais ({users.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "rbac"}
          className={`inv-filter-chip ${tab === "rbac" ? "active" : ""}`}
          onClick={() => setTab("rbac")}
        >
          Papéis &amp; Permissões · RBAC ({roles.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "audit"}
          className={`inv-filter-chip ${tab === "audit" ? "active" : ""}`}
          onClick={() => setTab("audit")}
        >
          Rastreabilidade &amp; Auditoria
        </button>
        {loading && <span className="muted">Atualizando…</span>}
      </div>

      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="inv-success-banner" role="status">
          {notice}
        </p>
      )}

      {/* ABA 1: USUÁRIOS & TERMINAIS */}
      {tab === "users" && (
        <>
          <section className="bento-card">
            <div className="banking-section-head">
              <div>
                <p className="bento-eyebrow">CONTAS DE ACESSO</p>
                <h2>Usuários cadastrados</h2>
              </div>
              <div className="banking-actions-bar">
                <label className="inv-inactive-toggle">
                  <input
                    type="checkbox"
                    checked={showInactiveUsers}
                    onChange={(e) => setShowInactiveUsers(e.target.checked)}
                  />
                  <span>Mostrar inativos</span>
                </label>
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => setCreateUserOpen(true)}
                >
                  Novo usuário
                </button>
              </div>
            </div>

            <div className="banking-filters-row" style={{ gridTemplateColumns: "minmax(0, 1.5fr) 220px" }}>
              <label>
                <span>Buscar usuário</span>
                <input
                  type="search"
                  placeholder="Nome, @login ou papel…"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </label>
              <label>
                <span>Filtrar por papel</span>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                >
                  <option value="all">Todos os papéis</option>
                  {roles.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="table-scroll inv-table-wrap">
              <table className="inv-table">
                <thead>
                  <tr>
                    <th>Nome e login</th>
                    <th>Papel (RBAC)</th>
                    <th>Sessões</th>
                    <th>Situação</th>
                    <th className="num">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="inv-table-empty">
                        Nenhum usuário encontrado neste filtro.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isLocked =
                        u.locked_until != null &&
                        Date.parse(u.locked_until) > Date.now();
                      return (
                        <tr key={u.id}>
                          <td>
                            <div className="inv-reason-main">
                              <strong>{u.name}</strong>
                              {u.id === currentUserId && (
                                <span
                                  className="inv-status-pill inv-tone-neutral"
                                  style={{ marginLeft: 6 }}
                                >
                                  Você
                                </span>
                              )}
                            </div>
                            <div className="inv-reason-actor">@{u.username}</div>
                          </td>
                          <td>
                            <span className="inv-kind-badge inv-tone-neutral">
                              {u.role}
                            </span>
                          </td>
                          <td>
                            {u.active_sessions > 0 ? (
                              <span className="inv-status-pill inv-status-ok">
                                {u.active_sessions} ativa(s)
                              </span>
                            ) : (
                              <span className="muted">Offline</span>
                            )}
                          </td>
                          <td>
                            {isLocked ? (
                              <span className="inv-status-pill inv-status-danger">
                                Bloqueado ({u.failed_attempts} falhas)
                              </span>
                            ) : u.active ? (
                              <span className="inv-status-pill inv-status-ok">
                                Ativo
                              </span>
                            ) : (
                              <span className="badge-muted">Inativo</span>
                            )}
                          </td>
                          <td className="num">
                            <div className="team-row-actions">
                              <button
                                type="button"
                                className="secondary small"
                                disabled={locked}
                                onClick={() => setEditUser(u)}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className="secondary small"
                                disabled={locked}
                                onClick={() => setCredUser(u)}
                              >
                                Senha / PIN
                              </button>
                              {isLocked && (
                                <button
                                  type="button"
                                  className="secondary small"
                                  disabled={locked}
                                  onClick={() =>
                                    void api(`users/${u.id}/unlock`, {})
                                      .then(() =>
                                        notifyAndRefresh(
                                          `Login de ${u.name} desbloqueado.`,
                                        ),
                                      )
                                      .catch((e) =>
                                        setError(
                                          e instanceof Error
                                            ? e.message
                                            : "Erro ao desbloquear.",
                                        ),
                                      )
                                  }
                                >
                                  Desbloquear
                                </button>
                              )}
                              {u.active_sessions > 0 && (
                                <button
                                  type="button"
                                  className="secondary small"
                                  disabled={locked}
                                  onClick={() =>
                                    void submit({
                                      type: "user.revokeSessions",
                                      userId: u.id,
                                    }).then((ok) => {
                                      if (ok)
                                        notifyAndRefresh(
                                          `Sessões de ${u.name} encerradas.`,
                                        );
                                    })
                                  }
                                >
                                  Derrubar sessões
                                </button>
                              )}
                              <button
                                type="button"
                                className="secondary small"
                                disabled={locked}
                                onClick={() =>
                                  void submit({
                                    type: "user.active",
                                    userId: u.id,
                                    active: !u.active,
                                  }).then((ok) => {
                                    if (ok)
                                      notifyAndRefresh(
                                        u.active
                                          ? `${u.name} desativado.`
                                          : `${u.name} reativado.`,
                                      );
                                  })
                                }
                              >
                                {u.active ? "Desativar" : "Reativar"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Terminais de PIN */}
          <section className="bento-card">
            <div className="banking-section-head">
              <div>
                <p className="bento-eyebrow">ACESSO RÁPIDO · TERMINAIS</p>
                <h2>Terminais autorizados para troca por PIN</h2>
                <p className="muted">
                  Gerencie computadores e tablets autorizados a operar a troca
                  rápida de operador por PIN.
                </p>
              </div>
              <button
                type="button"
                className="secondary"
                disabled={locked}
                onClick={() => setRegisterTerminalOpen(true)}
              >
                Cadastrar este terminal
              </button>
            </div>
            <div className="table-scroll inv-table-wrap">
              <table className="inv-table">
                <thead>
                  <tr>
                    <th>Terminal</th>
                    <th>Sessões ativas</th>
                    <th>Situação</th>
                    <th className="num">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {terminals.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="inv-table-empty">
                        Nenhum terminal de PIN cadastrado ainda.
                      </td>
                    </tr>
                  ) : (
                    terminals.map((t) => (
                      <tr key={t.id}>
                        <td>
                          <strong>{t.name}</strong>
                        </td>
                        <td>{t.active_sessions} ativa(s)</td>
                        <td>
                          {t.active ? (
                            <span className="inv-status-pill inv-status-ok">
                              Autorizado
                            </span>
                          ) : (
                            <span className="badge-muted">Revogado</span>
                          )}
                        </td>
                        <td className="num">
                          {t.active && (
                            <button
                              type="button"
                              className="secondary small"
                              disabled={locked}
                              onClick={() =>
                                void api(`terminals/${t.id}/revoke`, {})
                                  .then(() =>
                                    notifyAndRefresh(
                                      `Terminal "${t.name}" revogado.`,
                                    ),
                                  )
                                  .catch((e) =>
                                    setError(
                                      e instanceof Error
                                        ? e.message
                                        : "Erro ao revogar terminal.",
                                    ),
                                  )
                              }
                            >
                              Revogar acesso
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* ABA 2: PAPÉIS & PERMISSÕES (RBAC) */}
      {tab === "rbac" && (
        <div className="rbac-layout">
          <section className="bento-card rbac-roles-col">
            <div className="banking-section-head">
              <div>
                <p className="bento-eyebrow">PERFIS DE ACESSO</p>
                <h2>Papéis ({roles.length})</h2>
              </div>
              <button
                type="button"
                className="small"
                disabled={locked}
                onClick={() => setCreateRoleOpen({})}
              >
                + Novo papel
              </button>
            </div>
            <div className="rbac-role-list">
              {roles.map((r) => (
                <button
                  key={r.name}
                  type="button"
                  className={`rbac-role-item ${selectedRole?.name === r.name ? "selected" : ""}`}
                  onClick={() => setSelectedRoleName(r.name)}
                >
                  <div className="rbac-role-item-top">
                    <strong>{r.name}</strong>
                    <span className="inv-chip-count">
                      {r.users_count ?? 0} usuário(s)
                    </span>
                  </div>
                  <div className="rbac-role-item-meta">
                    <span>
                      {r.is_admin
                        ? "Acesso total (admin)"
                        : `${r.permissions.length} permissão(ões)`}
                    </span>
                    {!r.is_system && (
                      <span className="inv-status-pill inv-tone-purple">
                        Personalizado
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>

          {selectedRole && (
            <section className="bento-card rbac-matrix-col">
              <div className="banking-section-head">
                <div>
                  <p className="bento-eyebrow">
                    MATRIZ DE PERMISSÕES · {selectedRole.name.toUpperCase()}
                  </p>
                  <h2>{selectedRole.name}</h2>
                </div>
                <div className="banking-actions-bar">
                  <button
                    type="button"
                    className="secondary small"
                    disabled={locked}
                    onClick={() =>
                      setCreateRoleOpen({ cloneFrom: selectedRole })
                    }
                  >
                    Clonar papel
                  </button>
                  {!selectedRole.is_system && (
                    <button
                      type="button"
                      className="secondary small"
                      disabled={locked || (selectedRole.users_count ?? 0) > 0}
                      title={
                        (selectedRole.users_count ?? 0) > 0
                          ? "Reatribua os usuários deste papel antes de excluir"
                          : "Excluir papel personalizado"
                      }
                      onClick={() => void deleteSelectedRole()}
                    >
                      Excluir papel
                    </button>
                  )}
                  {!selectedRole.is_admin && (
                    <button
                      type="button"
                      disabled={locked || savingRole}
                      onClick={() => void saveSelectedRole()}
                    >
                      {savingRole ? "Salvando…" : "Salvar permissões"}
                    </button>
                  )}
                </div>
              </div>

              {selectedRole.is_admin ? (
                <p className="inv-success-banner">
                  O papel <strong>Gerente</strong> é o administrador protegido do
                  sistema e sempre mantém acesso irrestrito a todos os módulos.
                </p>
              ) : (
                <label style={{ marginBottom: 10 }}>
                  <span>Descrição do papel</span>
                  <input
                    maxLength={200}
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                  />
                </label>
              )}

              <div className="rbac-modules-grid">
                {PERMISSION_MODULES.map((group) => {
                  const groupKeys = group.items.map((i) => i.key);
                  const allOn = selectedRole.is_admin
                    ? true
                    : groupKeys.every((k) => draftPerms.includes(k));
                  return (
                    <div className="rbac-module-card" key={group.module}>
                      <div className="rbac-module-head">
                        <strong>{group.module}</strong>
                        {!selectedRole.is_admin && (
                          <button
                            type="button"
                            className="ncm-link-btn"
                            onClick={() => toggleModulePerms(groupKeys)}
                          >
                            {allOn ? "Desmarcar todos" : "Marcar todos"}
                          </button>
                        )}
                      </div>
                      <div className="rbac-perm-list">
                        {group.items.map((perm) => {
                          const checked = selectedRole.is_admin
                            ? true
                            : draftPerms.includes(perm.key);
                          return (
                            <label className="rbac-perm-row" key={perm.key}>
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={selectedRole.is_admin || locked}
                                onChange={() => togglePerm(perm.key)}
                              />
                              <div>
                                <div className="rbac-perm-label">
                                  {perm.label}
                                </div>
                                <div className="rbac-perm-desc">
                                  {perm.description}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ABA 3: RASTREABILIDADE (AUDITORIA) */}
      {tab === "audit" && (
        <section className="bento-card">
          <div className="banking-section-head">
            <div>
              <p className="bento-eyebrow">RASTREABILIDADE COMPLETA</p>
              <h2>Auditoria de ações ({auditTotal} evento(s))</h2>
            </div>
            <div className="banking-actions-bar">
              {auditLoading && <span className="muted">Carregando…</span>}
              <a
                className="button secondary inv-export-btn"
                href={auditCsvHref}
              >
                Exportar CSV
              </a>
            </div>
          </div>

          <div className="banking-filters-row" style={{ gridTemplateColumns: "145px 145px 180px 185px minmax(0, 1fr)" }}>
            <label>
              <span>De</span>
              <input
                type="date"
                value={auditFrom}
                onChange={(e) => setAuditFrom(e.target.value)}
              />
            </label>
            <label>
              <span>Até</span>
              <input
                type="date"
                value={auditTo}
                onChange={(e) => setAuditTo(e.target.value)}
              />
            </label>
            <label>
              <span>Operador</span>
              <select
                value={auditActorId}
                onChange={(e) => setAuditActorId(e.target.value)}
              >
                <option value="">Todos os operadores</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Módulo</span>
              <select
                value={auditCategory}
                onChange={(e) => setAuditCategory(e.target.value)}
              >
                {AUDIT_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Buscar</span>
              <input
                type="search"
                placeholder="Ação, motivo, produto, usuário…"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
              />
            </label>
          </div>

          <div className="table-scroll inv-table-wrap">
            <table className="inv-table">
              <thead>
                <tr>
                  <th>Data / Hora</th>
                  <th>Operador</th>
                  <th>Ação</th>
                  <th>Código técnico</th>
                  <th className="num">Detalhes</th>
                </tr>
              </thead>
              <tbody>
                {auditEvents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="inv-table-empty">
                      Nenhum evento de auditoria encontrado para os filtros
                      selecionados.
                    </td>
                  </tr>
                ) : (
                  auditEvents.map((ev) => {
                    const isOpen = expandedAuditId === ev.id;
                    return (
                      <Fragment key={ev.id}>
                        <tr>
                          <td className="inv-col-time">
                            {new Date(ev.created_at).toLocaleString("pt-BR")}
                          </td>
                          <td>
                            <strong>{ev.actor_name}</strong>
                            {ev.actor_role && (
                              <div className="inv-reason-actor">
                                {ev.actor_role}
                              </div>
                            )}
                          </td>
                          <td>
                            <strong>{actionLabel(ev.action)}</strong>
                          </td>
                          <td className="mono muted">{ev.action}</td>
                          <td className="num">
                            <button
                              type="button"
                              className="secondary small"
                              onClick={() =>
                                setExpandedAuditId(isOpen ? null : ev.id)
                              }
                            >
                              {isOpen ? "Ocultar" : "Ver detalhe"}
                            </button>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr key={`${ev.id}-detail`}>
                            <td colSpan={5} className="audit-detail-cell">
                              <pre className="audit-detail-pre">
                                {JSON.stringify(
                                  {
                                    entityId: ev.entity_id ?? null,
                                    detail: ev.detail ?? {},
                                  },
                                  null,
                                  2,
                                )}
                              </pre>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {auditEvents.length < auditTotal && (
            <div className="inv-load-more">
              <button
                type="button"
                className="secondary"
                disabled={auditLoadingMore}
                onClick={() => void loadMoreAudit()}
              >
                {auditLoadingMore
                  ? "Carregando…"
                  : `Carregar mais (${auditEvents.length} de ${auditTotal})`}
              </button>
            </div>
          )}
        </section>
      )}

      {/* MODAIS */}
      <CreateUserModal
        open={createUserOpen}
        roles={roles}
        locked={locked}
        onClose={() => setCreateUserOpen(false)}
        onCreated={(msg) => {
          setCreateUserOpen(false);
          notifyAndRefresh(msg);
        }}
      />

      <EditUserModal
        user={editUser}
        roles={roles}
        locked={locked}
        onClose={() => setEditUser(null)}
        submit={submit}
        onSaved={(msg) => {
          setEditUser(null);
          notifyAndRefresh(msg);
        }}
      />

      <ResetCredentialsModal
        user={credUser}
        locked={locked}
        onClose={() => setCredUser(null)}
        onSaved={(msg) => {
          setCredUser(null);
          notifyAndRefresh(msg);
        }}
      />

      <RegisterTerminalModal
        open={registerTerminalOpen}
        locked={locked}
        onClose={() => setRegisterTerminalOpen(false)}
        onRegistered={(name, token) => {
          setRegisterTerminalOpen(false);
          onTerminalRegistered?.(token);
          notifyAndRefresh(`Terminal "${name}" autorizado para PIN.`);
        }}
      />

      <CreateRoleModal
        target={createRoleOpen}
        locked={locked}
        onClose={() => setCreateRoleOpen(null)}
        submit={submit}
        onCreated={(roleName) => {
          setCreateRoleOpen(null);
          setSelectedRoleName(roleName);
          notifyAndRefresh(`Papel "${roleName}" criado com sucesso.`);
        }}
      />
    </div>
  );
}

function CreateUserModal({
  open,
  roles,
  locked,
  onClose,
  onCreated,
}: {
  open: boolean;
  roles: RbacRoleRow[];
  locked: boolean;
  onClose: () => void;
  onCreated: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [role, setRole] = useState("Caixa");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open) return;
    setName("");
    setUsername("");
    setRole(roles.find((r) => r.name === "Caixa")?.name ?? roles[0]?.name ?? "Caixa");
    setPassword("");
    setPin("");
    setErr("");
  }, [open]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      setSubmitting(true);
      await api("users", {
        name: name.trim(),
        username: username.trim(),
        role,
        password,
        pin,
      });
      onCreated(`Usuário "${name.trim()}" criado.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Erro ao criar usuário.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow open={open} title="Novo usuário" onClose={onClose} compact>
      <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="window-form-body">
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <label>
            <span>Nome completo *</span>
            <input
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="row">
            <label>
              <span>Login (@usuário) *</span>
              <input
                required
                minLength={3}
                maxLength={80}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </label>
            <label>
              <span>Papel (RBAC) *</span>
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                {roles.map((r) => (
                  <option key={r.name} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            <span>Senha (mín. 12 caracteres) *</span>
            <input
              type="password"
              required
              minLength={12}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <label>
            <span>PIN de troca rápida (6 a 12 dígitos) *</span>
            <input
              type="password"
              inputMode="numeric"
              required
              pattern="\d{6,12}"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
          </label>
        </div>
        <div className="window-form-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={locked || submitting}>
            {submitting ? "Criando…" : "Criar usuário"}
          </button>
        </div>
      </form>
    </TaskWindow>
  );
}

function EditUserModal({
  user,
  roles,
  locked,
  onClose,
  submit,
  onSaved,
}: {
  user: UserRow | null;
  roles: RbacRoleRow[];
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onSaved: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [active, setActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setRole(user.role);
    setActive(user.active);
    setErr("");
  }, [user]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setErr("");
    try {
      setSubmitting(true);
      const ok = await submit({
        type: "user.update",
        userId: user.id,
        name: name.trim(),
        role,
        active,
      });
      if (ok) onSaved(`Usuário "${name.trim()}" atualizado.`);
    } catch (error) {
      setErr(
        error instanceof Error ? error.message : "Erro ao atualizar usuário.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={!!user}
      title={`Editar usuário · @${user?.username ?? ""}`}
      onClose={onClose}
      compact
    >
      <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="window-form-body">
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <label>
            <span>Nome *</span>
            <input
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            <span>Papel (RBAC) *</span>
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              {roles.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
            />
            <span>Usuário ativo</span>
          </label>
          <p className="muted">
            Alterar o papel ou desativar o usuário encerra automaticamente as
            sessões ativas dele.
          </p>
        </div>
        <div className="window-form-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={locked || submitting}>
            {submitting ? "Salvando…" : "Salvar alterações"}
          </button>
        </div>
      </form>
    </TaskWindow>
  );
}

function ResetCredentialsModal({
  user,
  locked,
  onClose,
  onSaved,
}: {
  user: UserRow | null;
  locked: boolean;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!user) return;
    setPassword("");
    setPin("");
    setErr("");
  }, [user]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setErr("");
    try {
      if (!password && !pin)
        throw Error("Preencha a nova senha e/ou o novo PIN.");
      setSubmitting(true);
      await api(`users/${user.id}/credentials`, {
        ...(password ? { password } : {}),
        ...(pin ? { pin } : {}),
      });
      onSaved(`Credenciais de "${user.name}" redefinidas.`);
    } catch (error) {
      setErr(
        error instanceof Error
          ? error.message
          : "Erro ao redefinir credenciais.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={!!user}
      title={`Redefinir senha / PIN · ${user?.name ?? ""}`}
      onClose={onClose}
      compact
    >
      <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="window-form-body">
          <p className="muted">
            Preencha apenas o que deseja alterar. Redefinir a senha derruba as
            sessões ativas e remove eventual bloqueio de tentativas.
          </p>
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <label>
            <span>Nova senha (mín. 12 caracteres — opcional)</span>
            <input
              type="password"
              minLength={12}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <label>
            <span>Novo PIN (6 a 12 dígitos — opcional)</span>
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{6,12}"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
          </label>
        </div>
        <div className="window-form-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={locked || submitting}>
            {submitting ? "Salvando…" : "Atualizar credenciais"}
          </button>
        </div>
      </form>
    </TaskWindow>
  );
}

function RegisterTerminalModal({
  open,
  locked,
  onClose,
  onRegistered,
}: {
  open: boolean;
  locked: boolean;
  onClose: () => void;
  onRegistered: (name: string, token: string) => void;
}) {
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open) return;
    setName("");
    setErr("");
  }, [open]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      setSubmitting(true);
      const res = await api<{ id: string; token: string }>("terminals", {
        name: name.trim(),
      });
      onRegistered(name.trim(), res.token);
    } catch (error) {
      setErr(
        error instanceof Error ? error.message : "Erro ao cadastrar terminal.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={open}
      title="Cadastrar este terminal para PIN"
      onClose={onClose}
      compact
    >
      <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="window-form-body">
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <label>
            <span>Nome do terminal *</span>
            <input
              required
              maxLength={80}
              placeholder="Ex.: Caixa 01, Balcão Principal, Tablet Salão"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        </div>
        <div className="window-form-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={locked || submitting}>
            {submitting ? "Autorizando…" : "Autorizar terminal"}
          </button>
        </div>
      </form>
    </TaskWindow>
  );
}

function CreateRoleModal({
  target,
  locked,
  onClose,
  submit,
  onCreated,
}: {
  target: null | { cloneFrom?: RbacRoleRow };
  locked: boolean;
  onClose: () => void;
  submit: (command: Command) => Promise<boolean>;
  onCreated: (roleName: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!target) return;
    setName(target.cloneFrom ? `${target.cloneFrom.name} 2` : "");
    setDescription(target.cloneFrom?.description ?? "");
    setErr("");
  }, [target]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    setErr("");
    try {
      setSubmitting(true);
      const ok = await submit({
        type: "role.create",
        name: name.trim(),
        description: description.trim(),
        permissions: target.cloneFrom?.permissions ?? ["salao.view"],
      });
      if (ok) onCreated(name.trim());
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Erro ao criar papel.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TaskWindow
      open={!!target}
      title={
        target?.cloneFrom
          ? `Clonar papel · ${target.cloneFrom.name}`
          : "Novo papel personalizado (RBAC)"
      }
      onClose={onClose}
      compact
    >
      <form className="window-form" onSubmit={(e) => void handleSubmit(e)}>
        <div className="window-form-body">
          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}
          <label>
            <span>Nome do papel *</span>
            <input
              required
              minLength={2}
              maxLength={40}
              placeholder="Ex.: Subgerente, Estoquista, Financeiro"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            <span>Descrição</span>
            <input
              maxLength={200}
              placeholder="Resumo das responsabilidades deste perfil"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
        </div>
        <div className="window-form-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={locked || submitting}>
            {submitting ? "Criando…" : "Criar papel"}
          </button>
        </div>
      </form>
    </TaskWindow>
  );
}
