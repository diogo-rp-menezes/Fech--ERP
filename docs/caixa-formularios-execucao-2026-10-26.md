# Caixa e Conferência — validade e recuperação de formulários

26/10/2026. Continuidade de 3.3/3.4, 8.A, 9.2 e 10.2 do plano. O aceite histórico da etapa 3 continua preservado como evidência datada de cálculos e revisão visual. O recorte atual trata pedidos e recuperação de formulários que não estavam integralmente na matriz de estados; não reimplementa Caixa como ausente.

**Situação vigente:** HTML `3e879b0f25270f1e6f961bce0d301d986a7089bf6b7fdbba837df6056e21c31a`, dirigida **72/72**, quatro auditorias correspondentes e ampla final **781/781 em 59 arquivos**. O mesmo revisor aprovou **96 casos próprios executados, mais um N/A explícito**, e encerrou CASH-SELECT-IDENTITY01 nos dois caminhos reproduzidos. Recomenda o aceite funcional deste recorte finito, sem aprovação visual ou integral do plano. As tentativas anteriores e os resultados de 779 testes abaixo permanecem históricos.

## Reprodução

A leitura do autor e a leitura independente inicial localizaram guardas que verificavam tipo/assinatura, sem vincular o pedido à árvore atual ou rota. `demoLoad` também revogava o pedido mesmo quando recusava o arquivo. Fechamento/abertura e campos da Conferência ainda mostravam erros sem associação ao campo; o redesenho após sucesso perdia foco.

`tests/cash-form-state.test.cjs` iniciou com 36 casos, usando movimento, passagem de turno, abertura, correção, estorno, apuração e evidência inline. As cópias de diálogo foram preenchidas novamente com valores válidos. O RED passou **3/36**, com 33 falhas nas fronteiras exercitadas, código 1. Isso não representa 33 defeitos de cálculo distintos. Log `cash-form-state-red.txt`, no diretório `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/`.

O HTML de reprodução ae8…/739 foi preservado integralmente em `cash-form-state-before.html`; os quatro JSONs anteriores foram preservados em `auditoria-*-catalog739.json`. O inventário textual também foi copiado, conservando hash/data próprios anteriores, sem receber crédito como execução nova.

## Correção

`src/cash-operations.js` vincula os pedidos ao nó atual, à rota e à assinatura já existente. A vinculação ocorre depois de abrir o diálogo. A Conferência inline usa seu detalhe real e só cria o pedido após renderizar; redesenhar o fundo durante uma prévia não substitui o pedido modal. Outro modal revoga o anterior e substituir diretamente a árvore também não conserva sua identidade. O relatório de leitura revoga o pedido anterior sem herdar permissão de confirmação.

Movimento, fechar/abrir turno, registrar evidência, corrigir, estornar, decidir apuração e voltar à contagem verificam seus contextos. Carga recusada conserva o pedido/rascunho; reset e carga aceita revogam. `FormFeedback` associa erros de moeda, ciência, fonte e justificativa aos respectivos campos, mantendo rascunho e ajuda. Após gravar e redesenhar, o foco procura o controle atual adequado ao turno/fechamento.

As assinaturas, transações, critérios de acesso, fórmulas, movimentos e preservação do fechamento original continuam nos núcleos existentes. Uma nova conferência inline pode registrar uma revisão de evidências; não se impôs a ela a semântica de token de uma confirmação final fechada.

## Verificação do autor

- Primeira dirigida: **140/140**, código 0, 86,87 s, `cash-form-state-directed.txt`. Incluía os 36 casos novos, 30 de Caixa e regressões de cadastros, Conciliação, erros e histórias integradas. Pertence à primeira correção, antes da revogação explícita ao abrir o relatório.
- Quatro regressões adicionais verificam voltar/contar/revisar, fundo e motivo, ciência/diferença de abertura, relatório e diálogo alheio. O arquivo novo soma **40 casos**.
- Dirigida final no build atual: **70/70**, código 0, 40,28 s, zero falhas/cancelamentos/skips/TODO, `cash-form-state-directed-verified.txt`. Inclui os 40 novos e os 30 originais de Caixa.
- Build e `node --check src/cash-operations.js` passaram. HTML da primeira rodada: SHA-256 `59afcde0a53b83174df25c1c98ca69f3accd47a2906e9255e358d74955f34c55`.
- A matriz ganhou dois casos, fechamento e abertura. A preparação de abertura passa um turno de R$150 com fundo R$100 pelas ações públicas antes da medição de pureza; a ciência é preenchida como checkbox. Alcance esperado: **23 casos, 21 modais e duas páginas inline, 176 fases**. Os demais casos foram mantidos.

