# Complementos da etapa 8 — revisão independente renderizada

Data: 24/10/2026. Revisão por agente que não implementou as telas, conforme `design-ux`. Este relatório cobre somente os percursos abaixo, não conclui a etapa 8 nem o plano.

## Método e evidências

Build servido em `http://127.0.0.1:8766/Fecho_ERP_v10_17.html`, anterior à integração de Navigation/RESFOCUS. O principal informou suíte 436/436 nesse build; a revisão visual não equivale à execução dessa suíte. Aba Chrome própria `1720140049`, sessão “🔎 Revisão complementos”, sem interferir nas abas do usuário. Viewports 1365×900 e 390×844. Tema escuro inicial do ERP; App do Cliente usa sua própria superfície clara.

As ações foram feitas pelos controles reais com CUA. Não houve execução de estado/fixtures/JS mutante na página. Leituras DOM se limitaram a foco e geometria. Usaram-se dados fictícios e confirmações locais da demonstração. Recarregar recompôs o cenário inicial ao final dos traces.

Capturas foram produzidas e exibidas inline nas chamadas CUA desta revisão. A API documentada retornou imagem inline/bytes, sem caminho de exportação local; portanto não há PNG/JPEG local nem link de arquivo inventado. A relação abaixo identifica os estados das capturas no histórico da revisão, não um pacote portátil de imagens.

| Referência | Capturas observadas |
|---|---|
| BASE-W | Primeiro carregamento largo: Painel Executivo padrão. |
| FID-W | Clientes; pontos de Carlos; revisão 20 pontos/R$10; cancelar e saldo 34 preservado; PDV total R$8 com benefício reservado; revisão de desfazer. |
| FID-N | Clientes inicial; revisão completa; PDV/comanda móvel; desfazer; saldo 34 e LOY1 devolvido na trilha. |
| EQ-W/N | Equipe padrão em ambas larguras; editar/cancelar; erro de nome; erro de motivo; Paula inativa com filtro mantido; lista longa dos 43 módulos do Gerente. |
| PAL-W | Dois pedidos legados padrão; registrar pedido por mesa; erro de recusa sem motivo; consulta de recusa. |
| PAL-N | App inicial; pedido da mesa 1; perfil Músico; revisão de marcar tocada; resultado Tocada no Palco e no App; Palco padrão após recarga. |
| DEL-W/N | Delivery padrão em ambas larguras; aceite de #7001; revisão de destinação; erro de motivo e de conferência física; consulta Cancelado; CMV estreito com rolagem própria e largo com evidência. |
| RES-W/N | Reservas padrão; assento bloqueado por capacidade desconhecida; erro de capacidade fracionária; configuração móvel; erro de data legada; revisão larga; PDV mesa 12/#446; retorno e filtros. |
| NAV-N | App rolado até o fim → Delivery com título e filtros fora da tela; geometria registrada. |
| FOCUS-N | Filtro de Reservas alterado por teclado; foco cai em BODY e Tab reinicia em Nova reserva. |

## Percursos executados

**Fidelidade.** Carlos tinha 34 pontos e comanda #444/mesa 3, mercadorias R$20, desconto manual R$2, total R$18. A revisão explicita 20 pontos → R$10, saldo 34→14 e total 18→8, preservando o desconto manual e excluindo serviço/gorjeta. Cancelar manteve 34. Aplicar mostrou reserva LOY1 e total R$8 no PDV. No estreito, desfazer retornou total/saldo e mostrou 34 pontos, LOY1 “Devolvido ao saldo” e motivo. Saldo legado e trilha rastreada aparecem distintos. Não se concluiu pagamento, cancelamento integral da comanda nem fidelidade pelo App neste trace.

**Equipe.** Busca Paula manteve o contexto. Editar nome e cancelar preservou o nome. Nome vazio e inativação sem motivo produziram erros visíveis com saída por cancelar. Inativar com motivo deixou Paula Inativo e ofereceu Ativar, conservando o filtro. O modal é curto e cabe nas larguras observadas. A validação concentra foco no erro geral; não se afirmou associação individual de erro aos campos. Exclusão, último gerente e vínculos históricos pertencem à revisão estática anterior, não foram certificados visualmente aqui.

