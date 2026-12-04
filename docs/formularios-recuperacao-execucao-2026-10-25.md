# Recuperação de erros nos formulários

25/10/2026. Recorte dos requisitos 8.A, 9.2 e 10.2 do plano de UX. Caixa/Conferência já tinham implementação e evidência; esta continuidade trata da recuperação de validação nos formulários existentes.

## Problema reproduzido e correção

Seis testes novos falharam antes da correção: nome vazio em Equipe levava o foco ao alerta; quantidade zero na perda, pessoas inválidas em reserva/fila, comissão negativa no Delivery e valor negativo no movimento de Caixa deixavam o foco no botão. As fontes de negócio permaneciam preservadas; a falha era orientar a correção.

`src/form-feedback.js` associa temporariamente a mensagem ao campo indicado pelo validador, com `aria-invalid`, `aria-describedby` e foco. Ao editar ou validar novamente, remove apenas a associação criada e preserva a ajuda anterior. Uma falha seguinte transfere a associação para o novo campo. Erros de permissão, cenário desatualizado ou auditoria permanecem no resumo do diálogo. Uma chamada cancelada não pode capturar foco de outro diálogo.

Os cinco módulos de domínio informam o campo junto às validações existentes. A ordem, os limites, o cálculo, as permissões, as confirmações e as operações atômicas foram preservados. Reserva e fila compartilham o mesmo controlador. Perda continua exigindo revisão e confirmação. Não há nova integração externa ou mudança das regras contábeis.

## Evidência do autor

- Reprodução inicial: seis falhas de foco em seis testes, `form-error-recovery-red.txt`; após a correção, seis passaram em `form-error-recovery-first.txt`.
- `tests/form-error-recovery.test.cjs`: 21 testes. Além dos seis percursos inválido → corrigir → salvar/confirmar → repetir, cobre nome repetido, observação curta, nome/data/horário da reserva, nome da fila, percentuais vazios/negativos/soma excessiva, motivo curto e sangria superior ao saldo. Confere preservação do rascunho e das fontes na recusa, ajuda anterior, transferência de erro, cancelamento e perda de permissão.
- Bateria direcionada: **162/162**, zero falhas, 64,68 s, processo terminal com código 0. Inclui os 21 novos testes e as baterias de Caixa, estoque, reservas, Delivery, integridade do Delivery e Equipe/Palco. Log `form-error-recovery-directed.txt` em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/`.
- Build e sintaxe dos seis módulos envolvidos passaram. A matriz finita passou **120/120**, sem falhas, com hash inicial/final idêntico; agora exige foco no campo inválido representativo dos 14 modais. Início 18:07:25 UTC, fim 18:08:32 UTC. Log `auditoria-estados-formularios-recovery.txt`. Não aumenta a contagem de fases nem converte teclado DOM em evidência de teclado nativo.
- Auditorias gerais do novo HTML passaram: 16 casos de formulário/147 campos, 44 rotas/94 campos iniciais e 924 tentativas de navegação por perfil/estado, sem divergências no alcance. Os inventários de campos se sobrepõem. JSONs atuais e logs `auditoria-formularios-recovery.txt`, `auditoria-inline-recovery.txt` e `auditoria-perfis-recovery.txt` identificam o mesmo hash.
- Suíte completa do novo HTML: **661/661 em 50/50 arquivos**, zero falhas, cancelamentos, casos pulados ou TODO, processo terminal com código 0 e `inputsUnchanged=true`. Execução serial de 18:09:31 a 18:14:14 UTC, 282,91 s. Manifesto de HTML/harness/testes, resultado e logs por arquivo em `suite-form-error-recovery-files/summary.json` e seus 50 TAPs. Os 49 arquivos de teste anteriores e o harness conservam seus hashes; foi acrescentado somente `tests/form-error-recovery.test.cjs`.
- HTML verificado: SHA-256 `22a9d9ed7e14a876cd3fa7405c6eb171480dae554485f4d1de31121065ec0675`, igual ao das quatro auditorias e ao manifesto da suíte. Os 640 testes anteriores pertencem ao HTML anterior, cujo JSON de estados foi preservado em `auditoria-estados-formularios-fiado640.json`.

## Limites e próximas verificações

Este documento registra implementação e resultados do autor. A revisão independente posterior passou 12/12 cenários próprios dos seis representantes, no HTML `57d067290aa30d4c3ca0b8802223cd535247aa3ee1cf41b91a1322e80b0b1d58`; o parecer também passou 9/9 de Fiado e fechou FID-FORM-FOCUS01 no alcance DOM, com recebimento parcial e quitação. Ver `formularios-cardapio-revisao-2026-10-25.md`. Os 661 testes acima permanecem o resultado histórico da unidade original.

O revisor conferiu dois erros consecutivos por representante, conservação de ajuda/rascunho, limpeza da associação temporária, permissão, cancelamento e ausência de foco em diálogo alheio. Leu o método reforçado e os 14 registros de foco inválido, sem executar novamente os 120 estados. Encontrou MENU-REVIEW01 no cardápio; sua correção alterou o wrapper compartilhado de modal. O parecer consolidado em 26/10 passou **33/33 casos próprios no HTML corrigido** `6546ca14de5e82db7e56d6e022ac53f506e39b3144a29d25f77f23fca1bfc432`: Fiado 9/9, seis formulários 12/12 e cardápio 12/12. As provas já estavam gravadas em 25/10 às19:28UTC; o limite interrompeu a devolutiva, não sua produção. O mesmo revisor confirmou proveniência/hash na retomada, sem repetição desnecessária ou troca de agente/modelo. O relatório explicita a ausência de transcript terminal separado e preserva o histórico anterior. A ampla do autor passou posteriormente 683/683 em54arquivos, com manifesto íntegro.

Também permanecem abertos o ensaio nativo, leitor de tela, ordem de Tab, contraste, layout, zoom, toque e a revisão final renderizada. A interrupção anterior por política de URL foi respeitada. Não houve navegação alternativa, novas capturas, deck, commit agregado, publicação ou ZIP final. O plano integral não está concluído.