As quatro auditorias passaram no mesmo hash: **176/176 estados**, 18 aberturas/155 campos, 44 rotas/94 campos iniciais e 924 tentativas de perfil/estado. A matriz começou em 06:10:06.656 UTC e terminou em 06:11:58.529 UTC, hash inicial/final igual; o último auditor terminou em 06:12:32.041 UTC. O levantamento separado de abertura/nomes conserva seu alcance e não recebeu automaticamente os dois novos casos. Os inventários de campos se sobrepõem.

A suíte completa passou **779/779 em59/59 arquivos**, zero falhas/cancelamentos/skips/TODO, `inputsUnchanged=true`, código terminal0. Começou em06:12:32.178UTC e terminou em06:19:31.399UTC, duração419,22s. Resumo, manifesto e59TAPs estão em `suite-cash-form-state-files/`; executor geral em `cash-form-state-files-execution.json`, saída em `cash-form-state-verification.txt`.

O manifesto conserva os58arquivos anteriores e o harness; somente `tests/cash-form-state.test.cjs` foi acrescentado. Os cinco testes originais de Delivery conservam SHA `dbdad919016fc2599f14fcec16d57d152e14f01d39a3a8b27e90623c4d36509d`. Após término e confirmação de ausência de Node do autor, o mesmo revisor foi liberado para provas próprias. O parecer ainda está pendente. A leitura do autor levantou também uma hipótese de identidade após selecionar um fechamento fora do filtro, incluída na solicitação de revisão sem tratá-la como bug já reproduzido.

## CASH-SELECT-IDENTITY01 e correção

O mesmo revisor confirmou duas ações indevidas no HTML 59af…. Depois de guardar o botão da fila do fechamento 102, aplicar o filtro Em apuração e acionar o botão anterior, a tela permanecia no fechamento 106. `Cash.select` vinculava o pedido ao ID 102 depois de o renderizador escolher o registro elegível 106. As APIs de evidência e correção aceitaram gravar no 102 lendo campos do detalhe exibido para o 106.

São reproduções DOM com referência antiga e chamadas públicas; não se afirma um clique nativo em botão desconectado. O experimento próprio terminou normalmente, com código 0 e sem erros JS, mas constatou as duas ações indevidas. `cash-selection-review-before.json` permanece preservado. O parecer provisório recusou aceite da unidade enquanto o achado estivesse aberto, sem converter a ampla verde em aprovação da fronteira ausente.

O autor acrescentou duas regressões: a evidência e a correção do ID fora do filtro devem ser recusadas, preservando fontes, enquanto o ID realmente mostrado continua utilizável. O RED passou **40/42**, com duas falhas, código 1 (`cash-selection-identity-red.txt`). A correção removeu a reatribuição posterior a `draw` em `Cash.select`: o pedido fica vinculado pelo renderizador à seleção efetiva. Não alterou filtros, fórmulas ou dados financeiros.

A dirigida posterior passou **72/72**, zero falhas/cancelamentos/skips/TODO, código 0, 41,50 s (`cash-selection-identity-directed.txt`). O arquivo novo agora tem 42 casos, além dos 30 originais de Caixa nessa dirigida. Build e sintaxe passaram no hash 3e87… acima. Os quatro JSONs da rodada 59af… foram preservados como `auditoria-*-cash779.json`.

O mesmo revisor foi liberado após o término da dirigida e a confirmação de ausência de Node do autor. A ferramenta encerrou essa tentativa com “Selected model is at capacity”; não houve troca de modelo ou juiz. O script `cash-forms-review-recheck.cjs` foi preparado, mas não foi encontrado resultado novo de rechecagem nessa conferência. A aprovação permanece pendente; o autor não executará o script para substituir o julgamento próprio do revisor.

