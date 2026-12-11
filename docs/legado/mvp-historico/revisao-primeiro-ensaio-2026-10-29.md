# Revisão do primeiro ensaio do operacional

Data: 29/10/2026. Escopo: avaliar as observações do usuário, comparar o operacional com regras do protótipo e recomendar a próxima entrega. Não foram alterados fluxos operacionais nem semeados dados no banco usado pelo usuário.

**Atualização posterior:** as correções foram implementadas em uma etapa seguinte, descrita em [correções e roteiro de teste](mvp-correcao-ensaio-2026-10-29.md). Os achados abaixo preservam o estado observado na revisão inicial.

## Diagnóstico

O ensaio confirma partes úteis da integração: abertura/fechamento de caixa, justificativa de diferença, venda registrada na gestão, dívida de fiado e baixa de estoque, conforme relato do usuário. Ainda existe uma distância entre a jornada técnica inicial e as regras necessárias ao atendimento real. As limitações de comandas, passagem de fundo e gestão de clientes estão no modelo e nos comandos do servidor; não se resolvem apenas com mudanças de interface.

A identidade visual atual foi aprovada pelo usuário e passa a ser a referência para os próximos ajustes. O protótipo permanece referência de regras de negócio. Essa decisão não equivale a incorporar automaticamente ao MVP os módulos adiados no plano; cada diferença de comportamento precisa ser classificada explicitamente.

## Achados e recomendações

| Item | Evidência atual | Avaliação e próxima ação |
|---|---|---|
| Várias comandas por mesa | `server/modules/orders.ts` recusa outra comanda aberta pelo número da mesa; `001-foundation.sql` também contém índice único `one_open_table`. A suíte inclui teste que exige esse bloqueio | Divergência funcional confirmada. O protótipo permite várias comandas por mesa (`src/pos.js`, listagem de comandas e ação Nova comanda). Separar visualmente mesa e comandas; manter identificação, cliente, itens, pedidos, pagamentos e encerramento independentes. KDS deve identificar mesa e comanda. Remover a restrição por nova migração, preservando dados. Idempotência deve proteger a repetição da mesma abertura, sem impedir duas aberturas intencionais com identificadores distintos |
| Fundo de R$ 150 na próxima abertura | Fechamento persiste contado/esperado/diferença e texto `handover`. Não há valor financeiro de fundo retido, recolhimento ao cofre ou vínculo de passagem. A abertura usa campo inicial `0,00` | O usuário tem razão sobre a continuidade. Primeiro registrar separadamente contado, fundo retido e recolhimento; depois apresentar R$ 150 como fundo recebido/sugerido da passagem e exigir conferência. Se o operador contar outro valor, registrar diferença e motivo sem reescrever o fechamento anterior. Não transportar automaticamente todo o contado: parte pode ter ido ao cofre. O protótipo já diferencia esses valores em `src/cash-operations.js` |
| Base de produtos para ensaio | Migração cadastra somente a loja; não inclui catálogo. Há importador explícito e exemplo de dois produtos em `infra/catalog.example.json`; os testes criam suas próprias fixtures temporárias | Falta preparação acessível do ambiente de ensaio. Entregar carga de testes acionada explicitamente, repetível e identificada, com revenda, estoque, produto fracionado, ingredientes e ficha simples, acompanhada de roteiro e resultados esperados. Fixtures dos testes não abastecem o banco do usuário |
| KDS e gestão | Usuário abriu KDS sem validar produção ponta a ponta; houve venda registrada na gestão, mas não conferência ampla. Ensaio automatizado atual cobriu dois contextos, KDS, venda e caixa | Separar integração automatizada de aceite manual. A próxima rodada deve conferir pedidos de duas comandas na mesma mesa e os totais de vendas, meios de recebimento, fiado e estoque. Não atribuir ao usuário um aceite que ele não executou |
| Clientes/fiado | Contrato tem `customer.create` e `credit.receive`, mas não edição/inativação. Cadastro guarda nome, limite, dívida e versão | Cadastro incompleto confirmado. Adicionar identificação/contato necessários, busca, edição, gestão de limite e inativação com auditoria. Preservar vínculos e recebíveis; não apagar histórico. Proteger cliente com dívida ou comanda vinculada. Uma mudança de limite precisa respeitar a política de crédito já definida |
| Produtos | Existem criação, edição, inativação, estoque, entrada com custo médio e ficha simples. O modelo ainda não contempla categoria, código/EAN, estoque mínimo nem classificação operacional completa | Há funcionalidade além da tela inicial, mas não paridade com o catálogo do protótipo. Mapear revenda, preparo, insumo e serviço, encaminhamento de produção, busca e estoque mínimo no recorte do MVP. Produção por lotes e demais módulos adiados mantêm sua posição no plano; diferenças não devem ficar implícitas |
| Recebimento em formulário expansível | `web/main.tsx` abre `<details>` com desconto, serviço, quatro meios, referência externa e cliente. Não há resumo financeiro interativo da composição | Modal é adequado para a decisão concentrada de recebimento. Mostrar mesa/comanda, itens, subtotal, desconto, serviço, total, valores por meio, falta/troco e cliente/limite; em tela estreita usar diálogo com área de rolagem. Manter teclado, foco, retorno à comanda e confirmação inequívoca. Preservar versões, idempotência e confirmação de pagamentos externos |
| Rascunho não enviado durante recebimento | Ensaio isolado reproduziu comanda com um item enviado e outro no rascunho: pagamento aceito, comanda paga e um rascunho remanescente | Correção prioritária junto ao recebimento. Exigir enviar ou descartar explicitamente os itens pendentes antes de confirmar a venda. O protótipo já impede pagamento com itens pendentes. Não apagar o rascunho silenciosamente para contornar o problema |

