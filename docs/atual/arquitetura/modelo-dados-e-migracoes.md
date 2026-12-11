# Modelo de Dados e Migrações (`mvp/server/migrations/`)

O banco de dados do Fechô ERP utiliza **PostgreSQL 16** com migrações SQL sequenciais e verificadas por checksum em `mvp/server/migrations/` (executadas automaticamente via `Database.migrate()` ou manualmente por `pnpm db:migrate`).

Atualmente existem **31 migrações** (`001` a `031`):

| Faixa | Arquivos | Domínio e Principais Estruturas |
|---|---|---|
| **001 – 007** | `001-foundation.sql` a `007-order-guest-name.sql` | Fundação operacional: usuários, sessões, auditoria, catálogo de produtos, códigos de barras/internos, clientes (`customers`), múltiplas comandas por mesa, identificação avulsa de comanda e passagem de turno (`shift_handover`). |
| **008 – 013** | `008-integration-jobs.sql` a `013-integration-jobs-grants.sql` | Fila de trabalhos de integração, laboratório de classificação fiscal, revisão fiscal de fornecedores, operação fiscal versionada (`011`), inventário com loja aberta (`012-open-inventory.sql`) e permissões do papel de runtime. |
| **014 – 018** | `014-purchase-receipts.sql` a `018-shift-conferences.sql` | Recebimento físico de compras NF-e (`014`), ajustes pós-fechamento em vendas (`015`), emitente NFC-e DF (`016`), eventos e contingência NFC-e (`017`), e conferência financeira de turnos (`018-shift-conferences.sql`). |
| **019 – 024** | `019-accounts-payable.sql` a `024-product-barcodes.sql` | Contas a pagar (`019`), cancelamento/estorno de compra fiscal (`020`), ordens de produção (`021`), perdas de produção (`022`), ciclo de vida de OP (`023`) e múltiplos códigos de barras por produto (`024-product-barcodes.sql`). |
| **025 – 029** | `025-financial-accounts.sql` a `029-credit-receipts-backoffice.sql` | **Financeiro (4 Fases):** contas financeiras e Cofre da Loja (`025`), formas de pagamento configuráveis (`026`), recebíveis de cartão com MDR e D+N (`027`), conciliação bancária OFX/CSV (`028`) e recebimento de fiado em retaguarda sem caixa aberto (`029`). |
| **030** | `030-rbac-and-access.sql` | **RBAC personalizável:** tabela `rbac_roles` (5 papéis de sistema + papéis customizados, array `permissions text[]`), vínculo por FK `users.role -> rbac_roles(name) ON UPDATE CASCADE` e grants para `fecho_app`. |
| **031** | `031-tef-transactions.sql` | **TEF PayGo Windows:** tabelas `tef_configs` (provedor `disabled`/`paygo_file`/`mock`, diretórios `Req`/`Resp`, timeout, `pdc_code`) e `tef_transactions` (persistência não-volátil de `CRT`/`CNC`/`ADM`, status `authorized_pending_confirm`, `confirmed`, `undone_ncn`, NSU, `cAut`, vias de comprovante e payloads sanitizados). |

## Regras de Segurança no Banco

- As migrações concedem apenas `SELECT, INSERT, UPDATE, DELETE` (e `USAGE, SELECT` em sequências) ao papel de runtime `fecho_app*`.
- O papel de runtime não possui permissão para alterar esquema (`ALTER`/`DROP`), garantindo isolamento entre execução da aplicação e administração do banco.
