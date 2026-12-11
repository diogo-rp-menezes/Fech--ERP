# Revisão independente de formulários e cardápio

## Parecer consolidado em 26/10/2026

**Aprovado no recorte de código/DOM: 33/33 cenários próprios passaram no HTML corrigido**, SHA-256 `6546ca14de5e82db7e56d6e022ac53f506e39b3144a29d25f77f23fca1bfc432`. MENU-REVIEW01 foi corrigido e rechecado pelo mesmo revisor `/root/acceptance_review`. FID-FORM-FOCUS01 também passou nos casos de recebimento parcial e quitação total, com destino de foco conectado após o redesenho. Não há aprovação visual ou conclusão do plano integral.

As provas foram executadas em sequência em **25/10/2026, às 19:28 UTC**, antes da interrupção e da devolutiva incompleta. A retomada em 26/10 conferiu sua proveniência por leitura dos três scripts próprios, do helper e dos JSONs completos. Não houve nova execução DOM apenas para repetir o mesmo resultado: o hash do HTML permaneceu igual, confirmado novamente por `certutil`. A suíte ampla do autor estava ativa durante esta consolidação; nenhum Node do revisor foi iniciado nesta retomada.

| Grupo próprio | Horário UTC em 25/10 | Resultado | Evidência preservada no diretório `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/` |
|---|---|---|---|
| Fiado | 19:28:03.530 | 9/9 | `forms-menu-review-fiado-recheck-results.json` |
| Seis formulários | 19:28:12.715 | 12/12 | `forms-menu-review-forms-recheck-results.json` |
| Cardápio | 19:28:22.964 | 12/12 | `forms-menu-review-menu-recheck-results.json` |

Cada JSON contém os casos completos, zero erros JSDOM, hash inicial/final igual ao hash acima e `inputsUnchanged=true`. Os scripts próprios correspondentes são `forms-menu-review-fiado.cjs`, `forms-menu-review-forms.cjs`, `forms-menu-review-menu.cjs` e `forms-menu-review-lib.cjs`. Seus finalizadores gravam esses resultados somente depois dos casos, registram as exceções e retornam exit 0 apenas com aprovação integral e hash estável. O histórico resumido da execução conservou exit 0 e durações aproximadas de 4,253 s, 6,182 s e 6,979 s; não foi preservado transcript terminal separado em arquivo. A aprovação está sustentada pelos scripts e resultados completos, sem atribuir ao revisor testes do autor.

### Correção e rechecagem de MENU-REVIEW01

Em `src/menu-simulator.js`, a revisão agora possui o nó próprio `menu-price-review`. O pedido guarda `{signature,node}` depois de abrir o modal; `applyUI` exige diálogo visível, o mesmo nó real ainda presente e assinatura inalterada. Abrir qualquer outro modal revoga o pedido. A atribuição posterior à abertura evita que esse wrapper revogue a revisão que acabou de ser criada.

Além de repetir os nove cenários válidos/recusas do cardápio descritos na rodada inicial abaixo, o revisor observou aprovação nestas três fronteiras:

1. Abrir `Fiado.detail(30)` depois da revisão e clicar o botão real antigo: preço e fontes permanecem iguais; o diálogo de Fiado continua aberto.
2. Reabrir uma cópia da marcação com `window.modal`: tanto a API quanto o botão antigo recusam aplicar; fontes permanecem iguais.
3. Substituir diretamente `#mb.innerHTML`, mantendo os IDs: o novo nó não reutiliza a identidade da revisão; API e botão antigo recusam aplicar sem mutação.

A repetição dos outros grupos também passou: Fiado 9/9 e seis formulários 12/12. Isso verifica, nas sequências explícitas registradas, que o wrapper compartilhado não quebrou cancelamento, revisão, retorno, permissões, recuperação de erros, ARIA, rascunhos ou rollback/retry. Não amplia a cobertura para todos os formulários, campos ou combinações.

### Método da matriz no HTML corrigido

