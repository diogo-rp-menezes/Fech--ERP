# Fechô ERP — apanhado geral e plano de ataque de UX

Data: 23/10/2026. Base: `Fecho_ERP_v10_17.html` após as revisões do App do Cliente e do PDV. Situação: **etapas 1–3 com implementação anterior; etapas 4–9 parcialmente implementadas e em validação; etapa10 aberta**. Os testes não certificam todos os critérios de UX. Veja os documentos de execução/revisão por frente em `docs/` para resultados e limites atuais.

## Direção

Atualização de 26/10, preparação do ensaio: a ficha `validacao/ensaio-presencial.md` passou a enumerar os 13 passos na ordem do Modo demonstração, com passagem de turno no início, duração estimada separada de medição e campos para repetição/download observado. O roteiro original de refinamento passou a identificar as validações Chromium/emulação como históricas. Nenhum campo de resultado foi preenchido; ensaio humano, revisão renderizada, capturas e pacote continuam pendentes. Não houve mudança no HTML ou repetição de testes por esta atualização documental.

Atualização de 26/10, narrativa de capacidades: a tabela atual/alvo passou a descrever conversão de embalagem e tarifa na liquidação já implementadas localmente. Tributos apresenta obrigações como lista ilustrativa a validar, e o relatório LGPD distingue autorização informada de prova de consentimento/conformidade. Dirigida 25/25, quatro auditorias e ampla 787/787 em 60 arquivos passaram no HTML 264fa9…. O mesmo juiz recomenda aceite das quatro alterações textuais após sete checagens próprias e leitura dos resultados finais. Todos os testes/harness foram preservados. Ver `capacidades-narrativa-execucao-2026-10-26.md` e revisão. Não houve alteração de cálculo ou fluxo; revisão renderizada, ensaio humano e entrega final continuam abertos.

Atualização de 26/10, descoberta de Equipe e Música: os módulos do perfil ficam recolhidos depois das ações do colaborador, e “Pedir música” ganhou área própria dentro do App do Cliente. Mesa, sacola, busca e pedidos são preservados; o foco após confirmar mesa foi conferido online e offline. Dirigida 69/69, ampla 787/787 em 60 arquivos, quatro auditorias no HTML 722251… e dez casos próprios passaram; o juiz conferiu os resultados finais por leitura. A implementação estrutural foi aceita no recorte funcional, mas EQ-MIN-01/PAL-MIN-01 continuam aguardando rechecagem renderizada. Ver `complementos-descoberta-execucao-2026-10-26.md` e revisão. Não foi criado um destino adicional no menu do ERP; a área é interna ao App. Os registros seguintes são históricos; ensaio real, capturas e pacote final continuam abertos.

Atualização de 26/10, formulários de Caixa e Conferência: validade por contexto, preservação após carga recusada, recuperação por campo e retorno receberam 42 regressões. O revisor reproduziu CASH-SELECT-IDENTITY01 após mudança de filtro; a correção conserva o pedido para o fechamento efetivamente mostrado. Dirigida 72/72, ampla 781/781 em 59 arquivos e quatro auditorias, incluindo 176 estados, passaram no HTML 3e879b0f…. O mesmo juiz aprovou 96 casos próprios, com um N/A explícito, encerrou o achado e recomenda aceite funcional deste recorte. O aceite histórico da etapa 3 permanece datado. Ver `caixa-formularios-execucao-2026-10-26.md` e `caixa-formularios-revisao-2026-10-26.md`. Aceite visual, ensaio real, capturas e entrega final continuam abertos.

Atualização de criação de cadastros,26/10: a lacuna explícita de8.A/9.2/10.2 recebeu30casos novos e correções de validade do pedido, carga recusada, ajuda de validação e retorno. Dirigida100/100, matriz160/160 e ampla739/739 em58arquivos passaram no HTMLae8d98f6…. A primeira ampla porOOM foi preservada; a repetição integral passou sem alterar código/testes. O mesmo revisor aprovou18/18grupos próprios, sem achado importante aberto no recorte. Ver `cadastros-criacao-execucao-2026-10-26.md` e `cadastros-criacao-revisao-2026-10-26.md`. Aceite visual, ensaio real e entrega final continuam abertos.

Atualização posterior de26/10: a unidade de bases/capacidades corrigiu trechos de DRE/Histórico que contradiziam o cálculo agregado, a margem100% sem receita sintética e a declaração Emite baseada só em preenchimento básico. A ampla atual passou709/709 em57arquivos no hash e33e4f94…, com quatro auditorias e dirigida80/80. O mesmo revisor consolidou a aprovação funcional de9/9 grupos próprios, sem achado importante aberto nesse recorte. Ver `bases-capacidades-execucao-2026-10-26.md` e `bases-capacidades-revisao-2026-10-26.md`. As linhas seguintes preservam as etapas anteriores; não foi promovido aceite visual ou integral.

Atualização de 26/10: a suíte completa do HTML corrigido passou **703/703 em 55 arquivos**, com manifesto íntegro e quatro auditorias no mesmo hash279c812…. A matriz ampliada passou **136/136**, incluindo dois formulários de Conciliação omitidos do inventário anterior. A revisão independente dos 45 itens/dez aceites encontrou FINAL-RECON-FORM01; a correção foi rechecada em **14/14 casos/grupos próprios**, sem outro achado funcional importante aberto nos casos revistos. Ver `plano-ux-revisao-final-funcional-2026-10-26.md` e `conciliacao-formularios-execucao-2026-10-26.md`. O parecer anterior de Fiado/formulários/cardápio passou33/33 no hash6546… e fechou MENU-REVIEW01/FID-FORM-FOCUS01 no alcance DOM. Os registros abaixo preservam as rodadas anteriores. A revisão renderizada, o ensaio real cronometrado, o download observado, as capturas e o pacote final continuam abertos; as linhas parciais não receberam aprovação global.

