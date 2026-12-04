# Revisão independente — Delivery e Reservas/Fila

Data: 24/10/2026. Recorte da etapa 8. Revisor separado do implementador, aplicando `design-ux`. Este registro **não constitui aceite renderizado nem conclusão integral da etapa**.

## Limite de captura e método

O servidor informado foi `http://127.0.0.1:8765/Fecho_ERP_v10_17.html`. Após consultar a documentação CUA, a tentativa de abrir uma aba Chrome dedicada retornou: **“Local browser use is disabled in Work settings”**. Nenhuma aba foi aberta ou operada nesta rodada; a aba Player do usuário permaneceu fora do escopo. Não foram produzidas capturas, observações visuais ou medidas em 1365×900 / 390×844. Não se inferem foco visível, contraste, overflow, alvos de toque ou posição de rolagem a partir de jsdom.

A pedido do implementador, a revisão prosseguiu separadamente por leitura de `src/delivery-operations.js`, respectivo CSS, `src/reservations.js`, integração `src/kds.js`, `src/sales.js`, testes e aceite do plano. Foram usados o harness existente (`tests/harness.cjs`) e processos Node em memória. Não houve escrita em implementação ou testes. As mutações de fixture ocorreram apenas nos objetos isolados de jsdom, sem executar JavaScript mutante na página do navegador. O único documento criado foi este relatório.

## Evidências de código e harness

Comando executado: `node --test tests/delivery-operations.test.cjs tests/reservations.test.cjs`. Resultado: **22/22**, sem falhas. Isso cobre os testes existentes desses dois arquivos, não a suíte completa nem um trace visual. O implementador estava alterando a migração de Delivery durante a revisão; a validação integral de carga/migração não foi certificada aqui.

Ensaios adicionais em memória, com `assert` e sem arquivos novos de teste:

| Caso | Resultado observado no harness |
| --- | --- |
| Aceite com cerveja e caipirinha, dois tickets | Pedido passou a Em preparo; despacho recusado antes de ambas as praças ficarem prontas. |
| Via direta de retirada pelo Delivery | Um ticket pronto ainda não autorizou despacho. Ambos prontos autorizaram retirada do conjunto; dois registros de handoff, nenhum registro de venda até concluir entrega. |
| Via liberação pelo KDS | Primeiro ticket liberado manteve Em preparo. Último liberado mudou para Pronto. Depois Delivery passou a Saiu e Entregue. |
| Separação expedição/entrega | Cada handoff gerou Liberado para expedição; não criou venda. Só a entrega final criou uma venda. |
| Bruto/taxa/líquido/recebimento | Exemplo bruto R$30, comissão R$4,56, líquido a receber R$25,44; `pay` ficou com dinheiro/PIX/cartão/fiado em zero. Gaveta permaneceu R$150. Recebível marcado “A receber · demonstração”. |
| Repetição | Segundo aceite e segunda entrega foram recusados, sem duplicar tickets/vendas. |
| Cancelar e prévia obsoleta | Cancelar revisão de aceite revogou confirmação. Alterar saldo depois da prévia também impediu confirmar o aceite. |
| Falha final de auditoria | `log` lançado como exceção após entrega: estado voltou para Saiu, zero vendas; pedido, vendas, razão, chaves contábeis, tickets, handoffs e auditoria comparados ao estado anterior. |
| Capacidade/assento | Testes existentes cobrem capacidade desconhecida/insuficiente, ocupação alterada, confirmação explícita da data legada, comanda vinculada, repetição, rollback de auditoria e contador. |
| Atendimento da reserva | Testes existentes verificam grupo/pessoas no PDV, inclusive após transferência; consulta de venda/cancelamento não abre outra comanda. |
| Filtros/cancelamento/permissão | Testes existentes cobrem busca mantida no cadastro de grupo e cancelamento com motivo; perfis não autorizados recusados. Percurso por controles reais e retorno visual ainda pendentes. |

Os resultados não demonstram ausência de integração por inspeção de rede. O código e o texto dos módulos declaram simulação local, sem marketplace/repasse real; o harness não realizou chamadas externas.

## Achados reproduzidos

### DEL-01 — informação contábil afirmada para legado sem evidência — major / P2

Local: `cards()` em `src/delivery-operations.js` (linha 45 na revisão). Fixture:

```js
S.DL = [{id:9001, ch:'iFood', c:'Legado', it:[[2,1]], st:'Entregue'}];
S.SL = [];
go('deliv');
```

