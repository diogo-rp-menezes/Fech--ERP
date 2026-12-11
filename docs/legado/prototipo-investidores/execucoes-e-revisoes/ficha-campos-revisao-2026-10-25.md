# Revisão independente dos campos da composição da ficha

25/10/2026. Recorte concreto da etapa9: nomes DOM e continuidade de foco ao editar ingredientes da ficha. Fontes inspecionadas: `src/recipe-fields.js`, editor legado em `Fecho_ERP_v10_16.html`, wrappers de `src/stock-operations.js`/`src/stock-journey.js`, integração do build, `tests/recipe-fields.test.cjs` e diagnóstico de formulários. Sem editar implementação/testes, sem GUI, sem reiniciar suíte ampla, sem commit/push.

**Resultado final do recorte: nenhum achado importante permanece aberto.** Sete verificações independentes passaram no HTML gerado após a correção, sem erros JSDOM. O scratch está em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/recipe-review-scratch.cjs`; execução com Node absoluto do runtime, `cmd.exe`, `login:false`. As instâncias são isoladas e não usam substituição da implementação em memória.

## Achado inicial e correção

No primeiro build, `enhance` saía sem alterar os campos porque a verificação `querySelector('[onchange^="PX.ftIt("]')` retornava null no JSDOM, embora os12 atributos existissem e todos passassem pela expressão regular do loop. `PX.ft(1)` tinha o wrapper instalado, mas nenhum `recipe-item-*` era criado. A reprodução independente confirmou o mesmo problema encontrado pelo autor na dirigida; foi comunicado antes de avançar a revisão.

O gate também impediria tratar botões de uma composição vazia, pois nela não existe campo `ftIt`. O autor removeu a dependência desse seletor e deixou o loop identificar os campos pelos atributos. O recheck confirmou os nomes/IDs e o foco no botão de adicionar após remover a última linha. Não foi necessário alterar o editor core para essa correção. O defeito reproduzido é do comportamento observado no harness; esta revisão não atribui ao navegador real o mesmo resultado do seletor sem o observar.

## Rechecagem independente

| Caso | Evidência |
|---|---|
| Troca de ingrediente por evento `change` | O nome de quantidade, sua unidade, o nome do fator e o botão de remoção passam a corresponder ao ingrediente escolhido; o fator recebe o valor padrão do insumo pelo core. O foco permanece no seletor da linha. FT/produtos/insumos/fiscal/auditoria permanecem iguais enquanto é rascunho; cancelar preserva essas fontes. |
| Quantidade após `blur` e passagem ao fator | Quantidade é alterada, recebe `blur`, o fator recebe foco e então se dispara `change` da quantidade. O redesenho mantém o foco no fator atual e conserva os dois valores no rascunho; não altera fontes. É sequência DOM explícita, sem presumir temporização do navegador. |
| Remoção intermediária | O item sucessor assume o índice removido, seus nomes são recalculados, os IDs continuam únicos e o foco vai ao seletor correspondente. Fontes permanecem iguais. |
| Remoção até composição vazia | Depois da última linha, o foco vai a `recipe-add`; `recipe-save` continua identificado; cancelar não altera fontes. |
| Ficha nova vazia | Adicionar e salvar têm IDs; adicionar o primeiro ingrediente produz campos nomeados e foca o novo seletor. |
| Validação e gravação core | Quantidade0 é recusada sem alterar fontes. Corrigir para3,5 e salvar grava o valor na FT pelo contrato existente, mantendo o estoque do produto. O wrapper de apresentação não substitui validação ou gravação. |
| Caracteres especiais | Nome de ingrediente com `&`, aspas e `<teste>` permanece texto literal no `aria-label`; não cria elementoHTML. Esta fixture diagnóstica é isolada e não é importação homologada. |

A implementação usa `setAttribute` para nomes e IDs por índice; mantém `PX.ft`, `ftIt`, `ftAdd` e `ftDel` como delegados. A quantidade informa unidade do ingrediente; o fator é fator de correção, não uma quantidade física com unidade. Os nomes de remoção identificam o ingrediente. A consulta/edição do rascunho não promete nova produção ou baixa de estoque.

## Diagnóstico e limites da evidência

O diagnóstico `scripts/auditar-formularios-ux.cjs` inspeciona14aberturas iniciais do Gerente,140campos no snapshot inicial. O log lido inicialmente identificava12sem nome, todos na composição da ficha. Ele procura `aria-label`, referências de `aria-labelledby` e `labels`, IDs duplicados, abertura modal/focoDOM e erros. É um diagnóstico de nomes DOM, não um motor completo de acessibilidade: não avalia árvore acessível, anúncios reais do leitor, contraste, geometria, toda regra de nome acessível, todos os perfis, formulários condicionais ou teclado nativo.

A auditoria inicial de140campos e a ampla583/583 pertencem ao estágio anterior ao módulo novo. Não foram convertidas nesta revisão em prova do HTML alterado. O autor está executando validações dirigidas e reauditoria após estabilização; seus logs devem conservar hash/instante e resultado próprio. O revisor não repetiu a ampla nem atribuiu seu resultado antes de terminar.

A proteção por política de URL foi respeitada; não houve GUI nem contorno. Conforme a skill `design-ux`, aprovação visual exige artefato renderizado largo/estreito e juiz separado. Foco e `blur` no JSDOM comprovam os estadosDOM descritos, sem certificar ordem real de Tab/click/blur, rolagem/teclado nativos ou leitor de tela. O aceite visual e o objetivo integral do plano permanecem abertos.

Conclusão: correção funcional aprovada neste recorte de nomes/rascunho/foco DOM, com o achado inicial corrigido e rechecado; sem nova pendência importante reproduzida.
