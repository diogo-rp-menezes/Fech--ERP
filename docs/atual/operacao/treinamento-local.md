# Roteiro do turno de treinamento do Fechô

Abra **Iniciar treinamento Fecho.cmd** na pasta do projeto. O terminal mostra os usuários e senhas das três janelas. Guarde o caminho do arquivo `ACESSO.txt` que aparece ali para consultar as credenciais mais tarde. Use **Alt+Tab** para alternar entre as janelas. O título mostra **TREINAMENTO — dados fictícios** e o papel de cada uma.

- **Salão:** abra comandas e lance itens.
- **Cozinha:** acompanhe a fila e avance o preparo.
- **Caixa:** use o perfil gerente de treinamento para abrir o turno, receber e fechar.

Use **Iniciar treinamento** novamente para retomar. **Parar treinamento** fecha as janelas e encerra seu servidor, preservando o turno. **Novo treinamento** cria outra rodada, com credenciais novas e histórico separado. O primeiro uso pode baixar a imagem do PostgreSQL e as dependências.

## Execute o turno na ordem

1. **Caixa.** Abra o turno com fundo de R$ 100,00. Em **Cadastros**, confira os produtos `0001` Água (R$ 6,00, 24 unidades) e `0002` Sanduíche (R$ 20,00, 10 unidades). A carga já foi feita pelo atalho.
2. **Salão.** Informe mesa 1, clique em **Abrir comanda** e selecione a comanda criada. Use **F3** e lance `2 * 0001` e `1 * 0002`. Pressione Enter para acrescentar cada item ao rascunho. Envie o rascunho com o botão **Enviar pedido à cozinha** ou com outro Enter no campo vazio depois do último lançamento.
3. **Cozinha.** Localize o sanduíche da mesa 1 e avance de fila para preparo e pronto. Na janela **Salão**, abra a aba **Cozinha** e confirme a entrega. A água fica fora da fila de cozinha.
4. **Caixa.** Em **Salão**, selecione a comanda da mesa 1 e use **Receber e encerrar comanda**. Total de R$ 32,00. Informe R$ 50,00 em dinheiro e confira o troco de R$ 18,00 antes de confirmar.
5. **Salão e cozinha.** Na mesa 2, lance uma água e dois sanduíches. Repita o preparo e a confirmação de entrega. **Caixa.** Receba R$ 20,00 em dinheiro e R$ 26,00 em PIX. Use uma referência como `PIX-TREINO-02` e marque a confirmação para simular a aprovação externa. Não faça um pagamento real.
6. **Salão e cozinha.** Na mesa 3, lance uma água e um sanduíche. Envie e conclua o pedido. **Caixa:** vincule **Cliente do treinamento** e receba R$ 26,00 em fiado.
7. **Caixa.** Em **Fiado → Receber fiado**, selecione o cliente fictício. Receba R$ 10,00 em dinheiro e confira o saldo restante de R$ 16,00.
8. **Caixa.** Confira o resumo em **Gestão**. São R$ 104,00 vendidos e R$ 88,00 recebidos (R$ 62,00 em dinheiro e R$ 26,00 em PIX). Em **Cadastros**, confira 20 águas e seis sanduíches. Feche o turno com R$ 162,00 contados e R$ 100,00 retidos. O recolhimento deve ser R$ 62,00 e a diferença, zero.
9. Abra **Conferir treinamento Fecho.cmd**. O atalho compara os dados do turno com o cenário acima e indica onde salvou os relatórios. Se houver diferença, anote o passo e o valor encontrado antes de iniciar outra rodada.

## Exercícios separados

Faça estes exercícios em outra rodada para deixar o turno de referência disponível para conferência.

| Exercício | Ação | Resultado esperado |
|---|---|---|
| Encontrar uma comanda | No salão, abra uma comanda com nome avulso. Use F4 e procure pelo nome, mesa ou número | A busca abre a comanda escolhida e preserva seu rascunho |
| Lançar pelo código | Use F3, digite `2 * 0001` e tecle Enter. Confira a lista e tecle Enter de novo | Entram duas águas no rascunho. O segundo Enter envia o rascunho |
| Evitar confirmação dupla | Depois de conferir o recebimento, pressione confirmar duas vezes rapidamente e confira a venda em Gestão | Uma venda e um movimento correspondente |
| Duas sessões na mesma comanda | Prepare rascunhos na mesma comanda em Salão e Caixa. Envie em uma sessão e confira a outra antes de enviar | A outra sessão atualiza a comanda. Se o envio cruzar a atualização, um conflito pede revisão e mantém o rascunho |
| Retomar depois de parar | Deixe uma comanda aberta com pedido confirmado. Use Parar treinamento e depois Iniciar treinamento | A comanda, o pedido e a fase da cozinha reaparecem na mesma rodada |

| Passo | O que você esperava | O que aconteceu | Mensagem ou valor encontrado |
|---|---|---|---|
| | | | |
| | | | |
| | | | |