Em 26/10 o revisor releu `scripts/auditar-estados-formularios-ux.cjs` e analisou o JSON atual com seu leitor Python, sem reexecutar a auditoria. `forms-menu-review-method-recheck-results.json` confirma 16 representantes, 120 linhas aprovadas, zero falhas, hash inicial/final estável e correspondente ao HTML corrigido. Os 14 registros de foco inválido correspondem aos campos representativos exigidos pelo auditor; o código exige essa igualdade, além de recusa e preservação das fontes.

Continuam válidos os limites de método detalhados na rodada inicial: abertura após navegar, edição dos cadastros escolhidos, oito fases por modal, quatro por inline, N/A explícitos, permissão por chamada direta, confirmação final nos fluxos de duas etapas e ausência de ensaio nativo. O leitor confere a evidência do autor; seus 120 estados não são contados entre os 33 experimentos próprios nem cobrem o pedido de aplicação do cardápio.

A dirigida 45/45 e as quatro auditorias do autor são evidências separadas. A ampla 680/680 citada abaixo pertence ao HTML anterior. Após a consolidação das provas próprias, o autor informou o encerramento da ampla corrigida; a leitura de `suite-menu-review-validity-files/summary.json` confirmou status aprovado, 54 arquivos, 683 testes aprovados, zero falhas/cancelamentos/skips/TODO e `inputsUnchanged=true`, encerramento em 26/10 às 04:05:28.841 UTC. O revisor não executou essa suíte. Nova leitura do hash manteve `6546ca14de5e82db7e56d6e022ac53f506e39b3144a29d25f77f23fca1bfc432`.

A rodada inicial 30/31, a falha `forms-menu-review-menu-before.json`, os JSONs iniciais e a cópia integral `forms-menu-review-provisional.md` permanecem preservados. O relatório histórico de Fiado e `fiado-form-review-before.json` também permanecem intactos.

**Decisão:** aprovado este recorte funcional de código/DOM, sem novo achado nos 33 casos. A revisão final dos 45 itens/dez aceites, artefatos renderizados largo/estreito, trace visual, ensaio cronometrado, download observado, capturas e pacote continuam abertos. Não houve GUI, navegador, Playwright, CDP, canal alternativo, alteração de produto/build/testes/harness ou suíte ampla pelo revisor. Os executores próprios de Node estão encerrados.

## Histórico preservado — rodada inicial de 25/10/2026

O conteúdo abaixo registra o julgamento provisório no HTML anterior. Sua decisão sobre MENU-REVIEW01 foi superada somente pela rechecagem acima; não houve aprovação retroativa da versão defeituosa.

25/10/2026. Revisão de código e DOM por `/root/acceptance_review`, retomada após o horário permitido pelo limite de uso, sem troca de modelo ou executor para contorná-lo. Escopo: FID-FORM-FOCUS01; recuperação de erros em seis representantes; precisão/continuidade/aplicação do simulador de cardápio; método reforçado da matriz de estados. Nenhuma alteração do revisor no produto, build, testes ou harness; sem GUI ou suíte ampla.

## Resultado provisório

No HTML de SHA-256 `57d067290aa30d4c3ca0b8802223cd535247aa3ee1cf41b91a1322e80b0b1d58`, o revisor executou **31 cenários próprios: 30 passaram e um falhou**, todos sem erros JSDOM. Os três grupos foram executados em sequência e confirmaram hash inicial/final igual. Fiado passou 9/9, seis formulários passaram 12/12 e cardápio passou 9/10. Os resultados não são uma repetição dos 680 testes do autor.

**MENU-REVIEW01 — confirmação antiga aplica preço após outro diálogo substituir a revisão.** Abrir Cardápio, escolher preço 19,75, abrir a revisão e guardar o botão `MENU_SIM.applyUI('base')`. Abrir `Fiado.detail(30)` sem navegar, substituindo o diálogo. Clicar o botão antigo, agora desconectado. Na reprodução, o preço base do produto 1 mudou de 12,50 para 19,75 e o diálogo de Fiado fechou. `src/menu-simulator.js:106` verifica apenas a existência de `pending` e sua assinatura; não verifica o nó da revisão vigente. Substituir um modal não limpa esse `pending`. A cópia de `pending` não representa mais uma confirmação visível atual. O achado foi comunicado antes de qualquer aprovação do recorte.

