# Revisão independente — busca de comandas

Data: 30/10/2026. Escopo: encontrar comanda aberta por cliente, número ou mesa, distinguir alternativas e abri-la para lançar produtos, ou cancelar a consulta preservando o trabalho de origem. Auditor separado da implementação, conforme `design-ux`; sem executar build, testes ou banco e sem editar a aplicação.

## Evidências inspecionadas

Capturas `mvp/.validation/order-search-default-{1440,390}.png`, `order-search-results-{1440,390}.png`, `order-search-scrolled.png` e `order-search-remote-closed.png`; código de `OrderBrowser.tsx` e `shared/order-search.ts`; resultado aprovado `order-search-result.json` e asserções do ensaio correspondente. As imagens mostram a primeira tela, busca numérica ambígua, lista rolada e encerramento remoto. O revisor não repetiu a jornada automatizada.

Na rodada final, também inspecionadas `order-search-empty-{1440,390}.png` e `order-search-selected-390.png`, com resultado atualizado de **07:58:12Z**. O vazio mantém campo, contagem zero e orientação para conferir nome/número/mesa. Depois de abrir uma comanda em 390 px, a busca fecha, o lançamento recebe foco e o rascunho volta a ficar visível; a asserção nova exige a linha dentro do viewport. O campo de abertura conserva “42”. Evidência visual complementar concluída sem alteração de produto solicitada.

| Heurística | Avaliação localizada | Severidade | Ajuste |
|---|---|---|---|
| Visibilidade do estado | Passa: consulta mantém o campo visível, mostra contagem e destaca uma alternativa; aviso explica saída remota da candidata. | — | Nenhum. |
| Correspondência com mundo real | Passa: cada resultado nomeia explicitamente Comanda # e Mesa, além do cliente; a consulta “7” pode mostrar #7 e Mesa 7 sem esconder a distinção. | — | Nenhum. |
| Controle e liberdade | Passa: Esc Voltar está exposto; código restaura origem/rolagem, e ensaio preserva valor do campo original. Buscar não troca a comanda aberta antes da confirmação. | — | Nenhum. |
| Consistência | Passa: F4 segue F2/F3 já apresentados; busca fica fora do contêiner rolável como os demais filtros. | — | Nenhum. |
| Prevenção de erros | Passa: nomes iguais aparecem acompanhados de número/mesa; seleção é por ID; encerramento remoto remove destaque sem escolher outro. Abrir desarma envio e Enter mantido não envia segundo comando, conforme ensaio. | — | Nenhum. |
| Reconhecimento | Passa: nomes nos cartões e nos resultados, indicação “Sem cliente identificado”, número/mesa explícitos e legenda de teclado. | — | Nenhum. |
| Eficiência | Passa: nome sem acentos, número exato/prefixos, setas e Enter; foco vai ao lançamento ao abrir. Em 390 px há resultados legíveis sem rolagem global. | — | Nenhum. |
| Minimalismo | Passa: filtro único substitui a grade durante consulta; metadados exibidos ajudam a distinguir alternativas sem informações financeiras do cliente. | — | Nenhum. |
| Recuperação de erros | Passa por capturas, código e ensaio: vazio explica como refinar; Enter sem candidata não muda a comanda; aviso de atualização remota exige nova escolha. | — | Nenhum. |
| Ajuda | Passa: placeholder apresenta nome/#comanda/mesa e legenda contextual explica selecionar, abrir e voltar. | — | Nenhum. |

**Parecer final: aprovado no escopo revisto, sem majors, bloqueadores ou minors abertos.** A atualização de API informa o nome vinculado à comanda para o garçom, e o ensaio verifica `customers: []`; não foi feita uma auditoria ampla de autorização nesta revisão. Não é aceite de equipamentos físicos ou do piloto operacional.