## Evidências executadas nesta revisão

- `pnpm test` em `mvp/`: 26/26 testes aprovados, com PostgreSQL real. Esses testes protegem regras já implementadas; um deles consolida a suposição inadequada de uma única comanda por mesa. Verde não prova fidelidade ao produto desejado.
- `FECHO_BROWSER_CHANNEL=msedge pnpm test:browser`: aprovado; dois contextos, dependências WAN bloqueadas, perda/repetição de resposta, pedido, KDS, recebimento, fechamento, conflitos de formulário e reflow. Resultado em `mvp/.validation/browser-result.json`. Não equivale a dois equipamentos físicos.
- Sondagem adicional em banco temporário próprio, via servidor e Edge reais: segunda abertura recusada com “Mesa já possui comanda aberta”; fechamento contado em 15000 centavos seguido de abertura em zero sem conciliação de passagem; pagamento com rascunho pendente aceito e um rascunho remanescente. Resultado em `mvp/.validation/review-probes-result.json`. O segundo caso prova ausência de controle de passagem; não prova que todo valor contado deveria ser retido.
- Inspeção de `shared/commands.ts`, migração inicial, módulos de pedidos/caixa/catálogo/vendas, consultas e interface; comparação com `src/pos.js`, `src/cash-operations.js` e `src/catalog-operations.js` do protótipo.

## Ordem recomendada da próxima entrega

1. Preparar carga de ensaio e roteiro repetível; registrar o que já existe no banco do usuário sem substituir seus dados.
2. Corrigir múltiplas comandas e passagem financeira do fundo, com migrações e testes das regras desejadas.
3. Trocar o recebimento por modal com composição financeira e proteção contra rascunho pendente, conta alterada e confirmação incerta.
4. Completar gestão de clientes e fechar a matriz do catálogo do MVP contra o protótipo.
5. Repetir ensaio completo: mesa 1 com duas comandas, pedidos separados no KDS, pagamento misto e fiado, baixa parcial de dívida, estoque conferido e próximo turno com fundo de R$ 150. Incluir cancelamento, diferença e repetição após perda de resposta.

Aceite principal: pagar a comanda A mantém B aberta; nenhum pedido ou consumo migra para a comanda errada; recebimento não ignora itens pendentes; fundo retido tem origem e confirmação na abertura seguinte; cliente e saldo permanecem rastreáveis. Manter a identidade visual aprovada. Esta revisão está concluída; as correções aqui propostas ainda não foram implementadas.
