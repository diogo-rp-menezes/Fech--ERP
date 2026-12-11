# Arquitetura do Sistema — Fechô ERP

Este documento descreve a arquitetura atual da aplicação operacional (**`mvp/`**), do cliente desktop (**`desktop/`**) e do empacotamento/instalador Windows (**`installer/`**), conforme o código-fonte vigente.

---

## 1. Visão Geral das Camadas

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Cliente Desktop (desktop/ · Electron) ou Navegador Web                  │
│  ├─ desktop/src/main.ts (janela principal, política de origens, setup)  │
│  └─ Frontend React 19 + Vite (mvp/web/)                                 │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │ HTTPS (TLS local ou CA própria) + Cookie `fecho`
                                 │ WebSocket (/ws para eventos em tempo real)
┌────────────────────────────────▼────────────────────────────────────────┐
│ Servidor Local da Loja (mvp/server/ · Node.js + Fastify 5 + TypeScript) │
│  ├─ Autenticação & Sessão (AuthService, Argon2id, cookie httpOnly)      │
│  ├─ Módulos de Domínio (OperationService, QueryService, services/*)     │
│  ├─ Emissão Fiscal NFC-e DF (nfceService, svrsClient, danfeNfce)        │
│  ├─ Driver TEF PayGo Windows (paygoFileDriver / mockTefDriver)          │
│  └─ OpenAPI / Swagger (@fastify/swagger)                                │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │ SQL (pg pool · papel restrito fecho_app)
┌────────────────────────────────▼────────────────────────────────────────┐
│ PostgreSQL 16 (Local / Docker porta 15432 em dev ou serviço Windows)    │
│  └─ 31 migrações versionadas (mvp/server/migrations/001..031)           │
└─────────────────────────────────────────────────────────────────────────┘
```

Para as decisões arquiteturais fundamentais, consulte:
- [ADR 021 — Operação local](adr/021-operacao-local.md)
- [ADR 022 — Cliente Electron](adr/022-cliente-electron.md)

---

## 2. Servidor Local (`mvp/server/`)

O ponto de entrada é `mvp/server/main.ts`, que lê a configuração (`config.ts`), valida o ambiente (`trainingEnvironment.ts`), executa as migrações pendentes (`Database.migrate()`) e inicializa o servidor Fastify via `createApp()` (`mvp/server/app.ts`).

### Segurança e Transporte
- **TLS/HTTPS:** suporta certificado e chave (`TLS_CERT_FILE`, `TLS_KEY_FILE`), validando expiração na inicialização via `X509Certificate`.
- **Sessão e Rate Limit:** autenticação via cookie `fecho` (`@fastify/cookie`) com redação de `cookie`, `authorization` e `set-cookie` nos logs; limite global de 500 req/min (`@fastify/rate-limit`).
- **Banco de Dados:** papel de runtime restrito (`fecho_app`) sem privilégios de DDL em produção (`mvp/server/repositories/runtimeRole.ts`).

### Serviços e Rotas Principais
- **Operação Core:** `OperationController` + `OperationService` + `QueryService`, cobrindo salão, comandas, KDS, caixa, turnos, vendas e estornos.
- **Cadastros, Estoque e Produção:** `InventoryRoutes`, `ProductionRoutes`, `ncmCatalog.ts`, `inventory.ts`, `production.ts`.
- **Financeiro:** `BankingRoutes` (`banking.ts`), `PayablesRoutes` (`payables.ts`), `PaymentMethodsRoutes` (`paymentMethods.ts`), `CardReceivablesRoutes` (`cardReceivables.ts`), `BankReconciliationRoutes` (`bankReconciliation.ts`).
- **Fiscal:** `FiscalOperationRoutes`, `fiscalService.ts`, `fiscalPurchases.ts`, `fiscalClassification.ts`, `fiscal/nfceService.ts`, `fiscal/svrsClient.ts`, `fiscal/danfeNfce.ts`.
- **TEF:** `TefRoutes` (`mvp/server/routes/TefRoutes.ts`), `tefService.ts` e drivers em `mvp/server/tef/`.
- **Relatórios:** `ReportRoutes` (`reportService.ts`, `reportPhase2Service.ts`, `reportExporters.ts`).

---

## 3. Frontend Web (`mvp/web/`)

Construído com **React 19**, **Vite 7** e **TypeScript**, com design system baseado em tokens (`mvp/web/tokens.css`) documentado em [Padrão de Tipografia Bento](../produto/padrao-tipografia-bento.md).

Principais áreas de trabalho (`*Workspace.tsx` / componentes):
- **Atendimento & Cozinha:** `SalesWorkspace.tsx`, `OrderBrowser.tsx`, `OrderProductEntry.tsx`, `PaymentDialog.tsx`, `KitchenBoard.tsx`, `ProductionWorkspace.tsx`.
- **Caixa & Conferência:** `CashReview.tsx`, `ShiftConferenceWorkspace.tsx`, `ClosedShiftReconciliation.tsx`, `DailyReconciliation.tsx`, `TefPendingBanner.tsx`.
- **Cadastros & Estoque:** `CatalogManagement.tsx`, `InventoryWorkspace.tsx`, `CustomerManagement.tsx`, `PaymentMethodsWorkspace.tsx`, `TefAdminPanel.tsx`.
- **Fiscal & Compras:** `FiscalManagement.tsx`, `FiscalPurchaseWorkspace.tsx`, `FiscalClassificationLab.tsx`, `NfceIssuerModal.tsx`, `NcmBrowserModal.tsx`.
- **Financeiro & Relatórios:** `BankingWorkspace.tsx`, `PayablesWorkspace.tsx`, `CardReceivablesWorkspace.tsx`, `BankReconciliationWorkspace.tsx`, `ReportsWorkspace.tsx`.
- **Equipe & Acessos:** `TeamAccessWorkspace.tsx`.

---

## 4. Cliente Desktop (`desktop/`)

Aplicativo **Electron** (`desktop/src/main.ts`, `preload.cts`, `setup.ts`, `policy.ts`, `training.ts`) que encapsula o acesso ao servidor local da loja:
- Mantém o servidor `mvp/` como única autoridade de dados.
- Aplica política de origens confiáveis (`policy.ts`) e fluxo de conexão/certificado (`ui/setup.html`).
- Empacotado via Electron Forge (`desktop/forge.config.cjs`).

---

## 5. Instalador Unificado Windows (`installer/`)

Empacota servidor (`mvp/build/`), runtime Node.js embutido, cliente Electron (`desktop/out/`), serviço nativo do Windows (`FechoServerService.cs`), desinstalador (`FechoUninstaller.cs`) e assistente gráfico (`WizardForm.cs`) em `installer/out/FechoERP-Setup.exe`.

Detalhes completos em [Instalador Windows](../operacao/instalador-windows.md).
