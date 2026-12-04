# Plano de UX — revisão final funcional independente

26/10/2026. Juiz: `/root/acceptance_review`, separado do implementador. Autoridade: os 45 itens e dez aceites de `plano-de-ataque-ux-2026-10-23.md`; a matriz de aceite é confrontada com fontes e provas, não adotada como julgamento. Fronteira: protótipo local para investidores. Backend, autenticação de produção, pagamentos reais, SEFAZ, marketplace, piloto e validação profissional permanecem posteriores à captação.

**Decisão final funcional, após o adendo de rechecagem:** FINAL-RECON-FORM01 foi corrigido e passou em 14/14 casos/grupos próprios no HTML `279c812f2f2055f75e42e5903398054403aad399d259ec85f02700d9a341daab`. Nenhum achado funcional importante permanece aberto nas provas efetivamente revistas. Recomendo prosseguir aos gates de UX/apresentação ainda pendentes; isso não aprova integralmente as 55 linhas nem conclui o plano. As classificações iniciais e a reprodução defeituosa no baseline `6546…` são preservadas abaixo, com sua atualização explícita no adendo.

## Adendo final — rechecagem da Conciliação

Executada pelo mesmo juiz em 26/10/2026, depois da liberação explícita de concorrência pelo autor, em sequência, sem suíte ampla ou GUI:

| Prova própria | Horário UTC | Resultado observado | Evidência |
|---|---|---|---|
| Seis casos originais | 04:22:23.291→04:22:26.011 | 6/6; exit 0; terminal aproximadamente 3,07 s | `final-functional-review-recon-state-recheck.json` |
| Oito grupos adicionais | 04:22:26.646→04:22:31.509 | 8/8; exit 0; terminal aproximadamente 5,30 s | `final-functional-review-recon-extra-recheck.json` |

Os dois JSONs registram zero erros JSDOM, hash inicial/final igual ao hash corrigido acima e `inputsUnchanged=true`. Os arquivos `before` permanecem intactos. Nos quatro caminhos originais após Cancelar/Escape, o botão real não mudou tarifa, bruto, status, trilha ou auditoria; os dois controles válidos continuaram gravando.

Os oito grupos adicionais cobrem os dois formulários, quatro grupos cada, com várias fronteiras dentro de cada grupo:

- Outro diálogo, cópia por `modal` e substituição direta com os mesmos IDs recusam o pedido antigo sem alterar fontes ou capturar foco do diálogo atual.
- Alteração de evento por `RECON.setFee`, alteração diagnóstica do pagamento da venda, recebimento real de Fiado posterior à abertura e navegação de rota recusam a base antiga. A comparação é com o estado posterior à mudança legítima, preservando essa mudança.
- Reset/carga aceita invalidam o pedido. JSON/shape recusados conservam nó/rascunho; offline/perfil sem acesso não gravam e focalizam o resumo. Restaurar as condições permite confirmar a edição válida.
- Erros sucessivos apontam motivo e tarifa/origem, preservam ajuda ARIA anterior e rascunho; cancelar retorna ao acionador conectado. Identidade do evento com aspas, apóstrofo, `&` e `<` continua acionável. Outra referência não grava; falha de auditoria reverte fontes e conserva edição/foco; retry grava uma vez e retorna à ação atual do mesmo evento. Repetição é recusada e a API pública `setFee` continua funcionando independentemente do formulário.

A leitura da correção em `src/reconciliation.js` confirmou pedido criado após `modal`, com tipo/evento/nó real/rota/assinatura de CO+SL+FiadoReceipts, invalidação no encerramento/substituição/reset/carga aceita, recuperação por FormFeedback e retorno ao evento. Os núcleos/transações não foram reimplementados pelo revisor. Não atribuo a estes 14 grupos uma reexecução dos 33 casos anteriores de formulários/cardápio, que continuam vinculados ao hash anterior; a bateria atual do autor inclui regressões de Fiado/Cardápio e histórias integradas.

A leitura posterior do auditor/JSON confirmou **18 representantes/136 fases**, zero falhas, hash inicial/final estável no artefato corrigido e foco inválido registrado nos 16 modais. As duas entradas RECON preparam contraparte por `RECON.demo()` antes da medida de pureza de abertura; `S.CO` integra o snapshot. Os estados N/A inline, cadastros editados e demais limites continuam declarados. Os demais JSONs do mesmo hash registram 18 aberturas/155 campos sem issues, 44 rotas/94 campos iniciais e 924 tentativas por perfil/estado sem falhas. Não executei essas auditorias.