KDS/TV e Caixa já receberam implementação. Complementos e navegação por tarefa também avançaram; a continuidade atual completou origens de Dono/Radar e conferências fiscais, preservando os aceites pendentes de estoque/produção, fiscal/contador, financeiro, padrões compartilhados e ensaio. As descrições abaixo preservam o escopo integral das dez frentes.

O produto já demonstra muitos recursos. A próxima rodada deve tornar a jornada compreensível, os números comparáveis e cada ação rastreável. A ordem recomendada é: estabilizar → completar a operação → explicar o resultado para o dono → aprofundar estoque, fiscal e finanças → harmonizar o restante → ensaiar a apresentação.

## Base e alcance da análise

- Inventário executado sobre **44 rotas internas**, com **43 entradas no menu do Gerente**. Todas renderizaram sem exceção no cenário padrão em DOM/JSDOM. A rota `ctb` é um legado sem entrada no menu, não um módulo adicional a promover.
- Inspeção das fontes, estados iniciais e ações disponíveis; leitura da matriz atual × alvo, roteiro, relatórios de revisão e documentação técnica. As instruções históricas desses documentos foram tratadas como referência; prevalece o escopo definido pelo usuário: demonstração para investidores, com produção e homologação depois da captação.
- Revisão independente por um agente separado da implementação, conforme `design-ux`, com reproduções em estados alternativos e análise dos próximos percursos.
- A suíte anterior registra **132 testes aprovados** em `validacao/teste-final-pdv.txt`. Não foi necessário repetir toda a suíte para criar este plano. Os casos novos abaixo revelam lacunas ainda não cobertas por ela.
- Evidências desta rodada: `validacao/inventario-ux-2026-10-23.json` e `validacao/diagnostico-ux-2026-10-23.json`. Reproduções: `node scripts/inventario-ux.cjs` e `node scripts/diagnostico-ux.cjs`.
- O inventário não equivale a testar todos os formulários, abas ou fluxos de todas as telas. **No levantamento inicial, a inspeção visual estava pendente:** a restrição de acesso foi respeitada. Posteriormente, após autorização de prévia local e restabelecimento do navegador, KDS/TV foram inspecionados; ver `validacao/kds-revisao-visual.md`. A auditoria visual completa das demais frentes continua futura. JSDOM, isoladamente, não mede contraste, layout, overflow, zoom ou toque.

No levantamento inicial, o HTML e o pacote `fecho12.zip` foram preservados. A execução posterior de KDS está consolidada no `fecho14.zip`.

## O que já está em boa posição

| Área | Ponto de partida |
| --- | --- |
| App do Cliente | Jornada de mesa, catálogo, sacola, lotes, acompanhamento e pagamento demonstrativo revisada. Preservar e testar ao alterar a produção. |
| PDV | Mesa/comanda ativas, busca/código/EAN, envio incremental, observações, transferência, cancelamento e recebimento revisados. Usar como referência de interação para o restante. |
| Diferenciais de gestão | XML de compra, segregação, saúde fiscal, simuladores, CMV, conciliação e pacote contábil já têm comportamento demonstrável. O trabalho principal é tornar evidências, decisões e consequências mais claras. |
| Documentação e limites | Há separação entre demonstração e alvo de produção, testes, roteiro e material para investidores. Manter essa separação também nos títulos, indicadores e ações de cada tela. |

“Revisado” não significa dispensado de regressão ou de inspeção visual posterior.

## Problemas confirmados e oportunidades

**P0:** quebra ou informação enganosa em uma jornada prevista. **P1:** impacto alto na operação ou na demonstração. **P2:** melhoria importante após o núcleo. **P3:** complemento de menor peso nesta apresentação.

| ID | Evidência localizada | Natureza / prioridade | Tratamento proposto |
| --- | --- | --- | --- |
| UX-01/02 | `S.SL=[];S.HD=[];go('exec')` e `go('dash')` lançam “Valor monetário deve ser um number finito”. | Falhas reproduzidas / P0 | Tratar ausência de receita e denominadores zero; mostrar estado sem dados e ação de recuperação. |
| UX-03 | Com `S.KH=[]`, Indicadores Operacionais mostra `NaN%` em pedidos dentro do SLA. | Falha reproduzida / P0 | Mostrar “sem pedidos concluídos” e não atribuir desempenho sem amostra. |
| UX-04 | Painel Executivo padrão apresenta `R$ -4.643,60` em `b.ok`, cuja cor é positiva. | Falha semântica reproduzida / P0 | Cores conforme significado e sinal, com texto que dispense depender da cor. |
| UX-05 | `adv()` leva um ticket de `st=1` para `st=2` (pronto), mas registra “entregue” na auditoria. | Falha reproduzida / P0 | Registrar a transição real, com identidade do ticket/comanda; distinguir preparo, pronto e entrega. |
| UX-06 | Caixa mostra zero vendas no turno e, na mesma página, PIX R$120 e cartão R$222 de outra base, sem período explícito nos respectivos KPIs. | Ambiguidade de base reproduzida / P1 | Dar um único contexto ao resumo; identificar qualquer histórico separado. Não é prova de cálculo incorreto desses valores. |
| UX-07 | Fiscal apresenta transmissão posterior e proteção LGPD como “Ativo”; explicações de simulação aparecem em outras partes da tela. | Afirmação ambígua reproduzida / P1 | Usar rótulos por capacidade: demonstrado localmente, simulado, pendente e alvo de produção. |
| UX-08 | Cartão KDS mostra mesa, praça e descrição; não explicita comanda ou lote. A Mesa 03 tem mais de uma comanda. | Oportunidade confirmada na estrutura / P1 | Identidade explícita, agrupamento que preserve pedidos e observações; decisões por ticket sem misturar comandas. |
| UX-09 | KDS descreve SLA “configurável por praça”, mas o render usa limiares fixos de 10/15 min. | Divergência entre texto e fonte / P1 | Parametrizar de fato ou informar o padrão fixo da demonstração. |
| UX-10 | Dono, Radar, Executivo, DRE, Indicadores e Histórico estão em destinos separados. O menu do Gerente tem 43 entradas. | Oportunidade de arquitetura de informação / P1–P2 | Definir função de cada painel e navegação por tarefa. O volume do menu, isoladamente, não prova um problema visual. |
| UX-11 | Gestão do estoque está distribuída entre produto vendido, insumo, ficha, produção própria, inventário, compra e CMV. | Oportunidade por inspeção / P1 | Tornar a cadeia de origem e impacto navegável, preservando a distinção produto/insumo. |

