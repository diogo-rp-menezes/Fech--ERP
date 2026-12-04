# Revisão independente — filtros fixos

Data: 30/10/2026. Escopo: localizar produtos/clientes/fiados e refinar a consulta depois de rolar os resultados; alterar a data da conferência. Revisão por agente que não implementou a mudança, conforme `design-ux`.

Foram inspecionadas as capturas frescas `mvp/.validation/fixed-filters-default-{1440,390}.png`, as quatro áreas após rolagem em 1440 e 390 pixels, e as medições em `fixed-filters-result.json` (também 900 pixels). Não foram executados builds, testes ou alterações no banco pelo revisor. As imagens mostram dados de ensaio; as medições registram que os quatro campos mantêm exatamente a mesma coordenada vertical antes/depois da rolagem nas três larguras. A execução do autor também verificou busca e seleção após rolar; essa interação não foi repetida pelo revisor.

| Heurística | Achado localizado | Severidade | Ajuste |
|---|---|---|---|
| Visibilidade do estado | Passa: filtros e valores continuam visíveis; seleção e abas mantêm indicação. | — | Nenhum neste escopo. |
| Correspondência com o mundo real | Passa: rótulos Buscar produtos/clientes/fiados e Data operacional descrevem a consulta. | — | Nenhum. |
| Controle e liberdade | Passa no escopo visual: campo permanece acessível para refinar ou limpar sem voltar ao topo. | — | Nenhum. |
| Consistência | Passa: os três painéis separam filtro e resultados com o mesmo padrão; a data fica na barra da Gestão. | — | Nenhum. |
| Prevenção de erros | Passa no escopo: filtro não sobrepõe nem encobre ações da primeira linha; cabeçalho fica fora da lista. | — | Nenhum. |
| Reconhecimento | Passa: rótulos persistentes acima dos campos e divisor identificam filtro e resultados. | — | Nenhum. |
| Eficiência | Em 390×844, Clientes e Receber fiado oferecem respectivamente 145 e 126 px de resultados: cabe um cartão completo, mas comparar vários exige mais rolagem. O filtro permanece operável e não há impedimento de tarefa. | Minor | Em polimento futuro, considerar reduzir espaço dos controles superiores na tela estreita; preservar os alvos de toque. |
| Minimalismo | Passa: nenhuma nova instrução ou controle foi adicionado para explicar a rolagem. | — | Nenhum. |
| Recuperação de erros | Nenhuma nova falha visível nesta consulta; recuperação financeira e erros de servidor ficam fora deste ajuste. | — | Nenhum neste escopo. |
| Ajuda | Passa: a separação visual explica o comportamento sem depender de documentação. | — | Nenhum. |

**Parecer: aprovado para este escopo, zero bloqueadores e zero majors.** A única observação é densidade menor da lista no modo estreito, sem obstrução do filtro nem do cartão visível. Não constitui aceite de todo o aplicativo ou de equipamentos físicos.
