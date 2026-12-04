# Revisão independente de usabilidade — área fixa, abas e tarefas

## Rodada 4 — parecer final em 30/10/2026

**Aprovada no escopo desta revisão: 9 heurísticas passam, 1 minor visual, nenhum major ou blocker remanescente confirmado.** Todos os achados major das rodadas anteriores estão encerrados por evidência atual. As rodadas 1–3 abaixo são histórico, não pendências abertas.

O resultado da jornada real registra `passed: true` em **05:58:06Z**. Nesta rodada foram reabertas as capturas atualizadas de descarte de recebimento, envio pendente, recebimento narrow e shell 900. Foram conferidos os trechos atuais de `PaymentDialog.tsx`, `Workspace.tsx` e do ensaio. O juiz não executou build, servidor ou teste; não acessou banco e alterou somente este relatório.

**Major da rodada 3 encerrado:** `desktop-workspace-payment-exit-review.png` agora mostra Confirmar recebimento desabilitado enquanto a decisão de descarte está aberta. A fonte aplica `inert={discard}` ao formulário, inclui `discard` no bloqueio do botão e recusa submissão nessa condição. O corpo de `TaskWindow` também fica inerte durante a guarda. O ensaio atual verifica botão desabilitado e atributo inert antes de continuar a tarefa; a execução aprovada confirma essas asserções. Continuar/Descartar permanecem visíveis e acessíveis na confirmação. O estado pendente mantém feedback explícito e bloqueio de envio na imagem atual.

| Heurística | Resultado final e evidência localizada | Severidade | Continuidade |
|---|---|---|---|
| 1. Visibilidade do estado | Passa. Aba, conexão, turno, total/falta/troco e status de espera explícito; captura pending mostra a confirmação desabilitada. | — | Manter. |
| 2. Correspondência com o mundo real | Passa. Identidade de mesa/comanda, reais e nomes de ações ligados à operação. | — | Manter. |
| 3. Controle e liberdade | Passa. Cancelar/Voltar/Escape/X usam guarda de edição; Continuar preserva dados, descarte é explícito e retorno ao iniciador é exercitado no cadastro. | — | Manter. |
| 4. Consistência e padrões | Passa. Cabeçalho corrigido, abas e tarefas distinguíveis, padrão de saída unificado. A captura 900 final conserva Trocar operador integralmente visível. | — | Manter. |
| 5. Prevenção de erros | Passa. Confirmação de descarte torna a tarefa original inerte; envio fica desabilitado e é recusado pelo handler. Proteções financeiras existentes foram preservadas. | — | Manter a regressão de inert/desabilitado. |
| 6. Reconhecimento em vez de memória | Minor visual. A imagem narrow ainda termina em Dinheiro sem trilho/thumb ou campo seguinte visível, embora exista região local rolável; não foi confirmado bloqueio de acesso. | Minor | Verificar pista de rolagem no runtime alvo ou acrescentar indicação discreta de continuação. |
| 7. Flexibilidade e eficiência | Passa no escopo exercitado: busca, seleção e campos preservados entre abas; navegação por setas/Home/End implementada, Right/End exercitados. | — | Evidência específica de scrollTop permanece complementar. |
| 8. Estética e minimalismo | Passa. Identidade verde/creme, cabeçalho compacto e tarefa como superfície principal; rodapé de ações alcançável nas capturas estreitas. | — | Manter. |
| 9. Diagnóstico e recuperação | Passa pela implementação/trace observadas. Erros locais, guarda de versão e consulta de pendência têm rota de recuperação. | — | Captura de conflito real seria evidência adicional, não achado confirmado. |
| 10. Ajuda e documentação | Passa. Ajuda curta junto à regra; confirmação de saída esclarece pagamentos externos e pedido pendente. | — | Manter. |