O resumo da ampla do autor `suite-reconciliation-form-state-files/summary.json` foi lido: **703/703, 55 arquivos, status aprovado, zero falhas/cancelamentos/skips/TODO e `inputsUnchanged=true`**, de 04:17:03.713 a 04:21:46.077 UTC. A prova própria é a rodada 14/14 acima; não essa ampla. Leitura consolidada em `final-functional-review-read-evidence-279c812f2f20.json`; nova leitura `certutil` confirmou o hash final. Não há executor Node do revisor ativo.

Atualização dos julgamentos afetados: **7.1** passa a provado no recorte da fila/formulários ensaiados; **8.A e 9.2** deixam de estar contraditos pelo achado e continuam parciais pelo alcance comum mais amplo; **10.2** continua parcial, agora com os dois formulários adicionais exercitados; **10.3** possui ampla/recheck funcional atuais, mantendo os gates finais distintos. Nenhuma outra linha é promovida automaticamente. A recomendação retida no baseline é substituída pela recomendação de prosseguir à validação de UX/apresentação, sem certificação global de todos os inputs ou ausência de outros defeitos.

## Decisão inicial preservada — baseline `6546…`

Solicitar correção e rechecagem de FINAL-RECON-FORM01 antes de recomendar o conjunto funcional. A implementação tinha provas relevantes nas dez frentes, mas a matriz de 120 estados era finita: dois formulários de Conciliação fora dela gravaram após Cancelar/Escape. O julgamento e suas fontes abaixo descrevem esse baseline; a correção recebe crédito apenas pelo adendo efetivamente executado acima.

## Artefato, método e proveniência

Base da leitura e reprodução: `Fecho_ERP_v10_17.html`, SHA-256 `6546ca14de5e82db7e56d6e022ac53f506e39b3144a29d25f77f23fca1bfc432`. A ampla do autor terminou em 26/10 às 04:05:28.841 UTC: 683/683, 54 arquivos, zero falhas/cancelamentos/skips/TODO e `inputsUnchanged=true`, conforme leitura de `suite-menu-review-validity-files/summary.json`. Não executei essa ampla, build ou as quatro auditorias.

Foram lidos o plano/matriz, os auditores e seus resultados, implementações críticas e asserções relevantes de KDS, Caixa, Dono/origens, estoque, fiscal/pacote, finanças, cadastros, horários, reservas, Delivery, Equipe/Palco, navegação e histórias integradas. Fontes são identificadas por arquivo e função/caso em cada linha abaixo. Um teste com nome abrangente recebeu crédito apenas por suas asserções; uma chamada de controlador não foi chamada de gesto nativo.

Há três níveis distintos de evidência:

- **Própria atual:** rechecagem de Fiado/formulários/cardápio, 33/33 no hash acima, executada em 25/10 às 19:28 UTC e consolidada em `formularios-cardapio-revisao-2026-10-25.md`. Seus JSONs completos, scripts, hash inicial/final e ausência de erros JSDOM foram conferidos novamente. A interrupção ocorreu depois das provas e antes da devolutiva; a falta de transcript terminal separado está declarada naquele parecer.
- **Própria nova:** seis experimentos finitos de Conciliação em 26/10, com dois caminhos válidos aprovados e quatro recusas esperadas reprovadas. Sem alteração de produto, build, testes ou harness. Artefatos e terminal abaixo.
- **Lida:** testes e logs do autor, relatórios independentes históricos e JSONs das auditorias. Não atribuo sua execução a esta rodada. Uma aprovação histórica em outro hash não certifica automaticamente aparência ou todos os estados do atual.

O leitor próprio `final-functional-review-read-evidence.py` registra o vínculo dos JSONs com o HTML e confere exatamente 55 IDs únicos neste parecer. Esse procedimento é leitura documental; não reexecuta aplicação ou auditoria. Os caminhos de evidências auxiliares neste documento usam `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/` como diretório base.

Às 04:15 UTC, durante a correção do autor, o leitor já encontrou HTML `279c812f2f2055f75e42e5903398054403aad399d259ec85f02700d9a341daab` e os quatro JSONs ainda no baseline `6546…`; registrou corretamente `currentHashMatches=false`. Esse registro foi preservado em `final-functional-review-read-evidence.json`. Não é nova auditoria verde nem contradição da ampla anterior: documenta a fronteira entre o baseline revisado e a correção ainda em trabalho. O revisor aguarda liberação para sua rechecagem no novo artefato.

