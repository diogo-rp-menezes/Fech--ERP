# Recebimento de fiado — validade do formulário e revisão

25/10/2026. Recorte de 7.3/7.A, 8.A, 9.2 e 10.2, encontrado pela matriz finita de estados dos formulários.

## Defeito e reprodução

A primeira auditoria executou 120 estados representativos de 14 formulários modais e duas páginas inline. Passaram 116; falharam as chamadas antigas de recebimento após cancelar, Escape, reset e carga. A leitura da fonte confirmou que `receiveUI` lia campos do DOM oculto e criava uma nova revisão sem exigir o formulário que os originou.

Uma reprodução separada confirmou a cadeia completa: nos quatro caminhos, a revisão reabria, `confirmUI` retornava verdadeiro e títulos, saldo, movimento, razão e auditoria eram alterados. Evidência em `fiado-cancel-before.json`. A primeira auditoria sozinha não comprovava a baixa, por isso essa reprodução foi feita antes de alterar o produto.

Oito testes novos foram executados antes da correção: **seis falharam e dois passaram**. Os casos já protegidos não foram tratados como defeitos novos. Log `fiado-form-state-red.txt`.

## Alteração

`src/fiado.js` conserva as APIs e os cálculos de alocação, recebimento, contabilização e idempotência. A interface passa a ter solicitações distintas para formulário e revisão. Cada uma identifica cliente, nó do diálogo e base do recebimento. Revisar exige o formulário vigente; confirmar exige a revisão vigente.

Cancelar, Escape, outro modal, reset e carga aceita invalidam as solicitações anteriores. Copiar a marcação de um diálogo não autoriza reaproveitar sua operação. Voltar da revisão abre um formulário novo, mantendo valor, forma e observação; cancelar esse formulário também invalida a ação. JSON recusado antes da carga conserva o comportamento de recuperação existente.

O formulário apresenta erro dentro do diálogo e orienta valor, forma ou observação quando esse é o problema. Permissões e contexto do caixa são conferidos ao abrir; o núcleo continua conferindo-os ao planejar e receber. O detalhe não afirma transferência bancária ou integração real.

## Evidência atual

Build concluído; **72/72 testes direcionados passaram**, em 28,01 segundos: oito novos, 12 de operações de fiado, cinco de fiado, 30 de Caixa e 17 de migração financeira. Log `fiado-form-state-first.txt`.

A auditoria finita está sendo repetida com os reforços apontados pela revisão do método: comparar também vendas/histórico, conferir o hash do HTML antes/depois, exigir a ação disponível nos percursos válidos e explicitar que repetição em duas etapas testa a confirmação final. A primeira rodada foi preservada como diagnóstico inicial.

A revisão independente inicial passou em sete de oito cenários e encontrou FID-FORM-FOCUS01: a confirmação efetuava a baixa corretamente, mas `closeM` seguido de `render` desconectava o acionador e deixava o foco em BODY. O nono teste do autor reproduziu a falha (oito passaram, um falhou) em `fiado-form-focus-review-red.txt`.

A solicitação agora conserva o contexto de origem durante revisão e retorno para corrigir. Depois da confirmação, o foco retorna ao acionador atual na mesma rota; se a quitação retirar o botão de receber, usa os títulos do mesmo cliente ou o título da página. Uma rota diferente não é puxada de volta. A dirigida posterior passou em **73/73**, em 30,34 segundos (`fiado-form-state-verified.txt`), incluindo pagamento parcial e quitação com o destino alternativo de foco.

O revisor foi interrompido por limite de uso antes de revalidar essa última correção. Seu resultado independente permanece sete de oito; a dirigida do autor não foi apresentada como aprovação independente. A rechecagem fica pendente até o revisor poder retomá-la.

Auditorias posteriores passaram no HTML corrigido: **120/120 estados**, 16 casos/147 campos, 44 rotas/94 campos iniciais e 924 tentativas de navegação por perfil/estado, sem divergências nos respectivos alcances. A auditoria de estados confirmou hash inicial/final idêntico. Todos os JSONs atuais têm hash `5ad0dacca64493c2500d1da8973b86c5083a3813a1b153b60ff5e399e266e36b`.

A suíte completa passou: **640/640 testes em 49 arquivos**, zero falhas, cancelamentos, casos pulados ou TODO. Início 17:53:00 UTC, fim 17:57:44 UTC, duração 284,56 segundos; exit 0 confirmado em 37098. O manifesto confirmou HTML, harness, lista e conteúdo dos testes inalterados durante a execução. Resumo e resultados terminais por arquivo em `suite-fiado-form-state-files/summary.json`. As amplas anteriores foram preservadas separadamente.

A aprovação independente final de FID-FORM-FOCUS01 permanece pendente pelo motivo informado acima; a ampla não substitui esse recheck nem a revisão visual.

## Rechecagem independente posterior

O mesmo revisor retomou os casos próprios no HTML `57d067290aa30d4c3ca0b8802223cd535247aa3ee1cf41b91a1322e80b0b1d58`: **9/9**, incluindo pagamento parcial e quitação. Fechou FID-FORM-FOCUS01 no alcance DOM. O resultado histórico 7/8 e sua reprodução foram preservados. Ver `formularios-cardapio-revisao-2026-10-25.md` e `forms-menu-review-fiado-results.json`. Os 640 testes acima continuam pertencendo à unidade original, sem atribuição ao revisor.

A correção posterior de MENU-REVIEW01 alterou o wrapper compartilhado de modal. A rechecagem das proteções no novo HTML `6546ca14de5e82db7e56d6e022ac53f506e39b3144a29d25f77f23fca1bfc432` passou novamente **9/9 de Fiado**, dentro de 33/33 casos próprios do parecer consolidado em26/10. As provas foram gravadas em25/10 às19:28UTC antes da interrupção por limite; o mesmo revisor confirmou sua proveniência e consolidou o julgamento na retomada. Não houve troca de executor nem atribuição da ampla do autor ao revisor. Revisão renderizada segue aberta.

## Limites

As verificações são DOM/JSDOM. Não certificam teclado nativo, leitor de tela, layout, zoom, toque ou todos os campos/perfis/combinações. Nenhuma GUI foi operada após a parada por política de URL. Revisão final do conjunto, ensaio cronometrado, download observado, capturas e pacote final permanecem abertos.
