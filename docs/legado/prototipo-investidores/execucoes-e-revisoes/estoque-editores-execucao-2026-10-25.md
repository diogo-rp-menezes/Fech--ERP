# Ficha e insumo — validade, cancelamento e correção

25/10/2026. Recorte de 5.3/5.A, 8.A, 9.2 e 10.2. A ampla anterior de 614/614 foi preservada e não é atribuída automaticamente ao novo HTML.

## Problemas reproduzidos

O diagnóstico `stock-editors-before.json` abriu os editores de ficha e insumo, alterou o nome e executou gravações após cancelar, Escape ou carga de cenário. Ambos gravavam o rascunho do formulário já encerrado. Também aceitavam repetir a gravação e sobrescrever uma alteração mais recente da fonte. Reset já recusava a gravação e não foi apresentado como defeito novo.

No formulário de insumo, apagar o saldo podia convertê-lo em zero no extrator numérico legado, criando um ajuste. Falha injetada na auditoria também deixava a alteração do insumo e seu movimento sem rollback próprio. Os testes comparam ficha, insumos, produtos, fiscal, movimentos e auditoria antes/depois.

Quinze testes novos foram executados antes da alteração: **14 falharam e um passou**. O caso de JSON recusado na ficha já funcionava e foi mantido como fronteira; não se alegou defeito em todas as verificações. Evidência em `stock-editor-state-red.txt`.

## Alteração

`src/stock-editor-state.js` envolve os editores sem substituir seus cálculos e gravações de domínio. A solicitação identifica tipo, cadastro, nó do editor e base de ficha/insumos/produtos/fiscal/OP/perdas. Gravar exige a solicitação atual, base inalterada e Gerente. Cancelar, outro modal, carga aceita, reset ou gravação concluída invalidam a edição anterior.

A composição da ficha redesenha o diálogo. Durante esse redesenho, o editor recebe um novo nó, mas conserva a assinatura original da base; não se converte uma alteração antiga em pedido novo. Adicionar, editar ou remover composição depois de cancelar não reabre o editor. A consulta ao rascunho não baixa estoque.

Campos numéricos vazios ou não finitos são recusados antes de passarem ao extrator legado. Zero permitido continua sendo zero explícito. Validação e cálculos existentes continuam delegados. A gravação de insumo é envolvida numa transação das fontes alteráveis: falha de auditoria restaura cadastro, movimento e auditoria e mantém o formulário para tentar novamente. A ficha conserva também sua transação anterior.

O erro aparece no diálogo; a validação de número vazio/não finito leva foco ao campo. Depois de salvar ou cancelar, o retorno usa o acionador atual da página ou seu título, sem puxar o foco de outra rota.

## Verificação atual

Build concluído; **84/84 testes direcionados passaram**, em 28,25 segundos: 15 do estado dos editores, seis de campos da ficha, 38 de estoque e 25 da jornada. Log `stock-editor-state-first.txt`.

A primeira revisão independente passou em nove de 11 cenários e encontrou dois problemas. STOCK-EDIT-BLANK01: compor a ficha chamava o extrator legado antes da validação final e convertia um campo geral vazio em zero. STOCK-EDIT-FOCUS01: fator 0,5 era recusado, mas o foco ia ao alerta em vez do campo. Dois testes novos falharam antes da correção (15 passaram, dois falharam) em `stock-editor-review-red.txt`.

Durante a composição, os valores dos campos numéricos gerais agora são preservados após o redesenho. Um campo incompleto permanece vazio e marcado; o diálogo informa que a prévia de custo está incompleta até a correção. Assim é possível continuar ou remover uma linha sem transformar o vazio em gravação de zero. Os limites já existentes de saldo/custo/mínimo/fator/rendimento/composição identificam seu campo para correção; não se acrescentou uma nova política de limites numéricos.

A dirigida final passou em **86/86**, 28,73 segundos (`stock-editor-state-verified.txt`). O revisor repetiu seus 11 cenários no HTML corrigido: **11/11**, sem erro JavaScript, exit 0, 4,88 segundos (14:44:27 UTC). Confirmou os dois achados corrigidos, rollback/retry, assinatura preservada no redesenho, invalidação, permissão, nomes especiais, retorno e ausência de efeitos na edição. Ver `estoque-editores-revisao-2026-10-25.md`.

As três auditorias posteriores passaram sem divergências: 16 casos/147 campos, 44 rotas/94 campos iniciais e 924 tentativas por perfil/estado. Logs `auditoria-formularios-stock-editors.txt`, `auditoria-inline-stock-editors.txt` e `auditoria-perfis-stock-editors.txt`. Os JSONs têm o mesmo hash do HTML revisado: `44d2e93fd3ccd76f42ac6252a66964f0ab71c71c780fc9317b689d773eb51510`.

A suíte completa posterior passou: **631/631 testes em 48 arquivos**, zero falhas, cancelamentos, casos pulados ou TODO. Início 14:45:38 UTC, fim 14:50:20 UTC, duração 281,37 segundos, exit 0 confirmado em 4017. O manifesto confirmou HTML, harness, lista e conteúdo de todos os testes inalterados durante a execução. Resumo e resultados terminais por arquivo em `suite-stock-editor-state-files/summary.json`. As amplas anteriores foram preservadas; a aprovação deste recorte não encerra todos os formulários nem o plano.

## Limites

Não houve GUI, árvore acessível real, Tab nativo, leitor de tela, medição visual ou contorno da parada por política de URL. A edição de saldo de insumo continua sendo a operação local já existente; não foi criado um novo módulo de inventário. Integrações e autenticação reais permanecem na fronteira posterior à captação. Revisão final do conjunto, inspeção renderizada, apresentação cronometrada, capturas e pacote final continuam abertos.