## Achado comunicado antes da decisão

**FINAL-RECON-FORM01 — major/P2: formulários encerrados continuam autorizando gravação.** Local: `src/reconciliation.js:110–112`, `saveResolution` e `saveFee`. Os controladores leem os campos remanescentes e delegam ao núcleo; não exigem pedido vigente nem diálogo visível. Cancelar/Escape fecha o modal, mas conserva os campos e o botão, que continua com handler válido.

Reprodução independente, em instância isolada para cada caminho:

1. Criar venda PIX de R$16 com snapshot e contabilidade; ingerir evento correspondente. Abrir `RECON.feeDialog`, preencher tarifa R$0,37 e motivo válido, guardar o botão real de Conferir tarifa. Fechar com `closeM()` ou Escape; confirmar que `#mod` está `display:none`; chamar `.click()` naquele botão real. Resultado: tarifa antes ausente vira R$0,37; trilha e auditoria recebem a conferência, apesar do formulário encerrado.
2. Para a resolução, usar evento divergente de R$17 para a venda de R$16; abrir `RECON.edit`, escolher `adjust`, preencher motivo e guardar o botão real. Depois de Cancelar ou Escape, clicar esse botão muda bruto de R$17 para R$16 e status `div` para `ok`, registrando resolução.

Isso é validade do pedido em DOM, não alegação de que um usuário consegue clicar por ponteiro num botão oculto. É o mesmo limite de ação antiga usado nos recortes de Empresa, estoque, Fiado e Cardápio; não exige proibir as APIs públicas independentes de edição financeira.

Scratch: `final-functional-review-recon-state.cjs`; evidência imutável desta reprodução: `final-functional-review-recon-state-before.json`. Rodada 26/10 04:09:18.156→04:09:20.150 UTC, terminal exit 1, aproximadamente 2,27 s. **2/6 passaram, quatro falharam**, zero erros JSDOM; hash inicial/final igual ao hash da base. Os dois casos de controle com formulário aberto gravaram corretamente, afastando uma fixture sem evento válido. O achado foi enviado ao autor imediatamente; nenhum Node do revisor permaneceu ativo durante a correção.

Correção necessária no recorte existente: vincular os dois pedidos aos seus contextos/nós/bases e invalidar encerramento/substituição/carga/reset, preservando APIs de núcleo, transação, permissões e recuperação. Rechecagem deve demonstrar recusa sem fontes ou auditoria novas e ainda permitir edição válida/rollback/retry. Não é pedido de integração ou função financeira nova.

## Julgamento inicial por requisito, com atualizações no adendo

**Provado:** evidência funcional concreta para o alcance local descrito, sem certificação visual. **Parcial:** parte do requisito tem prova, mas o enunciado completo pede alcance adicional. **Ausente:** falta a evidência requerida da versão atual. **Contradito:** existe contraexemplo reproduzido; não significa que todos os demais comportamentos da linha falhem. Não há soma dessas classificações que converta automaticamente o plano em aprovado.

### 1. Base

| ID | Julgamento | Evidência inspecionada e alcance restante |
|---|---|---|
| 1.1 | Provado | `kds.js`, guardas de `V.exec/V.dash` e ajuste do indicador; `kds.test.cjs` verifica vazios, negativo fora de `b.ok`, pronto sem “entregue” e rollback. As regressões exercitam UX-01–05, não apenas títulos de testes. Build atual tem registro do autor. |
| 1.2 | Provado no recorte | Mesmas guardas mostram sem base/sem amostra; KDS informa horário desconhecido/futuro; `owner-dashboard.current` não infere data e explicita exclusões. A semântica textual e a classe foram verificadas por código/asserção; cor e compreensão renderizada continuam fora desta decisão. |
| 1.3 | Provado no recorte | `kds.test.cjs` verifica reset/carga antiga sem herdar entregas; `owner-dashboard.test.cjs` limpa fechamento e recusa carga malformada; Navigation revoga contexto. Isso prova as transições ensaiadas, sem dizer que toda combinação de formulário foi percorrida. |
| 1.A | Provado no recorte | `kds.test.cjs` abre exec/dash/indic sem vendas/KH, recusa NaN/Infinity, separa pronto/entregue e sinal negativo; 683 regressões atuais preservadas no resumo do autor. Auditoria de rotas amplia padrão/offline/sem movimento, sem garantir ausência universal de erro numérico em todo input. |

