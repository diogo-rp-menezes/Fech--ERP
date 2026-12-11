# Revisão independente — cadastros, cardápio e horários

Data: 24/10/2026. Aplicação de `design-ux` por revisor separado do implementador. Recorte: produtos, clientes, fornecedores, Engenharia de Cardápio e Preços por Horário. Não é aceite integral da etapa 8.

## Base e método

Leitura de `src/catalog-operations.js`, `src/menu-simulator.js`, `src/price-schedules.js`, testes de cadastros, plano principal e `docs/cadastros-execucao-2026-10-24.md`. Não houve alteração de implementação.

UI real no Chrome, aba dedicada em `http://127.0.0.1:8765/Fecho_ERP_v10_17.html`; nenhuma interação com a aba Player do usuário. Viewports 1365×900 e 390×844 definidos pela capacidade documentada do navegador. Estado padrão observado após carga, navegação exclusivamente por controles da UI. Reload adicional após aviso do build de endurecimento de reset/carga. Não houve execução de `S`, funções da aplicação ou JavaScript mutante por `evaluate`; leitura geométrica foi usada para verificar overflow.

Capturas reais foram produzidas e exibidas inline pelo CUA durante a revisão. O backend de screenshot documentado retorna imagem/bytes sem caminho de arquivo; não há arquivos locais de captura anexados neste relatório. Não foi improvisado outro mecanismo de captura/gravação. As descrições abaixo identificam as capturas na trilha da conversa e não substituem imagens locais exportáveis.

### Registro das capturas

| Evidência | Estado capturado |
| --- | --- |
| CAT-W1 | Produtos, estado padrão, 1365×900, seis cartões, busca/filtros/ordenação/paginação. |
| CAT-W2 | Produto com custo -1: erro persistente no diálogo, campo e parte inferior do formulário; modal estreito e longo. |
| CAT-W3 | Busca IPA com um resultado, produto renomeado e mensagem de sucesso; filtro preservado. |
| CAT-W4 | Clientes padrão e formulário com e-mail inválido. |
| CAT-W5 | Fornecedor com prazo 1,5: erro no diálogo; campo original 28 preservado após cancelar/reabrir. |
| CAT-N1 | Produtos padrão em 390×844; cartões e controles dentro da largura. |
| CAT-N2 | Produto com custo -2 no formulário estreito; erro e rolagem longa. |
| CAT-N3 | Clientes padrão e Ana com nome obrigatório vazio; mensagem visível no formulário. |
| CAT-N4 | Fornecedores padrão e CNPJ 123 recusado. |
| CAT-N5 | Perfil Caixa editando cliente: limite 201 recusado por permissão, com campo editável. |
| HH-W1 | Horários padrão: rascunho, comparação de data/hora, Base/Em uso/Prévia. |
| HH-W2 | Conferência de relógio simulado 18h e desconto 25%; cerveja 16→12, caipirinha 14→10,50 e chopp 9→6,75. |
| HH-N1 | Horários padrão em 390×844, regras empilhadas. |
| HH-N2 | Conferência estreita a 18h com desconto 20%; cerveja 16→12,80. |
| MENU-N1 | Engenharia padrão estreita, matriz com rolagem horizontal própria e simulador abaixo. |
| MENU-N2 | Conferência estreita: cerveja base 16, cenário 19; opções de base/promoção e vigência imediata. |
| MENU-W1 | Engenharia padrão larga: matriz, hipóteses e comparação Atual/Cenário. |
| CROSS-W1 | HH 18h ativo e formulário da cerveja: campo Promoção=12,80, apesar de não existir promoção manual. |

As capturas não equivalem a auditoria de todos os estados, zoom, leitor de tela ou dispositivo físico. O tema observado foi o escuro padrão; não foi repetida esta rodada integralmente no claro.

## Percursos efetivamente executados

### Produtos

Busca digitada por teclado e saída do campo: `inexistente-x` gerou estado vazio recuperável; `IPA` retornou um de seis produtos. Editar cerveja → custo -1/-2 → Salvar recusou, com erro no modal. Cancelar preservou custo R$7 e preço R$16. Nova edição de nome foi salva localmente; o resultado continuou filtrado por IPA, com confirmação de sucesso. Modal recebeu foco no primeiro campo ao abrir; cancelamento devolveu foco ao botão Editar quando o elemento da origem continuava conectado.

