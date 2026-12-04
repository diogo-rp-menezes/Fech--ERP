# Rateio — revisão independente do recorte Task7

Referência: `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/task7-rateio-brief.md`. Revisão independente conforme `design-ux`, sem edição da implementação ou dos testes. Este relatório não conclui Task7, a etapa inteira ou o plano.

## Escopo e limite renderizado

Foram lidos `src/tip-operations.js/css`, o relatório `gor` em `src/reports.js`, testes direcionados e integração no HTML construído. A política efetiva é destinar serviço cobrado em vendas concluídas datadas, inclusive fiado; o valor não comprova recebimento, repasse ou pagamento da equipe. Couvert não integra essa base.

CUA foi inicializado pela documentação disponível e tentou criar uma aba própria em `http://127.0.0.1:8766/Fecho_ERP_v10_17.html`, sessão “🔎 Revisão rateio”. O retorno foi **“Local browser use is disabled in Work settings”**. Não se contornou essa configuração. Não houve visita renderizada, screenshot, inspeção de overflow/contraste ou trace real de PDV nesta rodada. Não há aceite visual largo/estreito. O servidor não foi classificado como indisponível: a restrição ocorreu antes da navegação.

## Evidência executada

1. `node --test tests/tip-operations.test.cjs`: primeira execução **23/23**, exit 0. Cobriu competência, consulta sem mutação, cancelar/revogar prévia, fontes, nomes/regra capturados, centavos, repetição, parâmetros, perfil, falha contábil/auditoria com rollback, conciliação parcial/externa, carga, estorno e identidade do controle mensal.
2. Após atualização de origem contabilizada, segunda execução: **25/25**, exit 0, aproximadamente 36,3 s. Incluiu recusa de rateio ativo carregado sobre serviço estornado e recusa de conciliação legada com fonte contabilmente inválida. Essa execução começou antes do teste 26 ser acrescentado; não se atribui 26/26 a ela.
3. Probe independente, sem gravar arquivos: perfil Contador, rota `cont`, novo lançamento Manual balanceado de R$1, chave `PROBE`, sem vínculo com rateio. `Navigation.allowed('cont')` retornou true. Antes da correção, `CX.est(S.cz.PROBE)` retornou false, original não estornado, toast “Somente Gerente confere e aplica o rateio.” Nenhum erro JS.
4. Mesmo probe no build posterior à correção: original `est=true`, contrapartida `rev===S.cz.PROBE` presente, nenhum erro JS. **TIP-01 corrigido no harness.**

O harness usa JSDOM e dados fictícios próprios. Seus resultados não são screenshots, não verificam geometria e não substituem interação real com o input month nativo.

## Achado confirmado e correção

| ID | Reprodução e localização | Severidade / efeito | Resultado atual |
|---|---|---|---|
| TIP-01 | Wrapper `CX.est` em `tip-operations.js` executava qualquer estorno dentro de `run()`, que exige Gerente. Contador acessava o livro e tinha ação Estornar, mas não conseguia estornar lançamento Manual sem relação com gorjeta. | Major de regressão de escopo/permissão: a política específica de rateio interceptava uma tarefa contábil não vinculada e mostrava mensagem sobre outra tarefa. | O wrapper atual bloqueia a origem vinculada e delega a origem sem vínculo diretamente ao comportamento anterior. Recheck independente do caso passou. |

Não foi confirmado outro bug importante nas leituras e casos executados. Isso não é uma afirmação de ausência geral de defeitos.

## Aceites de lógica observados