### 2. KDS e TV

| ID | Julgamento | Evidência inspecionada e alcance restante |
|---|---|---|
| 2.1 | Parcial | `kds.js` compõe identidade mesa/comanda/ticket/batch/praça, quantidade finita e notas capturadas. `kds.test.cjs` confere comanda/lote/observação/praça; outro caso verifica `q=1` e envios distintos. O título do primeiro teste não verifica sozinho o texto da quantidade nem hierarquia visual; trace histórico não substitui hierarquia do build atual. |
| 2.2 | Provado funcionalmente | `validTime`, tempos de início/pronto e `advance` guardam marcos diferentes; ajuda explicita espera/preparo/pronto há. Testes recusam tempo futuro/desconhecido e relatório usa SLA capturado na conclusão. Legibilidade desses relógios continua gate renderizado. |
| 2.3 | Provado funcionalmente | `filtered`, `urgency`, `sla`, filtros/busca/origem/estado usam identidades, prazos por praça e desempate por antiguidade; testes verificam vazio recuperável, configuração Gerente e ordenação de urgência. Não provam descoberta por primeiro usuário. |
| 2.4 | Provado no recorte | `token/checkTicket/confirmDelivery`, histórico/restore e epoch recusam repetição, transferência e carga; testes exercitam motivo, cancelamento de comanda e reentrega sem segunda métrica. A trilha guarda entrega/restauração, sem consumir estoque na evolução KDS. |
| 2.5 | Provado no recorte | `kds.test.cjs` opera App→dois itens de lote, pronto parcial, confirmação final, PDV com lotes distintos, transferência e cancelamento. `jornadas-integradas` percorre App/KDS/PDV/pagamento. A integração é local; ensaio da história atual em tela permanece aberto. |
| 2.6 | Parcial | `tvBoard` projeta mesa/estado parcial e exclui Delivery; teste procura ausência de descrição, nota, comanda e R$, e verifica shell público oculto. Privacidade nesse markup tem prova; leitura à distância/equipamento atual não foi observada. |
| 2.A | Parcial | Asserções provam comandas/lotes distintos, repetição, confirmação e ausência de sumiço sem evento. Testes de integração e revisão histórica sustentam regressão. Filtros foram exercitados em DOM; teclado nativo e alvos de toque atuais não foram aferidos. |

### 3. Caixa e Conferência

| ID | Julgamento | Evidência inspecionada e alcance restante |
|---|---|---|
| 3.1 | Provado no recorte | `Cash.summary` seleciona turno e movimentos vinculados, declara operador/data; teste inicial exige PIX/cartão zero no turno201 e gaveta150, excluindo o histórico sem vínculo. O legacy fechado explicita ausência de origem em vez de vinculá-lo ao operador atual. |
| 3.2 | Provado no recorte | `summary` separa salesNet/service/pay/receipts/expected/electronicPending; testes mostram fiadoPIX sem nova venda/gaveta e só reduzem eletrônico pendente após liquidação contabilizada. O rótulo de herdada foi testado depois da abertura seguinte. |
| 3.3 | Provado no recorte | `move/openClose/submitClose/submitOpen` distinguem contagem, fundo e cofre. `cash-operations.test.cjs` exige motivo/ciência, bloqueia fundo>contado/negativos/base alterada, conserva original e reverte falha de log. Prova própria recente cobre erro/rascunho de movimento, não todo formulário de fechamento. |
| 3.4 | Provado no recorte | `filtered/detail/previewFix/confirmFix/reverse/confirmEsc` expõem fila, evidência e efeito. Testes exigem Gerente/motivo/prévia, original preservado, estorno dependente bloqueado, decisão de apuração própria e retorno à edição após cancelar prévia. |
| 3.5 | Provado no recorte | Testes e história integrada comparam `[S.C,S.K]` antes/depois da passagem/reabertura; fundo é distinto de recolhimento; `tipo=dia` exige autorização Gerente quando há comandas. Não fecha comandas para trocar operador. |
| 3.A | Provado no recorte | Venda mista do teste registra uma venda, dinheiro15,20/PIX20/troco líquido, esperado/calculado165,20; fechamento e `Reports.query('cxa')` coincidem. Correções não reescrevem venda/gaveta/original e exigem motivo/perfil. Isso preserva o aceite funcional histórico de Caixa sem certificar aparência nova. |

### 4. Dono e análises

