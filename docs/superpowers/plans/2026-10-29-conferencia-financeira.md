# Conferência e rastreabilidade financeira — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** registrar dinheiro no turno efetivamente conferido e tornar vendas/recebimentos conferíveis por origem, meio e referência.

**Architecture:** manter monólito Fastify/PostgreSQL único escritor. Revalidar contexto financeiro após a consulta idempotente, dentro da transação existente. Extrair a visão financeira da interface principal para componente dedicado; cálculos de relatório e CSV ficam no servidor.

**Tech Stack:** TypeScript, React, Fastify, PostgreSQL, Playwright, Electron existentes; sem novas dependências.

**Spec:** `docs/fase-conferencia-financeira-spec.md`.

## Global Constraints

- Valores monetários em centavos; nenhuma reescrita de histórico confirmado.
- Testar somente com bancos temporários; não migrar nem semear banco do usuário durante o desenvolvimento.
- Preservar alterações preexistentes no checkout `codex/prototipo-investidores`, incluindo fontes operacionais ainda não rastreadas. Não criar checkout sem essas fontes nem fazer commit indiscriminado. Baseline por snapshot próprio ao final.
- Contexto financeiro omitido só permite retornar resultado histórico do payload original; nunca permite nova escrita. Nenhum fallback automático para o turno corrente.
- Conservar a identidade visual aprovada e a separação de clientes/recebimentos.

## Review Focus

1. Troca de turno enquanto cartão/PIX já foi aprovado externamente: preservar campos e exigir conferência explícita, sem cobrar outra vez.
2. Dois movimentos simultâneos no mesmo turno: somente a versão conferida pode gravar; o outro terminal recebe conflito sem efeito parcial.
3. Resposta perdida e turno posteriormente fechado: repetição retorna o resultado anterior sem nova movimentação.
4. Dívida de dia anterior recebida hoje: aparece nos recebimentos de hoje, sem aumentar as vendas de hoje.
5. Exportação com várias alocações e texto iniciado por fórmula: valor uma vez por operação e texto seguro.

### Task 1: contexto financeiro na transação

**Files:** `mvp/shared/commands.ts`, `server/repositories/OperationRepository.ts`, `server/modules/cash.ts`, `server/modules/sales.ts`, `tests/financial-phase.test.ts`, `tests/helpers.ts` e preparações de ensaio afetadas.

**Interfaces:** produzir `shift({shiftId?,expectedShiftVersion?})`; novas mutações requerem ambos. `OperationService.execute` continua verificando identidade/fingerprint e resultado anterior antes de aplicar mutação.

- [x] Escrever regressões reais: omissão recusa; caixa A fechado e B aberto recusa pedido conferido para A; versão antiga recusa; pagamento repetido retorna uma única venda após fechar turno. Confirmar RED.
- [x] Implementar validação no repositório e quatro comandos. Adaptar somente fixtures antigas com um helper de contexto explícito de teste, preservando a mesma captura em repetições; teste do contrato público não usa esse helper.
- [x] Rodar `pnpm test` e `pnpm check`; verificar ausência de efeitos parciais e compatibilidade de replay histórico. Registrar resultado no progresso.

### Task 2: conferência explícita na interface

**Files:** `web/CashReview.tsx`, `web/PaymentDialog.tsx`, `web/CustomerManagement.tsx`, `web/main.tsx`, `web/FinancialForms.tsx`, `web/DailyReconciliation.tsx`, `scripts/financial-phase-browser.ts`.

**Interfaces:** componente/hook compartilha somente contexto e apresentação de turno; comandos recebem `shiftId`/`expectedShiftVersion`. Contexto congelado até ação explícita de conferir novamente.

- [x] Escrever teste de navegador que abre recebimento, troca/movimenta turno em outro terminal e exige conferência antes de confirmar; manter valores preenchidos e confirmação incerta. Executado com API/banco reais na retomada.
- [x] Adicionar contexto nos quatro formulários, mensagens de conflito e revalidação explícita. Separar formulários e composição financeira em componentes, preservando ações fiscais no arquivo atual e limitações de estorno.
- [x] Rodar build e jornadas existentes/novas, incluindo clientes e fluxo misto; registrar evidências.

### Task 3: composição do dia e exportações

**Files:** `server/services/queryService.ts`, `server/controllers/OperationController.ts`, `server/app.ts`, `shared/views.ts`, `web/DailyReconciliation.tsx`, `tests/financial-phase.test.ts`.

**Interfaces:** relatório mantém campos existentes e acrescenta composição de vendas/fiado recebido/total recebido por meio. `format=csv` preserva uma linha por venda; `format=receipts-csv` retorna uma linha por recebimento.

- [x] Testar valores literais de venda100 (dinheiro30 com troco10, cartão20, PIX10, fiado50), recebimento posterior15 e estorno; provar totais e CSV sem duplicação e autorização. Validação transacional final aprovada na retomada.
- [x] Implementar cálculo, contrato tipado, referências na gestão e CSV de recebimentos; acrescentar colunas ao CSV de vendas sem mudar sua granularidade.
- [x] Rodar suíte e ensaio renderizado; conferir soma manual e versões antiga/nova dos relatórios.

