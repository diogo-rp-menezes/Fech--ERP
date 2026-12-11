# Empresa — cancelamento, validação e correção

25/10/2026. Recorte de 8.A, 9.2 e 10.2 do plano. A rodada anterior tinha ampla de 604/604; a consulta a nomes e abertura dos formulários não comprovava a invalidação de gravações depois de cancelar.

## Defeito observado

O diagnóstico `company-form-before.json` abriu o cadastro, alterou o nome no rascunho e tentou salvar depois de cancelar, Escape, reset ou carga. A empresa e sua auditoria eram alteradas mesmo com o formulário encerrado. Repetir uma gravação concluída gerava outra gravação; uma alteração mais recente feita pelo contrato interno também era sobrescrita pelo formulário antigo.

Oito testes novos falharam antes da alteração (`company-form-red.txt`). A investigação inicial teve um erro do próprio diagnóstico ao procurar `snap()` no escopo global; foi corrigido para serializar o cenário pelo contrato já usado nos testes, antes de registrar o JSON. Isso não foi classificado como defeito do produto.

## Alteração

`src/empresa.js` conserva a normalização, os dígitos verificadores e a API interna `EMP.commit`. A gravação pela interface passa a exigir o formulário aberto que originou o rascunho e a empresa-base inalterada. Cancelar, abrir outro diálogo, concluir uma gravação, reiniciar ou carregar um cenário invalidam a solicitação anterior. Um diálogo novo com campos de mesmo nome não ganha permissão para usar o rascunho antigo.

As mensagens de validação identificam o campo, aparecem dentro do diálogo e direcionam o foco para a correção com `aria-invalid` e descrição associada. O rascunho permanece preenchido. Se a auditoria falhar, empresa e auditoria são restauradas, mantendo o formulário disponível para nova tentativa. O perfil Gerente continua obrigatório; não se acrescenta autenticação de produção ou consulta cadastral externa.

## Evidência atual

Build concluído. **29/29 testes direcionados passaram**, em 11,16 segundos: oito do estado do formulário, um integrado de Empresa e 20 de cadastros. Log `company-form-first.txt`.

A primeira revisão independente encontrou EMP-FORM-LOAD01: o carregador legado retorna `undefined` ao recusar JSON inválido, e o wrapper da Empresa interpretava isso como uma carga aceita. O formulário permanecia aberto, mas não podia mais salvar. O nono teste reproduziu a falha (oito passaram, um falhou) em `company-form-load-review-red.txt`.

O wrapper agora reconhece a fronteira básica do carregador antes de invalidar a solicitação; a recusa e sua mensagem continuam no carregador existente. Sintaxe e formato recusados preservam o rascunho editável; carga aceita e reset o invalidam. A dirigida passou 30/30 e o revisor repetiu seus nove cenários: **9/9**, sem erro JavaScript.

O complemento seguinte verificou o retorno após gravação: o redesenho da página desconectava o acionador e deixava o foco em BODY. O décimo teste falhou antes da correção. Depois do save pela tela da Empresa, o botão de editar da página atual recebe foco. Em outra rota não é aplicado esse retorno específico. Dirigida final **31/31**, 12,36 segundos, exit 0 (`company-form-final-targeted.txt`).

A rechecagem independente final passou em **10/10 cenários**, sem erros JSDOM, em 4,25 segundos (14:26:28 UTC). Repetiu os nove anteriores e comprovou foco após salvar/reabrir/cancelar. Ver `empresa-formulario-revisao-2026-10-25.md`; a ampla do autor não é atribuída ao revisor.

As três auditorias posteriores passaram: 16 casos/147 campos, 44 rotas/94 campos iniciais e 924 tentativas por perfil/estado. Os logs `auditoria-formularios-company.txt`, `auditoria-inline-company.txt` e `auditoria-perfis-company.txt` registram zero divergências nos respectivos recortes. Os JSONs conferem o hash do HTML revisado: `08fa7fb3fc33ad1c0b84e72663e54ea56829661ba505398de11eb6ac164f3ae8`.

A suíte completa posterior passou: **614/614 testes em 47 arquivos**, zero falhas, cancelamentos, casos pulados ou TODO. Início 14:27:53 UTC, fim 14:32:12 UTC, duração 258,86 segundos, exit 0 confirmado em 82714. O manifesto confirmou HTML, harness, lista e conteúdo de todos os testes inalterados durante a execução. Resumo e resultados terminais por arquivo em `suite-company-form-files/summary.json`. Os 604/604 anteriores foram preservados em outro diretório.

## Limites

As sequências de Escape, foco e cancelamento são DOM/JSDOM; não foi realizada inspeção visual, ordem de Tab nativa ou leitura de tela. A parada por política de URL permanece respeitada. Os demais formulários/estados, revisão final do conjunto, apresentação cronometrada, capturas e pacote final continuam abertos.