Não foram classificados como defeitos a ausência de backend, PIX real, SEFAZ, certificado, piloto ou parecer contábil: são limites já aceitos desta fase.

## Plano de execução, em ordem

| Ordem | Frente | Prioridade | Dependência / esforço relativo | Resultado esperado |
| --- | --- | --- | --- | --- |
| 1 | Corrigir estados vazios, semântica dos resultados e trilha KDS | P0 | Base atual / pequeno a médio | Demonstração permanece compreensível com e sem movimento. |
| 2 | Redesenhar Cozinha/KDS e Painel do Salão | P1 | 1 / médio | Pedido identificável até a entrega, conectado a Cliente e PDV. |
| 3 | Revisar Caixa, troca de turno e Conferência | P1 | 1–2 / médio | Venda, recebimento, gaveta, contagem e divergência claramente separados. |
| 4 | Organizar Painel do Dono, Radar e análises | P1 | 1 e bases de 3 / grande | Dono entende resultado, pendências prioritárias e próxima ação. |
| 5 | Revisar estoque, compra, ficha técnica, produção e CMV | P1 | 2 e cadastros existentes / grande | Compra → insumo/produto → venda → baixa → desvio demonstrável. |
| 6 | Revisar jornada fiscal e entrega ao contador | P1 | 4–5 / médio a grande | Evidência → revisão → simulação → documento/arquivo com escopo claro. |
| 7 | Revisar conciliação, previsão, fiado e despesas | P1–P2 | 3–4 / médio a grande | Dono entende recebido, a receber, vencimentos, exclusões e impacto no caixa. |
| 8 | Harmonizar cadastros, cardápio e operações complementares | P2–P3 | 2–7 / médio, em lotes | Mesmo padrão de busca, edição, estados e confirmação nos módulos restantes. |
| 9 | Reorganizar navegação e padrões compartilhados | P2, iniciado em 2 | Funções dos painéis definidas em 4 / médio | Acesso por tarefa e perfil; controles e terminologia consistentes. |
| 10 | Ensaiar as jornadas e consolidar a apresentação | Critério de entrega | 1–9 / médio | Pacote verificável, roteiro repetível e pendências declaradas. |

Esforço relativo serve para dimensionar lotes, não constitui prazo ou orçamento. Cada frente só recebe uma estimativa de execução após sua auditoria detalhada. Melhorias transversais indispensáveis a uma frente entram nela, sem esperar a etapa 9.

### 1. Corrigir a base

- [x] Criar regressões para UX-01 a UX-05 e corrigir as causas nos módulos de origem/build, preservando a base v10.16.
- [x] Definir apresentação para zero, ausência de amostra, resultado negativo e base desconhecida.
- [x] Conferir reset, carga de cenário e navegação após esses estados.

**Aceite:** painéis vazios abrem sem exceção; não aparecem `NaN`/`Infinity`; perdas não recebem semântica de ganho; ticket pronto não é auditado como entregue. As 132 regressões existentes continuam passando.

### 2. Cozinha/KDS + TV — próxima revisão de tela

**Tarefa principal:** localizar o próximo pedido, preparar, marcar pronto e confirmar entrega.

- [x] Exibir mesa, comanda, ticket/lote, praça, quantidades e observações do envio em uma hierarquia clara.
- [x] Explicitar espera, preparo e tempo desde pronto, sem misturar os relógios.
- [x] Manter fila por estado com filtros claros; conferir ordenação, urgência e origem do tempo de referência.
- [x] Prevenir avanço acidental e repetição sobre uma tela desatualizada; definir confirmação/recuperação da entrega, considerando que o histórico deve continuar rastreável.
- [x] Ligar as transições às visualizações do App do Cliente, PDV e TV. Não declarar comanda inteira pronta porque apenas um lote terminou.
- [x] Revisar o modo TV para leitura à distância e evitar expor nomes, preços ou dados pessoais.

**Aceite:** pedidos de duas comandas da mesma mesa e dois lotes do mesmo produto permanecem distintos. Transferência e cancelamento pelo PDV refletem na produção. A repetição da mesma ação não avança duas etapas por engano nem duplica métricas. Nenhum item desaparece como se tivesse sido entregue sem um evento correspondente. Filtros, teclado e alvos de toque são verificados.

### 3. Caixa + Conferência

**Tarefa principal:** assumir o turno, operar a gaveta, contar, explicar diferenças e passar o caixa.

- [x] Unificar o contexto do resumo: turno, operador, período e origem de cada valor.
- [x] Separar receita/venda, meios recebidos, saldo físico, valores eletrônicos a liquidar e comandas herdadas.
- [x] Organizar sangria/suprimento, contagem cega, fundo para próximo operador e diferença justificada.
- [x] Dar à Conferência uma fila de pendências com detalhe de evidência e efeito dos ajustes.
- [x] Preservar a troca de turno sem fechar comandas e distinguir de encerramento do dia.

**Aceite:** uma venda mista com troco aparece uma única vez; a movimentação física bate com a gaveta; a passagem de turno mantém comandas; ajustes exigem permissão/motivo e não apagam o histórico. Resumo e relatório do mesmo recorte batem centavo a centavo.

