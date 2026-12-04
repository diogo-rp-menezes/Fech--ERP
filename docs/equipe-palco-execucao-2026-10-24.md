# Equipe e Palco — execução parcial da etapa 8

Equipe tem busca, filtro por perfil, formulário de novo/edição, cancelamento sem salvar e conferência com motivo antes de ativar, desativar ou excluir. Alterações preservam antes/depois, responsável e data; identidades excluídas não são reutilizadas. Somente Gerente executa essas mutações. O seletor de perfil continua demonstrativo: não cria credenciais ou autenticação.

O último Gerente ativo e o responsável por turno aberto são protegidos. Nomes ligados a turnos, conferências, produção, perdas ou rateio fechado não podem ser renomeados/excluídos, pois a base legada usa nome em parte dos vínculos. A inativação preserva registros e retira a pessoa das novas escolhas de caixa/produção/perda e do rateio atual. Perda também confere o responsável ativo na revisão e na confirmação.

O Palco usa identidade persistente, busca, filtro e estados Pendente/Tocada/Recusada. Gerente/Garçom registram pedidos de uma mesa; o App envia da mesa já confirmada e exige conexão. Músico/Gerente conferem o resultado. “Marcar como tocada” registra que ocorreu a execução; o botão não reproduz áudio nem garante repertório. Recusa exige motivo e conserva o pedido. Enviar pedido não altera comanda, estoque, dinheiro ou vendas.

Cancelamento de formulário, repetição e mudança de cenário revogam a solicitação anterior. Carga valida perfis, ativação, identidades, transições e eventos; campos ausentes no legado ganham estrutura vazia sem inventar datas passadas. Históricos com identidades contraditórias ou sequências esgotadas são recusados. Falha de auditoria reverte a operação.

Verificação: 17 casos iniciais RED→GREEN, depois guardas de identidade/carga e duas reproduções da revisão. Total atual: 24 testes Equipe/Palco. Direcionados Equipe+Estoque: **62/62**. Build/sintaxe OK; suíte completa antes da integração do cancelamento de Delivery: **421/421**, zero falhas,75,6s (`suite-team-reviewed-final.txt`).

A revisão independente encontrou TEAM-01 (identidade perdida no rateio após exclusão/renomeação) e TEAM-02 (responsável inativo em perda nova). Ambos corrigidos com RED→GREEN e rechecados em três probes independentes; ver `equipe-palco-revisao-2026-10-24.md`. Após o navegador voltar disponível, houve revisão renderizada em1365/390 dos percursos de formulário/erro/cancelamento/inativação e App→Palco; ver `complementos-revisao-renderizada-2026-10-24.md`. Permanecem minors de permissões extensas e descoberta de música, temas/zoom e estados não percorridos. A etapa8 e o plano integral permanecem parciais.