A única melhoria aberta é a pista visual de continuação da rolagem do recebimento estreito, sem impedir este aceite. Limites desta avaliação: não houve exploração independente do teclado virtual, nome comprido/offline, ciclo completo de foco ou posição `scrollTop`; não se extrapola a jornada de dinheiro para uma nova certificação de todos os cenários financeiros. As evidências atuais sustentam a moldura fixa, consultas persistentes em abas e tarefas/confirmações em janelas dentro do escopo auditado.

## Rodada 3 — histórico, substituído pelo parecer final acima

Revisão da execução aprovada em **05:39:55Z**. Foram abertas as novas capturas `desktop-workspace-payment-exit-review.png` e `desktop-workspace-payment-pending.png`, além das imagens finais de recebimento narrow, Salão inicial narrow e shell 900. O script atual retém a requisição antes da API, captura o estado em andamento, libera a requisição e confere uma única venda. Voltar/Escape e continuidade com valor preservado também são exercitados.

O feedback de envio está agora **corrigido e comprovado visualmente**: a imagem pending mostra “Aguarde a confirmação do servidor…” e Confirmar recebimento desabilitado. O cabeçalho permanece corrigido; os majors originais continuam resolvidos.

**Um novo major foi revelado pelo estado de descarte agora disponível:** na imagem exit-review, a confirmação amarela “Descartar os dados deste recebimento?” está aberta com Continuar/Descartar, mas o botão verde **Confirmar recebimento continua ativo no rodapé**. Em `PaymentDialog.tsx`, `discard` não bloqueia o formulário nem compõe a condição de `disabled` do envio. Assim, a pessoa pode concluir um recebimento enquanto a decisão de sair/descartar ainda está pendente. É uma decisão financeira concorrente com a confirmação de saída. O estado original da tarefa deve permanecer inerte ou desabilitado enquanto essa confirmação estiver aberta, mantendo operáveis as opções da própria confirmação.

### Placar atual

**8 passam, 1 violação major, 1 minor; nenhum blocker confirmado.** O parecer atual pede resolver a concorrência de ações durante descarte antes do aceite final.

| Heurística | Achado no artefato final | Severidade | Correção |
|---|---|---|---|
| 1. Visibilidade do estado | Passa. Captura pending comprova feedback de envio e confirmação desabilitada durante espera. | — | Manter. |
| 2. Correspondência com o mundo real | Passa. Mesa, comanda, turno, valores e meios continuam explícitos. | — | Manter. |
| 3. Controle e liberdade | Passa quanto às rotas de saída. Voltar/Escape pedem decisão e Continuar preserva valor. Há conflito de prevenção registrado em #5. | — | Manter dados e foco ao retomar. |
| 4. Consistência e padrões | Passa. Cabeçalho cabe em 900/390px, abas seguem distintas de tarefas e saídas compartilham guarda. | — | Manter. |
| 5. Prevenção de erros | Violação. Em `payment-exit-review.png`, Confirmar recebimento segue habilitado enquanto a decisão de descartar está aberta; fonte permite envio com `discard=true`. | Major | Bloquear interação com campos/ações originais durante confirmação de descarte. Deixar apenas Continuar/Descartar e saída coerente acessíveis; testar que não há envio antes de resolver essa decisão. |
| 6. Reconhecimento em vez de memória | Minor. Trilho/thumb de rolagem ainda não aparece na imagem narrow; meios abaixo de Dinheiro não têm pista persistente de continuação. Não há bloqueio confirmado de acesso. | Minor | Validar trilho no runtime alvo ou acrescentar pista discreta. |
| 7. Flexibilidade e eficiência | Passa no escopo da trace: persistência de consulta/campo e teclado das abas. | — | Continua sem prova específica de scrollTop. |
| 8. Estética e minimalismo | Passa. Marca e hierarquia preservadas, moldura compacta, ações visíveis. | — | Manter. |
| 9. Diagnóstico e recuperação | Passa por fonte/trace, inclusive aviso de consulta de pendência durante espera. | — | Erro/conflito real ainda não tem captura nesta coleção. |
| 10. Ajuda e documentação | Passa. Aviso de saída explica pagamentos externos e pendência no contexto adequado. | — | Manter. |

