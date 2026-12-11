# Revisão independente dos campos financeiros

25/10/2026. Recorte: nomes e continuidade de foco dos controles inline de taxas/despesas, com remoção revisada de despesa. Fontes: `src/finance-fields.js`, delegados em `src/finance-ui.js`, editor legado, wrappers de navegação/modal, `scripts/build.py`, brief e testes específicos. Sem editar produto/testes, sem GUI, sem suíte ampla, sem commit/push.

## Resultado final do recorte

**Oito rechecks independentes passaram, sem erros JSDOM. FINFIELD-FOCUS01 foi corrigido e rechecado; nenhum achado importante permanece aberto neste recorte.** Resultado próprio em `finance-fields-review-results.json`, execução de 25/10/2026 às 10:26:18 UTC, exit 0, aproximadamente 3,38 segundos. A nova execução repetiu os mesmos oito cenários; não reutilizou os resultados anteriores como se fossem da versão corrigida.

O HTML conferido após o recheck tem SHA-256 `41d6b061788cc4ecac7b556133abc53a763440ba622ef3e2e996f44e4ce64e83`, obtido com `certutil`. O JSON anterior permanece separado em `finance-fields-review-before.json`.

O autor passou a atribuir IDs estáveis também aos botões de destino e de inclusão das duas telas. A reprodução que antes terminava em `BODY` agora termina no botão “Ver efeito na projeção” conectado ao conteúdo. Nomes/foco de inputs, guarda da remoção e delegação transacional permaneceram verdes no mesmo recheck.

## Achado inicial e rechecagem

O primeiro conjunto de oito rechecks independentes passou em **7/8**, sem erros JSDOM. O achado de continuidade de foco foi comunicado antes da aprovação e corrigido pelo autor. A execução incluiu adicionalmente Escape e carga; são ramificações do mesmo caso de invalidação, não novos testes independentes.

**FINFIELD-FOCUS01 — foco perdido ao sair de taxa para próxima ação (corrigido).** Na versão inicial: abrir Taxas; focar PIX; definir valor `1.75`; focar o botão “Ver efeito na projeção”; disparar `change` no campo PIX. A taxa era salva corretamente, mas o foco passava a `BODY`, pois o botão era recriado e não tinha ID. O wrapper de `render` conservava somente `active.id`. A correção cobre os botões de destino da tela, além da passagem entre inputs, conforme o item 2 do brief. O recheck confirmou o mesmo percurso com o botão ainda focado. Não se atribuiu ao navegador nativo esse encadeamento sem o observar.

Evidência independente: `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/finance-fields-review-scratch.cjs` e `finance-fields-review-before.json`, execução com Node 24 do runtime, heap 512 MB, semi-space 8 MB. A primeira invocação do scratch apontou um caminho relativo incorreto para o harness e não executou casos; foi corrigido para `../../../tests/harness.cjs` antes de registrar os resultados. A falha do produto foi reproduzida separadamente e permanece distinta desse erro de preparação do revisor.

## Casos já aprovados no recheck

| Caso | Resultado observado |
|---|---|
| Nomes, IDs e conteúdo especial | Valor mensal informa despesa/moeda; controles têm IDs únicos. Despesa com `&`, aspas e `<teste>` fica texto no nome e na prévia, sem criar elemento HTML. Cancelar não muda fontes. |
| Despesa após `blur` para próximo campo | O valor é aplicado, o foco continua no segundo campo e contas, conciliação, razão, vendas, histórico, gaveta e movimentos permanecem iguais. |
| Taxa inválida e correção para zero | Valor fora da faixa preserva premissas/auditoria/efeitos; corrigir para zero grava zero e mantém o campo focado. |
| Falha de auditoria na remoção | Falha injetada em `log` faz a confirmação retornar falso e restaura integralmente premissas/auditoria/efeitos. Após restaurar `log`, a mesma prévia confirma uma vez; repetir não altera novamente. |
| Prévia com conjunto de chaves alterado | Adicionar outra despesa após a prévia invalida a confirmação; nenhuma despesa é removida por índice antigo. |
| Cancelamento e invalidação | `closeM`, Escape por evento DOM, troca de perfil, reset, carga do cenário e substituição por outro modal impedem reutilizar a confirmação antiga e preservam as fontes. |
| Folha e perfil | Folha continua protegida; Caixa não altera taxa/valor nem abre remoção; recusas não geram auditoria falsa. |
| Botão após `blur` — FINFIELD-FOCUS01 | PIX salva `1.75` e o botão “Ver efeito na projeção” continua focado e conectado após a renderização. |

Os rechecks usam instâncias isoladas do harness e ações/controladores/DOM; a injeção de falha de auditoria é uma fixture diagnóstica explicitada. Não substituem a implementação em memória. O evento de Escape é DOM, não uma interação de teclado nativo.

## Limites

A dirigida inicial do autor registrou 33/33; após acrescentar a regressão do botão, a dirigida terminou em 34/34, zero falhas, aproximadamente 11,18 segundos (`finance-fields-verified.txt`). A ampla anterior de 589/589 antecede `finance-fields.js`. Nenhuma delas foi reexecutada por este revisor, e nenhuma futura ampla desta versão recebe crédito antes de terminar. A auditoria de 14 modais não abrangia esses controles inline; sua ampliação pertence a outra execução.

Conforme `design-ux`, aprovação visual exige artefato largo/estreito e juiz separado. Esta revisão não prova contraste, posição, overflow, zoom, toque, leitor de tela, ordem nativa de Tab ou experiência de apresentação. A parada por política de URL foi respeitada, sem outro canal. O recorte recebe aprovação funcional nos oito cenários descritos após a correção e rechecagem de FINFIELD-FOCUS01; o objetivo completo do plano permanece aberto.
