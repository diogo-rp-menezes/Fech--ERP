# Treinamento local — plano aprovado e execução

Objetivo: atalho, três perfis Electron, banco separado, cenário repetível e conferência somente leitura. Autoridade: plano aprovado na conversa em 08/11/2026.

## Contratos

- Backend: FECHO_ENVIRONMENT=operation|training (operation padrão); FECHO_TRAINING_ID 32hex. Treinamento exige nome fecho_training_<id>, marcador de identidade pronto e loopback. Saúde publica environment/trainingId.
- Provisionamento: CLI training prepare/new/report --directory ABS. Manifesto current.json e identidade no banco; novas rodadas preservam antigas.
- Electron: perfis distintos salao/cozinha/caixa, origem4311 e identidade conferidas; início e parada com confirmação, sem habilitar modo de testes.
- Cenário: água600centavos/24unidades; sanduíche2000/10, cozinha; cliente fictício com limite10000. Vendas10400; recebimentos6200dinheiro+2600PIX; fiado1600; estoque20/6; gaveta16200; retido10000; recolhido6200.

## Tarefas e aceite

1. Configuração, validação pré-migração e identificação visual — testes de recusa e identidade.
2. Provisionamento e relatório — preparação idempotente, nova rodada preservada, turno completo em PostgreSQL temporário e conferência sem mutação.
3. Perfis desktop — três sessões reais independentes, título/identidade, encerramento restrito.
4. Atalhos e roteiro — preparar, retomar, novo, parar, conferir; portas/processos externos preservados.
5. Integração e revisão independente — build, regressão e ensaio final; corrigir achados relevantes antes de concluir.

## Registro de execução

- Ruling: reutilizar checkout codex/prototipo-investidores, preservando o trabalho prévio fora de commits; criar nova worktree a partir de HEAD perderia as fontes operacionais não rastreadas. Não realizar merge/push nem incluir alterações alheias em commits.
- Ruling: dividir implementação em componentes independentes pelo fluxo Superpowers subagent-driven-development; contratos acima compartilhados, integração e revisão final pelo controlador.
- Ambiente: testes novos observados RED por módulo ausente, depois GREEN (2/2). Validação ocorre antes de migração e novamente ao criar API.
- Provisionamento e conferência verificados em PostgreSQL. Turno de referência aprovado com venda de R$ 104,00, recebimento de R$ 88,00, estoque de 20 águas e seis sanduíches, fiado de R$ 16,00 e diferença de gaveta zero. Suíte operacional 68/68. Os testes de treinamento passaram novamente após a apresentação em reais.
- Electron real verificado com três perfis, recusa de identidade incorreta, parada isolada e armazenamento separado. Em outro teste, os três perfis autenticaram no servidor real, Salão lançou por código e Cozinha e Caixa receberam o pedido. O ensaio Electron operacional também passou.
- Abertura pelo bootstrap Windows, retomada com o mesmo PID, relatório de turno incompleto e parada da rodada verificados no ambiente local. Iniciadores 9/9, incluindo ocupação de porta por listener de terceiro. Criação de uma nova rodada e preservação da anterior exercitadas pelo teste de provisionamento.
- Revisão independente identificou brechas no nome codificado do banco, pareamento operacional com treino, meios de pagamento por mesa e reconfiguração do PostgreSQL. Correções aplicadas. O teste de configuração cobre nome codificado e banco efetivo. O treinamento usa a mesma configuração de porta do Compose e não recria o contêiner existente.
- Ruling: preparo e entrega seguem os papéis já autorizados. A Cozinha avança até pronto e o Salão confirma a entrega pela aba Cozinha. A simulação do usuário começa com a rodada inicial preparada e sem vendas.