| ID | Julgamento | Evidência inspecionada e alcance restante |
|---|---|---|
| 4.1 | Parcial | `OwnerDashboard.current`, `OwnerEvidence.sources` e `Reports` selecionam data, listam vendas/exclusões e conciliam origem/relatório detalhado. Testes distinguem48 detalhado de148 combinado e preservam escolha da base. DRE agregada declara sintético; a origem de cada indicador de todas as análises não foi exaustivamente reconciliada nesta rodada. |
| 4.2 | Provado no recorte | `owner-dashboard.js` rotula realizado, sintético e resultado antes de fixos/DAS; `fiscal-context.basis` explicita referência/mês/saldos informados e exclusões. Asserções verificam crédito separado de recebido e diferença de base da DRE. Não iguala artificialmente todos os painéis. |
| 4.3 | Provado no recorte | `OwnerEvidence` enumera IDs/valores nativos e assinatura do alerta; testes recusam origem obsoleta/perfil/reset, usam status derivado da conciliação e retornam a filtro/data/foco/scroll DOM. A presença do retorno não certifica sua descoberta visual. |
| 4.4 | Provado no recorte | `closure/closeDay` exigem caixa/comanda/pendências e rollback. `service-closure.js` acrescenta mercadoria coberta e serviço encaminhado com ressalva, motivo/responsável/histórico, revogação e captura de decisão. Fonte não afirma NFS-e ou encerramento fiscal real. |
| 4.A | Parcial | Origens do dia/relatório e separação de bases têm comparação automatizada; a história de gestão consulta fonte, Radar e fechamento bloqueado sem mutação. Não foi observada leitura breve de um apresentador explicando resultado/prioridade nem reconciliação renderizada ampla. |

### 5. Estoque, compra, produção e CMV

| ID | Julgamento | Evidência inspecionada e alcance restante |
|---|---|---|
| 5.1 | Provado no recorte | `StockOperations` distingue destino P/I, saldo após reserva, consumo de ficha e serviço sem estoque; `StockJourney` verifica associação única, ativo e não serviço. Testes bloqueiam falta de insumo, unidade fracionária indevida e duplicidade de consumo, preservando fontes. |
| 5.2 | Provado no recorte | Compra mostra destino/fator e antes/depois antes de `importPurchase`; recibo/movimento/CP/sugestão guardam chave. Testes verificam prévia sem aplicar, conversão2CX→40KG/custo19,90/total1132, unidade incompatível recusada e rollback de importação. Ainda falta trace do formulário atual em tela. |
| 5.3 | Parcial | `StockJourney.detail/act/back` reúne ficha/rendimento/lote/OP/perda/contagem; plano inicial e ficha vigente são comparados. `stock-editor-state.js` vincula nó/base, conserva branco e recusa obsoleto; revisões históricas fecham achados de associação/baixa/editores. Organização funcional existe; compreensão no contexto do item ainda não foi observada em artefato renderizado atual. |
| 5.4 | Provado no recorte | `CMV.check/evidence` usa limiar único, distingue perda de insumo/produto e agrega contagem/Delivery; `V.cmv` oferece investigação do item. Código informa hipóteses e recorte acumulado. Testes verificam entrada de produção sem consumo negativo e perda Delivery mostrada uma vez. |
| 5.A | Provado no recorte | Testes acompanham compra→estoque→venda paga/snapshot, OP→lote→envio sem segunda baixa; prévia de inventário exige impacto/motivo, recusa obsoleto/cancelado/inválido e reverte falha de auditoria. Preço/custo da venda congelados sobrevivem à edição atual. Não infere inventário físico real ou todas as unidades possíveis. |

### 6. Fiscal, cenário e contador

