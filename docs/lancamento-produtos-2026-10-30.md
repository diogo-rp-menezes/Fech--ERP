# Adicionar produtos à comanda

Implementado e validado em 30/10/2026. Duas entradas complementares no topo fixo da comanda:

- **Adicionar produto / F2:** janela dedicada, busca fixa por código ou nome, lista rolável, quantidade e observação. Adicionar fecha a tarefa e inclui no rascunho. Campos alterados exigem decidir ao sair. A busca nativa limpa com Escape; sem texto, Escape fecha.
- **Lançamento rápido / F3:** `2 * 0001` + Enter adiciona duas unidades ao rascunho. Código sozinho adiciona uma unidade; KG/L aceitam até três casas decimais, com vírgula ou ponto. UN exige quantidade inteira.

Depois de uma adição rápida válida, o campo fica vazio e mostra **Enter novamente para enviar todo o rascunho**, com número de lançamentos. Um novo acionamento envia pelo mesmo comando versionado e idempotente do botão existente. Manter Enter pressionado não envia. Erro ou alteração do rascunho desarma o envio rápido; Enter vazio sem uma adição rápida válida não envia. Os atalhos atuam somente no Salão visível e são suspensos quando há uma janela aberta ou operação bloqueada.

O rascunho aparece primeiro, mostra quantidade, nome e observação e permite remover itens. Ao adicionar, somente seu painel volta ao topo para conferir. Durante confirmação pendente, adicionar/remover fica bloqueado. Resposta perdida mantém a identidade do comando para conferência, evitando duplicar pedido e baixa.

## Códigos dos produtos

A migração `006-product-codes.sql` atribui um número interno único e permanente a cada cadastro, inclusive aos existentes. A interface mostra no mínimo quatro dígitos (`0001`); após `9999`, exibe o número completo. Renomear, reordenar e inativar não mudam o código. Códigos não são reutilizados; lacunas de sequência são normais. A referência externa da importação continua independente. O código aparece em Cadastros e na seleção de produto, e ambas as buscas o aceitam.

## Verificação

- Verificador completo aprovado: build, 47 testes de regras/API/PostgreSQL, navegador com dois contextos e WAN bloqueada, feedback, clientes, desktop, lançamento novo, financeiro real/isolado e recuperação lógica.
- Após ajustes da revisão visual, build e jornadas de lançamento/desktop foram repetidos e aprovados. Electron real também aprovado, com sessão, rascunho após reinício, pedido e KDS.
- Ensaio novo verifica F2/F3, busca fixa, observação, dois Enters deliberados, auto-repeat, envio único sob repetição, código inválido, isolamento entre comandas/abas, estoque, KDS e resposta perdida. Capturas de 1440 e 390 px incluem estado inicial, busca e rascunho.
- Migração testada sobre cadastros anteriores, com papel operacional provisionado antes da atualização. Importação e repetição preservam unicidade; código `10000` permanece completo.
- Restauração repetida em banco separado preservou o código anterior e a sequência para criar produto novo. Não substitui ensaio de recuperação física.
- Revisão independente em [parecer visual](lancamento-produtos-revisao-2026-10-30.md), rodada 2 aprovada sem majors/bloqueadores.

Registro agregado: `lancamento-produtos-verificacao-2026-10-30.json`. Artefatos locais: `mvp/.validation/order-entry-*`. Os ensaios usaram bancos temporários; a aplicação do usuário não foi reiniciada nesta entrega. **Iniciar Fecho.cmd** reconstrói a versão alterada, aplica a migração no início do servidor e recarrega o Electron.