A tentativa inicial com preenchimento sintético da ferramenta não provocou blur/change; a busca foi então verificada por digitação nativa. Não é classificada como defeito do produto.

### Clientes

Em desktop: editar Carlos → e-mail inválido → erro → cancelar. No celular: editar Ana → nome vazio → erro → corrigir nome → salvar; dívida zero, limite R$100 e pontos 6 permaneceram na listagem. Essas operações não usaram recebimento, resgate ou fluxo de fidelidade.

Perfil Caixa pelo seletor da aplicação: menu sem Produtos e Preços por Horário; Clientes disponível. Editar Carlos → limite 201 → Salvar recusou com “Somente Gerente altera limite de crédito”. Cancelar e restaurar Gerente. Não foi testada autenticação de produção, que permanece fora do protótipo.

### Fornecedores

Editar Serra → prazo 1,5 → erro → cancelar → reabrir com prazo 28; nome fantasia editado e salvo localmente. No celular, CNPJ 123 foi recusado e cancelado. Não foi confirmada exclusão, compra ou pagamento neste percurso.

### Horários

Desktop: regra padrão 20% alterada por teclado para 25%; comparação mostrou cerveja em uso R$16 e prévia R$12 às 18h. A operação continuou usando relógio real. Escolher simulação fixa 18h → Conferir regras e efeitos → Cancelar sem aplicar → reabrir revisão preservada → Confirmar. A página passou a informar simulação fixa, banner e preço em uso R$12. O botão de retorno abriu nova conferência com cerveja 12→16; confirmar restaurou relógio real.

Celular após carga padrão: regra 20% → relógio 18h → revisão legível → cancelar → revisar novamente → aplicar. Banner sinalizou simulação. Retorno ao relógio real conferido e confirmado. Não foram ensaiados visualmente todos os limites de data, intervalos sobrepostos, meia-noite, 40 regras nem mudança de hora real durante a confirmação.

### Cardápio

Celular: selecionar cerveja → cenário R$19 → conferir aplicação, com base atual R$16, sem promoção manual, opções distintas e aviso sobre vigência imediata/comandas abertas. Cancelar, reabrir e aplicar como base; comparação posterior apresentou Atual R$19/Cenário R$19. Reload restabeleceu o cenário padrão antes da inspeção larga. Desktop: cenário de porção R$11 abriu conferência com base R$12,50/promoção R$10; cancelado. O relógio real foi restaurado no fim da auditoria e o viewport foi resetado.

## Achados concretos — registro da primeira rodada

| ID | Local e reprodução | Efeito | Prioridade |
| --- | --- | --- | --- |
| CAT-01 | Diálogos de produto/fornecedor em 1365×900 mantêm cerca de 440 px, com campos em uma coluna longa. Ao salvar custo/CNPJ inválido, foco fica em Salvar; o campo problemático pode ficar fora da área visível. | Recuperação exige procurar o campo pela rolagem; desktop não aproveita espaço disponível. | Major / P2 |
| CAT-02 | Perfil Caixa pode editar visualmente Limite de fiado e só recebe bloqueio depois de preencher e salvar. | A interface oferece uma ação que o perfil não pode concluir; autorização só é explicada após trabalho descartado. | Major / P2 |
| CAT-03 | HH 18h com cerveja sem promoção manual: `P(2)._o=null`, efetivo R$12,80; abrir cadastro exibe Promoção (0=sem)=12,80. Confirmado em harness e na UI capturada. | Promoção manual e desconto de regra são apresentados como o mesmo valor editável. | Major / P2 |
| HH-01 | Alterar Desconto por teclado e Tab re-renderiza a página; AX passa a indicar foco no documento, em vez do campo seguinte. | Quebra sequência de edição por teclado e força localizar novamente a posição. | Major / P2 |
| CAT-04 | Cartão Couvert mostra disponível 99 no cadastro, enquanto detalhe/estoque identificam serviço sem estoque. | Informação física enganosa para serviço. | Importante / P2 (reclassificado após a primeira rodada) |
| MENU-01 | Hipóteses de taxa/tributo mostram muitos dígitos decimais no estado padrão (ex. 1,3719512195121952%). | Ruído de precisão e campo difícil de conferir; cálculo em si não foi classificado como errado. | Minor / P2 |