| ID | Julgamento | Evidência inspecionada e alcance restante |
|---|---|---|
| 6.1 | Provado funcionalmente | `FiscalContext.monitor`, `FiscalJourney.actions` e `basis` distinguem documento local, revisão de compra/cadastro, cenário e pacote; os destinos são oferecidos por tarefas permitidas. Isso prova estrutura/ações, não legibilidade ou descoberta real. |
| 6.2 | Parcial | `FiscalContext.status/detail` substitui autorização por simulada e declara sem XMLDSig/XSD/SEFAZ; serviço/PK/guia mantêm ressalvas. Testes recusam “LGPD Ativo/transmissão posterior” no monitor. Não houve varredura textual humana de cada rótulo/diálogo de todas as rotas nem apresentação oral atual. |
| 6.3 | Provado no recorte | `FiscalJourney.source/candidate/review/confirm/validate` vincula recibo/linha/destino, exige motivo/declaração, mostra antes/depois e preserva CFOP/CSOSN. A história fiscal opera compra→decisão→cenário→pacote/retorno; validação de carga e revisão histórica FJ-LOAD01 sustentam recusa sem origem contraditória. |
| 6.4 | Provado no recorte | `FiscalContext.detail` só mostra XML armazenado e DANFE ilustrativo, sem gerar ao consultar; retry é ação explícita local. Pacote distingue DRE contábil/gerencial e prévia por arquivo. Testes confirmam consulta sem mutação e rejeitado com valor preservado. Download observado em browser continua fora desta linha funcional. |
| 6.5 | Provado no recorte | `accountant-package.build/page` informa competência, geração, sintético, instantâneo documental sem filtro mensal, pendências e limites em tela/LEIA-ME/índice. Mês histórico omite gerencial não guardado. `valid/download` conserva prévia e recusa base alterada/cancelada/repetida. Não é homologação contábil. |
| 6.A | Provado no recorte | `fiscal-context.test.cjs` compara Tributos/Saúde/Hoje/relatório com mercadoria100, serviço50 separado e DAS4; potencial não aplica cadastro. `b6-package.test.cjs` lê ZIP/CRC/índice e DAS; `accountant-package` compara bytes da prévia e pureza. Diferença gerencial×razão é declarada, sem prometer identidade de bases distintas. Não comprova gerenciador de downloads real. |

### 7. Financeiro

| ID | Julgamento | Evidência inspecionada e alcance restante |
|---|---|---|
| 7.1 | Parcial com falha | `RECON.queue/viewStatus/isBooked` e fila mostram situação/bruto/tarifa/líquido/origem/trilha; testes verificam filtro, tarifa e liquidação atômicos. Porém FINAL-RECON-FORM01 permite gravar resolução/tarifa canceladas. A fila não pode receber aprovação irrestrita de interação até recheck. |
| 7.2 | Provado no recorte | `CashForecast.build` usa gaveta observada, aberto/datado/não liquidado; explicita legado/vencido/inválido/repasse Delivery não confirmado. Testes calculam100+29−40=89, excluem pendências e não mutam na consulta. Não infere banco nem certeza de recebimento futuro. |
| 7.3 | Provado no recorte | Fiado distingue título/saldo legado/recebimento e não cria venda. Prova própria9/9 cobre pedido/revisão, carga recusada, cancelamento, nó clonado, erro/foco, rollback/retry, parcial e quitação com botão desaparecido. Migração histórica rechecada garante cardinalidade título↔venda nos payloads exercitados. |
| 7.4 | Provado no recorte | `finance-ui` informa premissa/efeito na projeção e preserva tarifa real; `finance-fields` dá nomes/foco e revisão da remoção. `tip-operations.test.cjs` compara competência, fontes, nomes/regra congelados, legado e estorno próprio. Não há pagamento externo ou folha automática; faltam estados renderizados amplos desses efeitos. |
| 7.A | Provado no núcleo ensaiado | Conciliação/Fiado/rateio têm chaves, motivos, offline, rollback e contrapartes; forecast não agenda liquidado e gorjeta fica em passivo. Testes e revisão de carga recusam títulos/liquidações duplicados. FINAL-RECON-FORM01 é validade de pedido UI, não evidência de quebra dessas partidas ou necessidade de novo módulo de restituição. |

### 8. Cadastros e complementos

