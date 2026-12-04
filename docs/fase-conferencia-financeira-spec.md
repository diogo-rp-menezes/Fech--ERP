# Fase: conferência e rastreabilidade financeira

Próxima fase escolhida a partir das pendências do MVP: impedir lançamento monetário em turno diferente ou alterado desde a conferência do operador e permitir conferir o dia por origem/meio/referência. Preservar identidade visual, operação local e dados existentes.

Entregas:
1. Novos pagamentos, recebimentos de fiado, sangrias/suprimentos e estornos exigem `shiftId` e `expectedShiftVersion` conferidos; turno fechado/substituído ou versão antiga recusa toda a transação. Nunca escolher o turno atual silenciosamente. Repetição de uma confirmação já gravada retorna seu resultado original, inclusive após fechar o turno.
2. A omissão dos campos pode atravessar a validação estrutural somente para consultar idempotentemente um comando histórico já confirmado com esse mesmo payload. Sem registro prévio, a omissão é erro e não grava nada. Clientes antigos não ganham contexto financeiro automaticamente.
3. Interface identifica turno/operador/data e preserva campos após conflitos. Conferir o novo contexto é ação explícita, sem repetir aprovação externa de cartão/PIX. Rascunhos, controle de versão de comanda/cliente e confirmações incertas continuam protegidos.
4. Gestão apresenta composição por dinheiro líquido de troco, cartão, PIX e fiado novo; separa vendas de recebimentos de dívidas. Fiado recebido não aumenta vendas; fiado novo não aumenta dinheiro recebido. Exibir referências, cliente, origem e turno dos recebimentos e referências de cada meio nas vendas.
5. CSV de vendas preserva uma linha por venda e acrescenta meios/referências. CSV de recebimentos possui uma linha por recebimento, com vínculos às vendas, sem multiplicar o valor por alocação. Permissões e tratamento de células perigosas permanecem no servidor.
6. Verificar troca/alteração de turno entre revisão e confirmação, repetição após commit, autorização por API, totais com misto/troco/fiado e jornada renderizada.

Não entram nesta fase: estorno após turno fechado, restituição de fiado já recebido, integração de maquininha/SEFAZ, CRM completo, provisionamento físico ou aceites do piloto. As restrições de estorno existentes permanecem explícitas; esta fase não declara conclusão do MVP.
