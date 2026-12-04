# Revisão independente — formulários de Caixa e Conferência

Parecer provisório de 26/10/2026, pelo mesmo revisor independente do plano. Escopo: validade, recuperação, efeitos e retorno dos sete pedidos de Caixa, nos requisitos 3.3/3.4, 8.A, 9.2 e 10.2. O aceite histórico da etapa 3 permanece datado e preservado. Esta revisão não é aprovação visual nem conclusão do plano.

**Histórico preservado abaixo. A decisão vigente está no adendo de rechecagem ao final, sobre o HTML 3e879…; a reprodução inicial pertence ao 59afcde0….**

## Resultado observado

**Não recomendado para aceite funcional deste recorte enquanto CASH-SELECT-IDENTITY01 estiver aberto.** As duas primeiras provas próprias confirmaram que um pedido pode apontar para um fechamento diferente daquele apresentado no detalhe. Os demais grupos previstos aguardam a correção, para não produzir aprovação parcial sobre uma fronteira de identidade sabidamente incorreta.

HTML observado: SHA-256 `59afcde0a53b83174df25c1c98ca69f3accd47a2906e9255e358d74955f34c55`, igual no início e fim. Execução própria iniciada em `2026-10-26T06:22:09.732Z`, duas instâncias isoladas do harness JSDOM existente, encerrada com código 0 e sem erros JavaScript. O código terminal 0 indica término do experimento; **as duas ações indevidas foram observadas**, não duas aprovações.