| ID | Julgamento | Evidência inspecionada e alcance restante |
|---|---|---|
| 8.1 | Provado no recorte | `Catalog`/testes conferem busca/chips/página/filtro, preço histórico, unidade/saldo protegido, inativação e exclusão vinculada. Empresa guarda nó/assinatura, valida campos e retorna ao Editar atual; revisão própria histórica10/10. Não se infere cobertura de todos os campos/condicionais só pela abertura dos cadastros. |
| 8.2 | Provado no recorte | Fontes `menu-simulator` e `price-schedules`, asserções de preço/HH e prova própria12/12: atual×cenário/vigência, precisão, controles preservados, promoção manual, snapshots, rollback e revisão vinculada ao nó. MENU-REVIEW01 rechecado em três variantes. O minor visual de precisão histórico não se converte em aprovação renderizada nova. |
| 8.3 | Provado no recorte | `reservations.test.cjs` exige capacidade/ocupação/data legada, vínculo à comanda, fila/histórico, cancelamento e rollback; Delivery congela aceite, reserva/baixa, produz/despacha/vende uma vez. Cancelamento aceita retorno físico só de revenda conferida e conserva perda preparada. Não promete conexão marketplace ou todas as combinações operacionais. |
| 8.4 | Provado no recorte | Equipe preserva último gerente/operador ativo, produção e rateio vinculados; Palco usa ID e fluxo App/mesa/Músico, motivo/confirmar/rollback sem áudio externo. Testes verificam efeitos cruzados e permissões. EQ-MIN-01/PAL-MIN-01 históricos continuam dívidas de apresentação, não bloqueios novos reproduzidos. |
| 8.A | Contradito no padrão de cancelamento | Catálogo/Empresa/Fiado/representantes têm provas finitas de salvar/cancelar/vazio/busca/perfil/destrutivo. A afirmação comum não vale para os dois formulários RECON: Cancelar/Escape não revoga gravação, conforme quatro falhas próprias. Os120 estados não contêm esses casos e não autorizam dizer “todos os formulários”. |

### 9. Padrões compartilhados

| ID | Julgamento | Evidência inspecionada e alcance restante |
|---|---|---|
| 9.1 | Provado no recorte | `Navigation.groups/allowed/navigate/setRole` preserva43 destinos por tarefa/perfil e entradas Atender/Gerir. Teste compara conjunto exato de NAV e recusa rota/perfil. Auditoria924 verifica coerência com ROLE em três fixtures; não avalia externamente se toda permissão de negócio está correta. |
| 9.2 | Contradito parcialmente | Há correções próprias rechecadas de ficha, inline financeiro, Vendas/XML e seis formulários/cardápio; controles/moeda/erro/foco/retorno têm provas específicas. FINAL-RECON-FORM01 contradiz cancelamento e validade comuns. Nem147campos/94campos nem14focos representam todos os diálogos/condicionais/retornos. |
| 9.3 | Provado como definição | `vocabulario-operacional-2026-10-24.md` define pedido/lote/ticket/comanda/venda/recebimento/liquidação/turno/dia e limites, compatíveis com KDS/Cash/Delivery inspecionados. O requisito de definir está cumprido; não foi certificado uso lexical de cada botão do produto. |
| 9.4 | Parcial | Navigation restaura filtros/foco/posição e histórico no DOM; revisão histórica real corrigiu NAV-POS/FOCUS e Reservas nas duas larguras. Descoberta no celular do build atual e todos os retornos nativos continuam sem prova ampla. |
| 9.5 | Provado funcionalmente | `navigation.js` restringe `ctb` a Gerente, explica cálculo legado com valores atuais e oferece cont atual sem consolidar bases. Teste verifica razão/cz/SL iguais e recusa Contador. A rota foi revisada e conservada deliberadamente; ausência no menu não é recurso perdido. |
| 9.A | Parcial | Busca por tarefa e botões nativos têm asserções; App/PDV preservados em testes KDS/POS/história integrada. Encontrar a próxima tarefa por descoberta e percorrer todas as ações por teclado nativo não foram observados nesta versão. Não inferir isso da presença de botão focável. |

### 10. Ensaio e entrega

| ID | Julgamento | Evidência inspecionada e alcance restante |
|---|---|---|
| 10.1 | Parcial | `jornadas-integradas.test.cjs` opera três histórias desde reset por controladores/campos, comparando entrega/venda/troco/turno, origens/relatório e compra/decisão/pacote. Revisão independente histórica8/8 foi lida. Não é ensaio humano literal dos13passos, que começam com passagem em ordem distinta do teste. |
| 10.2 | Parcial com contraexemplo | Rotas cobrem padrão/offline/sem movimento; baterias de domínio cobrem transferir, vazio, busca, inválido, repetir, cancelar/reset/carga; matriz120 tem entradas representativas. Quatro recusas RECON falharam fora desse inventário; estados não percorridos/condicionais e apresentação real não estão demonstrados. |
| 10.3 | Parcial | Build/regressões/ampla683/54 e quatro auditorias têm registro do autor. Há juiz independente com rechecks por frente e este confronto55linhas; a nova falha requer correção/recheck e evidência do novo HTML. Não chamar a ampla verde de fechamento dos gates visuais ou do plano. |
| 10.4 | Ausente para aceite atual | Há relatórios históricos localizados de KDS/Caixa/cadastros/complementos. Não há evidência atual suficiente de desktop/PDV/tablet/celular, temas e zoom de todo o conjunto. A parada por política de URL foi respeitada, sem GUI, navegador, Playwright, CDP ou canal alternativo nesta revisão. |
| 10.5 | Ausente para entrega final | Guia atual informa orçamento e limites; capturas/deck/ZIPs anteriores são históricos. Não existe conjunto final de capturas e novo pacote validado depois dos gates atuais. Nenhum ZIP/captura foi gerado para substituir a inspeção ausente. |
| 10.A | Parcial | `demo-guide.js` soma13passos/510s estimados, três histórias e rótulos locais, e direciona origens/recuperação/limites. Não há7–10min medidos/repetidos por apresentador nem captura/download real atual; coerência textual e Bytes ZIP não satisfazem esse aceite integral. |

