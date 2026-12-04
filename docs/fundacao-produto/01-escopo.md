# 01 — Escopo e linha de base

## Objetivos de produto

O Fechô atende bares e restaurantes. A primeira jornada operacional é atender uma mesa, entregar o pedido, receber a conta, fechar o caixa e recuperar os registros após uma falha. O produto idealizado amplia essa base para abastecimento e custos, retaguarda financeira e fiscal, gestão, canais do cliente e operação de múltiplas unidades.

| Resultado | Medição proposta |
|---|---|
| Atendimento com menos atrito | Tempo de abrir, lançar e enviar. Erros corrigidos por 100 comandas. Comparação com a rotina anterior |
| Cozinha coordenada | Tempo do envio ao ticket visível, tempo por estação, pedidos entregues e atrasos com janela e denominador |
| Venda íntegra | Vendas, pagamentos, estoque e gaveta conciliados. Nenhum efeito duplicado em repetição ou recuperação |
| Dados úteis ao responsável | Origem, período, atualização e exclusões de cada número. Reconciliação com registros da loja |
| Operação recuperável | Retomada após corte de WAN e reinício. Recuperação verificada com registros reais de teste e tempos medidos |

## Baselines e evidências

| ID | Fonte inspecionada | Uso |
|---|---|---|
| EV-P | [HTML v10.17](../../Fecho_ERP_v10_17.html), SHA-256 `264fa9e4604d482bc60b671b5a08097fb2084e694532ceee9fa80833570d1d05` | Evidência de objetivo e comportamento demonstrativo. O harness existente enumerou `V`, `NAV` e `ROLE` e renderizou 44 rotas, 43 no menu e `ctb` interna, sem erros DOM coletados. A leitura de `src/` e dos testes identificou fluxos e efeitos atrás dos botões. |
| EV-T | [Documentação anterior](../../Fecho_ERP_documentacao_tecnica_atualizada.md) e [estado histórico](../estado-atual-e-alvo.md) | Insumo para recuperar objetivos, vocabulário, casos de uso anteriores e decisões. A documentação histórica inclui metas, arquitetura e integrações que precisam ser reconciliadas com os ADRs posteriores. |
| EV-M | [MVP](../../mvp/README.md), [comandos](../../mvp/shared/commands.ts), [serviço de operação](../../mvp/server/services/operationService.ts), [migrações](../../mvp/server/migrations/) e [Electron](../../desktop/README.md) | Baseline operacional pela árvore local em 10/11/2026. Última migração observada `011-fiscal-operation.sql`. HEAD `d1f4dfb` é uma âncora do repositório. A árvore tem alterações e arquivos de trabalho fora desse commit. |
| EV-A | [ADR 021](../adr/021-operacao-local.md), [ADR 022](../adr/022-cliente-electron.md), [implantação](../mvp-implantacao.md) e [PITR](../mvp-recuperacao-pitr.md) | Fonte da arquitetura aceita e dos procedimentos operacionais. |
| EV-V | [Aceites do MVP](../mvp-requisitos-e-evidencias.md), [sprints de integração](../sprints-pagamentos-e-fiscal.md) e [roteiro fiscal](../fiscal-operacao.md) | Evidências anteriores com datas e escopos próprios. A última entrega fiscal documenta 81 testes e jornadas Playwright. O levantamento atual verificou cobertura de fontes e navegação do HTML. Atestar lançamento exige os aceites de campo. |

O HTML combina catálogo, comandos, usuários de cenário, relógio e respostas externas simuladas. O inventário registra inclusive rotas sem correspondência direta com uma tela operacional. As funções `S`, dados pré-carregados, taxas, arredondamentos, percentuais, capacidades e respostas demonstrativas servem de ponto de partida para perguntas e testes.

## Incremento de 11/11/2026

