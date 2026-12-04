# Execução — Caixa, passagem e Conferência

Escopo: etapa 3 de `docs/plano-de-ataque-ux-2026-10-23.md`. Tarefa principal: assumir turno, movimentar gaveta, contar, explicar diferenças e passar o caixa; gerente confere evidências e registra correções rastreáveis.

Ruling: continuar no checkout `codex/prototipo-investidores`, preservando alterações anteriores e a base v10.16. O usuário acompanha o HTML local; não agregar mudanças alheias em commit. Custo: a entrega depende do build local, cuja identidade será conferida no pacote.

Ruling: implementar esta frente em módulo/CSS próprios. A contagem gera um fechamento original preservado; correções da Conferência formam uma camada auditada e não reescrevem venda, extrato ou gaveta ativa. A interface deve declarar esse efeito. Custo: corrigir os eventos financeiros originais continua sendo trabalho do sistema real, sem simular uma integração inexistente.

Ruling: registros históricos sem turno/data completos permanecem identificados como legados; não inferir operador, data ou vínculo por proximidade de valor. Custo: não entram em relatórios filtrados por vínculos desconhecidos.

Pre-flight: Sales/PDV/App produzem pagamentos líquidos de troco → resumo de turno; MOV registra espécie/fiado/fornecedor → composição da gaveta; fechamento produz TU/SS.rec → Conferência e relatório; reabertura preserva C/K e recebe apenas fundo; correção altera somente controle da Conferência → relatório deve mostrar original e revisado.

## Tarefas e aceite

- [x] 1. Reproduzir mistura de bases e falhas de fiado; criar regressões das invariantes monetárias e permissões.
- [x] 2. Centralizar resumo por turno, identidade dos movimentos e relatório do mesmo recorte; redesenhar Caixa.
- [x] 3. Implementar contagem cega, revisão antes de confirmar, diferença justificada, fundo e abertura assistida; preservar comandas.
- [x] 4. Redesenhar fila/detalhe da Conferência; evidências, prévia de correção, motivo, estorno idempotente e original preservado.
- [x] 5. Build, suíte completa, revisão independente de código e interface renderizada larga/estreita/temas/teclado; corrigir bloqueadores.
- [x] 6. Atualizar plano/documentação, pacote e auditoria requisito por requisito.

Evidências em `validacao/caixa-*`, `validacao/conferencia-*` e `tests/cash-operations.test.cjs`. São 30 regressões específicas, com ciclos RED→GREEN para cancelamento de prévia, reabertura do movimento, origem da comanda herdada, fiado legado parcial e decisão de apuração. A revisão independente de código apontou dois P2, ambos corrigidos; a revisão visual reavaliou os três majors nos renders e aprovou sem blocker/major. Ver `docs/caixa-ux-2026-10-23.md` e `validacao/caixa-revisao-visual.md`.

A suíte completa e a identidade de entrega são registradas em `validacao/teste-final-caixa.txt` e `validacao/caixa-entrega-manifesto.json`. Os módulos posteriores presentes no checkout são preservados; esta etapa não certifica o aceite das frentes 4–10. Os minors visuais aceitos estão no parecer. Não houve commit agregado das alterações anteriores.

Verificação final do candidato congelado: **290/290 na suíte completa**, incluindo os **30 testes específicos** de Caixa. HTML e log identificados por SHA-256 no manifesto; a contagem é deste candidato, não de alterações posteriores no checkout.
