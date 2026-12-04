# Revisão independente — teclado na cozinha

Data: 30/10/2026. Tarefa principal: selecionar e conferir um pedido no KDS, navegar entre etapas sem alterar dados e executar a ação indicada com Enter. Revisor separado da implementação, seguindo `design-ux`; sem executar testes, builds ou banco.

## Evidências

Inspecionadas as capturas frescas `mvp/.validation/kds-keyboard-default-{1440,390}.png`, `kds-keyboard-moved-{1440,390}.png` e `kds-keyboard-empty-{1440,390}.png`, além de `KitchenBoard.tsx`, `shared/kds-navigation.ts` e resultado aprovado `kds-keyboard-result.json`. As capturas mostram estado inicial, ação confirmada com foco acompanhando o pedido e colunas vazias. O ensaio do autor registra navegação, seleção por ID, permissões, atualização remota, voo pendente, conflito e replay sem duplicação; o revisor não repetiu essas interações.

Na rodada final, também inspecionados `kds-keyboard-remote-return.png`, o resultado de **07:21:26Z** e o trecho estendido do ensaio. O único minor anterior foi corrigido: `useLayoutEffect` sincroniza a etapa observada do pedido mesmo com foco fora do quadro, mas só reposiciona foco quando ele pertence ao quadro. O ensaio escolhe um pedido na fila, foca a aba Cozinha e faz outro operador iniciar preparo, marcar pronto e confirmar entrega; exige ausência de seleção, referência de entrada em Pronto para servir e foco preservado na aba. A captura mostra a coluna Pronto realçada, nenhum cartão selecionado e o aviso de saída do pedido. O revisor não executou o ensaio.

| Heurística | Achado localizado | Severidade | Ajuste |
|---|---|---|---|
| Visibilidade do estado | Passa: etapa/contagem visíveis; cartão selecionado tem fundo e borda; botão focado mostra a ação e Enter. Status identifica mesa/comanda/etapa. | — | Nenhum. |
| Correspondência com mundo real | Passa: Na fila, Em preparo, Pronto para servir e verbos de ação são concretos; setas são apresentadas como navegação. | — | Nenhum. |
| Controle e liberdade | Passa: navegação não executa operação; após saída do quadro não se seleciona outro pedido automaticamente. Uma operação real exige ação deliberada. | — | Nenhum. |
| Consistência | Passa: mesmas colunas, cartões e botões servem teclado/mouse; Enter refere-se ao verbo já visível. | — | Nenhum. |
| Prevenção de erros | Passa no escopo: seleção por identidade; Enter mantido e voo bloqueados; código conserva permissões e versão esperada. Ensaio registra conflitos e replay. | — | Nenhum. |
| Reconhecimento | Passa: atalhos estão expostos, quantidade/observação permanecem no cartão e o título mantém mesa/comanda. | — | Nenhum. |
| Eficiência | Passa: Tab entra no quadro, setas/Home/End evitam percorrer todos os botões; cartão selecionado fica inteiro em 390 px após mover etapa. | — | Nenhum. |
| Minimalismo | Passa: ajuda curta acima do quadro; seleção não adiciona selo que altere geometria nem controles duplicados. | — | Nenhum. |
| Recuperação e orientação | Passa após correção: a última etapa observada é conservada; remoção remota retira a seleção e mantém o ponto de entrada em Pronto, sem roubar foco da aba nem selecionar outro pedido. | — | Minor anterior resolvido e coberto pelo ensaio estendido. |
| Ajuda | Passa: legendas de setas/Enter/Home/End permitem descobrir o fluxo sem manual. Colunas vazias explicam que não há pedidos. | — | Nenhum. |

**Parecer final: aprovado no escopo visual/teclado, zero bloqueadores, zero majors e nenhum minor aberto nesta revisão.** As capturas estreitas demonstram cartão/ação selecionados acessíveis com rolagem horizontal, sem rolagem global da página. Não é aceite de equipamentos físicos nem do piloto operacional.