### 4. Painéis e história para o dono

Atualização25/10: origens por venda e exclusões da data agora são consultáveis; relatório do painel usa base detalhada, enquanto VPG/ABC mantêm opção explícita de incluir sintético. Histórico declara quantidade e datas dos registros carregados. Radar enumera fontes/IDs/valores atuais e conserva retorno; conciliação usa esquema e classificação atuais, e bloqueios de cobertura fiscal aparecem com venda/documento/valor. OWN-CON01/DOC02 foram corrigidos e rechecados independentemente. Build,62/62 direcionados e suíte completa estabilizada552/552 (Node do runtime,concorrência1), zero falhas. Ver `docs/dono-origens-execucao-2026-10-25.md` e revisão. Aceite renderizado integral continua aberto: Chrome foi listado, mas o controle de aba respondeu `Debugger unattached`; não houve captura ou certificação visual desta rodada.

**Tarefa principal:** entender o negócio e escolher a próxima ação.

Papéis propostos, a validar na revisão detalhada:

| Destino | Função proposta |
| --- | --- |
| Painel do Dono | Entrada gerencial: situação do dia, resultado, riscos e ações prioritárias. |
| Radar | Fila de problemas com impacto, evidência e link para resolver; sem repetir todo o painel. |
| Painel Executivo | Cenários de viabilidade e expansão, com hipóteses identificadas. |
| DRE e Curva ABC | Explicação do resultado e composição das vendas. |
| Indicadores Operacionais | Serviço e produção com tamanho da amostra e período. |
| Histórico de 60 dias | Origem e leitura dos dados sintéticos da demonstração. |

- [ ] Padronizar o recorte de cada indicador e mostrar a origem acessível do valor. Painel diário e Indicadores filtram período; Executivo, Tributos, Saúde, Hoje e apoio ao DAS agora compartilham referência datada e origens. Reauditoria visual e reconciliação integral da jornada gerencial continuam pendentes.
- [x] Separar realizado, projetado e histórico sintético; só comparar períodos e bases compatíveis.
- [x] Permitir sair de um alerta diretamente para o detalhe e retornar ao contexto.
- [x] Rever o fechamento do dia como resumo de pendências e ação auditável, sem sugerir integração inexistente.

**Aceite:** em uma leitura breve, o apresentador consegue explicar o resultado e apontar a principal pendência sem abrir várias telas. Mudança de período não mistura bases. Valores conferem com os relatórios correspondentes, ou a diferença de base está explicitamente explicada.

### 5. Estoque + compra + produção + CMV

Atualização 25/10, editores de estoque: ficha e insumo agora recusam gravação cancelada/repetida/obsoleta e conservam a edição após carga recusada. O redesenho da composição mantém a assinatura original e campos vazios; a prévia incompleta é declarada, e zero exige entrada explícita. Gravação de insumo recebeu rollback de cadastro/movimento/auditoria. STOCK-EDIT-BLANK01 e STOCK-EDIT-FOCUS01 foram corrigidos/rechecados; 86/86 dirigidos, revisão independente 11/11 e ampla posterior 631/631 em 48 arquivos passaram. As três auditorias atuais passaram sem divergências no alcance. O aceite visual e os demais estados continuam abertos. Ver `docs/estoque-editores-execucao-2026-10-25.md` e revisão.

Atualização de25/10: o detalhe do item reúne ficha/rendimento, referência vigente, lotes com custo capturado e evidências; liga contagem vazia/focada, perda da ficha correta e planejamento revisado de OP, com retorno ao item. A conclusão compara plano original e ficha vigente. Associação ambígua, produto inativo/serviço, identidade duplicada e metadados sem versão receberam guardas e recuperação; a ficha única também é conferida antes do consumo por venda. São25 testes próprios e112/112 direcionados verdes. A revisão independente confirmou nove cenários e três do complemento de consumo, sem achado importante aberto no recorte. Suíte completa estabilizada577/577, zero falhas,288,8s (`suite-stock-journey-verified.txt`, Node do runtime com heap512MB e concorrência1). Ver `docs/estoque-jornada-execucao-2026-10-25.md` e revisão. O controle nativo encerrou a última tentativa visual por não conseguir confirmar a URL do navegador; não houve aceite renderizado largo/estreito e a etapa continua parcial.

- [x] Distinguir produto de venda, insumo, unidade, conversão, estoque disponível e política de bloqueio.
- [x] Organizar importação de XML em conferir → confirmar → ver efeitos em estoque/custo/conta a pagar/fiscal.
- [ ] Tornar ficha técnica, rendimento, produção própria, perdas e contagem compreensíveis no contexto do item.
- [x] Ligar alerta de CMV às evidências e às ações de investigação; preservar hipóteses como hipóteses.

**Aceite:** uma compra de exemplo e uma venda podem ser acompanhadas até os respectivos movimentos, sem baixa duplicada. Quantidades inválidas não geram ajuste. Inventário exige conferência do impacto; preço/custo histórico da venda permanece preservado.

### 6. Fiscal + Simulador + Contador

Atualização 24/10, 23:57: evidência de compra agora passa por prévia antes/depois com motivo e declaração, captura da origem e conferência do destino; cenário/pacote têm ação de retorno ao emissor. Compras novas conservam classificação original por linha. Carga recusa códigos aplicados inválidos/divergentes, datas impossíveis e captura contraditória; reset/carga legada não herdam chaves ou evidências. Novo CSV de decisões inclui pendências/histórico de todo cenário. Build, 91/91 direcionados e suíte completa 533/533; FJ-LOAD01 rechecado independentemente. Ver `docs/fiscal-jornada-execucao-2026-10-25.md` e revisão. Aceite renderizado e download real seguem pendentes pelo navegador desativado; não encerra a frente.

