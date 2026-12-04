# Cadastros, cardápio e complementos — execução parcial

Frente 8 do plano de ataque de UX. Não é aceite integral das frentes 4–10.

## Cadastros

`src/catalog-operations.js` harmoniza produtos, clientes e fornecedores em formulários com cancelamento, validação, erros no diálogo e rollback. Estoque não é editado no cadastro: compra e inventário continuam responsáveis pelos movimentos. Unidade/tipo com saldo, ficha ou histórico não mudam silenciosamente. Fornecedor e cliente referenciados, mesmo em títulos pagos, não são excluídos. Exclusão de cadastro sem vínculos exige conferência e não se repete.

Preservadas busca inteligente, chips, ordenação e paginação anteriores, agora consumidos pelos cartões. Valores são escapados antes de inserir no DOM. Empresa ganhou rollback quando falha o registro de auditoria. CPF/CNPJ, duplicidade canônica, limite, contatos e prazo têm validação local; isso não certifica conformidade legal nem consulta cadastros externos.

Alterações de preço/custo capturam valores legados disponíveis antes da mudança, sem inventar uma data histórica. O rótulo de origem deixa claro que não houve reconstrução do passado. As comandas abertas continuam consultando o preço vigente.

## Cardápio e horários

`src/menu-simulator.js` mantém hipóteses fora de S. Aplicar preço requer Gerente e confirmação explícita; a interface revoga prévia cancelada, consumida ou desatualizada. Preço zero é cenário permitido, mas não preço de venda aplicável. Falha de auditoria desfaz preço, snapshots e bases históricas.

`src/price-schedules.js` separa três tarefas: editar rascunho, comparar data/hora sem efeito operacional e conferir aplicação. Regras têm vigência opcional por data, intervalos diários com fim exclusivo e fuso America/Sao_Paulo. Sobreposições não acumulam descontos: prevalece o menor preço, inclusive promoção manual; serviços ficam fora da regra. Para atravessar meia-noite, configurar dois intervalos. Não há agendamento em backend: regras são avaliadas no protótipo aberto a cada atualização de tela.

Relógio real é o padrão. Horário fixo de demonstração só afeta PDV/App após conferir e confirmar; um aviso em todas as telas permite conferir o retorno ao relógio real. Reset e carga legada não herdam o relógio da sessão anterior. Cenários com regras/relógio inválidos são recusados antes da carga. Salvar regras é transação local auditada, com rollback e proteção contra repetição/mudança de cenário.

## Reservas e fila

`src/reservations.js` confere capacidade declarada e ocupação antes de abrir comanda, sem inventar a lotação física das mesas. Capacidade desconhecida bloqueia assento até configuração pelo Gerente. Não há união automática de mesas nem garantia de mesa futura: reserva não bloqueia ocupação. Grupo exige nome, pessoas inteiras e data/horário válidos; reserva legada sem data exige confirmação explícita de hoje ao sentar.

Assento é revisado e idempotente: cria comanda ligada ao grupo, preserva histórico da fila e não reutiliza sua identidade. Mudança de ocupação, cancelamento, carga ou reset revoga a conferência. Falha de auditoria desfaz grupo, comanda, histórico e contador. Ausência/cancelamento exigem motivo e estado compatível; não cancelam comandas já abertas. Carga malformada é recusada; carga legada não herda capacidades ou eventos da sessão anterior.

O PDV exibe nome, pessoas e origem reserva/fila, inclusive após transferência. Abrir atendimento direciona à comanda; se encerrado, consulta venda ou cancelamento sem reabrir conta ou repetir efeitos. No navegador autorizado foi ensaiado: capacidade desconhecida bloqueia → declarar mesa12 com8 lugares fictícios → conferir Família Almeida6pessoas → confirmar data legada → sentar uma vez → abrir comanda446, com grupo identificado no PDV. Trata-se de ensaio pelo implementador, não de aceite independente de reservas.

## Evidência e pendências

20 testes de cadastros, 16 de preços e 17 de reservas, com reproduções RED→GREEN; logs na pasta do plano em `.superpowers/sdd/`. Verificação final desta rodada: build OK, suíte completa **343/343**, zero falhas (`suite-stage8-final.txt`), diffcheck sem erros além de avisos de fim de linha.

A inspeção visual foi retomada em 24/10, pois o navegador autorizado voltou a ficar disponível. A skill `design-ux` exigiu revisor separado, wide/narrow e reauditoria: isso levou ao agrupamento/largura dos formulários, foco no inválido, limite do Caixa somente leitura, promoção manual separada de HH e atualização da prévia sem recriar controles no blur/Tab. O revisor confirmou CAT-01/02/03/04 e HH-01 nos percursos renderizados; relatório em `docs/cadastros-revisao-visual-2026-10-24.md`. MENU-01 permanece minor diferido (muitos decimais nas hipóteses). Capturas da rodada estão inline na trilha CUA, sem arquivos de imagem exportados para o pacote.

## Delivery e marketplaces

`src/delivery-operations.js` substitui o fluxo legado de avanço direto por uma transação demonstrativa rastreável. No aceite, Caixa ou Gerente valida o pedido, reserva o saldo do produto, baixa a ficha técnica/insumos, cria um ticket por item no KDS e captura preço, custo, canal e comissão. Os tickets seguem as etapas já auditadas do KDS; somente quando todos estiverem retirados o pedido fica pronto para despacho. A confirmação de entrega cria uma única venda `DL-<pedido>`, contabilizada como recebível de marketplace, sem recalcular preço, custo ou taxa depois do aceite.

Recusa requer motivo; saldo insuficiente, perfil inadequado ou erro contábil deixam o cenário sem mutação parcial. A taxa do marketplace só pode ser alterada pelo Gerente e afeta pedidos futuros, nunca os já aceitos. Pedidos de exemplo continuam explicitamente locais: não há conexão com iFood, pagamento, roteirização, emissão fiscal autorizada ou repasse bancário real. Pedidos antigos que estavam em "Preparo" ou "Saiu" sem ticket e sem condições congeladas são identificados como legados e reabertos para aceite, em vez de serem vendidos por suposição.

Cinco regressões em `tests/delivery-operations.test.cjs` cobrem aceite/baixa, congelamento financeiro, KDS → despacho → venda única, rollback por saldo, recusa e permissão. O aceite visual independente da jornada inteira de delivery, fidelidade com benefício aplicável, equipe e palco/músico continuam abertos. Pendências anteriores e ensaio/pacote final continuam no plano principal. Não foi gerado novo ZIP nem realizado commit agregado/push.
