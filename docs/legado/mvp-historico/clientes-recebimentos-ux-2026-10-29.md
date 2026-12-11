# Clientes e recebimentos — separação dos fluxos

Pedido: seleção clara para editar cliente e recebimento separado, visível, preservando a identidade visual aprovada.

## Comportamento entregue

- **Clientes:** busca por nome/telefone/e-mail, inclusão opcional de inativos, lista de seleção com identificação e destaque do cliente escolhido. O painel mostra dados, dívida e limite; a ação Editar cliente abre somente o cadastro escolhido.
- **Novo cliente:** botão próprio, sem formulário permanente ocupando metade da tela. Salvar ou cancelar encerra a edição.
- **Receber fiado:** acesso visível no topo, com total em aberto, lista de devedores e busca própria. Selecionar quem vai pagar abre um painel identificado com saldo conferido, valor, forma e confirmação. Edição de cadastro não aparece neste fluxo.
- Durante edição/recebimento, a seleção permanece fixa até salvar/confirmar ou cancelar, evitando trocar o cliente por engano. Versão conferida é preservada; alteração em outro terminal exige recarregar cadastro ou conferir saldo novamente. Caixa fechado impede confirmação, com orientação visível.
- Em tela estreita, lista e painel ficam empilhados, sem rolagem horizontal. A seleção leva o foco ao painel correspondente.

Não houve alteração de regras financeiras, API, banco ou migrações. Limites, permissões, auditoria e proteção contra repetição continuam no servidor. Os testes usam apenas banco temporário.

## Evidências

Teste novo escrito e observado falhando na estrutura anterior, depois aprovado: `pnpm test:customers-ui`. Cobre seleção explícita, formulário novo inicialmente oculto, edição sem receber, recebimento sem editar, baixa parcial, concorrência, atualização de saldo, caixa fechado e viewport390px. Resultado: `mvp/.validation/customer-ui-result.json`.

Na simulação: dívida10 reais; outro terminal recebe2; tela bloqueia a confirmação antiga e oferece conferência dos8 restantes; operador registra4 e a dívida termina em4. Abertura/fechamento do caixa e dados são exclusivos desse ensaio temporário.

`pnpm check`,35/35 testes operacionais, `pnpm test:browser` e `pnpm test:feedback` aprovados. O ensaio existente foi atualizado para navegar pela seleção explícita e preservou a regressão de edição concorrente. Revisão independente pelo fluxo Superpowers requesting-code-review aprovada, sem achados críticos/importantes no escopo.

Capturas locais: `mvp/.validation/customers-selection-desktop.png`, `customers-receipt-desktop.png` e `customers-receipt-mobile.png`. Não foi declarado teste físico no estabelecimento.

Para carregar a atualização, reabra pelo **Iniciar Fecho.cmd**. O iniciador detecta a alteração da interface e prepara o build. Não é necessário aplicar migração ou recriar cadastros.
