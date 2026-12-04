# 07 — Plano de execução local do Fechô

Prioridade para integridade de dinheiro, estoque e recuperação. Em seguida, redução de retrabalho para o operador. Cada entrega abaixo pode ser exercitada com dados fictícios e PostgreSQL isolado. A [matriz do produto](02-matriz.md) mantém as capacidades de todas as fases.

| Ordem | Entrega e valor | Dependência e critério de saída |
|---|---|---|
| 1 | Verificação unificada da versão candidata. Protege o turno de referência, treinamento isolado e fiscal contra regressões. CAP-41, CAP-51 e CAP-55 | Executar build, suíte PostgreSQL, jornadas Chromium e recuperação local. CI usa a mesma lista de jornadas. Uma execução interrompida fica incompleta |
| 2 | Conferência histórica de caixa por turno. O operador consegue explicar uma diferença e separar fundo, vendas, troco, fiado, estornos e movimentos da gaveta. CAP-04, CAP-13, CAP-36 e AC-06/AC-07 | Usar os fechamentos e movimentos já registrados. Preservar a contagem cega no turno aberto. Testar dois turnos na mesma data, estorno e diferença, permissão e consulta sem mutação |
| 3 | Histórico de movimentos e inventário com loja aberta, por produto. CAP-08, CAP-15 e AC-04 | Contagem temporal, captura offline, retomada e aprovação única. Cenário 40 teórico, físico 38 e saída posterior 5 resulta em 33. Recontagem quando há movimento na janela |
| 4 | Recebimento físico assistido em cima da conferência de compra. Evita relançar quantidade e prepara a origem de custo. CAP-11, CAP-24 e AC-10 | Exige histórico de estoque e casos de unidade, recebimento parcial e duplicidade. Implementar por lote transacional com quantidade e fator explícitos. Validação de custo fiscal, passivo e escrituração em trilha própria |
| 5 | Exportações operacionais e rotina de implantação. Facilita conciliação e acompanhamento do piloto. CAP-36, CAP-51, CAP-53 e AC-25/AC-27 | Usar os relatórios e a conferência anteriores. Exercitar recuperação, importação assistida, versão compatível e preenchimento da ficha diária com dados fictícios |

## Entrega de 11/11/2026

A entrega 3 evoluiu para o [inventário com loja aberta](../inventario-com-loja-aberta.md). Histórico por produto, referência temporal, captura offline, retomada, sincronização e aprovação estão implementados. A rodada local passou nas 17 etapas de `pnpm verify:local`, incluindo 91 testes, jornadas de inventário e treinamento e restauração lógica em banco separado. O cenário 40/38/saída5 fechou em33. Revisão independente identificou riscos de relógio, papel SQL, rascunho trocado, seleção e configuração alterada, tratados com proteções e regressões. A próxima dependência é o recebimento físico de compras.

## Evidência de 10/11/2026

As entregas 1 e 2 passaram no ambiente local. `pnpm verify:local` concluiu 16 etapas, incluindo 82 testes, as jornadas fiscais em Chromium, o turno de treinamento em três sessões e a restauração lógica em outro banco. A consulta de caixa mostrou R$ 162,00 de saldo pelos movimentos e R$ 62,00 de recolhimento no treino. O cenário transacional também conferiu dois fechamentos na mesma data, com estorno e diferença de contagem. Os resultados estão em `mvp/.validation/check-results.json`. A execução da CI hospedada e os aceites em equipamento de loja continuam pendentes.

As próximas etapas podem avançar depois que o cenário de aceite da entrega anterior passar. Uma falha que afete venda, saldo ou recuperação volta à primeira posição. O recebimento físico tem decisão explícita de quantidade e vínculo. Correções financeiras após fechamento, tratamento de fiado já recebido e devoluções externas exigem definição da política e dos cenários antes de escrever movimentos. Emissão própria, integração financeira, validação do enquadramento fiscal e aceite físico do piloto dependem dos responsáveis e ambientes listados no [capítulo de conformidade](05-conformidade-e-entrega.md).
