# Revisão independente — lançamento de produtos

## Estado atual — rodada 2 aprovada

Reavaliadas as novas capturas `order-entry-quick-draft-{1440,390}.png`, `order-entry-default-390.png` e `order-entry-picker-selected.png`, juntamente com o código alterado e `order-entry-result.json` de 06:46:47Z. Não foram executados testes pelo revisor.

As duas falhas majors da rodada 1 foram corrigidas: o rascunho começa no topo dos resultados da comanda, com os dois lançamentos e a observação “Sem gelo” visíveis em 390×844; a observação agora também aparece na revisão de 1440×900. A mensagem especifica “enviar todo o rascunho (2 lançamentos)”, e F3 está inline. O código confirma que adicionar recoloca apenas o painel de resultados no topo. O botão de enviar junto ao campo permanece visível na tela estreita, embora o botão redundante ao fim do rascunho possa exigir rolagem.

| Heurística | Avaliação atual | Severidade | Ajuste |
|---|---|---|---|
| Visibilidade do estado | Passa: status distingue adição de envio, rascunho e observação estão visíveis nas duas larguras. | — | Nenhum. |
| Correspondência com mundo real | Passa: a confirmação informa todo o rascunho e conta lançamentos, sem chamar linhas de unidades. | — | Nenhum. |
| Controle e liberdade | Passa: Remover acompanha cada linha; Cancelar/X no modal e botão explícito de envio. | — | Nenhum. |
| Consistência | Passa: badges F2/F3 compactos e padrões de tarefa preservados. | — | Nenhum. |
| Prevenção de erros | Passa no escopo: observações permitem distinguir linhas iguais; estado armado e envio têm indicação explícita. Resultado técnico registra proteção de auto-repeat e envio único. | — | Nenhum. |
| Reconhecimento | Passa: produtos exibem código, nome e preço/unidade; rascunho mostra quantidade/nome/nota. | — | Nenhum. |
| Eficiência | Passa: F2/F3 visíveis; fluxo rápido mantém revisão próxima e permite refinar pela busca fixa. | — | Nenhum. |
| Minimalismo | Passa: instrução curta no contexto, sem nova janela intermediária de confirmação. | — | Nenhum. |
| Recuperação de erros | Nenhuma nova violação encontrada. Resultado técnico registra código inválido desarmando envio e recuperação sem duplicação; estado de erro não foi capturado nesta revisão visual. | — | Limite de evidência mantido. |
| Ajuda | Passa: exemplo quantidade*código e mensagem de segundo Enter descrevem claramente as duas etapas. | — | Nenhum. |

**Parecer atual: aprovado no escopo revisto, zero majors e zero bloqueadores abertos.** Para rascunhos longos, a lista continua rolável; não se exige que todos os lançamentos caibam simultaneamente na tela. Este parecer cobre o software renderizado, não operação em equipamento físico ou aceite do piloto.

## Rodada 1 — 30/10/2026

Escopo: buscar e selecionar produto, informar quantidade/observação, revisar rascunho e enviar à cozinha por botão ou segundo Enter. Revisor não implementou nem alterou a aplicação e não executou testes/banco. Foram vistas as capturas frescas `order-entry-default-{1440,390}`, `picker-{1440,390}`, `picker-scroll-{1440,390}`, `picker-selected` e `quick-draft-{1440,390}` em `mvp/.validation/`. O resultado automatizado `order-entry-result.json` registra aprovação técnica às 06:43:58Z; isso não substitui revisão de clareza visual.

| Heurística | Achado localizado | Severidade | Ajuste |
|---|---|---|---|
| Visibilidade do estado | No modo estreito, rascunho não aparece no viewport após adição, embora o segundo Enter já envie todos os itens. | Major | Colocar o rascunho no início da área de conteúdo da comanda, com ao menos a linha adicionada visível, sem esconder a confirmação de envio. |
| Correspondência com mundo real | Mensagem “2 item(ns)” conta linhas; há duas linhas de 2 UN no exemplo. Última adição e total a enviar ficam fáceis de confundir. | Minor | Especificar “todo o rascunho (2 lançamentos)” ou outro termo que distinga linhas de unidades. |
| Controle e liberdade | Modal tem Cancelar/X; rascunho tem Remover. Passa no escopo observado. | — | Preservar. |
| Consistência | Badge F3 vira linha inteira semelhante a campo, enquanto F2 é badge pequeno ao lado do texto. | Minor | Exibir F3 inline no rótulo. |
| Prevenção de erros | A observação “Sem gelo” preenchida no modal desaparece da revisão do rascunho. Duas linhas iguais tornam-se indistinguíveis antes do envio. `draft.map` exibe nome/quantidade e omite `i.note`. | Major | Mostrar observação junto de cada lançamento no rascunho para revisar e identificar qual remover. |
| Reconhecimento | Modal exibe código, nome, preço/unidade e produto selecionado; busca fica visível após rolar. Passa. | — | Preservar. |
| Eficiência | F2/F3 estão expostos e o status anuncia segundo Enter; após os ajustes de revisão, fluxo combina teclado e mouse adequadamente. | — | Reavaliar novas capturas. |
| Minimalismo | Modal mantém busca/lista/quantidade/nota e ações em regiões claras, sem excesso de instrução. Passa. | — | Preservar. |
| Recuperação de erros | Resultado técnico registra código inválido desarmando envio e resposta perdida recuperada sem duplicação. Capturas fornecidas não incluem o estado de erro. | — | Nenhum achado visual; limite de evidência registrado. |
| Ajuda | Exemplo quantidade*código e rótulos de atalho orientam no contexto; segundo Enter precisa explicitar que envia todo o rascunho. | Minor | Mesma correção da mensagem acima, sem acrescentar texto longo. |

**Parecer da rodada 1: corrigir dois majors antes de aprovar** — revisão do rascunho na tela estreita e observação ausente no rascunho. Não foram encontrados bloqueadores. Após alterar, recapturar os estados de rascunho em 1440/390 px e reavaliar; esta rodada permanece como histórico.