Achados CAT-01/02/03 e HH-01 foram comunicados ao implementador para correção e nova revisão. Este relatório descreve a versão observada; não declara correções como aprovadas sem recaptura.

## Avaliação Nielsen + complementos — primeira rodada

| Heurística | Avaliação localizada | Severidade | Ajuste indicado |
| --- | --- | --- | --- |
| 1. Estado visível | Erros e toast nos cadastros; contagem/filtro visíveis; HH diferencia em uso/prévia e sinaliza relógio simulado. Aplicação de horário termina sem confirmação de sucesso em primeiro plano, mas o estado fica no banner/texto. | Passa no recorte, com melhoria menor de feedback | Preservar distinções e confirmar conclusão junto da ação. |
| 2. Mundo real | Tipo/unidade/saldo protegido e vigência imediata explicados. Promoção manual versus HH confundidos no formulário (CAT-03); serviço com saldo (CAT-04). | Major | Mostrar promoção manual separada do preço efetivo e da regra; não atribuir saldo a serviço. |
| 3. Controle/liberdade | Cancelar cadastros/revisão HH/cardápio funcionou; retorno ao relógio real explícito. | Passa | Preservar essas saídas. |
| 4. Consistência | Busca/filtros/cartões/salvar/cancelar consistentes entre três cadastros. Preços atuais versus cenários usam vocabulário explícito. | Passa no recorte | Harmonizar promoção manual/HH. |
| 5. Prevenção de erro | Valores negativos, documentos/contatos inválidos e prazo fracionário recusados antes de salvar; aplicação de preço requer revisão. Campo de limite indevido é oferecido ao Caixa (CAT-02). | Major | Readonly com explicação da permissão antes de editar. |
| 6. Reconhecimento | Opções e limites presentes; muitos controles de filtro/ordenação antes do primeiro cartão no celular. Formulário longo exige localizar campos durante recuperação (CAT-01). | Major | Agrupar campos básicos/avançados, foco no inválido e resumo próximo. |
| 7. Eficiência | Busca preservada após salvar; HH perde foco por re-render (HH-01). | Major | Restaurar foco/cursor/posição ou atualizar resultado sem substituir os controles. |
| 8. Minimalismo | Cartões não geraram overflow global na leitura estreita; Engenharia usa tabela rolável própria. Modal desktop estreita e precisão excessiva competem com a tarefa. | Major em CAT-01, minor em MENU-01 | Largura/grupos responsivos e exibição decimal proporcional. |
| 9. Reconhecer/recuperar erros | Mensagens legíveis e cancelamento possível. Não há foco/indicação no campo inválido. | Major | Relacionar erro ao campo e focá-lo. |
| 10. Ajuda contextual | Explica efeito sobre histórico, comandas, estoque e relógio; não promete integração externa. | Passa no recorte | Evitar ampliar a explicação onde affordance resolveria. |
| Retorno/posição | Cancelamento retorna ao contexto e busca; HH mantém rascunho após cancelar a conferência. | Passa no observado | Manter foco e contexto nas atualizações. |
| Idempotência | UI fecha/revoga prévia após aplicação; código possui assinatura e pending. Não foi simulado duplo clique com sucesso mutante no navegador. | Não certificado por captura | Cobrir repetição/rollback na suíte própria; não inferir de layout. |

## Reauditoria das correções — build de 24/10 por volta de 05:01 -03

Nova aba Chrome dedicada, recarregada antes dos ensaios, nos mesmos viewports e tema escuro. Escopo restrito a CAT-01/02/03/04 e HH-01; sem ampliar para reservas. Evidências novas foram capturadas inline pelo CUA; mantém-se o limite de ausência de caminho local de screenshot descrito no método.

