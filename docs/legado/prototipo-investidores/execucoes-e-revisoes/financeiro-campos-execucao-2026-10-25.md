# Campos inline de taxas e despesas

25/10/2026. Continuidade das etapas 7.4, 8.A e 9.2, a partir da revisão independente da matriz. Os 14 modais auditados antes não incluíam os controles inline de Taxas e Despesas fixas.

## Problemas reproduzidos

Os valores mensais de despesas não tinham ID nem nome acessível contextual. Os campos de taxa também não tinham IDs estáveis. Uma reprodução com os controles reais no JSDOM confirmou que editar qualquer um desses valores desconectava o input e deixava o foco em `BODY`, sem erro JavaScript. O resultado anterior à correção está em `finance-fields-focus-before.jsonl`; a hipótese da revisão estática passou a ter essa reprodução específica.

Remover uma despesa excluía sua premissa imediatamente. O teste anterior à correção mostrou a retirada de Aluguel e a gravação da auditoria antes de existir qualquer confirmação. Isso descumpria o padrão de ações destrutivas e recuperação previsto no plano; não se adicionou um novo módulo de pagamentos para resolver esse problema.

## Alteração

`src/finance-fields.js` nomeia cada valor mensal com despesa/moeda e cada taxa com meio/unidade percentual. A remoção identifica a despesa. Os nomes são atributos de texto e permanecem seguros com caracteres especiais. A renderização das duas páginas restaura o foco no controle ativo, incluindo quando o evento do campo anterior ocorre depois de o seguinte receber foco.

A tela explica que a alteração é aplicada ao sair do campo e registrada na auditoria local. O modo de edição existente foi preservado. Alterar uma premissa não cria conta a pagar, débito na gaveta ou novo pagamento, nem reescreve uma tarifa real liquidada.

Remover agora abre uma prévia com nome, valor mensal e consequência na projeção. Cancelar preserva a premissa e devolve o foco ao acionador. Confirmar confere perfil, identidade, ordem e valor da despesa antes de delegar à transação existente. Prévia alterada ou repetida não exclui novamente. Folha continua protegida. A remoção bem-sucedida leva o foco ao valor seguinte ou ao campo de nova despesa.

## Verificação atual

Os nove testes novos falharam antes da implementação: por falta dos controles identificados ou pela exclusão imediata observada. Não se afirma que todas as fronteiras já eram defeitos; os casos também protegem permissões, zero, correção de inválido, nomes especiais e ausência de efeitos financeiros indevidos.

Após a implementação, **33/33 testes direcionados passaram**, em 10,47 segundos: nove do novo recorte, dez de operações financeiras e 14 de financeiro. Build concluído antes da execução. Logs: `finance-fields-red.txt` e `finance-fields-first.txt` no diretório de evidências do plano.

A primeira revisão independente passou em 7/8 cenários e encontrou FINFIELD-FOCUS01: sair do campo para um botão de atalho sem ID ainda perdia o foco após a atualização. O décimo teste reproduziu essa falha (9 passaram, um falhou). A identificação estável foi estendida aos botões de destino e inclusão das duas páginas.

Após a correção, **34/34 testes direcionados passaram**, em 11,18 segundos (`finance-fields-verified.txt`). A rechecagem independente passou em **8/8 cenários**, sem erro JavaScript, incluindo o botão corrigido, rollback de auditoria e nova tentativa única, nomes especiais, prévia alterada, Escape, troca de perfil, reset, carga e outro modal. Essas ramificações não são contadas como novos testes independentes. Ver `financeiro-campos-revisao-2026-10-25.md`.

A auditoria de abertura/nomes foi ampliada e passou em **16 casos: 14 modais, duas páginas e 147 campos**, sem divergências (`auditoria-formularios-financeiro.txt`, exit 0). Continua sendo um diagnóstico do estado inicial; os testes de alteração e remoção têm evidência separada.

A auditoria de perfis atualizada passou: **924 tentativas, zero divergências**, exit 0 (`auditoria-perfis-financeiro.txt`). Os JSONs de perfis e formulários têm o mesmo hash do HTML revisado: `41d6b061788cc4ecac7b556133abc53a763440ba622ef3e2e996f44e4ce64e83`.

A suíte completa posterior passou: **599/599 testes em 45 arquivos**, zero falhas, cancelamentos, casos pulados ou TODO. Execução serial, sem outras auditorias em paralelo: início 10:27:33 UTC, fim 10:30:58 UTC (204,42 segundos), exit 0 confirmado em 53755. O manifesto confirmou HTML, harness, lista e conteúdo de todos os testes inalterados. Resultados terminais por arquivo e resumo em `suite-finance-fields-files/summary.json`. A ampla anterior de 589/589 foi preservada separadamente.

## Limites

Não houve inspeção visual, Tab nativo, leitor de tela ou automação de interface após a parada por política de URL. Os casos DOM não encerram esses gates nem a auditoria de todos os estados/formulários do ERP. A matriz e o plano completo continuam com etapas parciais e entrega final aberta. Não foram gerados novo deck, capturas ou ZIP final.