Evidência preservada em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/forms-menu-review-menu-before.json` e no scratch correspondente. O teste usa a ação pública de abrir detalhe de Fiado e o botão antigo real do DOM; não substitui o módulo nem simula uma implementação corrigida em memória. Trata-se de validade da revisão, sem inferir um evento de teclado ou ponteiro nativo que não foi observado.

## Provas próprias executadas

### Fiado — 9/9

Oito cenários anteriormente reprovados/parcialmente aprovados foram repetidos, acrescidos da quitação total. O relatório antigo de Fiado e `fiado-form-review-before.json` foram preservados; seu resultado histórico 7/8 não foi convertido retroativamente em aprovação.

| Caso | Resultado no HTML desta rodada |
|---|---|
| Cancelar/Escape/reset/carga válida nas duas etapas | Chamadas antigas de revisar, confirmar e voltar são recusadas sem reabrir modal ou alterar as fontes. |
| Modal clonado | Formulário e revisão copiados não reutilizam pedidos, apesar dos mesmos IDs. |
| Voltar para corrigir | Novo nó conserva valor, forma e nota com caracteres especiais; foco retorna ao valor; revisar novamente e confirmar gera um efeito. |
| Cargas recusadas | Sintaxe inválida, shape vazio e perfil inválido conservam formulário/revisão e permitem continuar a operação válida. |
| Cliente/base/perfil | Outro cliente, saldo alterado e perfil sem permissão não produzem baixa. |
| Erros dos três controles | Valor, forma e observação apontam o campo correspondente e permitem corrigir sem mutação na recusa. |
| Falha de auditoria | Rollback conserva fontes/revisão e permite retry único. |
| Parcial — FID-FORM-FOCUS01 | Cancelar retorna ao acionador conectado; confirmar um recebimento parcial retorna ao botão Receber atual após redesenho. |
| Quitação — FID-FORM-FOCUS01 | O botão Receber desaparece e o foco vai ao botão de detalhe do mesmo cliente; repetir confirmação não gera outro efeito. |

Resultado próprio em `forms-menu-review-fiado-results.json`, às 19:13:47 UTC, aproximadamente 5,57 segundos, exit 0, sem erros JSDOM. Isso fecha FID-FORM-FOCUS01 no alcance DOM descrito, sem aprovação de teclado nativo ou apresentação.

### Recuperação dos seis formulários — 12/12

Foram dois cenários por representante. O primeiro usa dois erros sucessivos, corrige, salva/confirma uma vez e recusa repetição; o segundo verifica permissão e uma ação cancelada diante de outro diálogo. Os dados de entrada foram escolhidos pelo revisor.

| Representante | Erros sucessivos exercitados |
|---|---|
| Equipe | Nome em branco → perfil não selecionado. |
| Perda | Quantidade zero → observação curta; recuperação com quantidade fracionária válida de insumo e confirmação da perda. |
| Reserva | Nome vazio → horário fora da faixa. |
| Fila | Pessoas fracionárias → nome vazio. |
| Delivery | Comissão vazia → taxa online negativa. |
| Caixa | Tipo não selecionado → valor negativo; recuperação com suprimento válido. |

Em todos, a recusa preservou as fontes e os demais valores do rascunho. O campo recebeu foco, `aria-invalid` e vínculo ao alerta atual. A ajuda anterior foi mantida: o revisor inseriu uma ajuda DOM isolada, com `aria-describedby` prévio e `aria-invalid=false`; corrigir retirou somente a marca temporária. Um erro seguinte transferiu o vínculo ao segundo controle. O evento de edição ocultou o alerta sem apagar a ajuda original.

Erros de permissão ficaram no resumo, sem acusar campo válido. Depois de cancelar e abrir outro diálogo, uma chamada antiga não marcou o novo campo, não alterou fontes e não capturou seu foco. O revisor não avaliou todos os campos ou erros possíveis dos seis formulários.

Resultado próprio em `forms-menu-review-forms-results.json`, às 19:15:35 UTC, exit 0, zero erros JSDOM. As fixtures de ajuda prévia e troca direta de papel são diagnósticas isoladas; não são prova de autenticação ou navegação de perfil.

### Cardápio — 9/10

Passaram os seguintes cenários:

1. Taxa e tributo aparecem com até duas casas, associados à explicação de precisão; a hipótese completa permanece no estado e no cálculo depois de alterar preço e redesenhar.
2. Editar preço depois de `blur` conserva os nós e o foco no custo, inclusive outro rascunho ainda não comprometido. As demais hipóteses numéricas mantêm controles conectados; taxas digitadas com mais casas conservam a precisão no modelo.
3. Entrada vazia conserva o rascunho e pode ser corrigida; variação de 21% conserva o volume calculado e não exibe resíduo binário.
4. Selecionar mercadoria → serviço → mercadoria conserva seletor e controles comuns. Serviço remove apenas o tributo condicional, mantém o aviso e não calcula tributo/contribuição após tributo como se fosse mercadoria.
5. Restaurar mantém relógio e fontes e devolve foco ao botão atual. Revisar/cancelar conserva o acionador conectado e recusa aplicar a prévia encerrada.
6. Sob relógio simulado de 18h, aplicar preço base 25 ao produto 2 resulta em preço efetivo 20 pela regra ativa. Preserva vendas/histórico/operação e retorna a Aplicar; repetir é recusado.
7. Sob o mesmo HH, promoção 9,75 conserva o preço base e a promoção manual e retorna ao acionador atual.
8. Falha de auditoria reverte a aplicação e mantém o diálogo/foco. Restaurar a auditoria permite confirmação única.
9. Perda de permissão, alteração da hipótese após revisar e ação antiga em outra rota recusam a aplicação sem puxar foco ou modificar fontes.

O décimo cenário, substituição do diálogo com confirmação antiga, reproduziu MENU-REVIEW01. Resultado próprio em `forms-menu-review-menu-results.json`, às 19:18:00 UTC. A falha permanece preservada separadamente no arquivo `before`.

## Método da matriz de estados

O revisor leu o auditor reforçado e inspecionou seu JSON atual com um leitor próprio, sem repetir os 120 estados. A leitura confirmou 16 representantes, 120 linhas aprovadas, zero falhas, hash inicial/final idêntico e igual ao HTML desta rodada. Evidência de leitura em `forms-menu-review-method-results.json`.

Agora a fase inválido/corrigir dos **14 modais** exige `invalidFocus` igual ao campo inválido escolhido, além da recusa, pureza e formulário aberto. A leitura conferiu os 14 registros de foco, incluindo Equipe, perda, reserva, fila, Delivery e Caixa. Isso comprova o foco DOM desses 14 exemplos, não todos os controles ou teclado nativo.

O desenho continua finito: oito fases por modal e quatro por página inline. Permissão é chamada antiga com papel Painel TV, não descoberta/autenticação. A pureza é medida após navegar. Nos fluxos de duas etapas, repete-se a confirmação final. As páginas inline explicitam os estados N/A; reaplicar uma premissa pode registrar auditoria. Os inventários de 147 e 94 campos têm sobreposição e não devem ser somados como cobertura única.

O resultado 120/120 não cobre o pedido de aplicação do cardápio: MENU-REVIEW01 mostra por que não pode ser usado como aprovação de outro fluxo. A ampla 680/680 em 53 arquivos e as quatro auditorias são evidências do autor, não execução independente deste revisor.

## Limites e decisão

Foco, `blur`, Escape, `popstate` e cliques são sequências explícitas em JSDOM. Não houve GUI, browser, Playwright, CDP ou canal alternativo após a parada por política de URL. Não há julgamento renderizado de contraste, layout, overflow, zoom, toque, leitor de tela ou ordem de Tab. A skill `design-ux` ainda exige artefato largo/estreito, trace e juiz separado para o aceite visual.

Aprovação funcional parcial: Fiado e recuperação dos seis representantes passaram nos casos próprios desta rodada. O cardápio aguarda correção e rechecagem de MENU-REVIEW01. A revisão final dos 45 itens/dez aceites, o ensaio cronometrado, download observado, capturas e pacote permanecem abertos. O objetivo integral não está concluído.