Atualização 24/10, 23:42: serviço em item tem revisão do Gerente com responsável, motivo, prévia e declaração de apuração externa; fechamento gerencial conserva ressalva e decisões, sem afirmar NFS-e. Revogação reabre pendência e preserva o original. Documento de mercadoria rejeitado, em contingência, cancelado ou ausente continua bloqueando. Carga/reset e novo CSV receberam regressões. Build estabilizado, 25/25 direcionados e suíte completa 511/511; SERV-CSV01 corrigido e rechecado independentemente. Ver `docs/servico-fechamento-execucao-2026-10-25.md` e respectiva revisão. Navegador desativado no Work mantém aceite visual aberto; jornada compra→decisão→cenário→exportação/retorno ainda pendente. O parágrafo seguinte preserva o estágio anterior.

Implementação parcial: monitor explicitamente local e detalhe sem mutação; base mensal datada e separação de serviço/gorjeta conciliadas entre Tributos, Saúde, Hoje, relatório e CSV; decisão com perfil/rollback, histórico consultável e antes/depois; emissão idempotente. Pacote tem prévia por arquivo e baixa do conteúdo conferido, invalidada se o cenário mudar. LEIA-ME e índice foram harmonizados. Aceite renderizado e jornada fiscal/contador completa ainda precisam de auditoria antes de marcar a frente concluída.

- [ ] Distinguir monitor de documentos, revisão cadastral, estimativa tributária e exportação contábil.
- [ ] Trocar afirmações genéricas de prontidão por rótulos proporcionais ao que o protótipo demonstra.
- [ ] Conectar origem do dado → pendência → evidência de compra → decisão explícita → efeito no cenário.
- [ ] Melhorar leitura de rejeição/contingência, XML/DANFE, bases de DRE e prévia do pacote.
- [ ] Identificar competência, histórico sintético, pendências e limites antes de exportar.

**Aceite:** Tributos, Saúde fiscal e “Hoje” do simulador são conciliáveis; potencial de economia permanece separado de valor a validar. Exportar não fecha período nem muda cadastro. Nenhuma tela afirma transmissão ou autorização real. Relatório e arquivo exportado apresentam o mesmo recorte declarado.

### 7. Financeiro

Atualização 25/10, recebimento de fiado: a matriz de estados localizou revisões reabertas por chamadas antigas após cancelar/Escape/reset/carga, com possibilidade de baixa confirmada. Formulário e revisão agora exigem pedido/nó/base vigentes. Voltar preserva valores; copiar marcação não autoriza operação. Dirigida posterior 73/73 passou, incluindo retorno ao acionador ou aos títulos do cliente quitado. FID-FORM-FOCUS01, encontrado pelo revisor, recebeu correção do autor e ainda aguarda recheck independente por limite de uso. Matriz repetida 120/120, auditorias de nomes/rotas e ampla posterior 640/640 em 49 arquivos passaram. Ver `docs/fiado-formulario-execucao-2026-10-25.md` e `docs/matriz-estados-formularios-2026-10-25.md`.

Atualização24/10,23:30: carga financeira confere títulos/saldo do cliente, comprovantes/baixas/razão/movimentos/extrato, origem e unicidade de liquidação, pagamentos novos a fornecedor e premissas. FINM-01/02 corrigidos e rechecados em três payloads independentes, sem mutação na recusa. Build e suíte estabilizada494/494,55/55 direcionados. `docs/financeiro-carga-execucao-2026-10-25.md` registra limites: sem migração exaustiva ou nova certificação visual; correções operacionais vinculadas e demais jornadas continuam pendentes. Os parágrafos seguintes preservam o estágio anterior.

Atualização24/10,23:18: rateio por competência da base, parâmetros rascunho/prévia, fontes e identidade/regra capturadas, conciliação de legado e estorno próprio implementados. Build e476/476 testes no estado estabilizado; revisão independente confirmou correção TIP-01 de estorno contábil sem vínculo. O navegador voltou bloqueado no Work, portanto não houve aceite renderizado desta unidade. Ver `docs/rateio-execucao-2026-10-25.md`. Migração financeira completa e demais estados/jornadas permanecem abertos; o parágrafo seguinte preserva o estágio anterior.

Implementação parcial: conciliação com filtro, líquido e origem venda/fiado; rollback de resolução, tarifa e liquidação; fiado com revisão, chave idempotente, comprovantes e recebimento eletrônico ligado à conciliação sem criar venda; previsão explicita vencidos/datas inválidas; taxas/fixas/rateio/pagamento de fornecedor com guardas adicionais. Testes em `fiado-operations` e `finance-operations`. Campos de rateio, migração completa de cenários e estados visuais ainda exigem auditoria. Nova tentativa de navegador em 23/10 retornou desabilitado no Work; não houve aceite visual.

- [ ] Dar à Conciliação uma fila por situação, com bruto, tarifa, líquido, venda de origem e próxima ação.
- [ ] Mostrar na previsão o saldo inicial, eventos incluídos/excluídos e motivos, sem confundir disponibilidade observada com receita futura.
- [ ] Tornar títulos de fiado, atraso, limite, recebimento parcial e saldo legado claros.
- [ ] Revisar taxas, despesas fixas e rateio de serviço junto aos seus efeitos; não tratá-los como formulários isolados.

**Aceite:** liquidação e recebimento repetidos não duplicam efeitos; ajustes têm motivo; eletrônico offline é bloqueado; recebidos não voltam à projeção; gorjeta não vira receita do restaurante.

### 8. Cadastros, cardápio e complementos

