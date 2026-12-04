# Delivery — execução parcial da etapa 8

O fluxo é local e demonstrativo. Não conecta a iFood/WhatsApp, não envia mensagens, não movimenta dinheiro real e não autoriza documento fiscal.

## Contrato reconciliado

Os cinco testes já encontrados em `tests/delivery-operations.test.cjs` foram preservados sem alterar suas expectativas. A bateria adicional está em `tests/delivery-integrity.test.cjs`.

Novo → Em preparo → Pronto → Saiu → Entregue. Pronto significa que todos os itens foram liberados pela cozinha para expedição; não significa entrega ao cliente. A liberação pode ocorrer por ticket no KDS ou em conferência conjunta no Delivery quando todas as praças estiverem prontas. Nesse segundo percurso, a preparação da expedição e a saída são registradas na mesma transação, com eventos separados dos de entrega.

O aceite agrega itens repetidos antes de conferir saldo; recusa produto inativo, serviço e quantidades inválidas; reserva produto e consome ficha/lote uma vez. Usa lote pronto rastreado antes de preparo sob demanda, evitando segunda baixa de ingredientes. Cada produto segue para sua praça em ticket identificado por pedido/lote.

Preço, custo, tratamento fiscal capturado e comissão são congelados no aceite. A conferência descreve os efeitos. Cancelar, mudar o cenário ou repetir confirmação não reaplica a operação. Na entrega é criada uma venda única, com CMV e comissão do aceite, e recebível local do canal. Gaveta/banco não recebem o valor. Falha de estoque, auditoria ou contabilização reverte a transação e permite corrigir a causa antes de tentar novamente.

## KDS, financeiro e legado

No KDS, liberar para expedição não usa o rótulo “entrega à mesa”. O histórico identifica a retirada do Delivery e não oferece correção de entrega à mesa para esse evento. Só a confirmação final no Delivery registra venda ao cliente. Cada praça precisa estar pronta; um item liberado não declara o pedido inteiro pronto.

O recebível é demonstrativo, agregado em 1.1.01.04 inclusive para canal próprio. Não existe liquidação do canal implementada neste recorte; sem repasse/data confirmados, aparece entre os excluídos da previsão de caixa. Comissão não altera a receita bruta nem entra como dinheiro recebido. Documento fiscal exige revisão específica do meio/origem: não é criado pagamento fictício para obter autorização local.

Pedido legado sem prova de aceite permanece consultável, com aviso e sem avanço automático. Não se inventam baixa de produto/ingrediente, produção, venda ou recebível. Legado Entregue sem venda não afirma venda/recebível registrado. Totais rastreados excluem legado sem origem e declaram todas as datas do cenário.

Carga de cenário valida formato/IDs/quantidades/taxas, itens e totais do snapshot, comissão/líquido, vínculo de tickets/estado e venda entregue. Aceite carregado não baixa estoque novamente. Reset/carga revogam prévias; erro após cancelar fica na página ativa, não no modal oculto.

## Evidência e limites

Build e sintaxe verificados. Primeira suíte completa após reconciliar contrato:361/361. Últimos direcionados:47/47 (Delivery, integridade e Reservas). Suíte completa final: **373/373**, zero falhas, `suite-delivery-final.txt`,68,7s. `git diff --check` sem erros, apenas avisos LF/CRLF. Logs em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/`.

A revisão independente de código reproduziu e levou à correção de informação falsa no legado, erro em modal oculto e ticket importado divergente/duplicado. Para cada ticket, a carga agora exige exatamente um pendente ou liberado, com produto/quantidade/praça/nome/origem/lote correspondentes ao item congelado. Rechecagem independente: seis adulterações recusadas com estado integralmente preservado. Relatório em `docs/complementos-revisao-visual-2026-10-24.md`.

Inspeção renderizada wide/narrow não foi possível nesta rodada: navegador local desativado no Work. Não há aceite visual nem conclusão da etapa 8. Cancelamento após aceite e destinação física receberam implementação posterior, descrita em `delivery-cancelamento-execucao-2026-10-24.md`; não usar esta suíte373 anterior como prova do novo fluxo. Política fiscal por canal, repasse, estorno de venda entregue, estados completos de importação e jornada integral permanecem para auditoria; integração real continua fora do escopo do protótipo. Não houve novo ZIP final, commit agregado ou push.
