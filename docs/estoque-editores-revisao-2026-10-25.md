# Revisão independente dos editores de ficha e insumo

25/10/2026. Recorte de 5.3/5.A, 8.A, 9.2 e 10.2: validade da edição, redesenho da composição, campos numéricos, rollback e retorno de foco. Fontes lidas: `src/stock-editor-state.js`, editores legados, `stock-operations.js`, `stock-journey.js`, `recipe-fields.js`, wrappers de modal/carga e testes/brief. Sem alteração do produto ou dos testes pelo revisor, sem GUI nem suíte ampla.

## Resultado final do recorte

**11/11 rechecks independentes passaram, com zero erros JSDOM. STOCK-EDIT-BLANK01 e STOCK-EDIT-FOCUS01 foram corrigidos e rechecados; nenhum achado importante permanece aberto nos casos descritos.** Execução própria de 25/10/2026 às 14:44:27 UTC, exit 0, aproximadamente 4,88 segundos, em `stock-editors-review-results.json`. O HTML conferido tem SHA-256 `44d2e93fd3ccd76f42ac6252a66964f0ab71c71c780fc9317b689d773eb51510`, obtido com `certutil` após a execução. Os onze cenários foram repetidos na versão corrigida.

O campo numérico geral permanece vazio após adicionar e remover ingrediente. O alerta de prévia incompleta fica visível; salvar recusa, preserva fontes e aponta o campo. Informar zero explicitamente permite salvar quando esse zero já é válido no domínio. O editor pode continuar a composição incompleta sem converter o vazio visível em valor gravado. O fator inválido de insumo agora é recusado com foco e estado inválido no campo; as demais fronteiras de cancelamento, assinatura e rollback continuaram passando.

## Achados iniciais e rechecagem

O primeiro conjunto independente passou em **9/11 cenários**, sem erros JSDOM. Esse resultado continua preservado em `stock-editors-review-before.json`, sem ser atribuído à correção. O scratch independente está em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/stock-editors-review-scratch.cjs`; Node 24 do runtime, heap 512 MB e semi-space 8 MB. Os dois achados no alcance do brief foram comunicados antes da aprovação.

**STOCK-EDIT-BLANK01 — redesenhar convertia campo vazio em zero (corrigido).** Reprodução inicial: `PX.ft(1)`, deixar `x_moH` vazio e chamar `PX.ftAdd()`. O campo reaparecia como `0`, porque o controlador legado executava `ftHar`/XG antes da pré-validação feita no save. O redesenho intermediário eliminava a distinção antes de salvar. A correção conserva os valores brutos dos campos gerais numéricos e mostra prévia incompleta, sem criar nova política de domínio. O recheck confirmou branco após adicionar/remover, recusa no save, fonte intacta e correção para zero explícito válida. A conversão temporária interna do legado não é tratada como gravação ou prévia completa enquanto a entrada estiver incompleta.

**STOCK-EDIT-FOCUS01 — fator inválido focava a mensagem, não o campo (corrigido).** Reprodução inicial: `PX.ins(1)`, definir `x_fc=0.5` e salvar. A recusa e a pureza das fontes estavam corretas, mas o foco terminava em `stock-editor-error`, em vez de `x_fc`. A mensagem de domínio do núcleo não carregava identidade de campo. A pré-validação passou a associar os limites já existentes a seus campos. O recheck confirmou recusa sem mutação, foco em `x_fc` e mensagem de correção. Não se declarou que a validação de domínio estava ausente ou que todos os limites legados foram ampliados.

## Casos rechecados na rodada final

| Caso | Evidência independente |
|---|---|
| Cancelar, Escape, reset e carga válida | Ambos os editores recusam gravação antiga. Na ficha, `ftAdd`, `ftDel` e `ftIt` também recusam após invalidação sem reabrir o modal ou alterar fontes. |
| Carga recusada | Sintaxe inválida, estrutura vazia e perfil inválido preservam o editor atual e permitem salvar depois, em ficha e insumo. |
| Base obsoleta antes do redesenho | Alterar o custo de insumo após abrir a ficha faz adicionar/editar/remover composição e salvar recusarem; o redesenho não aceita nova assinatura para o pedido antigo. |
| Rascunho e composição | Quantidade alterada por `change` mantém o pedido, nome com caracteres especiais, foco e fontes de negócio até o save. Salvar aplica uma vez; repetir não muda fontes. |
| Falha de auditoria | Ficha e insumo preservam fontes, modal e valores do rascunho após falha injetada em `log`. Restaurar a auditoria permite retry único. |
| Nó clonado e espécie do editor | Modal com marcação idêntica não reutiliza o pedido. Abrir insumo depois da ficha recusa save da ficha e aceita save do insumo atual. |
| Perfil | Caixa não abre, redesenha ou salva os editores; as fontes permanecem iguais. |
| Vazio direto e zero legítimo | Em insumo, saldo, custo e conversão vazios são recusados com campo identificado e foco. Saldo e custo zero continuam válidos quando informados explicitamente. |
| Branco após redesenho — STOCK-EDIT-BLANK01 | `x_moH` vazio permanece vazio após adicionar e remover ingrediente; a prévia é marcada incompleta. Salvar recusa sem alterar fontes e foca `x_moH`; preencher zero permite gravar `moH=0`. |
| Fator de correção — STOCK-EDIT-FOCUS01 | Fator `0.5` é recusado sem mutação, com foco em `x_fc`, mensagem de domínio e estado inválido no campo. Código vazio também orienta o campo correto. |
| Retorno | Salvar/cancelar mantém o foco na página atual, sem `BODY`; recusa de ação antiga depois de navegar não puxa de volta a rota anterior. |

Cada cenário pode conter ramificações dos dois editores; 11 é a contagem de cenários independentes, não de cada assert. As fontes comparadas são produtos, insumos, fichas, fiscal, OP, perdas, movimentos e auditoria. Alterações diagnósticas de custo e falha de `log` são fixtures isoladas explícitas, sem substituir a implementação do produto em memória.

## Limites

A dirigida inicial do autor registra 84/84 em `stock-editor-state-first.txt`. Após acrescentar regressões dos dois achados, `stock-editor-state-verified.txt` registra **86/86**, zero falhas, aproximadamente 28,73 segundos. Os logs foram lidos como resultados do autor, sem reexecutar essa dirigida. A aprovação funcional é dos onze cenários próprios após correção/rechecagem. Não há aprovação de toda validação numérica legada ou dos estados dos demais formulários.

Foco, `blur`, Escape e fechamento são operações DOM explícitas. Não comprovam ordem nativa de Tab, leitor de tela, contraste, overflow, zoom, toque ou apresentação no equipamento. A parada por política de URL foi respeitada, sem navegador ou canal alternativo. A revisão visual, ampla posterior, ensaio e objetivo integral continuam abertos.
