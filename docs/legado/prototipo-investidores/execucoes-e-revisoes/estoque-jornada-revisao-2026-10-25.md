# Revisão independente da jornada de estoque

25/10/2026. Recorte Task5 do plano `docs/plano-de-ataque-ux-2026-10-23.md`; referência vinculante `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/task5-stock-journey-brief.md`. Revisor separado do autor, sem editar implementação nem testes, sem reset, commit ou push.

## Achados iniciais reproduzidos

1. **P2 — conclusão omite a diferença entre o plano capturado e a ficha vigente.** Em `src/stock-operations.js:88`, a conferência usa apenas `o.lotes*f.rend`. Criar OP nova da ficha1 com dois lotes captura40 porções; alterar rendimento da ficha de20 para21 e abrir `PX.conc(id)` mostra somente “previsto42”, sem o inicial40 nem a diferença. O campo real já recebe42. Isso quebra o ruling explícito de tornar a diferença visível antes da baixa. A consulta do item conserva40, mas o operador não vê a comparação no ponto em que confirma o estoque. Correção: exibir inicial capturado e previsto vigente, com diferença clara; não atribuir inicial às OP antigas.

2. **P2 — alerta de associação ambígua ainda permite concluir e baixar pelo próprio detalhe.** `src/stock-journey.js:11` continua oferecendo “Conferir conclusão” na lista de ordens quando há duas fichas do produto; `finish`, linha15, verifica apenas se a OP pertence a alguma delas. Em instância isolada: adicionar cópia de `S.FT[0]` com `id:999`, adicionar OP991 planejada de `ft:1`, abrir detalhe do produto1. O detalhe alerta “associação ambígua”, porém `StockJourney.finish(991)` retorna true e `PX.opFim(991)` também: o acém cai de38 para33. Também é possível abrir `PX.conc(991)` diretamente em Produção. O contrato exige bloquear as ações vinculadas até revisão manual. Correção: validar associação e elegibilidade do produto tanto na abertura quanto na confirmação; preservar a OP e estoques quando inválidos.

3. **P2 — carga aceita duas OP novas com a mesma identidade e deixa uma delas sem operação.** `src/stock-journey.js:20` valida id positivo individual, sem verificar unicidade. Criar a OP nova id3 e importar o próprio cenário com uma cópia adicional desse registro é aceito. A primeira conclusão retorna true; ficam duas OP id3 com estados `["Concluída","Planejada"]`. Uma nova `PX.conc(3)` retorna false porque o `find` alcança sempre a concluída. A identidade duplicada também torna vínculos de lote/auditoria ambíguos. Correção: rejeitar ids repetidos na carga inteira antes de substituir a base.

Os achados foram enviados ao autor assim que reproduzidos para correção e rechecagem. Esta seção documenta o estado inicial; não afirma que continuam presentes após mudanças posteriores.

## Verificação e limites

