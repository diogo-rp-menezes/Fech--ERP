# Revisão independente — divulgação da Equipe e Música no App

26/10/2026. Mesmo revisor independente do plano, somente código e DOM/JSDOM. Recorte de 8.4/9.4, a partir de EQ-MIN-01 e PAL-MIN-01 do relatório renderizado de 24/10. Não houve navegador, reconstrução de captura ou novo aceite visual.

**Histórico preservado. A decisão vigente está ao final: favorável ao recorte funcional e estrutural exercitado no HTML 722251…, com 10/10 próprios e verificações finais do autor conferidas por leitura. EQ-MIN-01/PAL-MIN-01 renderizados continuam abertos.**

## Registro inicial — HTML d8c141…

SHA-256 `d8c1413410a826221267dbdf9cd37edb3683dbf06e6fc896ee577c99077986a7`, igual no início/fim dos experimentos próprios. Provas em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/complement-discovery-review-*.json`; script próprio `complement-discovery-review.cjs`. Implementação, testes e harness permaneceram intactos.

O baseline integral `complement-discovery-before.html` foi consultado em instância própria, com SHA `3e879b0f25270f1e6f961bce0d301d986a7089bf6b7fdbba837df6056e21c31a`. A observação estrutural confirmou 43 módulos do Gerente antes dos três acionadores do cartão; a Música não tinha destino na navegação e aparecia fora de `#guest-app`, depois dos controles demonstrativos. `complement-discovery-review-baseline.json` registra essa comparação; não é repetição da revisão visual anterior.

No novo HTML, o primeiro caso de Equipe comprovou nos cinco cartões os acionadores antes da divulgação, IDs únicos, correspondência `aria-controls`, estado inicial recolhido, alternância coerente de `hidden`/`aria-expanded`, conservação do foco no botão e ausência de alteração das fontes de negócio/auditoria. Todos os nomes de módulos de cada perfil permaneceram consultáveis. O teste posterior de busca/filtro teve erro de fixture: chamou `Team.search` diretamente sem digitar no input, mas exigiu o valor digitado no campo. A primeira saída 1/2 e o script foram preservados em `complement-discovery-review-team-fixture.json` e `complement-discovery-review-initial.cjs`; o recheck usará eventos dos controles reais do DOM.

Os três primeiros casos de navegação comprovaram cinco destinos e indicador atual único, painel Música dentro da superfície Guest e antes dos controles externos, ausência da antiga seção duplicada/IDs duplicados e preservação de mesa, sacola, busca, categoria e nota ao percorrer as áreas. As trocas explícitas posicionaram o título no foco e `main.scrollTop` em zero. O terceiro caso somente registrou o foco após confirmar mesa, identificando o achado abaixo; não aprovou esse destino.

## DISCOVERY-MUSIC-FOCUS01 — foco perdido ao confirmar mesa na Música

Severidade: minor funcional de continuidade. Local: `src/guest-app.js`, `Guest.join`/`redraw`, novo botão `stage-client-join` em `src/team-stage-operations.js`.

Reprodução própria no d8c141…: entrar no App sem mesa confirmada, acionar Música pela navegação, focar e clicar `stage-client-join`. A mesa 1 é confirmada sem criar comanda ou pedido; o botão é removido e `document.activeElement` passa a BODY. `stage-client-request` existe e está conectado, mas não recebe o foco. O redraw procura o ID anterior, que deixou de existir.

Evidência: terceira linha de `complement-discovery-review-navigation.json`, observação `focusAfterJoin: BODY`, zero erros JavaScript. O achado foi comunicado antes da recomendação final. Recomenda-se conduzir o foco para o novo acionador ou título dessa área após a confirmação, conservando o estado e as demais jornadas de `Guest.join`. Isso não é observação de aparência nem teste de Tab nativo.

## Estado da revisão

Parecer provisório: integração, rollback e recheck de Equipe ainda não concluídos; próximos processos próprios aguardam a decisão/correção do autor para manter as fontes congeladas. Nenhum processo próprio permaneceu ativo ao comunicar o achado.