| Evidência nova | Reprodução e resultado observado | Situação |
| --- | --- | --- |
| RCAT-W1/W2 | Produto em 1365×900: modal medido em 960 px, três colunas, grupos Identificação e atendimento / Preço e estoque / Fiscal e composição. Custo -1 → Salvar: foco em `d_k`, `aria-invalid=true`, `aria-describedby=catalog-error`; campo em destaque e mensagem visíveis na captura. | CAT-01 corrigido neste caso |
| RCAT-N1 | Produto 390×844: modal 374,39 px, sem overflow horizontal global; custo -2 → Salvar deslocou o campo para a área visível (topo 412,64 px). Foco `d_k`, erro associado e ações alcançáveis. Recolher Identificação reduziu a rolagem. | CAT-01 corrigido neste caso |
| RCAT-N2 | Cliente Ana: Nome vazio → Salvar focou `d_n` com `aria-invalid=true` e erro associado; Cancelar preservou o nome anterior. | CAT-01 corrigido neste caso |
| RCAT-W3 | Fornecedor: prazo 1,5 → Salvar focou `d_prazo` inválido, com mensagem. Modal 960 px, campos em grade e dois grupos; Cancelar retornou à listagem com prazo 28 e foco Editar. | CAT-01 corrigido neste caso |
| RCAT-N3 | Perfil Caixa: Limite de fiado rotulado “somente Gerente”; DOM `readOnly=true`, `aria-readonly=true`. Tentativa por teclado de substituir 200 por 201 manteve valor 200; captura mostra campo com aparência de somente leitura. Cancelado; Gerente restaurado. | CAT-02 corrigido no observado |
| RCAT-W4/N4 | Regra padrão 20%, simulação 18h confirmada: cerveja efetiva R$12,80; formulário mostra Preço base 16, Promoção manual 0 e explicação do preço efetivo. Capturado largo e estreito (grupo Identificação recolhido no estreito). | CAT-03 apresentação corrigida |
| RCAT-N5 | Salvar cadastro durante HH sem mudar promoção manteve preço R$12,80. Conferir retorno mostrou 12,80→16; confirmar restaurou R$16 na listagem. | CAT-03 não perpetuou desconto no percurso |
| RCAT-N6 | Couvert estreito: cartão “Serviço sem estoque”; expansão “Estoque: Não se aplica · serviço sem estoque”, ambos visíveis na mesma captura. Texto expandido também verificado em AX no largo. | CAT-04 corrigido no observado |
| RHH-N1/W1 | Desconto: clicar, Ctrl+A, digitar 25 (estreito) ou 24 (largo), Tab. Valor/Prévia atualizam, mas `document.activeElement` passa a BODY, id vazio; AX aponta documento. Capturas posteriores à atualização não mostram foco de campo. No estreito `main.scrollTop` permanece 70; largo 0. | HH-01 persiste como major |

HH-01 foi reenviado ao implementador, que confirmou o problema de capturar foco durante `onchange` após blur e anunciou atualização só da comparação. Não foi aprovada essa alteração anunciada sem novo build e ensaio. Os sete controles da regra padrão tinham IDs; isso não bastou para preservar a sequência de teclado.

### Reavaliação Nielsen localizada

| Heurística | Resultado após recaptura | Severidade restante |
| --- | --- | --- |
| 1. Estado visível | Preço efetivo separado de promoção manual; erros e relógio continuam explícitos. | Passa nos estados revistos |
| 2. Mundo real | Serviço não recebe informação de saldo físico; manual e HH separados. | CAT-03/04 corrigidos no percurso |
| 3. Controle/liberdade | Cancelar erro e recolher grupos funcionaram; retorno ao real confirmado. | Passa no percurso |
| 4. Consistência | Campos agrupados no produto/cliente/fornecedor; limite respeita o perfil na apresentação. | Passa no recorte |
| 5. Prevenção | Limite bloqueado antes de editar; inválidos não salvaram. | CAT-02 corrigido |
| 6. Reconhecimento | Grupos e foco no campo inválido diminuem procura/rolagem. | CAT-01 corrigido nos casos exercitados |
| 7. Eficiência | HH ainda rompe a navegação por Tab após editar Desconto. | Major, HH-01 aberto |
| 8. Minimalismo | Modal amplo usa grade; estreito cabe na largura e permite recolher grupos. Precisão MENU-01 não reavaliada nem corrigida nesta rodada. | Minor diferido, MENU-01 |
| 9. Recuperação | Custo, nome obrigatório e prazo receberam foco/indicação e descrição de erro. | Passa nos três casos |
| 10. Ajuda contextual | Explicação de promoção manual/efetivo corresponde ao comportamento confirmado. | Passa no recorte |
| Retorno/posição | Cancelar fornecedor devolveu foco ao Editar; rolagem HH preservada, foco HH perdido. | Major localizado em HH-01 |
| Idempotência | Salvar sob HH não criou promoção manual no retorno ao real. Duplo clique/repetição concorrente não ensaiados nesta rodada. | Integridade deste percurso apenas; idempotência geral não certificada |