### Task 4: revisão e entrega

- [x] Verificar plano contra spec; revisar escopo sem declarar piloto concluído.
- [x] Executar `pnpm verify:local --with-pitr`, ensaio novo e Electron; pedir revisão independente, corrigindo críticos/importantes com regressão.
- [x] Registrar roteiro, evidências e limites; atualizar auditoria/backlog e baseline. Orientar atualização pelo iniciador existente, sem vários comandos.

## Progresso e decisões — registro histórico antes do reinício

Planejamento revisto contra a spec: tarefas1/2 compartilham nomes `shiftId`/`expectedShiftVersion`; tarefa3 consome relatório atual com campos adicionados, não substituídos. Interfaces sem conflito. Executar no checkout atual para preservar fontes locais; scripts de bookkeeping de shell do skill são adaptados a este registro e aos comandos Windows existentes.

Implementações das tarefas1–3 concluídas. Aceites integrais de banco/API/recuperação da versão final permanecem abertos por indisponibilidade do Docker; tarefa4 não está concluída.

Evidência RED/GREEN: dois primeiros testes de contexto monetário falharam antes da validação e passaram após implementá-la (antes da indisponibilidade do Docker); cálculo puro novo falhou por módulo ausente e passou; testes puros finais7/7. A suíte de banco foi ampliada para5 casos e falhou na preparação por timeout, sem executar as operações. Não promover resultado inicial à aprovação da versão ampliada.

Jornada renderizada isolada passou no build real em1440/390px: versão alterada, turno substituído, referência/aprovação preservadas, saldo recapturado sem apagar campos, movimento preservado ao fechar turno e composição65/50/15. API e banco são simulados neste ensaio; jornada PostgreSQL separada foi adicionada e ainda aguarda o motor. Build final e TypeScript aprovados. Iniciador4/4 e política Electron3/3 aprovados.

Revisão independente encontrou remount do recebimento ao conferir saldo e desaparecimento de movimento ao fechar turno; corrigidos preservando identidade do formulário e painel persistente. Revisão adicional conferiu contagem vinculada ao ID original e capturas. O teste adicional de happy hour inicialmente usava o seletor legado S.HHh; foi corrigido para S.HHclock, com2/2 aprovados.

A regressão histórica foi725/787 por happy hour real às17h. Relógio foi fixado só no harness, com dois testes adicionais; produção/HTML permanecem intactos. Ampla final **789/789** aprovada (787 preservados +2 do relógio), em `mvp/.validation/financial-phase-prototype-green.log`.

Limitações e roteiro: `docs/mvp-conferencia-financeira-2026-10-29.md`.

Decisão de extração: formulários monetários em FinancialForms e composição/recibos em DailyReconciliation. Ações fiscais preexistentes permanecem no main para limitar mudanças ao recorte financeiro. O teste da contagem verifica que ID e versão antigos são enviados juntos mesmo se o sucessor possuir a mesma versão.

Após fixar o relógio, três testes KDS misturavam timestamps do host com relógio do navegador; foram alinhados a a.w.Date.now(), mantendo valores e asserções. Dirigida dos quatro casos afetados passou4/4; ampla final789/789 aprovada.

Entrega registrada com aceite parcial de ambiente: implementação concluída e testes independentes do banco aprovados; não declarar validação técnica integral enquanto os gates PostgreSQL/API/recuperação/Electron real estiverem pendentes. Tentativa de início pelo comando oficial retornou “Docker Desktop is already running”, mas o motor permaneceu indisponível. Não foi executado restart/kill de Docker ou de aplicações de terceiros.

## Retomada após reinício — estado atual

Todas as quatro tarefas de software desta fase estão concluídas. Verificador completo com WAL9/9 gates, suíte42/42, jornadas reais de navegador, restauração lógica, PITR21tabelas, política Electron3/3, Electron real, iniciador real e regressões de porta5/5 aprovados. Evidências consolidadas em `docs/mvp-conferencia-financeira-verificacao-2026-10-29.json`. Os registros de bloqueio acima são históricos e foram resolvidos.

A porta55432 estava reservada pelo Windows (faixa55382–55481). Alterado padrão dev para15432, com variável FECHO_DEV_DB_PORT e propagação consistente ao Compose/backend, mantendo o volume existente. Teste novo falhou antes da função de configuração e passou depois. Revisão independente detectou query parameters capazes de substituir host/porta no parser PostgreSQL; a URL agora recusa query/fragment. Regressão adicional observada RED e depois GREEN5/5; revisor encerrou o achado. Nenhum serviço ou banco de terceiros foi encerrado.

A jornada completa de navegador teve aceite GREEN com banco real nesta retomada; não foi executada rodada RED isolada dessa jornada nesta fase. RED/GREEN das regras monetárias, composição pura, relógio e nova configuração de porta estão registrados acima.

Aceites físicos de loja, recuperação em outro equipamento, TLS/cópia externa/telemetria e dez dias de piloto continuam fora desta conclusão de software.
