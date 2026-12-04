# Vocabulário operacional compartilhado

Referência para a etapa9 do plano de UX. Define as palavras e suas consequências no protótipo; a revisão dos rótulos de todas as telas continua necessária.

| Termo | Significado e limite | Onde conferir |
| --- | --- | --- |
| Pedido | Solicitação de itens. No App, o cliente confere antes de enviar; no Delivery, o aceite congela itens e premissas. Pedir não comprova recebimento de dinheiro ou entrega. | App → Pedidos; Delivery → Eventos e origens |
| Lote de envio | Conjunto enviado à produção em uma ação da comanda/App. Mantém origem e observações; não se mistura a outro envio apenas por usar a mesma mesa. | PDV/App → KDS |
| Ticket de produção | Item/quantidade de um lote, destinado a uma praça. Recebido → Em preparo → Pronto; pronto não significa entregue. | KDS |
| Lote de produção / OP | Produção própria concluída com rendimento, custo e saldo rastreados. Difere do lote de envio de um pedido. Usar saldo já produzido evita consumir ingredientes uma segunda vez. | Produção e Insumos |
| Comanda | Conta de consumo identificada, ligada à mesa/cliente quando informados. Pode receber vários pedidos e passar ao próximo turno; transferir mesa não equivale a pagar ou vender outra vez. | Salão / PDV; Conta no App |
| Mesa | Local de atendimento. Pode ter mais de uma comanda. Reserva/fila não ocupa automaticamente a mesa; assento exige capacidade e ocupação conferidas. | Salão / PDV; Reservas |
| Entrega à mesa | Conferência de que o item chegou ao atendimento. É diferente de marcar pronto ou de liberar uma embalagem para o entregador. | KDS → histórico; App → Pedidos |
| Liberação para expedição | Retirada de ticket Delivery pronto. Quando todos os itens estão liberados, o pedido fica Pronto para despacho. Não comprova entrega ao cliente nem registra venda. | KDS; Delivery |
| Saída para entrega | Pedido Delivery despachado. O cliente ainda não confirmou recebimento; o protótipo não presume venda concluída ou dinheiro na gaveta nessa ação. | Delivery → Saiu |
| Venda | Registro único concluído, com itens e valores capturados. No salão nasce no fechamento da comanda; no Delivery, na confirmação final da entrega. Pode gerar crédito/recebível sem dinheiro disponível. | Histórico de Vendas; origem contábil |
| Recebimento | Entrada ou confirmação de um meio de pagamento. Receber fiado anterior reduz uma dívida; não cria outra venda ou receita. Troco reduz apenas a espécie líquida recebida. | Caixa; Fiado; comprovante do recebimento |
| Recebível | Valor a receber de cliente/canal/adquirente. Não entra na gaveta ou no saldo bancário apenas por existir. Delivery sem repasse confirmado é excluído da disponibilidade projetada e identificado. | Conciliação; Fluxo de Caixa; Delivery |
| Liquidação | Confirmação local do repasse, com tarifa e valor líquido. Move a contraparte eletrônica para banco na demonstração. Não é um novo registro de venda. | Conciliação |
| Fechamento de turno | Foto da gaveta, contagem, diferença e passagem do operador. As comandas continuam abertas para atendimento e ficam identificadas como herdadas. | Caixa → Passar o caixa; fechamento original |
| Encerramento do dia | Ação distinta da passagem de operador, com verificação das pendências e tratamento explícito de comandas ainda abertas. Não torna divergências antigas automaticamente conferidas. | Caixa → Encerramento do dia; Painel do Dono |
| Conferência de caixa | Análise do fechamento já registrado. Preserva o original e registra motivo, decisão e eventual correção com origem própria. | Conferência de Caixas |
| Resgate reservado | Pontos separados para um benefício real em uma comanda. Pagamento usa uma vez; desfazer/cancelar antes do pagamento devolve pontos e mantém a trilha. Não é dinheiro. | Pontos e benefícios; PDV |
| Recusa de Delivery | Pedido novo encerrado com motivo antes do aceite, sem baixa de estoque. | Delivery → Novo → Recusar |
| Cancelamento após aceite | Encerra pedido ainda sem venda, com destinação física conferida. Preparados ficam como perda; revenda só retorna quando íntegra e conferida. Não devolve ingredientes automaticamente. | Delivery → Conferir cancelamento e destinação |
| Estorno | Operação própria que preserva o original e registra sua reversão. Cancelar pedido anterior à venda não comprova estorno de venda paga, restituição financeira ou cancelamento fiscal. | Conferência/contabilidade; fluxo aplicável à origem |
| Legado / sem origem datada | Registro inicial sem prova suficiente para reconstruir transações passadas. Não recebe artificialmente data, turno, baixa ou evento novo só ao renderizar/carregar. | Avisos de origem em cada módulo |
| Simulação local | Ação demonstrada no navegador e no cenário fictício. Não significa autorização SEFAZ, pagamento real, comunicação a marketplace, folha ou autenticação de usuários. | Rótulos do fluxo e Protótipo × alvo |

Para as telas: preferir verbo com consequência (“Confirmar entrega ao cliente”, “Liberar para expedição”, “Devolver pontos”) em lugar de “Avançar”, “Tocar” ou “Confirmar” sem contexto. Valores devem dizer a base/período e distinguir venda, serviço, crédito, recebimento e disponibilidade. A padronização dos43 destinos, foco/retorno, permissões de rota e inspeção em tamanhos/temas continuam no aceite da etapa9.