| Requisito do brief | Evidência / limite |
|---|---|
| Competência mensal e fiado | Testes separaram outubro R$2,40 e setembro R$1,60, sendo setembro a prazo. Fontes e valores preservados na consulta; textos da fonte chamam serviço cobrado e não recebido. Sem trace PDV renderizado. |
| Prévia e confirmação única | Consultar e cancelar não fecharam; confirmação criou alocação, lançamento e histórico; repetição não duplicou. Alterar regra/equipe/data após prévia recusou confirmação. |
| Regra e nomes congelados | Teste alterou equipe/regra vigente após fechar; detalhe e relatório conservaram Marcos Alves e registro original. Relatório filtra data do registro e exibe competência da base separada. |
| Parâmetros revisados | Rascunho→conferir não alterou estado; aplicar registrou before/after e motivo. Vazio, negativo, acima de 100 e precisão excessiva foram recusados. Não houve ensaio visual de correção do campo. |
| Legado sem origem | Bloqueou distribuição nova. Associação de R$1 de uma venda com R$2,40 deixou R$1,40 disponível; declaração externa manteve valores antigos sem inventar data ou lançamento. |
| Rollback | Conta de destino inativa e falha de auditoria não deixaram fechamento/alocação parcial. Falha de auditoria no estorno conservou o estado anterior. |
| Estorno próprio e vínculo genérico | Estorno próprio preservou original/contrapartida, liberou fonte e permitiu destinação nova; estorno genérico da venda alocada foi recusado. Probe Contador sem vínculo corrigido conforme TIP-01. |
| Carga/reset | Reset revogou prévia; carga válida manteve alocações. Casos adulterados de fonte, total, linha individual, contraparte e serviço ativo estornado foram recusados sem trocar estado. Não se fez exploração exaustiva de todos os payloads. |

## Nielsen 10 e complementos — pendência de avaliação renderizada

Conforme a regra 0 da skill, código e testes não permitem marcar heurística visual como aprovada. A coluna abaixo identifica o que falta observar, sem inventar severidade de um problema visual.

| Heurística | Estado / próximo trace real |
|---|---|
| 1. Estado visível | Pendente: distinguir base, retido, distribuir, prévia, registrado e estornado em 1365×900/390×844. |
| 2. Mundo real | Textos de origem correspondem à política; pendente confirmar leitura real de cobrado/fiado versus recebimento e competência versus registro. |
| 3. Controle e liberdade | Cancelamento/estorno passaram no harness; pendente localizar saídas, corrigir rascunho e voltar pela UI. |
| 4. Consistência | TIP-01 corrigido em lógica; pendente controles/estados/foco consistentes na tela. |
| 5. Prevenção | Guardas passaram nos casos descritos; pendente revisar identidade e impacto antes de confirmar no navegador. |
| 6. Reconhecimento | Pendente reconhecer fontes, beneficiários e regra sem depender de memória; revisar peso dos textos na superfície estreita. |
| 7. Eficiência | Pendente gesto nativo no mês, digitação/Tab nos parâmetros e retorno ao contexto. Teste de identidade DOM não é aceite nativo. |
| 8. Minimalismo | Pendente captura padrão, tabelas, tamanho dos modais e overflow nas duas larguras. |
| 9. Recuperação de erros | Erros textuais presentes e lógica recusada no harness; pendente foco/aria e caminho de correção real. |
| 10. Ajuda | Pendente avaliar orientação contextual do legado e da ausência de repasse/pagamento. |
| Retorno / foco / posição | Pendente trace detalhe→voltar, revisão→cancelar e troca de competência. |
| Idempotência | Repetição lógica sem duplicidade observada; sem teste de clique concorrente/reenvio no navegador. |

## Percurso necessário quando o navegador estiver habilitado

Capturar primeiro carregamento e Rateio padrão largo/estreito. Criar venda fictícia com serviço pelo PDV; comparar a base com uma venda a prazo, sem alegar dinheiro arrecadado. Percorrer fechar→prévia→cancelar→reabrir→confirmar→original; parâmetros rascunho→erro→conferir→cancelar/aplicar; estorno próprio→motivo→cancelar/confirmar; relatório GOR e retorno. Se houver legado pela UI, conferir bloqueio e declaração sem inventar fixture na página. Sem dados de legado acessíveis pelos controles, registrar esse limite.

Nenhuma implementação/teste alterado por esta revisão. Aceite renderizado permanece aberto devido à configuração do Work.