**Palco.** Registro de “Trem das Onze revisão” por mesa 3 criou pedido #3. Recusar sem motivo mostrou erro; voltar não alterou; recusar com motivo exibiu motivo e responsável. No App, confirmar mesa 1 e pedir “Carinhoso revisão App” criou #4 com origem App. Perfil Músico exibiu somente Palco e permitiu confirmar Tocada com revisão identificando pedido/mesa. O App mostrou a mesma situação Tocada. Os textos deixam explícito que não há áudio nem integração externa. O resultado no App coube acima da navegação fixa na captura; não houve evidência de corte do resultado.

**Delivery cancelado.** #7001/iFood foi aceito pelos controles, com bruto R$50, taxa/comissão R$7,60, líquido R$42,40 e custo R$20,40. Cancelar a primeira revisão não alterou a situação. A confirmação vazia exigiu motivo; selecionar retorno das duas IPAs exigiu conferência física, além do reconhecimento da perda. Após confirmar: duas IPAs retornadas, dois chopps perdidos, custo de perda R$6,40; consulta Cancelado preservou premissas e afirmou ausência de venda/recebível. CMV mostrou “Delivery #7001 cancelado: 2 perdidos, custo R$6,40” na linha Chopp. Gaveta permaneceu R$150 no rodapé; não se inferiu conciliação contábil apenas desse rodapé. A tabela CMV estreita tem rolagem horizontal própria visível; não mostrou todas as colunas simultaneamente. Não se percorreu KDS, item produzido ou entrega antes do cancelamento neste trace.

**Reservas.** Família Almeida/6 pessoas não pôde sentar enquanto as capacidades estavam desconhecidas: revisão só oferecia voltar. Capacidade 1,5 foi recusada; cancelar preservou configuração. Configurou-se ficticiamente mesa 12=8 por controle. Sentar uma reserva legada exigiu reconhecimento da data. Cancelar a revisão manteve a reserva; confirmar com reconhecimento criou atendimento #446, mesa 12, seis pessoas, nome e origem Reserva no PDV, sem itens ou total. O retorno mostrou a reserva Sentada no filtro Hoje e a excluiu do filtro de legados. Não se concluiu criação/edição/cancelamento de reserva nem assento da fila neste trace.

## Achados priorizados deste build

| ID | Local e reprodução concreta | Severidade | Efeito / correção proposta | Estado |
|---|---|---|---|---|
| RES-FOCUS-01 | Reservas, 390: focar filtro `resv-date`; Home/Return para Todas; a atualização substitui os controles; activeElement passa a BODY. Próximo Tab vai a Nova reserva, em vez de Limpar busca e filtro. | Major | Interrompe sequência de teclado e perde referência. Preservar controles DOM e atualizar somente resultados. | Corrigido no recheck largo e estreito descrito abaixo. |
| NAV-POS-01 | App no fim da rolagem → menu Delivery: `main.scrollTop` 1524 no App e 782 (máximo) em Delivery; título Delivery fica em y=-553…-524. Totais, premissas e filtros não aparecem na entrada. Também observado ao entrar em Equipe após rolar Clientes. | Major | Nova tarefa abre no fim do destino e esconde contexto/ações. Nova entrada deve iniciar no topo; retorno explícito deve restaurar origem. | Corrigido nos traces de nova entrada/retorno descritos abaixo. |
| EQ-MIN-01 | Equipe, cartão Gerente no estreito: 43 módulos por extenso antes dos botões. | Minor | Ações ficam distantes do nome/estado. Recolher permissões detalhadas, mantendo identificação e ações visíveis. | Melhoria diferida; não bloqueia os percursos observados. |
| PAL-MIN-01 | App: entrada e estado de música ficam após cardápio e controles demonstrativos, sem item na navegação Cardápio/Sacola/Pedidos/Conta. | Minor | Descoberta depende de rolar todo o App, e a posição junto de controles “fora do app” confunde a pertença. Dar acesso claro na superfície do cliente. | Melhoria diferida. |

