# Inventário com operação aberta

> Execução com superpowers:executing-plans, superpowers:test-driven-development e revisão final independente.

## Especificação aprovada e decisões de execução

Contar sem encerrar a loja, continuar movimentando e sincronizar depois. O ajuste é a diferença entre o físico e o saldo na referência da contagem. O saldo atual conserva os movimentos posteriores. Reenvios têm identidade estável e geram um único ajuste.

O primeiro recorte usa o estoque geral de um produto e exige início conectado para ancorar a contagem no servidor. Inclui captura local, retomada, sincronização posterior, prévia e aprovação pelo gerente, histórico e exportação dos movimentos. Conflitos durante a janela ou outra contagem posterior exigem recontagem. A baixa atual ocorre no envio do pedido. O operador precisa conferir todo o estoque físico correspondente ao cadastro.

O relógio do coletor é referenciado ao servidor no início. A janela tem margem conservadora de cinco segundos em cada extremidade. Início e conclusão guardam milissegundos, servidor guarda recepção e aplicação. Duração máxima de 24 horas. Alteração de unidade ou controle invalida a contagem. Fatos físicos lançados com atraso exigem processo operacional de revisão. O estoque atual continua sem múltiplos locais.

Ruling: reutilizar checkout atual em codex/prototipo-investidores — aplicação operacional e documentação estão fora do commit atual, com alterações preexistentes — um worktree do HEAD não contém a base necessária. Preservar branch, índice e alterações existentes. Registrar evidências antes de entrega.

## Arquivos e tarefas

### Task 1 — Razão de estoque e contagem transacional

- [x] Escrever teste PostgreSQL para 40 teórico, 38 físico, cinco saídas posteriores, final 33 e reenvio sem duplicação. Executar e observar falha.
- [x] Acrescentar migração 012, sequência de movimentos, instante de registro, comando/ator e unidade. Guardar baseline, janela, estado e ajuste da contagem.
- [x] Comandos inventory.start, inventory.record, inventory.apply e inventory.cancel com versão. Reutilizar transação, auditoria, eventos e autorização existentes.
- [x] Leituras autorizadas inventory e stock ledger, com paginação e CSV. Saldo cumulativo respeita movimentos antigos.
- [x] Testar movimento na janela, contagem concorrente, saldo negativo, produto fracionado, mudança de unidade, repetição com outro commandId, permissão, migração e rollback.

### Task 2 — Coletor e conferência na interface

- [x] Acrescentar roteiro Playwright que falha pela ausência de Estoque e inventário.
- [x] Janela própria no catálogo, produto e consulta dos movimentos. Coletor guarda quantidade e término no navegador, inclusive sem LAN. Reabertura retoma o rascunho.
- [x] Sincronizar e apresentar diferença, janela e saldo resultante. Gerente aprova ou cancela. Casos ambíguos oferecem iniciar nova contagem.
- [x] Mostrar horários e origem, exportar CSV, preservar filtro fixo e foco.
- [x] Testar offline, atraso, retomada, aplicação única, concorrência e dois tamanhos de tela.

### Task 3 — Verificação e documentação

- [x] Executar build, regressões e roteiro. Registrar alcance e limites.
- [x] Revisão independente do conjunto, com atenção a relógio, sobreposição, histórico e reenvio.
- [x] Atualizar matriz, plano e manual de operação. Regenerar dossiê.

## Interfaces e dependências

Task 1 fornece shared/inventory.ts, comandos e GET /v1/inventory?productId, GET /v1/stock/ledger?productId&before&format. Task 2 usa esses contratos através da sessão e dos comandos existentes, com rascunho por ator/produto. Task 3 verifica os dois caminhos.

## Foco da revisão

Contagem antiga após outra contagem aprovada. Movimentos na borda e relógio deslocado. Reenvio após resposta perdida ou novo commandId. Unidade alterada e saldo negativo. Base pré-migração e papel SQL restrito.