Os resultados acima substituem o estado histórico da primeira rodada apenas para os casos explicitamente reexecutados. Nenhum novo achado além de HH-01 persistente foi identificado nesse recorte.

## Reauditoria final restrita a HH-01 — controles preservados

Após novo aviso de build validado (78 testes direcionados informados pelo implementador), a aba foi recarregada. Essa rodada substitui o resultado HH-01 aberto da seção anterior. Nenhuma reserva foi exercitada.

| Evidência | Percurso real | Resultado |
| --- | --- | --- |
| RHH2-W1 | 1365×900, regra padrão: Desconto → Ctrl+A → 25 → Tab. | Prévia da cerveja 12,80→12,00; foco em `hh-from-1`, confirmado por AX/DOM e captura com anel de foco. Rolagem 0. |
| RHH2-W2 | Selecionar Praça Cozinha; preencher Vigente desde 24/10 e depois 25/10; sair para Até. | Prévia da porção 9,38 no dia vigente e 10,00 quando início futuro. Campo `hh-until-1` mantém foco; captura da data e do campo seguinte. |
| RHH2-N1 | 390×844: Desconto → Ctrl+A → 25 → Tab. | Foco `hh-from-1`, captura mostra o próximo controle. `main.scrollTop` antes/depois = 70; prévia atualiza sem retornar ao documento. |
| RHH2-N2 | Praça Cozinha, início 25/10, sair para Até; depois abrir Praça por teclado, Home/Return e Tab. | Data e comparação atualizam, foco em `hh-until-1`. Seleção nativa Todos seguida de Tab termina em `hh-ini-1`, com captura do foco visível. Rolagem acompanha o campo focalizado. |

HH-01 corrigido nos percursos observados nos dois tamanhos. A reavaliação das heurísticas 7 (eficiência) e Retorno/posição passa para **passa neste recorte**, porque o próximo campo recebe foco e a rolagem não é zerada pela atualização da comparação. Os outros resultados Nielsen da reauditoria anterior permanecem. MENU-01 continua minor diferido; não houve ampliação para certificar todos os controles, combinações de datas, criação/remoção de regras ou idempotência geral.

O rascunho usado no ensaio foi descartado sem aplicação, o relógio permaneceu real e o viewport foi restaurado pela capacidade do navegador. Não há major remanescente entre CAT-01/02/03/04 e HH-01 nos casos que foram reexecutados. Isso não constitui aceite integral da etapa 8.

## Limites e trabalho aberto

Não foi executada suíte completa por este revisor, nem revista cada exclusão, campo, combinação fiscal, carga inválida ou origem histórica. A integridade passada de snapshots foi inspecionada no código e não equivale a auditoria contábil/fiscal. Nesta revisão houve alterações locais de teste em aba própria; reload restaurou cenário padrão antes dos ensaios seguintes. Nenhuma mudança foi enviada a aplicação externa.

Fidelidade/resgates, reservas/fila, delivery, equipe, música, empresa integral, harmonização restante e demais frentes 9–10 continuam pendentes. Não classificar esta revisão como conclusão integral da etapa 8.

## Atualização do autor — MENU-01, 25/10

O autor reproduziu os valores extensos no HTML atual (`1.3719512195121952` na taxa e `20.999999999999996` após variação de 21%). A interface passou a exibir taxa, tributo e variação com até duas casas, conservando a precisão dos cálculos e descrevendo essa distinção junto aos campos. Três testes novos e a bateria dirigida de 26/26 passaram; a verificação geral posterior tem registro próprio em `cardapio-precisao-execucao-2026-10-25.md`.

Depois, o autor reproduziu e corrigiu a substituição dos campos numéricos durante `change`, com seis testes novos, dirigida 32/32 e ampla posterior 670/670. Os quatro estados adicionais — seleção de produto/serviço, restauração e retorno da aplicação — também foram corrigidos pelo autor: dirigida posterior 42/42 e ampla 680/680. A restauração e a aplicação preservam a reavaliação global do HH. O documento de execução registra as provas e pendências separadamente.

Esta atualização não foi escrita pelo revisor e não altera seus resultados históricos: MENU-01, continuidade numérica e quatro ações adicionais estão corrigidos pelo autor no DOM, **aguardando rechecagem independente/renderizada**. Nenhuma captura ou aprovação visual nova foi produzida.