## Nielsen e complementos — avaliação localizada

“Passa” abaixo significa apenas ausência de violação no percurso observado, não certificação geral de acessibilidade, regras de negócio ou todos os estados.

| Heurística | Resultado localizado | Severidade / ação |
|---|---|---|
| 1. Visibilidade do estado | Benefício reservado/devolvido, Paula inativa, pedido Tocada/Recusada, Delivery Cancelado e reserva Sentada ficaram visíveis. Na nova entrada Delivery, NAV-POS-01 esconde o contexto superior. | Major: corrigir posição da nova entrada. |
| 2. Correspondência com o mundo real | Pontos/R$, perda/retorno físico, mesa/capacidade e pedido de música usam termos reconhecíveis. Legado, simulação e ausência de áudio/integração explícitos. | Passa no recorte. |
| 3. Controle e liberdade | Cancelar revisões de benefício, equipe, perda Delivery e assento deixou saída clara; desfazer benefício mostrou devolução. Não se exerceu toda reversão posterior à confirmação. | Passa no recorte; limite explícito. |
| 4. Consistência e padrões | Controles e estados consistentes entre larguras; filtro Reservas quebra continuidade nativa de Tab (RES-FOCUS-01). | Major: preservar controles/foco. |
| 5. Prevenção de erros | Revisões identificam cliente/mesa/pedido/valores; assento exige capacidade e data legada; retorno Delivery exige conferência física. Erros impediram confirmação incompleta. | Passa nos erros ensaiados. |
| 6. Reconhecimento em vez de memória | Revisões exibem impactos e identidade. Música no App depende de descobrir conteúdo muito abaixo; 43 permissões competem com ações da Equipe. | Minors PAL-MIN-01 e EQ-MIN-01. |
| 7. Eficiência e flexibilidade | Busca da Equipe e filtros auxiliam. Perda de foco em Reservas e rolagem herdada repetem custo de recuperação. | Majors RES-FOCUS-01/NAV-POS-01. |
| 8. Minimalismo e hierarquia | Modais observados couberam; sem overflow global observado nas superfícies amostradas. Lista de 43 módulos do Gerente tem peso excessivo antes de ações. | Minor EQ-MIN-01. Não é auditoria de todas as tabelas/rotas. |
| 9. Diagnóstico e recuperação | Erros de motivo, nome, capacidade e conferência física foram legíveis e permitiram corrigir/cancelar. Foco de alguns erros vai ao bloco geral; não houve teste exaustivo de leitor de tela. | Passa no percurso; associação de campo é oportunidade de harmonização. |
| 10. Ajuda contextual | Fidelidade informa regra e legado; Delivery informa ausência de repasse/liquidação e efeito do cancelamento; Palco informa sem áudio; capacidade desconhecida orienta configuração. | Passa no recorte, com descoberta de música ainda minor. |
| Retorno / posição / foco | Retorno Reserva→PDV→Reservas conservou identidade/dados; posição de nova rota e filtro de teclado têm os dois majors registrados. | Reauditar correções. |
| Idempotência de confirmação | UI encerrou revisões e mostrou um resultado por confirmação normal. Não se simulou clique concorrente/reenvio ou falha transacional por UI. | Sem aceite visual de idempotência; evidência de harness está nos relatórios estáticos. |

## Limites e próximo passo

Sem alterações em implementação/testes. Os relatórios estáticos anteriores de Fidelidade, Equipe/Palco e cancelamento Delivery permanecem evidência separada. Esta sessão não certifica a etapa inteira, temas alternativos, integrações reais, todos os perfis, carga/importação, rollback ou concorrência.

## Reauditoria após Navigation e RESFOCUS

Executada após recarga do build integrado e novamente após o aviso de atualização posterior a 01:47 UTC. Não se atribui número de testes ou aceite amplo a esse novo build: a suíte geral estava em verificação pelo principal. Sem reexecutar os percursos de negócio anteriores.