Migração 012 e inventário com operação aberta acrescentam referência temporal, contagem local e sincronização posterior ao razão de estoque. A rodada atual passou em 91 testes e 17 etapas de verificação local. Consulte [manual e limites](../inventario-com-loja-aberta.md) e [sequência atualizada](plano-execucao-local.md).

## Decisões aceitas e escopo atual

- Uma loja piloto, servidor local dedicado e PostgreSQL. Salão, cozinha, login local e caixa funcionam quando cai a internet e a rede local continua disponível.
- Terminais Electron e navegadores na mesma origem do servidor. Abas de trabalho, janelas para tarefas e confirmações que exigem conclusão.
- Caixa registra a aprovação na maquininha ou no meio externo. O emissor fiscal existente atende a etapa inicial. PIX integrado e NFC-e própria têm homologações separadas.
- Gerência e contabilidade acessam a aba Fiscal operacional. Cadastro de mercadorias usa rascunho, aprovação, vigência e histórico. XML de compra entra para conferência; estoque e contas a pagar são capacidades próprias. A simulação fiscal e a carga fictícia ficam no treinamento.
- Entrada em produção assistida exige loja, responsáveis, rede e equipamentos identificados, carga e inventário conferidos, recuperação em outro equipamento e dez dias acompanhados. O status da matriz descreve implementação, com aceite de campo registrado à parte.

## Atores e acessos

| Ator | Trabalho e acesso de destino | Questões a fechar |
|---|---|---|
| Garçom | Mesas, comandas, envio, entrega e indicação de atendimento | Autoridade para transferir, cancelar e conceder desconto por faixa |
| Cozinha e balcão | Tickets da própria estação, quantidades, observações e prazos | Equipamento, sinal de atraso e destino de pedido cancelado em preparo |
| Caixa | Receber, registrar movimentos, contar, passar turno, consultar operações necessárias | Política de diferenças, restituição, fundos e dupla aprovação |
| Gerente | Operação assistida, cadastro, exceções, estoque, aprovação e auditoria | Limites de autorização e segregação em loja com equipe pequena |
| Estoquista ou comprador | Receber, associar produto, conferir quantidade, inventariar e registrar perda | Papel dedicado ou atribuição ao gerente. Quem aprova custo e pagamento |
| Contador | Revisar mercadoria, tributo, documento, competência e exportação | Poder de aprovar, assinar, transmitir e reabrir competência |
| Proprietário | Indicadores, fechamento gerencial, rastreio de origem | Visibilidade multiunidade e separação do gerente operacional |
| Cliente | Consulta, pedido, solicitação, conta, pagamento, reserva e benefícios conforme canal | Identificação mínima, termos de uso, acessibilidade e isolamento da sessão |
| Músico e TV | Fila de pedidos musicais ou painel público com dados mínimos | Separar painel de controle do público. Moderação e titularidade de repertório |
| Implantação e suporte | Provisionar, atualizar, restaurar e diagnosticar com acesso registrado | Acesso temporário, responsável de plantão e política de cópias |
| Sistemas externos | PSP/adquirente, emissor/SEFAZ, marketplace, contabilidade e mensageria | Contratos, identificadores, disponibilidade, autenticação e versões |

## Horizontes

| Código | Uso |
|---|---|
| H0 | MVP e aceites do piloto. Fecha a jornada essencial e corrige riscos de integridade e recuperação. |
| H1 | Extensão operacional prioritária. Compras, cadastros e exceções financeiras, pagamentos e emissão em trilhas independentes. |
| H2 | Retaguarda e gestão. Tesouraria, custos, contabilidade, relatórios e revisão por competência. |
| H3 | Canais do cliente e complementos. App, delivery, reservas, fidelidade, preços por horário e palco. |
| H4 | Escala. Operação multiunidade, expansão e consolidação. |
| HX | Histórico e treinamento. Preserva a intenção ou a trilha sem promover cenário a dado operacional. |

As fases são dependências propostas. Liberação de credenciais, parecer fiscal, entrevista com operadores, capacidade da loja e aceite físico definem o início efetivo de cada entrega.
