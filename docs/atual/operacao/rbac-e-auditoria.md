# Equipe, Acessos, RBAC e Auditoria

Documentação do controle de acesso baseado em papéis (**RBAC**), terminais de PIN e trilha de auditoria (`mvp/server/migrations/030-rbac-and-access.sql`, `mvp/server/services/authService.ts` e `mvp/web/TeamAccessWorkspace.tsx`).

---

## 1. Papéis Nativos e Personalizados (`rbac_roles`)

O sistema possui **5 papéis nativos** (`is_system = true`) e permite criar, clonar, editar e excluir papéis personalizados:

| Papel | Perfil | Admin irrestrito |
|---|---|---|
| **Gerente** | Administrador completo com acesso irrestrito a todos os módulos | Sim (`is_admin = true`) |
| **Caixa** | Operação de frente de loja, abertura/fechamento de caixa, vendas, recebimentos, contas a pagar e fiado | Não |
| **Garçom** | Atendimento de mesas, abertura de comandas, envio de pedidos e avanço na cozinha | Não |
| **Cozinha** | Fila KDS de preparo e gestão de Ordens de Produção | Não |
| **Contador** | Consulta fiscal, relatórios gerenciais/contábeis, NF-e, conferências e bancos | Não |

### Permissões Granulares (23 permissões em 7 módulos)
- **Salão:** `salao.view`, `order.manage`, `order.cancel`
- **Cozinha:** `cozinha.view`, `ticket.advance`, `production.manage`
- **Caixa:** `caixa.view`, `shift.operate`, `sale.pay`, `sale.reverse`, `conference.view`
- **Financeiro:** `payables.view`, `payables.manage`, `credit.manage`, `banking.view`, `banking.manage`
- **Cadastros & Fiscal:** `catalog.manage`, `inventory.manage`, `entries.manage`, `payment_methods.manage`, `fiscal.manage`
- **Relatórios:** `reports.view`
- **Equipe:** `team.manage`

---

## 2. Gestão de Usuários e Terminais (`TeamAccessWorkspace.tsx`)

A tela **Cadastros → Equipe & Acessos** é organizada em 3 abas:
1. **Usuários & Terminais:** criação, edição, ativação/desativação (com proteção contra desativar o último `Gerente`), redefinição de senha/PIN com hash **Argon2id**, encerramento de sessões ativas, desbloqueio de conta e gestão de terminais de PIN (listar, cadastrar, revogar).
2. **Papéis & Permissões (RBAC):** criação, clonagem e edição de permissões aplicadas em tempo real no backend (`OperationService`) e na navegação do frontend.
3. **Rastreabilidade & Auditoria:** consulta filtrável por período, operador, módulo e busca livre, com detalhe expansível, paginação e **Exportar CSV**.