Atualização 25/10, cardápio: MENU-01 e perdas de foco foram reproduzidos e corrigidos pelo autor. Taxa, tributo e variação são exibidos com até duas casas, preservando a precisão do cálculo. Edição numérica e seleção mantêm os controles comuns; somente o tributo muda de estrutura ao selecionar serviço. A revisão mantém seu acionador para cancelar; restauração e aplicação mantêm a reavaliação global do HH e devolvem foco aos botões atuais. Dirigida 42/42, ampla posterior 680/680 em 53 arquivos e quatro auditorias passaram. Revisão independente/renderizada continua pendente, sem aprovação visual nova. Ver `docs/cardapio-precisao-execucao-2026-10-25.md`.

Atualização 25/10, formulário da Empresa: gravações após cancelar/Escape/reset/carga, repetição e rascunho obsoleto foram bloqueadas. Erros indicam o campo dentro do diálogo e permitem corrigir sem perder o rascunho; carga recusada não inutiliza a edição. Depois de salvar pela tela, o foco retorna ao botão atual de editar. EMP-FORM-LOAD01 foi corrigido/rechecado; 31/31 dirigidos e 10/10 cenários independentes passaram. Auditorias atuais de perfis/nomes não tiveram divergências; ampla posterior 614/614 em 47 arquivos, sem casos pulados e com manifesto íntegro. O aceite visual e os estados não auditados dos demais formulários permanecem abertos. Ver `docs/empresa-formulario-execucao-2026-10-25.md` e revisão.

Atualização24/10,22:53: Fidelidade, Equipe/Palco e cancelamento de Delivery aceito têm implementação e regressões. Suíte final450/450 com a nova navegação. Achados LOY01,TEAM01/02 e DLC01 corrigidos e rechecados independentemente em código/harness. Revisão renderizada dos complementos percorreu1365/390 e levou às correções de foco em Reservas e posição/foco de navegação; reauditoria confirmou os três casos. Restam minors de permissões extensas da Equipe e descoberta de música no App, além dos estados/jornadas não auditados. Ver documentos de execução por frente e `complementos-revisao-renderizada-2026-10-24.md`. Ainda não é aceite integral. Os parágrafos seguintes são registros históricos anteriores, não a posição final desses fluxos.

Atualização 24/10,06:09: fidelidade tem benefício efetivo na comanda, reserva/consumo/devolução de pontos, acúmulo sobre mercadoria líquida e trilha validada na carga. Build OK e suíte397/397. Veja `docs/fidelidade-execucao-2026-10-24.md`. A etapa continua parcial: sem aceite visual de Fidelidade/Delivery/Reservas; equipe/música, cancelamento de pedido aceito/perdas, estados completos e etapas posteriores continuam abertos. Os registros abaixo preservam a sequência de execução.

Verificação de24/10,05:47:373/373 na suíte completa. O contrato de Delivery foi reconciliado sem sobrescrever os cinco testes já encontrados; há transações e carga validada, mas não aceite integral. `docs/delivery-execucao-2026-10-24.md` detalha as evidências. Cadastros/cardápio/horários tiveram reauditoria renderizada no recorte anterior; Delivery/Reservas ainda não: o navegador voltou desativado no Work. Permanecem fidelidade, cancelamento após aceite/perdas, equipe/música, estados completos e todas as etapas posteriores do plano.

Execução parcial em 24/10: cadastros validados/transacionais com busca e recursos anteriores preservados; engenharia com aplicação revisada e histórico protegido; horários com rascunho/atual/prévia, vigência e relógio simulado explícito; reservas/fila com capacidade declarada, assento conferido e vínculo à comanda. Delivery agora tem aceite atômico, reserva/baixa da ficha, tickets por item no KDS, despacho e venda única com preço, custo e comissão congelados; a integração externa continua declaradamente simulada. Detalhes e pendências em `docs/cadastros-execucao-2026-10-24.md`. Revisão renderizada independente retomada para cadastros/cardápio/horários; correções em reauditoria. Fidelidade, equipe/música e aceite integral continuam abertos.

Priorizar dentro desta frente:

1. Produtos, empresa, fornecedores e clientes: informações necessárias às jornadas principais, busca e edição com efeito explícito.
2. Engenharia de Cardápio e Preços por Horário: atual × cenário, vigência e aplicação sem reescrever histórico.
3. Reservas/fila e Delivery: estados, capacidade, vínculo com atendimento e simulação de marketplace claramente identificada.
4. Equipe e Palco/Músico: consistência e ligação às operações existentes; menor peso na demonstração principal.

**Aceite:** salvar/cancelar, pesquisa, vazio, validação, ações destrutivas e permissões seguem o mesmo padrão. Uma mudança em cadastro tem consequência previsível no PDV, ficha ou relatório. Complementos não exigem novas integrações reais.

### 9. Navegação e padrões compartilhados

Atualização 25/10, recuperação de erros: seis falhas de foco foram reproduzidas em Equipe, perda, reserva, fila, premissas Delivery e movimento de Caixa. Os validadores agora associam o erro ao campo correspondente, preservando ajuda anterior, rascunho, permissões e regras de gravação. Os 21 novos testes e a bateria direcionada 162/162 passaram. A matriz finita repetida passou 120/120 e agora exige foco no campo representativo dos 14 modais. A ampla do novo HTML passou 661/661 em 50 arquivos; nomes/rotas/perfis também foram revalidados. Revisão independente desta unidade, foco após todas as gravações e teclado nativo continuam pendentes. Ver `docs/formularios-recuperacao-execucao-2026-10-25.md`.

Atualização 25/10, busca e XML: inventário do estado inicial das 44 rotas do Gerente inspecionou 94 campos e localizou a busca de Vendas e a seleção de XML sem nomes explícitos. Foram identificadas sem alterar o fluxo de importação. O foco de Vendas agora acompanha filtro/consulta; SHARED-QUERY01, encontrado pelo revisor, recebeu escape de texto para consultas com aspas. Cinco testes novos, dirigida 27/27 e ampla 604/604 em 46 arquivos passaram; a revisão independente terminou com 9/9 cenários e confirmou a correção. Auditorias do HTML corrigido passaram com 924 tentativas de rota, 16 casos de formulário/147 campos e 44 rotas/94 campos iniciais. Esses inventários se sobrepõem e não provam todos os estados. Ver `docs/campos-compartilhados-execucao-2026-10-25.md` e revisão.