Nenhum build, servidor ou teste foi executado pelo juiz. Somente este relatório foi alterado.

## Rodada 2 — histórico, substituído pelo parecer acima

**Sem blocker ou major remanescente confirmado no escopo revisado.** Os dois grupos major da rodada anterior estão corrigidos nas imagens atuais e na implementação inspecionada. A revisão apoia o aceite da estrutura híbrida com duas melhorias minor ainda abertas. O histórico da rodada 1 abaixo permanece para rastreabilidade; seus achados resolvidos não são pendências atuais.

Evidência: o resultado atualizado registra `passed: true` em **05:30:01Z**. Foram reabertas as nove imagens de mesmos nomes, incluindo Salão padrão após login nas duas larguras, cadastro, recebimento e Equipe em 1440/900/390px. Foram relidos `Workspace.tsx`, `CustomerManagement.tsx`, `PaymentDialog.tsx`, `desktop.css`, os trechos de `main.tsx` e o ensaio atualizado. O juiz não executou testes nem alterou a aplicação.

**Confirmações desta rodada:**

- `initial-wide/narrow` agora mostram Salão autenticado, sem seleção manual de mesa; a lacuna de estado inicial foi encerrada.
- Em `shell-900.png` e `shell-390.png`, identidade, conexão e Trocar operador cabem no cabeçalho e o botão não cruza a barra de abas. Em 390px, nome e botão dividem a segunda linha; a barra de abas começa abaixo. A trace inclui `toBeInViewport()` para Trocar operador em todas as áreas/larguras. A comprovação visual complementa essa asserção, que isoladamente não detecta toda sobreposição.
- `WindowContext.cancel` usa `requestClose`; `WindowCancel` substitui o fechamento direto de cliente/recebimento de fiado. O ensaio de cliente editado agora exige Descartar antes de fechar e confere retorno do foco. Escape/X e Cancelar usam a mesma regra.
- Recebimento possui X visível, Escape/Voltar/X passam por `requestClose`, e o aviso de descarte distingue dados locais de pagamentos externos. O script atual contém exercício de Voltar, Continuar com valor preservado e Escape. A imagem adicional `desktop-workspace-payment-exit-review.png` referenciada pelo script **não estava disponível no momento desta revisão**; portanto, não se afirma inspeção visual desse estado expandido nem que esse trecho já estava na execução de 05:30:01Z.

### Re-score de Nielsen

Placar atual: **8 passam, 2 violações minor, 0 major, 0 blocker**. Passa refere-se ao escopo e às evidências descritas, não a uma certificação completa de todos os fluxos.

