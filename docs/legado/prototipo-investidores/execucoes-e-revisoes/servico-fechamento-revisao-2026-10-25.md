# Serviço separado e fechamento gerencial — revisão independente

Escopo: brief `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/task6-service-closure-brief.md`; `src/service-closure.js/css`, integração OwnerDashboard, assinatura e CSV do pacote do contador. Sem edição de implementação ou testes pelo revisor. Não é aceite integral da etapa 6 ou do plano.

## Método, execução e limite de UI

Leitura de código e testes; execução por harness JSDOM isolado. `node --test tests/service-closure.test.cjs` concluiu **14/14**, exit 0, aproximadamente 32,7 s. Essa execução começou antes dos testes adicionais sobre rollback e data histórica vistos depois nas fontes; seus resultados não são atribuídos ao revisor.

Foi verificada a disponibilidade CUA no novo recorte. `getState` retornou lista de navegadores vazia e informou **“Local browser use is disabled in Work settings”**. Não houve contorno, acesso à aba do usuário ou inspeção renderizada. Sem screenshots, avaliação de geometria, overflow, foco nativo, contraste ou aceite wide/narrow. O servidor não foi classificado como indisponível.

## Achado confirmado

| ID | Reprodução | Severidade / efeito | Estado |
|---|---|---|---|
| SERV-CSV01 | Seed de serviço puro capturado de R$8 e gorjeta R$0,80. Em cópia do payload, alterar `SL[0].id` e `NF[0].c` para `\t=1+1`. `demoLoad` aceita. `PK.build().files.find(f=>f.name==='servicos_encaminhamento_cenario.csv').text` exporta a primeira célula da linha de dados como `"\t=1+1"`, sem apóstrofo de neutralização. Nenhum erro JS. | Major no contrato explícito de escape do CSV: `^[=+@-]` cobre prefixo direto, mas não tabulação/whitespace que pode ser tratado antes da interpretação de fórmula por planilha. Campo com origem importada chega ao pacote do contador sem a proteção declarada no LEIA-ME. | Reportado; recheck pendente. |

Não foi executada fórmula ou aplicação Excel. A prova é aceitação do payload e conteúdo exato exportado; não se afirma execução automática em todos os leitores de CSV. Sugestão: neutralização coerente com o serializer de relatórios, cobrindo controles/whitespace antes dos prefixos de fórmula, com teste específico de tabulação. Não se confirmou outro bug importante neste alcance.

## Resultados de lógica observados

| Critério | Evidência e limite |
|---|---|
| Separação de serviço/gorjeta | Consulta do teste distinguiu item serviço R$8 de gorjeta/passivo R$0,80 e conservou snapshot/documento sem mutação. Fonte usa cópia para componentes. |
| Decisão gerencial | Gerente, responsável, motivo mínimo e declaração foram exigidos. Cancelar/repetir não gravou; mudança de base após prévia impediu confirmar; mudança após decisão tornou a situação stale. |
| Fechamento com ressalva | Após decisão, fechamento gerencial guardou decisão/valor e aviso de serviço sem NFS-e. NF, SL, dinheiro, razão, chaves e apuração ficaram iguais na confirmação do encaminhamento. A decisão não foi tomada como autorização fiscal real. |
| Serviço misto e mercadoria | Parcela de serviço continuou exigindo decisão mesmo com mercadoria autorizada localmente. Rejeitada, contingência, cancelada e ausência de documento de mercadoria continuaram impedindo fechar nos testes. |
| Histórico e revogação | Revogar reabriu pendência e conservou decisão/fechamento anterior. Teste de auditoria falha não deixou decisão parcial. Não se certificou a jornada visual de retorno. |
| Carga e reset | Casos existentes preservaram decisão/ressalva válidas e recusaram contradições de valor, origem e captura do fechamento; reset/carga legada não herdaram decisão da sessão anterior. Não é fuzzing exaustivo da trilha histórica. |
| Pacote | CSV novo presente no catálogo/índice, com valores e responsável; warnings e escopo dizem instantâneo de todo cenário e sem NFS-e. Prévia anterior à nova decisão foi revogada. Escape direto de `=1+1` e `=HYPERLINK` passou; prefixo com tabulação falhou conforme SERV-CSV01. |

## Nielsen 10 e complementos — sem nota renderizada

A regra 0 de `design-ux` exige julgar o artefato renderizado. As evidências abaixo orientam a auditoria futura e não equivalem a “passa” visual.

| Heurística | O que permanece verificar por controles em 1365×900 e 390×844 |
|---|---|
| 1. Estado visível | A conferir, encaminhado com ressalva, base alterada, revogado e fechamento original. |
| 2. Mundo real | Serviço em item versus gorjeta; encaminhamento gerencial versus emissão/apuração externa. |
| 3. Controle e liberdade | Cancelar, manter encaminhamento, revogar e voltar ao painel sem perder contexto. |
| 4. Consistência | Ações/estados no painel, monitor fiscal e prévia do pacote. |
| 5. Prevenção | Identidade/valor/responsável/motivo e declaração explícitos antes de confirmar; proteção do CSV já tem achado concreto separado. |
| 6. Reconhecimento | Fontes, parcelas e limites visíveis sem exigir memória de outra tela. |
| 7. Eficiência | Digitação/Tab, correção de erro e retorno à fila com foco e rolagem. |
| 8. Minimalismo | Densidade do aviso e histórico, largura dos modais, quebra de textos e overflow. |
| 9. Recuperação | Erros por campo, foco/associação e continuação da tarefa sem perder rascunho. |
| 10. Ajuda | Explicação contextual da obrigação externa e do limite do fechamento gerencial. |
| Retorno e idempotência | Idempotência normal passou no harness; faltam cliques reais e trace detalhe→voltar nas duas larguras. |

Percurso renderizado necessário quando habilitado: padrão painel/monitor; venda pura/mista com serviço por controles; revisar→erro→cancelar→confirmar; fechar com ressalva; consultar original; revogar com motivo e voltar; pacote→CSV→retorno e revogação da prévia. Sem injetar fixture na página. Até lá o aceite UX permanece aberto.

## Recheck restrito de SERV-CSV01

No HTML construído após a alteração para `^\s*[=+@-]`, repetiu-se o payload importado com três prefixos no identificador da venda: tabulação, espaço e CR/LF, seguidos de `=1+1`. Os três payloads continuaram legíveis pela carga, e os três valores no CSV agora receberam apóstrofo **antes de todo o prefixo**, preservando o texto sem deixá-lo como fórmula desprotegida. Zero erros JS no harness.

**SERV-CSV01 corrigido nos casos rechecados.** A prova continua sendo o texto exportado; não houve execução no Excel ou inspeção visual. Nenhum achado importante permanece aberto nesta revisão restrita. Os 14/14 testes reportados acima pertencem à primeira execução; não se atribui ao revisor a suíte ampliada pelo implementador. A pendência renderizada largo/estreito permanece.
