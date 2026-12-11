# Inventário com a loja aberta

Entrega de 11/11/2026. Gerente acessa **Cadastros → Estoque e inventário**. A mesma janela pode ser usada no navegador de um coletor com acesso inicial ao servidor da loja.

## Como operar

1. Selecione o produto e clique em **Iniciar contagem** com conexão ao servidor. O sistema guarda a referência e o saldo naquele instante.
2. Confira todo o estoque geral desse produto, em todos os locais físicos que compõem seu cadastro. Preencha **Quantidade contada** e conclua em **Salvar contagem neste coletor**.
3. A conclusão guarda quantidade e horário no navegador, inclusive sem rede. O rascunho é identificado pelo usuário, produto e contagem.
4. Continue a operação. Com conexão restabelecida, clique em **Sincronizar contagem**.
5. Confira a janela, o saldo teórico, a diferença e o saldo resultante. Informe a justificativa e use **Aplicar diferença ao estoque**.
6. Se houver movimento na janela, cancele e faça nova contagem daquele produto. Os demais produtos e atendimentos continuam operando.

A loja precisa seguir uma rotina em que a retirada física corresponda ao movimento registrado. O Fechô baixa estoque ao enviar o pedido. Uma retirada feita antes da contagem e registrada somente depois precisa de revisão pelo responsável, pois esse fato físico ainda não estava disponível ao servidor.

## Exemplo de conferência

| Evento | Quantidade |
|---|---|
| Referência inicial | 40 UN |
| Físico contado | 38 UN |
| Saída depois da conclusão | 5 UN |
| Saldo antes de sincronizar | 35 UN |
| Diferença aplicada | −2 UN |
| Saldo resultante | 33 UN |

O reenvio da confirmação consulta a mesma operação. Uma segunda aprovação com outra identidade é recusada. A aprovação grava o ajuste, a auditoria e o resultado na mesma transação. O registro conserva o saldo resultante da aprovação.

## Relógio, retomada e concorrência

- O início exige conexão e referência de tempo do servidor. A coleta usa referência monotônica da página para detectar alteração do relógio. Uma leitura que demore mais de dois segundos exige atualizar o relógio conectado.
- A janela considera movimentos posteriores ao baseline e até cinco segundos depois da conclusão. Movimentos anteriores ao baseline já estão incorporados no saldo inicial. A contagem precisa concluir e ser aprovada em até 24 horas.
- Se uma contagem incompleta for reaberta ou o relógio mudar, use **Atualizar relógio do coletor** conectado antes de concluir. Uma contagem já concluída localmente pode ser sincronizada depois da reabertura.
- Outro gerente pode cancelar e iniciar nova contagem. O coletor detecta a identidade diferente, oferece retomar a nova referência e arquiva o rascunho anterior por identidade.
- Só pode haver uma contagem ativa por produto. Enquanto estiver aberta, unidade, controle, situação e contagem manual direta ficam protegidos. Entradas, perdas e atendimento continuam gravando movimentos.
- A aprovação confere novamente os movimentos e a versão, recusando ambiguidade, saldo negativo e outra contagem posterior.

## Histórico e exportação

A janela mostra até 100 movimentos recentes, com horário de registro, origem, comanda quando houver, quantidade, saldo, responsável e motivo. **Carregar movimentos anteriores** amplia a consulta. **Exportar 100 movimentos recentes CSV** gera o recorte recente. A API aceita o mesmo cursor na exportação de páginas anteriores.

A migração 012 preserva o horário disponível dos movimentos antigos e ordena os registros por horário e identidade. Para esses registros, a unidade exibida é a unidade disponível no cadastro na migração. Novos movimentos guardam unidade, ator, comando e instante de registro próprios.

O recorte usa estoque geral por produto. Coleta por depósito/local, importação de arquivos de hardware dedicado e início de nova contagem com o servidor inacessível exigem evolução própria. O rascunho depende do armazenamento desse navegador. Preserve esse armazenamento até concluir a sincronização.

## Verificação e revisão

`pnpm test:inventory-ui` faz captura offline, recarrega o aplicativo após reconexão, movimenta cinco unidades e verifica o saldo 33. Exercita relógio alterado, rascunho de contagem substituída e retirada de produto da seleção. Os testes PostgreSQL cobrem idempotência, concorrência, fração e zero, janela com movimento, saldo negativo, permissão, papel SQL, histórico e rollback de auditoria.

A revisão independente levantou riscos de relógio, vínculo de rascunho, produto removido e configuração alterada. A implementação recebeu proteção e regressões para esses cenários. Os testes de relógio na interface, de permissão SQL, de configuração e de resultado histórico reproduziram as falhas antes das correções. Logs locais em `mvp/.validation/inventory-*.log` e resultado da rodada ampla em `mvp/.validation/check-results.json`.