| Prova / captura inline | Resultado observado | Decisão localizada |
|---|---|---|
| RESFIX-W/N | Nas duas larguras, selecionar legado, clicar no seletor, Home e Return para Todas conservou o foco no seletor. O Tab seguinte foi para “Limpar busca e filtro”, com contorno de foco visível na captura. Repetido no último build. | RES-FOCUS-01 corrigido para esse gesto real de teclado. |
| NAVFIX-N | App rolado ao fim, 1654 px; buscar Delivery no menu compacto e abrir. Delivery iniciou em `scrollTop=0`, título em y=284, totais e ação inicial visíveis. Voltar pelo controle restaurou App em 1654 px. Repetido no último build. | NAV-POS-01 corrigido no trace estreito. |
| NAVFIX-W | App rolado ao fim em 1205 px; buscar Equipe e abrir pela primeira vez. Equipe iniciou em `scrollTop=0`, título em y=77. Voltar restaurou App em 1205 px. Capturas da origem, entrada e retorno. | NAV-POS-01 corrigido no trace largo. |
| NAVMENU-N/W | Estado inicial largo com grupos; estreito com Atender agora/Gerir o negócio e Módulos e busca recolhido. Expandir levou foco à busca; limpar mostrou “43 destinos do perfil Gerente”. Busca por App, Delivery, Reservas e Equipe encontrou o destino; busca inexistente mostrou orientação para limpar. Capturas compactas abertas/recolhidas/sem resultado. | Sem bloqueio observado para localizar e abrir esses quatro destinos. Os 43 destinos não foram abertos individualmente. |
| NAVCONTEXT-N | Digitar nativamente Almeida em Buscar grupo e Tab aplicou o recorte de uma reserva. Refocar o campo, abrir menu, ir a Delivery e usar Voltar preservou Almeida e o resultado. O foco de retorno ficou no H2 Reservas, não em `resv-query`. | Novo minor NAV-FOCUS-02 abaixo; a busca aplicada foi preservada. |

**NAV-FOCUS-02 — minor, retorno pelo menu.** O campo de origem tem ID e estava focado antes de abrir o menu. Ao executar `go`, `remember()` captura o elemento ativo já na navegação; como ele está fora de `main`, grava foco nulo. O retorno cai no título pelo fallback. A correção dos majors de posição e seletor continua válida; fica uma diferença concreta perante a intenção de restaurar também foco de contexto. Guardar o último foco dentro de `main` antes de entrar na navegação permitiria retornar ao campo. Não se observou perda de dados nem impedimento da tarefa. Reportado ao principal.

Atualização da tabela Nielsen: os majors de estado/posição (1), consistência de teclado (4), eficiência (7) e posição de retorno foram resolvidos nos traces acima. Continuam os minors de divulgação da Equipe, descoberta de música no App e foco contextual. Sem aceite genérico da nova navegação, de perfis/rotas não exercidos ou da etapa 9 inteira.

Viewport restaurado ao padrão pelo recurso documentado, perfil Gerente preservado e menu compacto recolhido ao encerrar.

### Último recheck restrito — foco contextual corrigido

Após novo aviso do principal, recarregou-se o build com rastreamento de `focusin` de `main` e busca de Reservas por `input`. Repetiu-se somente o caso abaixo em 390×844 e 1365×900:

1. Abrir Reservas; digitar nativamente Almeida em Buscar grupo. O resultado passou imediatamente a uma reserva, mantendo o campo focado, antes de blur.
2. Pelo menu, buscar e abrir Delivery; usar “← Voltar à tela anterior”.
3. Retorno manteve Almeida, uma reserva e restaurou `document.activeElement.id === 'resv-query'` nas duas larguras. As capturas mostram contorno de foco no campo. **NAV-FOCUS-02 corrigido nesse trace.**
4. Selecionar legado, Home/Return para Todas e Tab continuou levando a “Limpar busca e filtro” nas duas larguras, com captura do foco final. **RES-FOCUS-01 permanece corrigido.**

Não se reabriu a exploração de negócio ou outras rotas. Os únicos minors restantes deste relatório são EQ-MIN-01 e PAL-MIN-01; não há major aberto nos percursos efetivamente rechecados. Não se inferiu suíte ampla verde. Viewport restaurado novamente; perfil Gerente mantido.
