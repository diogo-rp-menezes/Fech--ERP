# Revisão independente de campos compartilhados

25/10/2026. Revisão independente por `/root/acceptance_review` do recorte de nomes da busca de Vendas e do seletor de XML, continuidade de foco dos filtros e literalidade da consulta. O autor compilou uma versão provisória deste documento durante a interrupção do revisor por limite de uso. Após a retomada, o revisor leu as fontes, repetiu seus nove cenários no HTML corrigido e atualizou pessoalmente o resultado abaixo. Sem alterações do revisor no produto ou nos testes do autor.

**Resultado final do recorte: 9/9 rechecks independentes passaram, sem erros JSDOM. SHARED-QUERY01 foi corrigido e rechecado; nenhum achado importante permanece aberto nos casos descritos.** Resultado próprio em `shared-fields-review-results.json`, de 25/10/2026 às 14:16:30 UTC, exit 0, aproximadamente 2,94 segundos. O HTML rechecado tem SHA-256 `7fff1b340ab33dc553e8bd36bbfffb3e2e5e8806db41133bdddaaaac05441b06`, conferido com `certutil` antes e depois da execução.

O revisor leu as alterações em `src/runtime-guards.js`, o build, os controles legados e os testes. A primeira execução de nove cenários isolados no JSDOM resultou em **oito aprovados, um reprovado e zero erros JavaScript**. Esse resultado anterior está preservado em `shared-fields-review-before.json`. O scratch independente e os JSONs ficam em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/`. O recheck final não atribui à versão corrigida os resultados antigos: repetiu todos os nove casos.

Passaram: nomes/IDs sem duplicação e contrato do seletor de arquivo; busca sem resultado e limpeza; `blur` para filtro; recuperação na busca quando o controle ativo some; detalhe/fechar; renderização com modal sem roubar seu foco; retorno de rota com consulta/foco/posição; recusa por perfil sem puxar foco para Vendas. Os casos com nome e estado de consulta comparam as fontes de negócio antes/depois. São sequências DOM, sem comprovação de teclado nativo ou geometria.

**SHARED-QUERY01 — corrigido e rechecado:** ao buscar `Mesa "03" & <teste>`, o atributo `value` da tabela era interpolado sem escape. O revisor confirmou que o campo ficava com valor `Mesa `, sem ID nem handler; a marcação restante era interpretada como atributos. Era falha real do controle, não simples ausência de um seletor esperado.

O autor acrescentou um teste, observou sua falha e escapou a consulta no build com `safeHTML`. Na leitura estática, a alteração se limita à interpolação de `st.q` em `value`, mantendo a consulta original no estado. No recheck final, o valor aparece integralmente no campo, `S.T.vd.q` conserva o mesmo texto, o handler continua `tq('vd',this.value)`, não se cria elemento `<teste>` e o foco permanece na busca. Limpar a consulta pelo mesmo handler continua operável e não altera as fontes de negócio.

## Casos do recheck final

| Caso | Evidência independente |
|---|---|
| Nomes, IDs e seletor de arquivo | Vendas e Compras mantêm nomes e IDs estáveis em três renderizações; não há IDs duplicados no documento. O seletor continua `type=file`, `multiple`, `accept=.xml,text/xml`, `onchange=nfeFiles(this.files)` e sem arquivo selecionado. Consultar/renderizar não modifica fontes. |
| Sem resultado e limpar | A consulta e o foco ficam na busca; o vazio é explícito; limpar recupera a consulta vazia sem mutação de negócio. |
| `blur` da busca para filtro de situação | Após `change`, o chip equivalente conserva foco pela sua ação `onclick`. |
| Controle removido pelo filtro | Se o detalhe focado deixa de existir, o foco retorna à busca e não a `BODY`. |
| Detalhe e fechar | O modal recebe foco e fechar retorna ao acionador ainda conectado, conservando consulta e fontes. |
| Renderização com modal aberto | O conteúdo de Vendas não rouba o foco do modal; o fundo permanece inerte. Fechar mantém foco no conteúdo, sem o enviar a `BODY`. |
| Navegação e retorno | A sequência DOM de ida a Compras e retorno por `popstate` conserva consulta, foco e `scrollTop=170`, sem efeitos nas fontes. |
| Outro perfil/rota recusada | Cozinha continua no KDS; a recusa de Vendas não abre o destino nem puxa foco para sua busca. |
| Consulta com caracteres especiais | Reproduz SHARED-QUERY01, conserva texto/estado/handler/foco, não cria marcação e permite limpar pela mesma interação. |

As fontes comparadas nos casos de pureza são vendas, histórico, conciliação, razão, chaves contábeis, contas a pagar, produtos, insumos e auditoria. A inspeção do seletor de arquivo não importa XML nem testa o diálogo nativo de seleção: comprova somente que a correção de nome não alterou os atributos e o handler existentes.

## Verificações do autor e limites

A dirigida do autor em `shared-field-labels-verified.txt` registra 27/27, zero falhas/cancelamentos/skips/TODO, aproximadamente 11,47 segundos. A ampla em `suite-shared-field-labels-files/summary.json` registra 604/604 em 46 arquivos, `status=passed`, `inputsUnchanged=true`, sem falhas/cancelamentos/skips/TODO, encerrada às 14:16:10 UTC. Esses são resultados do autor: o revisor inspecionou os registros e executou apenas seus nove rechecks, sem repetir a suíte ampla.

A proteção por política de URL foi respeitada. Não houve navegador, automação alternativa, captura ou avaliação de contraste, overflow, zoom, toque, leitor de tela ou ordem nativa de Tab. O `popstate`, o foco e o `blur` descritos são sequências DOM explícitas. A aprovação funcional vale para esse recorte; matriz completa de estados/formulários, revisão visual autorizada, ensaio cronometrado, capturas, pacote e revisão final do conjunto continuam abertos. O objetivo integral não recebe conclusão por estes resultados.