Evidência integral preservada em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/cash-selection-review-before.json`; experimento correspondente `cash-selection-review.cjs`. Inclui fontes antes/depois, texto do detalhe, seleção, retornos e hashes. Não houve alteração de produto, build, teste ou harness.

## CASH-SELECT-IDENTITY01 — pedido associado a outro fechamento

Importância: impede aceite funcional. Local: `src/cash-operations.js`, `Cash.select`, `conferenceView`, `conferenceRequest`, `saveConference` e `previewFix`.

Reprodução independente:

1. Entrar como Gerente em Conferência, usar o filtro Todos e guardar o botão `cash-queue-102`.
2. Aplicar o filtro Em apuração (`Cash.filter('div')`), que mostra e seleciona o fechamento 106.
3. Acionar o botão anterior de 102. `Cash.select(102)` redesenha o detalhe; `conferenceView` conserva o primeiro registro elegível, 106. Depois do redesenho, `select` chama `conferenceRequest(record(102))`, vinculando 102 ao nó real que mostra 106.
4. No primeiro experimento, limpar as quatro contagens, informar dinheiro 280 e chamar `cfSave(102)`: retorno `true`, com alteração das fontes do fechamento 102.
5. Em outra instância, no mesmo detalhe 106, preencher troca de PIX para dinheiro, valor 10 e motivo válido; chamar `cfFix(102)` e `Cash.confirmFix()`: ambos retornaram `true`, com alteração das fontes do fechamento 102.

O experimento usa uma referência de botão anterior mantida em JavaScript e as APIs públicas. Não afirma que um botão desconectado seja clicável pelo ponteiro nativo. A fronteira relevante é a aceitação, pelo pedido vigente, de uma identidade que diverge da tela: ela permite que um acionador antigo ou chamada pública leia campos do registro mostrado e escreva em outro. A assinatura e a identidade do nó atual, isoladamente, não detectam esse desacordo.

Esperado: seleção e pedido devem se referir ao mesmo registro efetivamente mostrado; uma solicitação fora do filtro deve ser recusada ou tornar visível e selecionado o registro solicitado antes de aceitar suas ações. A correção deve conservar os fluxos válidos de evidência e correção no registro mostrado, além do cancelamento e retorno já previstos.

O achado e a prova foram comunicados ao autor antes de qualquer recomendação de aprovação. Os processos próprios estão encerrados; aguardam-se correção congelada e liberação explícita antes do recheck.

## Evidência do autor e limites

O autor informa dirigida final 70/70, ampla 779/779 em 59 arquivos e quatro auditorias no hash acima, incluindo 176 fases de estados. Esses resultados são evidência do autor, não execução ou julgamento deste revisor. Não substituem a identidade entre pedido e detalhe, ausente nos casos anteriores. A descrição da implementação foi lida em `docs/caixa-formularios-execucao-2026-10-26.md` e confrontada com a fonte e os dois experimentos próprios.

Ainda pendem, nesta rodada independente, os demais grupos dos sete pedidos, condicionais/voltar, cargas aceitas/recusadas, cópias válidas, cancelamento/reset, rollback, aliases e retorno após sucesso. Nenhuma inferência visual, teclado nativo, árvore acessível real, ensaio, download, captura, pacote ou aprovação das 55 linhas decorre deste parecer.

## Adendo — rechecagem independente concluída em 26/10/2026

**Recomendado o aceite funcional deste recorte finito no HTML `3e879b0f25270f1e6f961bce0d301d986a7089bf6b7fdbba837df6056e21c31a`. CASH-SELECT-IDENTITY01 está resolvido nos dois caminhos reproduzidos. Não houve achado funcional adicional confirmado nos grupos concluídos.** Essa recomendação não promove as 55 linhas do plano a aprovadas nem encerra seus gates renderizados e humanos.

O autor retirou a criação tardia de `conferenceRequest(record(id))` em `Cash.select`, mantendo o pedido criado pelo wrapper de renderização para o registro realmente exibido. A leitura da fonte confirma essa fronteira. Nas duas provas próprias, o mesmo acionador anterior de 102 continuou deixando 106 selecionado e mostrado; `cfSave(102)` e `cfFix(102)` passaram a retornar `false` sem efeito. A conferência e a correção válidas de 106 foram aceitas, conservando integralmente 102. A correção preserva a seleção de fallback existente.

### Proveniência e contagens

O próprio revisor executou oito processos seriais pelo harness existente, entre **06:45:30.959 e 06:49:35.091 UTC**. Todos terminaram com código 0; cada JSON tem hash inicial/final igual ao 3e879… e zero erros JavaScript. São **96 casos executados e aprovados, mais uma marcação N/A**, em 97 linhas registradas. A linha N/A corresponde somente a Escape na conferência inline: o handler existente cancela modal aberto, não a página. Não se contabiliza essa linha como cancelamento testado.

| Lote próprio | Casos executados aprovados | N/A |
|---|---:|---:|
| Movimento | 13 | 0 |
| Fechamento | 15 | 0 |
| Abertura | 14 | 0 |
| Prévia/confirmar correção | 12 | 0 |
| Estorno | 13 | 0 |
| Decisão de apuração | 13 | 0 |
| Evidência inline | 12 | 1 |
| Identidade, aliases e voltar da prévia | 4 | 0 |

Fontes próprias: `cash-forms-review-recheck.cjs` e os oito `cash-forms-review-recheck-{move,close,open,fix,reverse,escalate,evidence,shared}.json`, no diretório de evidências do plano. `cash-forms-review-recheck-summary.json` agrega horários, contagens, hashes dos arquivos e códigos terminais observados no transcript. `cash-forms-review-read-results.py` verificou por leitura esses JSONs, o HTML e os manifestos; não executou produto, suíte ou auditoria.

Duas tentativas anteriores permanecem explícitas:

- O primeiro processo monolítico terminou por native OOM, código 134, antes do resumo. Script e trecho terminal estão em `cash-forms-review-recheck-oom-original.cjs` e `cash-forms-review-recheck-oom.txt`. Não foi convertido em aprovação. Os grupos foram repartidos em processos, conservando as verificações e os mesmos limites de heap.
- A primeira rodada de estorno terminou 12/13 porque a fixture de carga serializou o motivo próprio com `<caixa>` e encontrou a recusa preexistente de marcação HTML de `runtime-guards.js`. `cash-forms-review-recheck-reverse-fixture.json` permanece preservado. Para a fase que exige carga aceita, o recheck usa o cenário limpo capturado antes da preparação; o teste do texto especial no fluxo continua separado. Não se afirma roundtrip de importação desse texto. Movimento/fechamento/abertura/correção haviam passado com sua carga autocontida; a preparação do estorno já gravava esse motivo, diferenciando a fixture. O ajuste foi somente no experimento próprio.

### O que as provas sustentam

Os sete pedidos recusaram duas chamadas antigas consecutivas sem efeito após cancelamento, reset, carga aceita, cópia via `modal`, substituição direta da árvore, outro diálogo, mudança da base, perda de permissão ou rota. Escape foi exercitado nos seis diálogos. As cópias com campos foram preenchidas novamente; não se dependeu dos atributos `value` antigos. Cargas recusadas por sintaxe, shape e perfil mantiveram o nó/rascunho e permitiram concluir o pedido original.

Nos sete caminhos válidos, houve um registro explícito de auditoria, retorno ao controle conectado atual e preservação de comandas, produção, vendas, conciliação, títulos, recebimentos e razão. A repetição das seis confirmações finais foi recusada. A evidência inline continua podendo registrar outra revisão explícita; a prova não a transforma em token de confirmação única. Para ela também se recusou uma ação de outro ID sem efeito.

Falha injetada de auditoria foi exercitada em todos os sete pedidos: nenhuma fonte do snapshot ou registro de auditoria mudou, o erro recebeu foco e uma nova tentativa válida funcionou. Nos quatro caminhos de Conferência, o fechamento original permaneceu igual. Isso verifica o rollback nesses pontos injetados, sem alegar cobertura de toda exceção possível de renderização ou armazenamento.

Erros representativos de moeda, fundo e motivos conservaram rascunho, ajuda prévia em `aria-describedby` e o valor anterior de `aria-invalid`; corrigir por `input` limpou a marcação adicionada. O foco foi exigido no campo inválido e, após sucesso, no controle atual. Os lotes de fechamento/abertura verificaram ainda voltar à contagem, alterar valores com centavos, revisão sem efeito antecipado, motivo de diferença, ciência das comandas, motivo do fundo recebido e autorização do Gerente para encerrar o dia. A nota e os números originais não foram substituídos pela diferença de abertura.

`mov`, `fech`, `closeTurno` e `ccConfirm` conservaram os aliases existentes. O relatório revogou a contagem antiga sem gravar; voltar da prévia conservou o rascunho do mesmo fechamento, recusou a confirmação anterior e permitiu uma nova correção válida.

### Auditorias e suíte do autor, conferidas por leitura

O resumo `suite-cash-form-state-identity-verified-files/summary.json` registra **781/781 em 59/59 arquivos**, zero falhas/cancelamentos/skips/TODO, `inputsUnchanged=true`, de 06:33:34.941 a 06:43:52.834 UTC. O manifesto corresponde ao HTML 3e879… e os hashes atuais de HTML, harness e testes foram conferidos por leitura. Não houve repetição dessa suíte pelo revisor. A ampla anterior 779 pertence ao 59af… e permanece histórica.

Os quatro JSONs atuais correspondem ao mesmo 3e879…. A matriz registra **176/176 fases** em 23 casos, sem falhas: 21 modais com oito fases e duas páginas inline com quatro fases. O método foi lido: mede abertura pura depois de navegar/preparar a contraparte, exige foco em um campo inválido representativo por modal, executa revisão e confirmação nos casos indicados e repete somente a confirmação final. Painel TV é uma chamada direta após troca de perfil, não uma demonstração de descoberta pelo menu. A preparação da abertura fecha o turno anterior antes da medição. Esses limites são adequados à declaração finita do auditor.

O levantamento separado de abertura/nomes mantém **18 aberturas/155 campos**; o de rotas mantém **44 rotas/94 campos iniciais**, e o de perfis, **924 tentativas**. Eles se sobrepõem e não somam uma cobertura exaustiva. A inclusão de fechar/abrir na matriz de estados não os inclui automaticamente no levantamento de nomes. A matriz tampouco prova todos os sete pedidos da Conferência; as provas próprias acima complementam esse recorte, sem ampliar o auditor por inferência.

Permanecem fora desta aprovação: todos os campos e combinações condicionais, visibilidade real, árvore acessível do navegador, ordem de Tab/teclado nativo, foco percebido, revisão larga/estreita, ensaio, download real, capturas e pacote. Nenhum browser ou canal alternativo foi utilizado. Não se alteraram implementação, build, testes ou harness. Todos os processos próprios estão encerrados.