A dirigida 69/69 e as seis regressões novas são provas do autor, separadas destes experimentos. As quatro auditorias e a ampla no d8c141… ainda estavam pendentes quando a revisão começou. Nenhum resultado histórico é promovido a esse hash.

EQ-MIN-01 e PAL-MIN-01 continuam abertos para rechecagem renderizada: a posição/pertencimento podem ser demonstrados na árvore DOM, mas hierarquia percebida, descoberta e ajuste dos cinco destinos à navegação fixa estreita não podem. CSS com wrap intermediário e rótulo em duas linhas é intenção de implementação, não evidência visual. Permanecem os limites nativos, ensaio, captura, download, pacote e revisão integral do plano.

## Adendo — rodada própria concluída no a21e41…

**Parecer favorável à alteração estrutural nos caminhos exercitados, condicionado às quatro auditorias e à ampla finais do autor ainda pendentes no momento desta consolidação.** A rodada própria passou **9/9**, em três processos pequenos, seriais, todos com código terminal 0 e sem erro JavaScript. O HTML permaneceu igual no início/fim: SHA-256 `a21e41c5757ea0bd07ed4ee578a72ade00c74e983b8dc5242fdec3c8ed38b783`.

O resultado não equivale à resolução visual de EQ-MIN-01/PAL-MIN-01. Não há aprovação das 55 linhas, conclusão do plano ou substituição do ensaio e revisão renderizada.

### Provas e alcance

| Lote próprio | Resultado | Alcance comprovado |
|---|---:|---|
| Equipe | 2/2 | Cinco cartões, 43/7/5/1/1 módulos; divulgação pura, IDs/ARIA coerentes, acionadores antes da lista, foco conservado no toggle; busca/filtro, editar/cancelar, vazio e limpar sem alteração de fontes. |
| Navegação Guest | 3/3 | Cinco destinos e indicador atual único; painel Música interno e antes dos controles externos; todos os destinos preservam mesa, sacola, observações, busca e categoria; título recebe foco e scroll é reiniciado. Confirmar mesa online mantém fontes e foca o novo acionador conectado. |
| Integração | 4/4 | Pedido já enviado e sacola posterior preservados ao pedir música; um registro App/auditoria, repetição recusada; Tocada/Recusada por mesa e texto seguro; rollback de auditoria, mesa/perfil/offline/cancelar; carga aceita conserva contexto sem reenviar, reset recompõe início. |

As provas finais ocorreram entre **07:27:22.434 e 07:28:04.124 UTC**, com resultados em `complement-discovery-review-team-recheck.json`, `complement-discovery-review-navigation-recheck.json` e `complement-discovery-review-integration-recheck.json`. `complement-discovery-review-summary.json` agrega contagens, horários e hashes dos JSONs. O script `complement-discovery-review-summary.py` apenas leu/conferiu evidências e HTML; não executou suíte ou auditoria.

Os snapshots incluem Equipe, seu histórico, Música, comandas, produtos, insumos, fichas, produção, vendas, conciliação, fiado/recebimentos, razão, fiscal, gaveta, turno e auditoria. Nos caminhos de Música que gravam, a prova separa as fontes que devem permanecer intactas de MU/AUD. No primeiro caso integrado, já existia um pedido de produto enviado e uma sacola nova; enviar Música preservou também todo `S.ap`, comandas, estoque e lotes. O retorno a Pedidos mostrou Recebido e o retorno à Sacola conservou a observação do próximo lote. Não se inferiu teste de pagamento, integração externa, sessão autenticada ou privacidade entre usuários reais.

Na recusa da Música, uma falha de `log` foi injetada antes da confirmação: MU e auditoria foram restaurados, e a tentativa seguinte válida registrou a recusa. O App mostrou apenas pedidos com origem App da mesa atual; o pedido fictício de outra mesa não apareceu. Nome e motivo com aspas, `&` e `<revisor>` apareceram como texto, sem criação de elemento. Não se afirma roundtrip de importação desse texto; a carga aceita usa uma fixture sem marcação.

### DISCOVERY-MUSIC-FOCUS01 e limites de foco