| Heurística | Achado atual localizado | Severidade | Correção/continuidade |
|---|---|---|---|
| 1. Visibilidade do estado | Passa nas janelas `TaskWindow`, que exibem “Aguarde a confirmação do servidor…” via `busy`. Minor residual em `PaymentDialog`: não consome esse contexto nem apresenta status próprio de envio; o botão continua apenas desabilitado. | Minor | Aplicar feedback de confirmação em andamento também ao recebimento, distinguindo espera de pendência/erro. |
| 2. Correspondência com o mundo real | Passa. Mesa, comanda, turno, valores em reais e rótulos das ações continuam explícitos nas imagens atualizadas. | — | Manter. |
| 3. Controle e liberdade | Passa. Rotas de cancelamento compartilham proteção de alteração; cadastro editado requer decisão e volta ao iniciador. Recebimento também possui guarda e opção de continuar com dados preservados por código. | — | Complementar evidência visual da confirmação de saída em 390px; conferir foco após Continuar no recebimento. |
| 4. Consistência e padrões | Passa. Rotas de fechamento unificadas e X no recebimento. Cabeçalho corrigido em 900/390px; abas e janela permanecem visualmente distintas. | — | Preservar os limites do cabeçalho nas regressões. |
| 5. Prevenção de erros | Passa. Proteções de versão/turno/idempotência preservadas; cancelamento não descarta silenciosamente a edição pelas rotas anteriores. | — | Manter regressões financeiras existentes. |
| 6. Reconhecimento em vez de memória | Minor residual. O CSS pede scrollbar permanente em `.payment-fields`, mas a captura narrow ainda não mostra trilho/thumb ou campo seguinte. O conteúdo termina visualmente em Dinheiro; Cartão/PIX/Fiado dependem de descobrir a rolagem interna. | Minor | Validar no runtime alvo se o trilho realmente aparece ou acrescentar pista discreta de continuação. Capturar alcance do último campo. Não classificado como bloqueio: overflow local permanece disponível. |
| 7. Flexibilidade e eficiência | Passa. Persistência de busca/seleção/campo e teclado de abas continuam exercitados. | — | Resta evidência específica de preservação de `scrollTop` ao alternar abas. |
| 8. Estética e minimalismo | Passa. Identidade preservada; cabeçalho compacto agora comporta ações sem competir com a tarefa. Ações de janela ficam acessíveis. | — | Manter. |
| 9. Diagnóstico e recuperação | Passa pela implementação e trace disponíveis. Erros na janela, versão desatualizada e pedido pendente continuam com rotas de recuperação. | — | Falta captura de um erro/conflito real; limite de evidência preservado da rodada 1. |
| 10. Ajuda e documentação | Passa. Regras permanecem locais. O novo texto de saída do recebimento esclarece o efeito sobre equipamento externo e pedido pendente. | — | Manter o aviso dentro da decisão de saída. |

### Pendências de baixa severidade e limites

1. **Minor:** feedback de envio no recebimento, além do feedback já introduzido em `TaskWindow`.
2. **Minor:** pista de continuação que seja efetivamente visível na imagem/runtime de recebimento estreito.
3. **Evidência complementar:** conferir o estado expandido de descarte de recebimento em 390px, último campo da rolagem, scroll-position restore e foco/Tab completo. Os testes de dinheiro e dimensões não comprovam por si sós todas essas propriedades. Teclado virtual, nome muito longo e conexão offline não aparecem nesta coleção.

## Rodada 1 — histórico, substituído pelo parecer acima

Data: 30/10/2026. Método: `design-ux`, aplicado por juiz que não implementou a interface. Parecer desta rodada: **corrigir os dois achados major e repetir a revisão antes do aceite**. Não foi encontrado blocker de conclusão de recebimento no caminho exercitado.

## Tarefas e evidência examinada

Tarefas: consultar mesas/clientes sem perder contexto ao trocar de aba; cadastrar/editar em janela; cancelar sem perder dados por uma rota inesperada; receber e encerrar uma comanda; operar com moldura fixa em 1440×900, 900×700 e 390×844.

Foram abertas e inspecionadas visualmente todas estas imagens reais em `mvp/.validation/`: `desktop-workspace-initial-wide.png`, `desktop-workspace-initial-narrow.png`, `desktop-workspace-client-task-wide.png`, `desktop-workspace-client-task-narrow.png`, `desktop-workspace-payment-wide.png`, `desktop-workspace-payment-narrow.png`, `desktop-workspace-shell-1440.png`, `desktop-workspace-shell-900.png` e `desktop-workspace-shell-390.png`.

Também foram lidos o contrato `desktop-abas-janelas-2026-10-30.md`, o ensaio `mvp/scripts/desktop-workspace-smoke.ts`, o resultado `desktop-workspace-result.json` de 05:22:58Z e os componentes/CSS que explicam as interações. O resultado registra êxito; a trace exercita preservação de busca/seleção/campo, Escape/continuar, restauração do foco de Novo cliente, confirmação financeira com uma venda no banco de teste e teclado das abas. O juiz não executou servidor, build ou teste e não acessou o banco de trabalho.

