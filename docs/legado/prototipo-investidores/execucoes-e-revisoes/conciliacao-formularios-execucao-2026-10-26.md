# Conciliação — validade dos formulários

26/10/2026. Correção de FINAL-RECON-FORM01, encontrado pela revisão funcional independente dos 45 itens/dez aceites. Recorte de 7.1, 8.A, 9.2 e 10.2; nenhuma função financeira nova.

## Reprodução independente

No HTML `6546ca14de5e82db7e56d6e022ac53f506e39b3144a29d25f77f23fca1bfc432`, o revisor preparou uma venda PIX de R$16 e um evento de extrato válido. Os dois caminhos com formulário aberto passaram. Depois de Cancelar ou Escape, o botão real antigo ainda gravava tarifa de R$0,37; na resolução de uma divergência, alterava bruto de R$17 para R$16 e registrava a decisão. Foram quatro recusas esperadas que falharam, dentro de seis cenários, sem erros JSDOM. O achado não alegou clique nativo num botão oculto.

Parecer e provas: `plano-ux-revisao-final-funcional-2026-10-26.md`, `final-functional-review-recon-state.cjs` e `final-functional-review-recon-state-before.json`, no diretório de evidências `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/`. O resultado 120/120 anterior não incluía esses dois formulários e não os aprovava.

## Correção do autor

`src/reconciliation.js` passa a vincular o pedido ao tipo de formulário, evento, nó real, rota e assinatura de eventos/vendas/recebimentos. Cancelar, Escape, outro modal, reset ou carga aceita revogam a gravação anterior. Cópia direta com os mesmos IDs e outra referência de evento não reutilizam o pedido. Carga recusada preserva o rascunho. Mudança na base exige reabrir a conferência.

Os erros ficam no diálogo: justificativa, tarifa, origem e datas corrigíveis usam o vínculo temporário de `FormFeedback`, preservando ajuda anterior. Permissão, offline, obsolescência e falha de auditoria permanecem no resumo. A abertura conserva o acionador; depois de salvar, o foco retorna à ação atual do mesmo evento, usando tarifa ou trilha se Resolver tiver desaparecido. A fila não é redesenhada só para abrir o formulário.

Os núcleos `resolve`, `setFee`, `settle`, suas transações, lançamentos e cálculos permanecem preservados. A exclusão de duplicidade conserva seu contrato de datas; não recebeu uma exigência de calendário que o núcleo não fazia. As APIs de domínio continuam disponíveis independentemente do formulário.

## Evidência do autor

- Vinte testes novos falharam antes da mudança em `reconciliation-form-state-red.txt`. Incluem recusas sem mutação e o novo retorno explícito verdadeiro/falso; não são vinte defeitos independentes. A reprodução financeira após cancelar já havia sido confirmada pelo revisor.
- A bateria dirigida passou **56/56**, zero falhas, 23,89 s, processo terminal com código 0 (`reconciliation-form-state-directed.txt`). Inclui os 20 novos, 11 de Conciliação, dez de operações financeiras, nove do formulário de Fiado, três de validade da revisão de cardápio e três histórias integradas.
- A sintaxe de `src/reconciliation.js` passou. Build confirmado; HTML corrigido SHA-256 `279c812f2f2055f75e42e5903398054403aad399d259ec85f02700d9a341daab`.
- Os quatro JSONs de auditoria do HTML anterior foram preservados como `auditoria-*-menu683.json`. A nova matriz acrescenta os dois formulários (oito fases cada) e compara também `S.CO`; prepara a contraparte por `RECON.demo()` antes de medir a pureza da abertura. Passou **136/136**, zero falhas, hash inicial/final estável, 26/10 às 04:15:20–04:16:31 UTC. O alcance é 16 modais e duas páginas inline, sem inferir todos os campos/condicionais.
- As outras três auditorias passaram no mesmo HTML: **18 casos/155 campos**, **44 rotas/94 campos iniciais** e **924 tentativas por perfil/estado**, sem divergências. Os inventários de campos se sobrepõem; não devem ser somados como cobertura única.
- A suíte serial terminou com **703/703 em 55/55 arquivos**, zero falhas/cancelamentos/skips/TODO, código 0 e `inputsUnchanged=true`. Execução de 04:17:03.713 a 04:21:46.077 UTC, 282,36 s. Os 54 arquivos de teste anteriores e o harness mantiveram seus hashes; só foi acrescentado `tests/reconciliation-form-state.test.cjs`. Fases/códigos em `reconciliation-form-state-files-execution.json`, saída em `reconciliation-form-state-verification.txt` e manifesto/resumo/55 TAPs em `suite-reconciliation-form-state-files/`. O executor geral também terminou com código 0; as quatro auditorias e o manifesto apontam o mesmo HTML279c812….

## Rechecagem independente

O mesmo revisor repetiu a reprodução original: **6/6**, código 0, 3,07 s; executou também **8/8 grupos próprios adicionais**, código 0, 5,30 s. Ambos registraram hash inicial/final igual ao HTML279c812…, `inputsUnchanged=true` e zero erros JSDOM. Foram conferidas as quatro recusas Cancelar/Escape originais, substituição/cópia/nó, base/evento/venda/recebimento/rota alterados, reset/carga aceita e recusada, perfil/offline, erros/ARIA/rascunho, foco, rollback/retry, identificador com aspas/HTML e APIs de núcleo independentes. Os grupos têm ramificações, sem contá-las artificialmente como cenários independentes.

Evidências próprias: `final-functional-review-recon-state-recheck.json` e `final-functional-review-recon-extra-recheck.json`, além dos scripts correspondentes. O `before` foi preservado. O adendo consolidado em `plano-ux-revisao-final-funcional-2026-10-26.md` fecha FINAL-RECON-FORM01 no recorte observado e recomenda seguir os gates de UX/apresentação. A leitura do método/JSON é distinta dos experimentos: não atribui ao juiz a ampla ou as 136 fases executadas pelo autor. Nenhum outro achado funcional importante permanece aberto nos casos efetivamente revistos; as 55 linhas não receberam aprovação irrestrita.

## Gates abertos

Os 683/54 anteriores pertencem ao HTML anterior; os 33 casos próprios de formulários/cardápio também identificam seu hash e não são automaticamente novos experimentos no HTML corrigido. A revisão funcional por requisito não fecha o alcance visual e de apresentação.

Não houve GUI, navegador ou canal alternativo após a parada por política de URL. Ensaio real, teclado nativo, leitor de tela, layout/temas/zoom/toque, capturas, download observado e pacote final continuam abertos. A correção e seus testes não encerram o plano integral.