A mudança de `Guest.join` foi lida: somente na aba Música ele pede `redraw('stage-client-request')`; as outras áreas conservam a chamada anterior. A reprodução própria no caminho **online** passou a mover o foco de `stage-client-join` removido para `stage-client-request` conectado. O registro BODY do d8c141… permanece preservado; não foi reescrito como aprovação. Após envio bem-sucedido, o próprio experimento também exigiu foco no acionador atual, antes de provocar repetição recusada.

Há uma hipótese finita comunicada ao autor por leitura, **não exercitada** nesta rodada: confirmar mesa já offline cria `stage-client-request` desabilitado e tenta focá-lo. O caso online observado não comprova destino de foco nesse condicional. A prova offline concluída entra com mesa confirmada, conserva a consulta e o rascunho, desabilita/recusa envio e recupera ao restabelecer a conexão. Não se confunde esse caso com confirmação da mesa durante offline, nem se declara correção geral de todos os estados de foco.

### Fixtures preservadas e separação das provas do autor

Além da primeira fixture de Equipe 1/2, preservou-se a primeira integração 3/4 em `complement-discovery-review-integration-fixture.json`, com o script correspondente em `complement-discovery-review-before-integration-fixture.cjs`. A expectativa de foco era medida depois de uma segunda chamada recusada de `Stage.save`, cujo alerta corretamente recebia foco. A prova foi corrigida para exigir o acionador imediatamente após o sucesso e o alerta após a repetição; as verificações de efeito, sacola, pedido, texto e fontes permaneceram. A integração final 4/4 não apaga essa saída anterior.

O autor informou dirigida final 69/69 após a correção de foco, com seis testes novos, 59 arquivos de teste anteriores e harness preservados. Não se atribui a esse revisor a execução dessa dirigida. Nenhuma ampla ou auditoria anterior é convertida em evidência do a21e41…. Seu resultado final deve ser acrescentado pelo autor depois de terminal, com o hash correspondente.

Todos os processos próprios estão encerrados; o autor foi avisado antes de iniciar suas verificações. Nenhum produto, teste, build ou harness foi alterado pelo revisor. O parecer permanece de código/DOM, condicionado às verificações finais e com os dois minors renderizados abertos.

## Adendo — confirmação da mesa já offline e repetição dos lotes

**Parecer favorável ao recorte estrutural e aos caminhos funcionais exercitados no HTML `72225114b6b7d70476a196174414c090c2607172d814409f07d7ea6f24c4ead8`, condicionado às quatro auditorias e à ampla finais do autor.** Não há achado funcional confirmado remanescente nesses dez casos. EQ-MIN-01 e PAL-MIN-01 continuam aguardando rechecagem renderizada; a alteração de código não fecha os apontamentos visuais.

A hipótese offline foi reproduzida pelo autor em regressão RED 5/6, conforme sua comunicação, antes da correção adicional. O revisor não executou esse RED. A fonte atual foi lida: somente na aba Música, `Guest.join` escolhe o acionador quando online e o título quando offline; outras abas mantêm o destino anterior.

A prova própria adicional entrou sem mesa confirmada e já offline, com um item na sacola e busca IPA. Focou/clicou `stage-client-join`: a mesa foi confirmada, o foco foi para **`ga-view-title`**, o acionador permaneceu desabilitado e nenhuma fonte de negócio/auditoria mudou. Linhas e busca foram preservadas. A chamada direta de envio continuou recusada; restaurar a conexão habilitou o acionador e permitiu abrir/cancelar o formulário com a mesa correta, sem envio automático nem perda da sacola. O caminho online foi repetido e continuou focando `stage-client-request` conectado. A hipótese registrada no adendo anterior foi, assim, exercitada e encerrada nos dois caminhos especificados.

Os três lotes foram inteiramente repetidos pelo mesmo revisor, em processos pequenos seriais: **Equipe 2/2, navegação 4/4, integração 4/4 — total 10/10**, todos terminais 0, sem erros JavaScript e com hash inicial/final igual ao 722251…. Execução de **07:34:06.338 a 07:34:32.309 UTC**. Isso conserva as provas de divulgação pura, IDs/ARIA, preservação do atendimento, mesa, status, rollback, cancelamento, perfil, carga/reset e texto seguro descritas no adendo anterior; não se infere cobertura exaustiva de condicionais.

