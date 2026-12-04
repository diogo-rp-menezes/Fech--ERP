# Jornada fiscal de compras — revisão independente

Referência: `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/task6-purchase-journey-brief.md`. Revisão de `fiscal-journey.js/css`, hooks NFEFiscal/pacote e HTML construído, por agente que não implementou as alterações. Nenhuma implementação ou teste foi alterado pelo revisor. Escopo isolado; não encerra etapa 6 ou plano.

## Método e limite renderizado

Leitura estática, execução de testes do HTML construído e probes isolados em JSDOM. Revalidou-se CUA **uma vez**: `getState` retornou `browsers: []` e **“Local browser use is disabled in Work settings”**. Não houve contorno, acesso à aba do usuário, interação real, captura ou nota visual. Wide/narrow e aceite UX permanecem pendentes. JSDOM não é prova de geometria, foco nativo, contraste ou ausência de overflow.

## Execuções observadas

| Rodada | Resultado | Interpretação |
|---|---|---|
| Primeiro `node --test tests/fiscal-journey.test.cjs` | 13/15, exit 1 | Teste 5 falhou ao reimportar após reset, antes da asserção de base obsoleta. Teste 12 supunha compra proibida ao Contador. |
| Probe NCM/CEST importado | Dois payloads incoerentes aceitos | FJ-LOAD01 abaixo. |
| Recheck restrito no build corrigido | Quatro payloads recusados sem mutação; reset/reimport e carga legada sem herança corretos | Evidência detalhada abaixo. |
| Último `node --test tests/fiscal-journey.test.cjs` | **19/19, exit 0**, aproximadamente 9,8 s | Inclui os testes de reset, carga legada, códigos inválidos e evidência adulterada. Nenhum erro JS registrado nos casos. |

O implementador conferiu que `ROLE.Contador` já permite `forn` e restringe `fiscal`. A expectativa inicial do teste/brief foi ajustada à matriz vigente. Não foi considerada falha do produto nem se modificou permissão para satisfazer o teste. A rodada final confirmou compra permitida e monitor restrito.

## Achados e recheck

| ID | Reprodução concreta anterior à correção | Severidade / efeito | Estado final observado |
|---|---|---|---|
| FJ-LOAD01 | Importar compra demo; abrir prévia de aplicação; informar motivo e declaração; confirmar. Na cópia do JSON, trocar `FiscalSuggestions[0].ncm`, `after.ncm` e `FX[productId].ncm` para `123`; `demoLoad` aceita e conserva decisão versão 1 aplicada. Repetido com CEST `123`, também aceito. | Major de integridade: a carga admitia decisão nova que a própria revisão interativa recusaria por código inválido. Formato e igualdade entre campos adulterados não comprovavam a origem. | **Corrigido no alcance rechecado.** NCM/CEST curtos e códigos válidos divergentes da captura são recusados. |
| RESET-JOURNEY | Primeira suíte falhou no `nfeApply` da segunda importação após `demoReset`. Chaves NFI/evidências da sessão sobreviviam ao reset, conforme diagnóstico do implementador. | Major funcional: impede repetir a demonstração da compra e conserva estado de sessão anterior. | **Corrigido.** Reset deixa NFI/evidências vazios e a compra pode ser importada novamente; carga legada também não herda esses campos. |

Recheck independente de FJ-LOAD01 no HTML atual: para NCM `123`, CEST `123`, NCM `12345678` e CEST `9999999`, alteraram-se os mesmos campos do payload. Os dois últimos têm comprimento válido, mas divergem da linha fiscal original capturada na compra. Todos retornaram `demoLoad === false`, com `JSON.stringify(S)` igual ao estado anterior e zero erros JS. Não foi atribuído ao teste de formato um poder de homologar códigos fiscais reais.

Recheck de reset e legado: após decisão válida, `demoReset` deixou `S.NFI.length === 0` e `S.FiscalSuggestions.length === 0`. `nfeDemo` + `nfeApply` retornou true com um recibo de compra. Carregar um cenário anterior sem NFI/FiscalSuggestions retornou normalmente e deixou ambos vazios, sem herdar a importação da sessão. Zero erros JS.

Nenhum outro achado importante confirmado neste recorte. Não se afirma carga exaustivamente validada ou ausência geral de defeitos.