**Lacuna de evidência:** as duas imagens chamadas `initial` mostram o formulário de login com Entrar desabilitado, ainda durante autenticação. Não mostram o estado inicial autenticado. No script, a captura vem imediatamente depois do clique em Entrar e antes da espera pelo tablist. Recapturar após aguardar a área e a carga inicial, sem selecionar uma aba/mesa manualmente. A passagem do ensaio não corrige esta lacuna nem garante que todo controle está dentro da moldura: `fixed()` verifica dimensões do documento, não os limites dos controles.

## Placar de Nielsen

Resultado: 6 heurísticas passam no escopo observado; 4 apresentam violação (duas major, duas minor). A mesma causa pode afetar mais de uma heurística; existem dois grupos de correção major, não quatro falhas independentes.

| Heurística | Resultado e achado localizado | Severidade | Correção concreta |
|---|---|---|---|
| 1. Visibilidade do estado | Violação parcial. Aba ativa, conexão, total/falta/troco e turno ficam legíveis. Ao enviar, os botões mantêm o mesmo rótulo e apenas ficam desabilitados; não há indicação explícita de andamento no botão de confirmação (`PaymentDialog.tsx:243`, `main.tsx`, `busy`). | Minor | Durante requisição, usar texto como “Confirmando…” e status acessível; preservar resultado/erro após resposta. Não confundir indisponibilidade com espera. |
| 2. Correspondência com o mundo real | Passa. “Mesa 7 · Comanda #1”, “Novo cliente”, reais, turno e meios de pagamento usam linguagem da operação; a janela identifica o objeto da confirmação. | — | Manter essas identidades visíveis durante a tarefa. |
| 3. Controle e liberdade | Violação. Escape/X de Novo cliente pedem decisão após edição, mas “Cancelar edição” fecha imediatamente e perde o nome preenchido; a trace confirma esse comportamento. O Cancelar genérico também contorna a proteção (`Workspace.tsx:166`, `CustomerManagement.tsx:192`). Recebimento fecha diretamente em Escape/Voltar, perdendo a divisão preenchida (`PaymentDialog.tsx:85`, `:240`). | Major | Aplicar a mesma verificação de alteração a todas as rotas de saída. Ao haver dados alterados, oferecer Continuar/Descartar e preservar os campos ao continuar. Encerrar diretamente somente após sucesso ou descarte explícito. |
| 4. Consistência e padrões | Violação. O padrão de proteção muda entre X/Escape e botão de cancelamento, e entre a janela de cliente e a de recebimento. Além disso, o cabeçalho não se adapta à quebra de linha em 900/390px: Trocar operador fica atrás das abas, com identidade parcialmente cortada (`shell-900.png`, `shell-390.png`). | Major | Unificar saída de janelas. Reorganizar identidade/conexão/troca de operador dentro da altura real do cabeçalho; remover o conflito entre wrap de `style.css:410` e linhas fixas de `desktop.css:11`/`:511`. |
| 5. Prevenção de erros | Passa no fluxo financeiro exercitado. Recebimento exibe turno/total e usa versão, bloqueio, validação do fiado/referências e confirmação externa condicional; o comando mantém identidade para tentativa pendente (`main.tsx`, `PaymentDialog.tsx`). O problema de descarte já está registrado em #3. | — | Preservar as proteções financeiras. A trace desta rodada cobre dinheiro; não constitui nova prova de todos os conflitos ou reenvios. |
| 6. Reconhecimento em vez de memória | Violação. No recebimento a 390px, a região central termina após Dinheiro, enquanto Cartão/PIX/Fiado ficam abaixo da dobra sem pista persistente de continuação visível (`payment-narrow.png`). A rolagem existe em `.payment-fields`; não é um bloqueio confirmado. | Minor | Dar pista discreta de continuação/rolagem ou fazer o início do campo seguinte aparecer. Verificar alcance do último campo com mouse/toque/teclado; evitar texto de instrução longo. |
| 7. Flexibilidade e eficiência | Passa. Abas persistentes preservam consulta e texto; ArrowRight/End são exercitados e o tablist possui roving tabindex e Home/Left. Painéis têm rolagem local. | — | Acrescentar evidência de preservação da posição de rolagem; a trace atual valida busca/seleção/campo, mas não scrollTop. |
| 8. Estética e minimalismo | Passa. Marca verde/creme preservada, moldura compacta, destaque claro para aba ativa e tarefa. Em desktop os campos da janela de cadastro ocupam o início e as ações ficam fixas embaixo. | — | Manter a hierarquia e identidade ao corrigir o cabeçalho. |
| 9. Diagnóstico e recuperação | Passa por inspeção de implementação, com limite de evidência visual. `TaskWindow` leva o erro à janela em uso; recebimento inclui erro/conflito e rota de volta; aviso de pedido pendente oferece consulta da identidade original na aplicação. | — | Recapturar um erro real/conflito dentro da janela na próxima rodada. Não há imagem de erro entre as nove examinadas. |
| 10. Ajuda e documentação | Passa. Textos locais explicam limite, turno e confirmação externa, junto à ação. O usuário não depende de uma introdução extensa para diferenciar abas e tarefas. | — | Manter ajuda curta, associada à regra do campo/tarefa. |