`#delivery-orders.textContent` contém simultaneamente “Legado sem origem de aceite: consulta apenas” e **“Venda local e recebível do canal registrados”**, com `S.SL.length === 0` e nenhum evento rastreado. A condição que exibe a segunda mensagem verifica Entregue sem exigir aceite/sale. Isso afirma um efeito financeiro que o próprio cenário não comprova. Ajuste concreto: condicionar a mensagem à origem rastreada e ao registro correspondente; legado deve continuar descrito como consulta sem confirmação de efeito.

Achado comunicado ao implementador. Não há recaptura ou aprovação visual desta correção nesta revisão.

### ERR-02 — erro persistente direcionado ao modal fechado — importante / P2

Locais: `run()` em `src/delivery-operations.js` (linha 8) e `src/reservations.js` (linha 9). Seletores preferem `#delivery-error` / `#resv-error` mesmo quando pertencem ao modal com `display:none`.

Reproduções no harness:

1. Delivery: abrir Conferir aceite → `closeM()` → tornar saldo da cerveja insuficiente → tentar conferir aceite. Retorna false, `#delivery-page-error` permanece vazio e o erro “Saldo insuficiente…” fica no modal fechado.
2. Reservas: Nova reserva → `closeM()` → registrar ausência da reserva legada sem data. Retorna false; `#resv-page-error` fica vazio, enquanto “Confira a data…” é escrito em `#resv-error` oculto pelo modal.

Ainda existe toast, portanto não foi classificado como bloqueio completo. A mensagem persistente fica fora do contexto alcançável depois de sumir o toast. Reclassificado como importante pelo implementador por afetar a recuperação persistente de erro de negócio. Ajuste concreto: usar nó do modal somente quando o diálogo estiver aberto e o erro corresponder à ação atual; caso contrário usar o erro da página.

### DEL-03 — carga aceita ticket divergente ou duplicado — major / P2

Local: `validateLoaded()` de Delivery, correspondência entre `acceptance.ticketIds` e `K` / `kdsDone`. Após aceitar um pedido de uma cerveja, serializar o cenário e alterar apenas o ticket vinculado para produto 1, quantidade 100, descrição “100x Porcao errada”. `demoLoad()` aceitou o conteúdo: pedido continuou Em preparo, snapshot de uma cerveja foi preservado, porém `S.K` passou a conter o produto/quantidade divergentes. Em segundo ensaio, inserir cópia exata do ticket no array `K` também foi aceito, com duas entradas de mesmo ID.

A conferência usa presença com `.some()`, sem verificar cardinalidade nem o produto/quantidade do ticket contra o item congelado. Isso permite instrução de produção diferente do pedido aceito e tickets residuais ambíguos. Ajuste concreto comunicado: exigir exatamente uma localização pendente ou handoff por ID e validar origem/lote/produto/quantidade e estado contra o aceite. A prova é de harness, não uma importação realizada pela UI. Não foi alterado arquivo de cenário do usuário.

## Rechecagem das primeiras correções em DOM/harness

Depois do aviso de novo build, executados `delivery-operations.test.cjs`, `delivery-integrity.test.cjs` e `reservations.test.cjs`: **45/45**. Na sequência os mesmos probes adicionais de DEL-01/ERR-02 foram repetidos:

- DEL-01: legado entregue com zero vendas continua identificado como legado e já não afirma venda/recebível registrados.
- ERR-02 Delivery: saldo insuficiente após cancelar revisão preenche `#delivery-page-error`, com `hidden=false`.
- ERR-02 Reservas: ausência legada sem data após cancelar formulário preenche `#resv-page-error`, com `hidden=false`.

Esses dois achados estão corrigidos **no DOM e nos casos do harness**, sem aceite renderizado. DEL-03 foi comunicado e permanecia pendente de rechecagem específica ao registrar esta seção. A execução de 45 testes não demonstra cobertura dos dois casos de DEL-03.

### Rechecagem final restrita a DEL-03

Após aviso de build corrigido e de 47/47 testes direcionados pelo implementador, o revisor repetiu somente DEL-03 no HTML atual com o harness existente. Não houve mudança em implementação ou testes, nem nova inspeção de navegador. A suíte completa estava em execução pelo implementador; não foi certificada por esta rechecagem.