Leitura de `src/stock-journey.js`, contratos de conclusão e perda de `src/stock-operations.js`, integração em `scripts/build.py`, legado `Fecho_ERP_v10_16.html` e testes existentes. Reprodução no HTML gerado `Fecho_ERP_v10_17.html` usando `tests/harness.cjs`, JSDOM e instâncias isoladas. Scratch de revisão em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/task5-review-scratch.cjs`.

Node absoluto utilizado: `C:/Users/diogo/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe`, shell `cmd.exe`, `login:false`. Uma execução focada com `--test --test-concurrency=1 tests/stock-journey.test.cjs` encontrou17 casos anteriores verdes e o18º caso novo RED do autor, que estava sendo acrescentado em paralelo para o primeiro achado (`assert(note)`). Isso é evidência do RED em andamento, não falha adicional. A suíte ampla iniciada pelo autor não foi reiniciada nem interrompida pelo revisor.

Os cenários de reprodução não produziram erros JSDOM. Consulta pura, contagem inicialmente vazia/focada, escolha da perda F1, metadados de planejamento, repetição sem segunda OP, retorno ao acionador, reset/carga e preservação do rendimento capturado tinham cobertura focada verde; isso não substitui o recheck das correções acima.

**Sem aceite visual.** A skill `C:/Users/diogo/.codex/skills/design-ux/SKILL.md` exige “Render the live UI ... wide AND narrow” e juiz separado no artefato renderizado. Esta revisão foi independente de código e DOM. Não houve trace visual real, medição de overflow, foco/rolagem reais ou avaliação heurística renderizada largo/estreito. O histórico de Debugger unattached e conexão recusada não foi reinterpretado como prova de indisponibilidade atual e não houve tentativas repetidas sobre abas do usuário. As heurísticas visuais permanecem sem avaliação; nenhuma nota visual foi fabricada.

Resultado inicial: **solicitar correções dos três achados e rechecá-las antes do aceite funcional deste recorte**. Aceite visual e objetivo integral do plano permanecem pendentes.

## Rechecagem das primeiras correções

O build informado com22 testes de jornada +38 anteriores verdes foi rechecado independentemente com `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/task5-review-recheck.cjs`. Seis verificações passaram, cada uma em instância isolada: comparação inicial40/vigente42 sem consumo; conclusão real41 conservando inicial40 e impedindo segunda baixa; bloqueio de conclusão pelo item e pela API geral na associação duplicada; perda geral bloqueada na associação duplicada; carga com OPid duplicada recusada preservando a sessão; recuperação pelo botão da ficha999, desassociação do clone sem histórico e retorno a tabulação, busca, posição de rolagem e acionador originais; OP legada continua sem inicial presumido. Nenhum erro JSDOM nesses cenários.

O script inicial de reprodução parou, de forma esperada, ao tentar preencher o rendimento de uma conclusão que passou a ser corretamente bloqueada. Isso foi limitação do scratch que reproduzia o defeito, não falha da aplicação; o recheck usa asserções apropriadas ao comportamento corrigido.

**Extensão P2 de elegibilidade do achado2, ainda reproduzida nesta rechecagem:** o produto inativo permanece operável pela conclusão e pela perda gerais. Criar OP nova e usar a ação pública normal `toggP(1)` inativa o produto. Abrir seu detalhe ainda mostra “Conferir conclusão”; `StockJourney.finish(id)` retorna true e `PX.opFim(id)` confirma a baixa. No formulário geral de perda, escolherF1, quantidade1 e observação válida permite `PX.peSave()` retornar true. O item2 do brief determina que produto inativo não opere. O guard recém-adicionado cobre associação ambígua, mas não `off`/serviço. É necessário aplicar a mesma elegibilidade ao botão, ao início da conclusão e à perda geral. Achado enviado imediatamente ao autor; aguarda correção/rechecagem.

Limite menor de migração informado ao autor: o ramo sem versão recusa `plannedAt`/`plannedYield`/`responsibleId`, porém aceita outros campos exclusivos de plano (`recipeName`, `productId`, `yieldPerLot`, `yieldUnit`, `by`) sem `planVersion`. Não houve efeito físico demonstrado; o nome pode aparecer como capturado em uma OP tratada como legada. Não classificado como bloqueador desta rodada.

## Rechecagem final do recorte

Após o novo build concluído, o scratch independente de recheck passou **9/9 verificações**, sem erros JSDOM. Os três achados iniciais continuam corrigidos. Também passaram os casos adicionais: inativação pela ação pública `toggP(1)` bloqueia o botão de conclusão, `StockJourney.finish`, `PX.conc` e a revisão da perda geral, sem alterar as fontes; reativar permite voltar à conferência; produto marcado como serviço com associação legada não oferece produção nem passa pelos fluxos gerais de conclusão/perda; cada um dos oito campos exclusivos de planejamento, isoladamente sem versão, provoca recusa da carga e preserva integralmente a sessão.

A recuperação de associação duplicada permaneceu verde: a ação do próprio item abre a ficha999, o clone sem histórico pode ser desassociado, e voltar retoma o item com produção/perda disponíveis e conserva tabulação, busca, `scrollTop` e acionador no DOM. A comparação40→42 permaneceu visível; concluir com real41 conserva o plano40, e repetir a confirmação não dá segunda baixa. O caso legado exibe explicitamente ausência de inicial capturado.

Leitura final dos guards e da validação em `src/stock-journey.js` confirmou que a proteção existe no código fonte e no HTML usado pelo harness, sem substituições feitas pelo revisor. O recheck não executou nem reiniciou a suíte ampla; seu resultado final estabilizado cabe ao autor registrar. O autor informou24 casos próprios após os últimos reforços; esta revisão não transforma a rodada ampla anterior em prova do build novo.

**Resultado funcional independente: nenhum achado importante permanece aberto nos casos revisados da Task5.** Os achados e o limite menor acima foram corrigidos e rechecados. O aceite visual real em largo/estreito continua pendente, conforme a skill; foco e rolagem de JSDOM são evidência funcional do estado DOM e não certificam a experiência visual ou de teclado em navegador real. O objetivo integral do plano não foi declarado concluído.

## Complemento restrito: consumo por venda

Após o autor identificar que `PX.consumeSale` ainda escolhia a primeira ficha duplicada e acrescentar um guard antes da delegação, o HTML novo foi rechecado somente nesse complemento. Scratch `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/task5-review-sale-guard.cjs`: **3/3 passaram**, sem erros JSDOM. Com ficha duplicada do produto1 e entradas `[[3,1],[1,1]]`, a chamada lança erro antes de consumir qualquer item e `JSON.stringify(S)` permanece idêntico. Sem duplicidade, uma venda sob demanda funciona no perfil Garçom; para um lote pronto, o mesmo perfil consome exatamente uma unidade, produz um único movimento de saída e não baixa novamente os ingredientes. A leitura do wrapper confirmou que ele verifica todas as entradas antes de chamar o delegado uma vez e não acrescenta exigência de Gerente ao consumo operacional.

Este complemento não repetiu os nove cenários anteriores, GUI ou suíte ampla. O resultado amplo576/576 informado pelo autor pertence ao estágio anterior ao último guard; não foi usado como prova deste build. Nenhum novo achado importante neste recorte adicional; os limites de aceite visual permanecem.