Atualização 25/10, campos financeiros: nomes/moeda/meio e foco inline de Taxas/Despesas foram corrigidos após reproduzir a perda de foco no DOM. A remoção de despesa agora tem prévia, cancelamento e confirmação protegida contra alteração/repetição, preservando Folha e a transação existente. FINFIELD-FOCUS01 foi corrigido e rechecado independentemente; 34/34 dirigidos e 8/8 cenários do revisor passaram. Auditoria ampliada: 14 modais, duas páginas e 147 campos sem divergências. A ampla desse recorte passou 599/599 e a versão posterior acima passou 604/604; os demais estados e o aceite visual continuam abertos. Ver `docs/financeiro-campos-execucao-2026-10-25.md` e revisão.

Atualização25/10: a auditoria de abertura de14formulários do Gerente inspecionou140campos e encontrou12sem nome acessível na composição da ficha. Nomes/IDs/unidades e foco após editar/adicionar/remover foram corrigidos; seis testes próprios e sete rechecks independentes passaram, sem efeito de edição de rascunho no estoque. O diagnóstico repetido não encontrou divergências nesse recorte. A revisão renderizada/teclado nativo e o conjunto completo de estados continuam abertos. Ver `docs/ficha-campos-execucao-2026-10-25.md` e revisão.

Execução24/10,22:53:43 destinos agrupados por tarefa/perfil, busca, menu compacto, contexto e histórico nativo implementados. Vocabulário definido.450/450 testes; reauditoria de posição/foco em1365/390 passou no recorte declarado. `docs/navegacao-execucao-2026-10-24.md` detalha evidências e limites. Padrões de todos os formulários/valores, temas/zoom, todos os perfis/rotas e estados completos ainda precisam de auditoria.

- [x] Organizar os 43 destinos por tarefas e perfil, com entrada operacional e entrada gerencial claras, preservando acesso aos recursos existentes.
- [ ] Padronizar títulos, botões, campos monetários, filtros, estados, confirmações, foco e retorno após detalhe.
- [x] Definir um vocabulário comum para pedido, lote, comanda, venda, recebimento, liquidação, fechamento de turno e encerramento do dia.
- [ ] Conferir descoberta de ações no celular e navegação de volta sem perda de filtro/seleção.
- [ ] Revisar a rota legada `ctb` antes de removê-la ou deixá-la sem menu; não consolidar bases contábeis por aparência.

**Aceite:** o operador encontra a próxima tarefa sem percorrer o menu inteiro; teclado alcança e identifica as ações; alterações compartilhadas não degradam Cliente e PDV.

### 10. Ensaio e entrega

Conferência independente de 25/10: a matriz cobre os 45 itens e dez aceites explicitados; cobertura documental não é aprovação de todas as linhas. A ampla posterior aos campos da ficha passou 589/589 em 44 arquivos, sem casos pulados e com manifesto íntegro. O recorte financeiro é posterior e terá resultado completo próprio. A revisão localizou lacunas concretas de nomes/foco/remoção inline, em correção na etapa 9, mantendo as demais pendências. Ver `docs/matriz-aceite-revisao-2026-10-25.md`.

Auditoria de25/10: `docs/matriz-aceite-ux-2026-10-25.md` relaciona os itens e aceites das dez etapas às provas e pendências. A varredura de43destinos+ctb, sete perfis e três estados passou924tentativasDOM, sem substituir revisão de formulários ou visual. O roteiro agrupa três histórias mantendo13passos e510segundos estimados. As histórias atuais operaram ações públicas eDOM desde reset, incluindo documento local, conciliação/liquidação, Conferência, histórico e alvo;8/8dirigidos e583/583na ampla anterior ao ajuste de campos da ficha. Revisor independente confirmou as histórias ampliadas. Ainda faltam apresentação real cronometrada, artefato renderizado, captura atual, revisão final do conjunto e pacote final; os itens abaixo não foram marcados apenas pelo ensaio automatizado.

- [ ] Executar três histórias: atendimento completo; gestão do dono; fiscal/contador.
- [ ] Testar estado inicial, vazio, filtros sem resultados, valores inválidos, offline, clique repetido, cancelamento, transferência, reset e cenário carregado.
- [ ] Rodar build, regressões relevantes e suíte completa; reauditar os casos corrigidos com revisor independente.
- [ ] Inspecionar em navegador autorizado os tamanhos desktop/PDV/tablet/celular, temas e zoom; registrar separadamente o que ainda não puder ser verificado.
- [ ] Atualizar o roteiro e as capturas do material de apresentação após estabilizar as telas; só então gerar novo ZIP com evidências atuais.

**Aceite:** roteiro de 7–10 minutos repetível; nenhuma promessa de integração real; origens dos números explicáveis; estados de recuperação demonstráveis; pendências técnicas/visuais declaradas. Ensaio físico ou visual não é marcado como feito apenas por testes DOM.

## Cobertura de todas as entradas do menu

| Grupo | Rotas / telas cobertas | Destino no plano |
| --- | --- | --- |
| Já revisadas | `cliente`, `salao` | Regressão nas etapas 2–10; visual ainda pendente. |
| Produção e salão | `kds`, `tv` | 2 |
| Caixa e evidências | `caixa`, `conf`, `vendas`, `aud` | 3; histórico/auditoria também servem às demais frentes. |
| Decisão do dono | `dono`, `radar`, `exec`, `dash`, `indic`, `hist` | 4 |
| Estoque e abastecimento | `estoque`, `prod`, `inv`, `forn`, `fornec`, `produtos`, `cmv` | 5; cadastros harmonizados em 8. |
| Fiscal e contador | `fiscal`, `trib`, `saude`, `simdas`, `cont`, `rel` | 6; relatórios também validam 3–7. |
| Finanças | `conc`, `fluxo`, `fiado`, `taxas`, `fixas`, `rateio` | 7 |
| Cardápio | `menu`, `hh` | 8 |
| Complementos e cadastros | `resv`, `deliv`, `clientes`, `equipe`, `musico`, `empresa` | 8 |
| Apresentação | `demo`, `alvo` | 9–10 |