## Correções prioritárias e aceite da próxima rodada

1. **Major — cabeçalho e troca de operador.** Em 900px, a conexão ocupa a primeira linha, o nome cai para baixo do limite de 58px e o botão fica oculto sob as abas. Em 390px, o botão começa junto do limite de 70px e é coberto pela barra de abas. Deve caber integralmente, ser clicável e não sobrepor abas em ambas as larguras, inclusive com nome comprido e estado offline. A moldura fixa não deve ser obtida cortando um controle de sessão.
2. **Major — saída consistente sem perda inesperada.** Fazer Cancelar, Voltar, Escape e X seguirem a decisão de descarte quando a tarefa mudou. Exercitar cliente e recebimento com valores preenchidos; Continuar deve preservar valores/foco, Descartar deve fechar e devolver foco ao iniciador. O atual teste que espera fechar diretamente o cadastro editado precisa refletir o contrato pretendido.
3. **Evidência necessária.** Aguardar o estado autenticado antes das capturas iniciais. Capturar Salão padrão nas duas larguras e o descarte/erro dentro da janela. Estender a verificação de moldura aos limites dos controles do cabeçalho e ao alcance dos campos finais; `scrollHeight <= innerHeight` sozinho não detecta recortes por `overflow:hidden`.
4. **Minor — sinais de atividade e continuação.** Dar feedback durante envio e pista de continuação na área rolável de recebimento estreita.

## Interações adicionais e limites

- **Moldura/rolagem:** a evidência apoia ausência de rolagem do documento, botões de tarefa/recebimento visíveis embaixo e rolagem interna declarada. Não foi confirmado bloqueio de acesso a Cartão/PIX/Fiado; faltou exercitar e capturar o fim dessa rolagem. A cozinha tem trilho horizontal local em tela estreita por CSS, mas não há captura da sua operação nesta coleção.
- **Modal/foco:** o uso de `dialog.showModal()` fornece fundo inerte e modal nativo. A trace prova restauração para Novo cliente e Escape/continuar. Não prova ciclo completo de Tab/Shift+Tab, retorno do foco após recebimento nem comportamento com teclado virtual aberto.
- **Abas:** a aba Equipe fica ativa e legível em 390px após deslocamento horizontal. O trilho permite navegar; um teste adicional de posição de consulta ao voltar evita regressões de contexto.
- **Finanças/idempotência:** o caminho observado cria uma única venda e mantém a confirmação no turno. Não se extrapola desse teste de dinheiro uma nova garantia para rede interrompida, cartão, PIX ou conflito; preservam-se as verificações de domínio já existentes.

Este parecer exige nova inspeção dos artefatos corrigidos. Não considerar um achado resolvido somente pela descrição da alteração.
