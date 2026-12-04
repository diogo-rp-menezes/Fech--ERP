# Navegação por teclado na cozinha

Implementado em 30/10/2026. Cada cartão continua representando um pedido completo, com a mesma ação e as permissões já verificadas no servidor.

| Tecla | Ação com foco no quadro |
|---|---|
| Tab | Entra no título da coluna; ao retornar, preserva o pedido selecionado |
| ↑ / ↓ | Pedido anterior/seguinte na coluna, sem mudar etapas |
| ← / → | Coluna anterior/seguinte, incluindo colunas vazias |
| Home / End | Primeiro/último pedido na coluna |
| Enter | Ação visível do selecionado: iniciar preparo, marcar pronto ou confirmar entrega |

O quadro ocupa um ponto na sequência de Tab. Nas colunas vazias ou após a saída do pedido, o título é o ponto de entrada; Enter ali não movimenta outro pedido. Clique no cartão seleciona e foca sua ação; clicar no botão continua executando a operação. Cartões de consulta também podem ser selecionados, sem conceder permissão para movimentá-los.

A seleção usa a identidade do pedido, com borda/fundo destacados e ação indicada no botão. Novos pedidos não trocam o alvo. Ao mudar de etapa, o cartão e seu foco acompanham a nova coluna. A rolagem mantém o cartão visível, inclusive após estreitar a janela. Se outro terminal retirar o pedido do quadro, a referência permanece na última etapa observada. O foco externo ao quadro é preservado.

Enter mantido é bloqueado mesmo se o cartão mudar de coluna. Um novo acionamento exige soltar a tecla. Há bloqueio imediato enquanto a requisição está em andamento; versão esperada, confirmação pendente e identidade idempotente continuam passando pelo fluxo existente da API. Não há avanço automático, seleção em lote ou novos comandos no servidor.

## Verificação

- Build aprovado e 50 testes de regras/API/PostgreSQL/navegação aprovados.
- Novo `pnpm test:kds-keyboard`: três sessões reais, setas, Tab, Home/End, foco, rolagem, repetição durante e após confirmação, permissões de cozinha/garçom, atualização remota, conflito, resposta perdida/replay e colunas vazias. Inclui movimento e entrega remotos com foco no navegador de abas; preserva a última etapa sem roubar foco.
- Jornadas existentes de navegador com WAN bloqueada, feedback/caixa/KDS, área desktop e lançamento rápido aprovadas.
- Electron real aprovado, incluindo Tab → ↓ → Enter no KDS, etapa persistida no PostgreSQL, além de sessão, rascunho e isolamento.
- Capturas novas em 1440 e 390 px: estado inicial, pedido movido e quadro vazio. Revisão independente em [parecer](cozinha-teclado-revisao-2026-10-30.md).

O ensaio descobriu que inserir um selo ao selecionar deslocava o botão entre pressionar e soltar o mouse. A seleção passou a preservar a geometria do cartão e do botão. Também foi corrigida a exposição parcial do selecionado após redimensionar, com asserção de visibilidade completa.

Evidências locais: `mvp/.validation/kds-keyboard-*`, `desktop/.validation/electron-result.json` e `cozinha-teclado-verificacao-2026-10-30.json`. O verificador e o CI incluem a nova jornada. Não houve migração de banco ou alteração de regras de etapa. Os testes usam bancos temporários; a instância do usuário não foi reiniciada. Para carregar, execute **Iniciar Fecho.cmd**.