## Critérios efetivos observados em lógica

| Critério | Evidência / limite |
|---|---|
| Compra → evidência → prévia | Botão semântico da fila abriu antes/depois sem aplicar. Fonte exibiu chave/item, recibo quando existente e aviso de legado quando sem recibo. Cancelar conservou dados. |
| Motivo e declaração | Confirmação vazia focou motivo; corrigir manteve o mesmo elemento do formulário. Sem declaração não aplicou. Isso prova identidade/foco DOM, não comportamento nativo renderizado. |
| Aplicar/rejeitar | Confirmou uma vez, guardou versão, motivo, perfil, before/after e origem. Aplicar preservou CFOP/CSOSN; rejeitar não alterou FX. Histórico do monitor apresentou o motivo no teste. |
| Origem/destino | Destino de compra rastreado para insumo bloqueou classificação do produto homônimo. Produto inativo e perfil operacional não aplicaram. Código aplicado agora precisa corresponder à evidência fiscal capturada para esse vínculo. |
| Sem efeitos indevidos | Testes conservaram compra, CP, vendas, NF e razão. Não se interpretou a mudança cadastral como apuração, autorização fiscal ou efeito em dinheiro. |
| Prévia obsoleta / rollback | Mudanças de FX, produto, origem e perfil recusaram confirmar sem mutação adicional. Auditoria indisponível desfez decisão e metadados. |
| Retorno entre tarefas | Em JSDOM, cenário→retornar e pacote→arquivo→prévia→retornar conservaram rota, scroll e foco do emissor. Consulta ao arquivo voltou à mesma prévia; sem teste visual de rolagem. |
| Permissões | Destinos seguem Navigation/ROLE vigentes. Contador pode compra e não recebe monitor restrito. Não é autenticação real. |
| Pacote / CSV | Arquivo `decisoes_compras_cenario.csv` presente em pacote, índice e LEIA-ME; conteúdo inclui pendências/decisões, origem, motivo e before/after. Motivo iniciado por fórmula foi neutralizado no texto. Sem abrir Excel. Escopo de todo cenário explicitado, sem filtro mensal ou homologação de saída. |
| Reset / carga | Prévia e contexto revogados; carga válida preservou captura e payloads contraditórios ensaiados foram recusados. Sem herança no legado após correção. |

## Nielsen 10 e complementos — avaliação visual aberta

Pela regra 0 de `design-ux`, as linhas abaixo são roteiro de avaliação futura, sem atribuir “passa” visual ao código.

| Heurística | Verificação real pendente em 1365×900 e 390×844 |
|---|---|
| 1. Estado visível | Evidência pendente, aplicação/rejeição, confirmação e histórico distinguíveis na superfície ativa. |
| 2. Mundo real | Entrada versus saída, destino físico versus produto vendido e origem legada versus recibo compreensíveis. |
| 3. Controle e liberdade | Voltar sem decidir, corrigir motivo/declaração e retomar emissor sem perder contexto. |
| 4. Consistência | Prévia e histórico coerentes nas rotas Saúde/Fiscal/cenário/pacote e permissões visíveis. |
| 5. Prevenção | Identidade, chave/item, origem/destino e before/after conferíveis antes de aplicar; bloqueios claros. |
| 6. Reconhecimento | Próximas ações descobertas sem depender de instrução externa; campos antes/depois legíveis. |
| 7. Eficiência | Digitação/Tab e correção de erro não consomem o próximo clique; retorno conserva foco/rolagem nativos. |
| 8. Minimalismo | Chave longa, comparação, rótulos e ações cabem no estreito sem corte ou competição excessiva. |
| 9. Recuperação | Erro associado ao campo e anunciado; rascunho preservado; saída do bloqueio de origem incompatível. |
| 10. Ajuda | Limites de classificação/estimativa/validação externa aparecem onde se decide. |
| Retorno e idempotência | Trace por controles compra→evidência→revisar/cancelar/confirmar→histórico→cenário/pacote→retornar. Testes lógicos de repetição não substituem cliques reais. |

Após habilitar navegador, capturar padrão e trace sem injetar estado/fixtures na página, em aba própria. Até lá, ficam comprovadas apenas as evidências de lógica descritas; aceite visual e revisão final do plano permanecem abertos.
