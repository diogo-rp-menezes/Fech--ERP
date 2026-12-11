# Área fixa, abas e janelas de tarefa

Decisão do usuário: modelo híbrido, com consultas em abas na área fixa e tarefas em janelas. Preservar identidade visual e regras operacionais.

## Contrato

- Moldura ocupa a janela: cabeçalho compacto, abas, área central e status fixos. O documento principal não rola; painéis e listas têm rolagem própria.
- Abas acessíveis por mouse/teclado. Alternar preserva seleção, busca, campos e posição da consulta; sair/trocar operador desmonta os módulos.
- Cadastros, edição, recebimentos, movimentos e fechamento abrem janelas identificadas. Confirmações bloqueiam a interação de fundo, mantêm botões acessíveis e recuperam foco ao fechar. Fechar com edição em andamento exige decisão explícita; dados financeiros continuam sujeitos a versão, turno e idempotência.
- Erros aparecem na janela em uso. Uma confirmação incerta permite voltar e consultar a identidade original no status da aplicação.
- Telas pequenas mantêm abas roláveis horizontalmente e janelas adaptadas à área disponível; tabelas preservam rolagem local.
- Não criar janelas flutuantes sobrepostas ou vários escritores de dados. Não alterar API, migrações, preços, permissões ou histórico nesta entrega.

## Execução e aceite

1. Escrever ensaio real de navegador e observar falha da estrutura antiga; capturar estado inicial largo/estreito.
2. Implementar moldura/abas com módulos preservados e componente compartilhado de janela; converter tarefas existentes.
3. Verificar layout fixo, navegação por teclado, preservação de consultas, foco/modal, edição/recebimento e erro/conflito em1440/900/390px.
4. Executar regressões de API e jornadas já existentes, Electron e revisão independente das capturas/interações com a skill design-ux. Corrigir achados relevantes e recapturar.
5. Registrar evidências, baseline e atualização pelo iniciador existente. Nenhum teste usa o banco de trabalho do usuário.

**Estado atual: implementado e verificado no ambiente local.**

## Comportamento entregue

A moldura usa a altura da janela, com cabeçalho compacto, abas de módulos, título da consulta e status fixos. Painéis de atendimento, clientes e cozinha têm rolagem própria. Relatórios extensos rolam dentro da área de consulta. Não há rolagem do documento autenticado.

Abas preservam DOM e estado das telas visitadas, incluindo seleção de comanda, texto ainda preenchido, buscas e posição de rolagem; módulos são desmontados ao sair/trocar operador. Setas, Home e End navegam pelas abas. A janela principal continua sendo a do Electron; não foram criadas janelas livres sobrepostas.

Cadastros/edição de cliente e produto, estoque/ficha, configuração da loja, usuários/terminal, abertura/movimento/fechamento do caixa, cancelamento e revisão de venda passam por janelas de tarefa. Receber uma comanda e receber fiado conservam identidades, versões e aprovações externas. Cabeçalhos e ações permanecem acessíveis, o foco volta ao acionador e erros aparecem na própria tarefa.

Cancelar, Voltar, Escape e X pedem decisão quando há alterações. Durante a decisão, o formulário fica inerte; no recebimento, o botão de confirmar também é desabilitado e o handler recusa envio. Continuar mantém valores e referências. Uma confirmação incerta conserva a identidade original e permite voltar para consultar o pedido pendente.

## Evidências

- `pnpm verify:local`: nove gates aprovados — build,42 testes de servidor/API/banco, navegador com duas sessões e WAN bloqueada, feedback do primeiro turno, clientes, nova jornada desktop, financeiro real, financeiro isolado e restauração lógica.
- `pnpm test:desktop-ui`: também repetido para conferir explicitamente posição de rolagem ao alternar abas; aprovado em1440×900,900×700 e390×844. Confere moldura sem overflow global, cabeçalho inteiro, campos/seleções preservados, descarte protegido, foco, teclado e venda única.
- Electron real aprovado com sessão/rascunho após reinício, pedido persistido, KDS e isolamento. Política desktop3/3 e iniciador6/6 aprovados.
- Regressão inicial observada na interface anterior (sem área de abas fixa); falha nova de confirmação de descarte também observada antes da correção e aprovada depois.
- A suíte encontrou campos duplicados ao reabrir o caixa por perda das chaves de fragments no agrupamento de formulários. O agrupamento passou a preservar as chaves React; a mesma jornada de passagem/reabertura passou com um único campo e fundo correto.
- Revisão independente `design-ux` aprovada após corrigir cabeçalho recortado e todas as rotas de saída. Parecer final em [revisão das capturas](desktop-abas-revisao-2026-10-30.md): nenhum major/blocker; permanece um minor visual de pista de rolagem em recebimento estreito, sem bloqueio de acesso confirmado.

Capturas e logs locais em `mvp/.validation/desktop-workspace-*`, `desktop-cash-reopen-dom.json` e `desktop-workspace-verification.log`; ensaio financeiro isolado agora intercepta recursos em memória e não abre sockets. O ensaio real separado continua usando API/PostgreSQL. O verificador e CI incluem `test:desktop-ui`.

Durante a execução ocorreram recusas TCP locais EACCES intermitentes enquanto o usuário habilitava um hotspot. O PostgreSQL permaneceu saudável; após desligamento do hotspot pelo usuário, a rodada foi repetida e aprovada. Não houve alteração de firewall, adaptadores ou serviços de terceiros. Isso é registro de ambiente, não diagnóstico geral de que hotspot seja incompatível com o Fechô.

## Atualização e limites

Para carregar a versão, use **Iniciar Fecho.cmd**. O iniciador detecta fontes alteradas, reconstrói/reinicia sua instância e pede recarga ao Electron existente. A identidade visual e as regras financeiras, permissões e banco foram preservados; não há migrações novas. Os ensaios usam bancos temporários. O HTML demonstrativo não mudou.

Este aceite cobre o software e a revisão renderizada. Equipamentos físicos, treinamento e piloto acompanhado continuam no backlog. Consultas ficam preservadas enquanto a sessão da aplicação permanece aberta; dados operacionais e rascunhos já persistidos mantêm as garantias existentes após reinício.