Após confirmar a tentativa terminal e ausência de Node do revisor, o autor iniciou sua verificação final. A primeira tentativa, `cash-form-state-identity-files`, terminou com código 1 depois do build, antes de qualquer auditoria ou teste: `WinError 5` na substituição atômica do arquivo de status. Log e metadados reconciliados como falha foram preservados. Foi acrescentada uma retentativa limitada apenas à substituição dos arquivos de status dos executores; não há retry de teste, filtro ou alteração de produto. A nova execução serial, `cash-form-state-identity-verified-files`, começou após essa correção operacional e ainda está em curso.

Nessa nova execução, as quatro auditorias passaram no hash 3e87…: **176/176 estados**, 18 aberturas/155 campos, 44 rotas/94 campos iniciais e 924 tentativas por perfil/estado. A matriz começou em 06:30:36.081 UTC e terminou em 06:33:02.639 UTC, com hash inicial/final igual; o último auditor terminou em 06:33:34.798 UTC.

A ampla final terminou com **781/781 em 59/59 arquivos**, zero falhas/cancelamentos/skips/TODO, `inputsUnchanged=true`, código terminal 0. Execução de 06:33:34.941 a 06:43:52.834 UTC, duração 617,89 s. O manifesto conserva os 58 arquivos anteriores e o harness; o único arquivo novo contém agora 42 casos. Resumo, manifesto e 59 TAPs em `suite-cash-form-state-identity-verified-files/`; executor geral em `cash-form-state-identity-verified-files-execution.json`. A primeira tentativa falha de metadados e a ampla de 779 anteriores continuam preservadas. Não houve retry de teste nem alteração de produto durante essa execução.

Após confirmar o término, memória disponível e ausência de Node do autor, a mesma identidade foi novamente liberada para a revisão própria. A autorização não presume que a capacidade do modelo tenha voltado nem antecipa seu julgamento.

## Parecer independente consolidado

`caixa-formularios-revisao-2026-10-26.md` preserva a reprodução no 59af… e registra o adendo vigente no 3e87…. O mesmo juiz executou oito processos seriais, todos terminais com código 0, entre 06:45:30.959 e 06:49:35.091 UTC. São **96 casos executados e aprovados, mais uma marcação N/A em 97 linhas**: Escape na evidência inline não é cancelamento de modal e não recebe crédito como prova executada. Cada lote conservou hash inicial/final e zero erros JavaScript.

As duas provas de identidade agora recusam evidência/correção no 102, mantêm 106 mostrado/selecionado, aceitam as ações válidas do 106 e conservam integralmente o 102. Os demais casos abrangem os sete pedidos, aliases, voltar à contagem/prévia, cancelamento, reset, cargas aceitas/recusadas, clones preenchidos, base/rota/perfil, erros com ajuda, rollback e foco atual. O juiz não confirmou outro achado funcional importante nesse alcance.

A tentativa monolítica própria terminou por native OOM, código 134, sem resumo; foi preservada e os mesmos grupos foram repartidos em lotes. A primeira fixture de estorno ficou em 12/13 porque serializou um motivo com `<caixa>` e encontrou a recusa preexistente de importação com marcação. O resultado foi preservado; a fase que exige carga aceita passou a usar o cenário limpo anterior à preparação. O teste de texto especial permanece separado e não se afirma roundtrip de importação desse texto. Não houve alteração de produto ou teste do autor para ajustar o experimento.

Resumo próprio: `cash-forms-review-recheck-summary.json`, acompanhado dos oito JSONs de lote e do leitor documental. O revisor leu os manifestos e o método/JSON dos 176 estados, sem executar a suíte ou as quatro auditorias do autor. Todos os processos próprios terminaram. Essa decisão não soma provas sobrepostas nem certifica todos os inputs, campos e combinações ou o artefato renderizado.

## Limites

São provas de código/DOM, não inspeção visual, árvore acessível real ou teclado nativo. A matriz continua finita. O controle nativo não recebeu nova liberação de URL; nenhum canal alternativo foi tentado. Não houve captura, ensaio humano, material final, ZIP, commit ou push. O objetivo integral e os aceites renderizados continuam abertos.