Seis probes independentes serializaram um aceite real de uma cerveja e adulteraram a cópia de carga: (1) produto/quantidade/descrição divergentes, (2) ID de ticket pendente duplicado, (3) praça divergente, (4) origem Salão em ticket Delivery, (5) handoff duplicado após despacho, (6) quantidade divergente no ticket do handoff. **Todos retornaram false na carga e preservaram `JSON.stringify(S)` exatamente como antes**, sem erros jsdom. As mensagens informaram divergência do produto/quantidade/praça/origem ou exigência de origem única pendente/liberada.

DEL-03 está corrigido nos seis casos do harness. Esta observação substitui seu estado pendente acima e a violação funcional na linha Nielsen 5 abaixo. Não significa auditoria de todos os formatos de carga, tampouco validação visual da mensagem, foco, navegação, dimensões ou importação por controles reais. Nenhum outro caso foi ampliado nesta rodada.

## Nielsen — avaliação localizada e limites

Esta tabela distingue prova DOM/funcional de avaliação renderizada pendente. “Sem violação no harness” não significa aprovação visual.

| Heurística | Evidência ou pendência localizada | Severidade / ajuste |
| --- | --- | --- |
| 1. Estado visível | Transições rastreadas no harness; afirmação incorreta de legado entregue corrigida no DOM. | DEL-01 corrigido no probe; visibilidade real pendente. |
| 2. Mundo real | Código separa pronto, expedição, Saiu e Entregue; bruto/taxa/líquido a receber e gaveta não são confundidos no exemplo rastreado. | Sem violação funcional nesse exemplo; clareza renderizada pendente. |
| 3. Controle/liberdade | Cancelar prévia revoga o aceite; reserva/assento têm saída sem mutar; aceito não oferece recusa com devolução automática. | Sem violação no harness. Facilidade de voltar entre módulos pendente. |
| 4. Consistência | Destino persistente de erro corrigido no DOM dos dois módulos; KDS mantém distinção handoff. | ERR-02 corrigido no probe. Consistência visual pendente. |
| 5. Prevenção | Capacidade conhecida, disponibilidade, data legada, estoque e todas as praças são guardados antes de concluir; DEL-03 corrigido nos seis probes de carga. | Sem violação nos casos de harness revistos. Controles e confirmações reais pendentes. |
| 6. Reconhecimento | Próximas ações e origens constam do HTML; há vários textos explicativos. | Não pontuado visualmente: falta verificar hierarquia, leitura inicial e descoberta dos comandos. |
| 7. Eficiência | Busca/filtros existem; teste preserva busca de grupos. | Não pontuado: teclado, seleção, foco, fluxo entre módulos e esforço no estreito pendentes. |
| 8. Minimalismo | CSS Delivery prevê quebra de texto e 44px, mas não foi renderizado. | Não pontuado: não inferir ausência de overflow nem priorização visual. |
| 9. Recuperação de erros | Exceções são convertidas em mensagens, com rollback nos casos exercitados; destino ativo de erro corrigido no DOM. | ERR-02 corrigido no probe. Foco no erro não auditado. |
| 10. Ajuda contextual | Texto explica efeitos de aceite/retirada/entrega, capacidade desconhecida e simulação. | Conteúdo lido; suficiência e excesso não julgados por captura. |
| Retorno/posição | Atendimento abre comanda identificada por código; busca de grupo preservada em teste. | Pendente renderizado: percorrer KDS→Delivery e atendimento→grupo, verificar foco/rolagem. |
| Idempotência | Aceite/entrega repetidos não duplicam; prévia cancelada/obsoleta recusada; assento repetido e rollback cobertos. | Passa nos casos de harness. Duplo clique na UI e eventual concorrência não certificados. |

## Pendências para o aceite renderizado

Reativar acesso de navegador nas configurações do Work e refazer estado inicial amplo/estreito, capturas e trace por controles: Delivery aceitar → KDS iniciar/pronto → liberar expedição → Delivery despachar/entregar; capacidade → sentar legado com data confirmada → comanda identificada. Exercitar erros, cancelar, vazio/filtro, perfis, retorno e mensagens financeiras. DEL-01/ERR-02/DEL-03 foram corrigidos nos casos de DOM/harness; sua apresentação e recuperação por UI permanecem sem aceite renderizado.

Nenhuma captura foi produzida nesta rodada. Não há aprovação geral de Delivery, Reservas/Fila, fidelidade, equipe/música ou do plano completo. Alterações locais existentes foram preservadas.