## Precisão das provas e divergências perante a matriz

O achado novo não apaga a auditoria120/120: ela não prometia os dois formulários RECON. Demonstra por que os itens8.A/9.2/10.2 precisam continuar abertos. Os rótulos funcionais de7.1 passam a exigir essa ressalva específica; “fila por recorte” pode ser sustentada, “formulários financeiros uniformes” seria excesso.

As pendências de recuperação/cardápio descritas na versão da matriz lida no início desta revisão estavam em consolidação. O parecer próprio33/33 agora fecha funcionalmente esses casos no6546…, sem modificar os resultados históricos de30/31 e Fiado7/8 nem converter corrigido pelo autor em observado pelo juiz. Não é motivo para marcar toda a linha9.2 ou etapa8 como concluída.

Os auditores de nomes são inventários de abertura:14modais+duas páginas/147campos e44rotas/94campos iniciais possuem sobreposição e não se somam como total único. O algoritmo procura nomes por labels/ARIA no DOM; não testa anúncio de leitor de tela. A matriz de estados usa edição de produto2/cliente31/fornecedor1; o inventário de abertura usa criação desses cadastros. Uma prova não substitui os estados da outra.

No auditor de estados, foco inválido é obrigatório nos14campos escolhidos, fonte incluiX/TX/SL/HD, abertura pura é depois de `go`, e nos fluxos de duas etapas repete-se apenas a confirmação final. Permissão usa atribuição direta PainelTV; inline não possui pedido cancelável e explicita N/A. Reaplicar taxa/fixa pode gerar AUD, desde que mantenha o valor. Esses limites são coerentes com o método; não equivalem a todos os campos/perfis/navegação nativa.

A auditoria de perfis tenta as44rotas dentro de cada uma das21instâncias e calcula permissão esperada a partir de ROLE. Ela verifica aceitação/rota efetiva/menu DOM/erros/texto, não visibilidade geométrica. Seu hash é calculado ao final; a declaração de artefato estável da execução serial do autor e o hash do HTML são evidências separadas, sem inventar um guard inicial inexistente nesse script.

Os testes do pacote distinguem o que costuma ser comprimido: CRC/membros é prova de bytes; âncora/Blob interceptados é prova de geração, não arquivo salvo e aberto no gerenciador do navegador. DRE gerencial usa premissas/sintético e pode diferir do razão; fonte/LEIA-ME declaram a diferença. Não trate essa diferença declarada como bug, nem use a reconciliação fiscal para prometer apuração legal.

## Gates que este parecer não fecha

A skill `C:/Users/diogo/.codex/skills/design-ux/SKILL.md` exige juiz separado e “Render default state + trace the task”, largo e estreito. A independência foi atendida para código/DOM; o procedimento renderizado final não foi executado. Nenhuma nota de contraste, hierarquia geométrica, zoom, toque, ordem nativa de Tab, leitor de tela ou leitura à distância é inventada.

Permanecem necessárias a inspeção autorizada do artefato atual nos tamanhos/temas/zoom exigidos, trace das tarefas principais, reavaliação visual independente, ensaio humano cronometrado/repetível, download observado, capturas atuais e somente então pacote final. Esses gates têm origem no plano e na skill, sem transformar indisponibilidade visual em pedido de backend ou outra função de negócio.

No julgamento inicial, a próxima ação funcional finita era corrigir/rechecar FINAL-RECON-FORM01. O adendo final registra a execução dessa prova e substitui a retenção inicial. Os demais limites permanecem, sem alegação de ausência de outros defeitos ou aprovação visual/integral.