Evidências novas: `complement-discovery-review-team-offline-recheck.json`, `complement-discovery-review-navigation-offline-recheck.json`, `complement-discovery-review-integration-offline-recheck.json` e `complement-discovery-review-summary-offline-recheck.json`. Os nove resultados a21e41…, os registros d8c141…, a comparação com 3e879… e as fixtures iniciais permanecem intactos, com datas/hashes próprios. O resumo novo foi conferido por leitura, sem executar suítes/auditorias.

O autor informou dirigida final 69/69 após a correção offline. A ampla esperada e as quatro auditorias do 722251… ainda não eram resultados terminais disponíveis nesta consolidação. O autor recebeu a confirmação de que todos os processos próprios estavam encerrados antes de iniciar essas verificações. A recomendação permanece condicionada aos resultados finais correspondentes ao mesmo hash; sem aprovação visual, teclado nativo, ensaio, captura, download, pacote ou conclusão integral do plano.

## Decisão vigente — verificações finais conferidas por leitura

**Condição de ampla/auditorias satisfeita. Parecer favorável ao recorte funcional e estrutural efetivamente exercitado, no HTML `72225114b6b7d70476a196174414c090c2607172d814409f07d7ea6f24c4ead8`.** Não há achado funcional confirmado remanescente nos dez casos próprios. A recomendação continua restrita a esses caminhos e à alteração estrutural; **EQ-MIN-01 e PAL-MIN-01 permanecem abertos para rechecagem renderizada**.

Após o aviso terminal do autor, o revisor somente leu/conferiu os resumos, o método e os hashes. O executor `complement-discovery-files-execution.json` está `passed`, modo `complete`, terminou em 07:42:14.294550 UTC. O resumo `suite-complement-discovery-files/summary.json` registra **787/787 em 60/60 arquivos**, zero falhas/cancelamentos/skips/TODO, `inputsUnchanged=true`, de **07:37:19.995780 a 07:42:14.278272 UTC**. O manifesto corresponde ao HTML atual; os hashes atuais de todos os seus arquivos foram conferidos. A comparação com o manifesto anterior conservou os 59 testes e o harness, com apenas `tests/guest-music-navigation.test.cjs` acrescentado. A suíte é prova do autor; não foi repetida pelo revisor.

Os quatro JSONs atuais têm o mesmo hash 722251…: **176/176 estados em 23 casos** (21 modais e duas páginas inline), **18 aberturas/155 campos**, **44 rotas/94 campos iniciais** e **924 tentativas por perfil/estado**, sem falhas nas declarações dos respectivos auditores. A leitura confirmou abertura/nome/IDs sem erros nos resultados de formulário e rotas. O método de estados conserva as fronteiras finitas anteriores, preparação antes da medição, foco no campo inválido representativo e repetição da confirmação final; esta unidade não o transformou em prova de descoberta, aparência ou todos os condicionais. Inventários sobrepostos não foram somados como cobertura distinta.

A proveniência dos próprios 10/10 foi reconferida: os três JSONs continuam no mesmo hash, íntegros perante os hashes registrados no resumo próprio, aprovados e sem erros JS. O utilitário próprio `complement-discovery-review-final-read.py` realizou somente leitura/conferência de arquivos; nenhum Node de produto, suíte, auditoria ou navegador foi executado nesta etapa.

Foi comunicada ao autor uma inconsistência documental de atualização: seu relato de execução ainda dizia, no estado atual e no trecho final de verificação, que a ampla estava em curso/sem término, embora os resumos já fossem terminais. Isso não contradiz os resultados funcionais lidos; a atualização desse relato pertence ao autor. Nenhuma fonte, teste, build ou harness foi alterado pelo revisor.

As condições históricas dos adendos anteriores permanecem datadas, sem apagar a ordem das provas e correções. O novo aceite não encerra a revisão visual, teclado nativo, ensaio, captura, download, pacote ou plano integral.