Total: 43 destinos. `ctb` é a 44ª rota interna, fora do menu atual.

## Fronteira de escopo

Entram neste plano a revisão de interface e interação, correções necessárias à coerência local, navegação, dados demonstrativos, testes e documentação. Backend, banco multiusuário, autenticação de produção, autorização real por mesa, pagamentos reais, integrações com marketplaces, certificado/CSC, SEFAZ e validações de piloto/contador continuam na etapa posterior à captação, conforme orientação do usuário.

Não há dependência de fornecer esses elementos externos para começar a etapa 1 ou revisar o KDS. A indisponibilidade de inspeção visual não impede código/testes/planejamento, mas mantém a respectiva verificação aberta.

## Checklist executivo

- [x] 1. Corrigir UX-01 a UX-05 e adicionar regressões dos estados alternativos.
- [x] 2. Revisar KDS/TV e revalidar Cliente → PDV → preparo → entrega.
- [x] 3. Revisar Caixa/Conferência e conciliar o mesmo turno entre telas.
- [ ] 4. Definir o Painel do Dono como entrada e organizar Radar/análises. Funcionalidade implementada; aceite integral reaberto após auditoria das bases mensais.
- [ ] 5. Conectar compra, estoque, ficha, produção, contagem e CMV.
- [ ] 6. Revisar fiscal/contador com evidências, bases e limites claros.
- [ ] 7. Revisar conciliação, previsão de caixa, fiado e despesas.
- [ ] 8. Harmonizar cadastros, cardápio e operações complementares.
- [ ] 9. Consolidar navegação e padrões compartilhados sem perder recursos.
- [ ] 10. Ensaiar jornadas, executar verificações e gerar o pacote final.

## Execução da rodada KDS

Implementação local das etapas 1–2 em `src/kds.js/css`, integrada a Cliente/PDV e relatório SLA; correções UX-01 a UX-05 cobertas por regressões. A conferência visual foi retomada após restabelecer o acesso e concluída em desktop/celular nos dois temas, tablet, TV e diálogos; houve reauditoria independente das correções. As capturas intermediárias permanecem históricas; usar `kds-final-*`. Evidências, escopo e pendências em `docs/kds-ux-2026-10-23.md`.

## Execução da rodada Caixa + Conferência

Etapa 3 concluída no protótipo local. Implementação em `src/cash-operations.js/css`, integrada ao PDV, movimentos da gaveta, fiado e relatório. O recorte identifica turno, operador e data; contagem original, diferença, passagem e revisões permanecem rastreáveis. A ação de apuração é própria e o celular seleciona o fechamento antes dos KPIs. São 30 regressões específicas; revisão independente de código com dois P2 corrigidos e revisão visual com três majors corrigidos e reavaliados. Evidências: `docs/caixa-ux-2026-10-23.md`, `validacao/caixa-revisao-visual.md`, logs e manifesto de entrega. Este aceite é da etapa 3; não encerra as etapas posteriores.

## Execução da rodada Painel do Dono + Radar

O Painel do Dono tornou-se a entrada de decisão diária: separa realizado no cenário, referência histórica sintética e projeção; expõe resultado antes de fixos/DAS sem apresentá-lo como lucro final; e direciona as pendências para a tela que contém a evidência. O Radar passou a ser uma fila ordenada por criticidade. O fechamento só pode ser registrado pelo Gerente depois das verificações de caixa, NFC-e e conciliação, é idempotente e grava a decisão na trilha local — sem transmitir dados ou encerrar competência. Implementação em `src/owner-dashboard.js/css`, com cobertura em `tests/owner-dashboard.test.cjs`; `npm test` passou com 195 testes em 23/10/2026. A inspeção visual em dispositivo físico permanece uma pendência transversal da entrega.

### Reauditoria de aceite de 23/10

A declaração anterior de conclusão da etapa 4 foi prematura. A reauditoria reproduziu mistura de datas, rótulo de fiado como recebido, divergência declarada da DRE, fechamento com operação ativa, falta de rollback da auditoria, registros herdados após reset/carga e ausência de retorno aos alertas. Foram corrigidos com regressões RED→GREEN: seleção diária sem inferir data desconhecida, recebido separado de fiado, contexto da DRE condizente com seu cálculo agregado, fechamento bloqueado por caixa/comanda aberta, rollback, reset/carga validados e retorno com restauração da rolagem. Indicadores agora usam o mesmo relatório SLA filtrado. A base de projeção do Executivo é explicitada como referência, mas a harmonização mensal/fiscal completa permanece aberta.

Na etapa 5 foram adicionados `src/stock-operations.js/css`: inventário com revisão e motivo; OP condicionada ao estado e à prévia; lotes rastreados consumidos antes de preparo sob demanda; falta de insumo bloqueia envio; compra com destino produto/insumo e conversão explícita; efeitos e movimentos preservam chave da nota; entradas alimentam o CMV; contagem reduz saldo de lotes; ficha referenciada não é excluída; serviços não têm estoque. A jornada compra → venda paga → preservação do preço/custo tem regressão integrada. Suíte atual: 228/228. Fichas, perdas e os estados alternativos completos ainda precisam da auditoria de encerramento, além do ensaio final e pacote novo da etapa 10. O ZIP anterior não foi atualizado nesta rodada.
