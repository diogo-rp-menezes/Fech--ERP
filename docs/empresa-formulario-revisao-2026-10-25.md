# Revisão independente do formulário de Empresa

25/10/2026. Recorte dos critérios 8.A, 9.2 e 10.2: validade do pedido de edição, cancelamento/repetição, conflito da base e recuperação dos erros no formulário de Empresa. Fontes lidas: `src/empresa.js`, wrappers de carga/reset/navegação/modal, formulário legado XF/XG, build, brief e testes. O revisor não alterou produto ou testes, não executou GUI nem suíte ampla.

## Resultado final do recorte

**10/10 rechecks independentes passaram, com zero erros JSDOM. EMP-FORM-LOAD01 e o retorno de foco após salvar foram corrigidos e rechecados; nenhum achado importante permanece aberto no recorte descrito.** Execução final própria às 14:26:28 UTC de 25/10/2026, exit 0, aproximadamente 4,25 segundos. Resultado em `company-form-review-results.json`; o HTML conferido após a execução tem SHA-256 `08fa7fb3fc33ad1c0b84e72663e54ea56829661ba505398de11eb6ac164f3ae8`, obtido com `certutil`.

A rodada imediatamente anterior de nove cenários, às 14:25:03 UTC, passou em 9/9 no hash `7a570e45efd20e25125c98f8560d23b95851bb0d1bce5d466ccc3caefa097318`; seu JSON foi preservado em `company-form-review-nine.json`. Ela antecede a correção do foco pós-gravação e não lhe foi atribuída retroativamente. O autor reproduziu `BODY` após salvar pela tela Empresa, acrescentou a regressão e passou a focar o botão atual `EMP.edit()` depois de redesenhar, somente quando a rota continua sendo Empresa. O revisor confirmou essa fronteira no décimo cenário e repetiu os nove anteriores no novo HTML.

O revisor repetiu todos os nove cenários após a correção. No caso de carga recusada pelo núcleo, conferiu sintaxe inválida, objeto vazio e estrutura com `SL`/`PC` e `X=null`. Todos conservaram formulário e pedido gravável sem alterar empresa/auditoria. Reset e carga válida continuaram invalidando o pedido antigo; recusa por perfil no wrapper continuou preservando a edição. A correção se limita a reconhecer a fronteira de formato já exigida pelo carregador antes de considerar o retorno indefinido como sucesso.

## Achado inicial e rechecagem

O primeiro conjunto independente resultou em **8/9 cenários aprovados e zero erros JSDOM**. Esse resultado anterior continua preservado, sem ser atribuído ao HTML corrigido. Evidências próprias em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/company-form-review-scratch.cjs` e `company-form-review-before.json`; execução com Node 24 do runtime, heap 512 MB, semi-space 8 MB.

**EMP-FORM-LOAD01 — JSON recusado invalida o rascunho ainda aberto (corrigido).** Na versão inicial: abrir Empresa, editar razão social, chamar `demoLoad('{invalido')`. Empresa e auditoria permaneciam iguais; o diálogo seguia aberto e mostrava o rascunho. Porém `EMP.save()` retornava falso e pedia reabrir. O núcleo de carga recusava o JSON com `return toast(...)`, cujo retorno é `undefined`; o wrapper de Empresa usava `result !== false` para considerar a carga concluída e limpava o pedido. Uma recusa anterior ao núcleo, por perfil inválido, retornava `false` e permitia continuar o formulário. A correção exige também formato elegível ao carregador antes de invalidar o pedido, conservando as mensagens de recusa e as regras existentes de importação. O recheck confirmou essa recuperação.

O achado foi comunicado ao autor antes da aprovação. Não se inferiu que houve carga de cenário, alteração da empresa ou perda fora do rascunho local; as comparações confirmam que as fontes não mudaram. O problema é de consistência e recuperação da edição após uma tentativa recusada.

## Casos já aprovados

| Caso | Evidência independente |
|---|---|
| Erros dos cinco campos | Razão social, CNPJ, UF, IE e município inválidos recebem foco, `aria-invalid`, associação à mensagem inline e preservam as fontes. Corrigir um campo e encontrar erro no seguinte remove a marca anterior sem perder o rascunho. |
| Falha na auditoria | Falha injetada em `log` reverte empresa/auditoria, conserva o modal e foca a mensagem. Restaurar a auditoria permite salvar uma vez; repetir não muda fontes. Nome com `&`, aspas e `<teste>` continua texto na tela. |
| Cancelar/Escape/reset/carga válida | Os quatro caminhos invalidam o pedido antigo; salvar depois é recusado sem mutação. Escape é evento DOM, não teclado nativo. |
| Reabertura e modal clonado | Reabrir cria outro nó de formulário e salva a edição nova; substituí-lo por uma cópia da marcação não permite reutilizar a gravação antiga. |
| APIs públicas | `normalize` e `commit` continuam utilizáveis sem modal, inclusive CNPJ alfanumérico, UF/IE normalizadas e estado isolado; não alteram o estado global quando recebem outro estado. |
| Conflito e permissão | `commit` concorrente é preservado; o formulário antigo recebe erro e não sobrescreve o cadastro. Caixa não abre nem salva edição de Empresa. |
| Carga recusada antes do núcleo | Perfil inválido no payload retorna falso e mantém formulário/rascunho gravável. Esse caso distingue o defeito de JSON recusado. |
| JSON e estrutura recusados no núcleo — EMP-FORM-LOAD01 | Sintaxe inválida, objeto vazio e `X=null` preservam fontes e edição visível; salvar depois aplica o rascunho uma vez. |
| Outros usuários de XF/XG | O formulário de insumo continua abrindo; XF/XG conservam seus tipos/valores e escape de texto. A presença de controles `x_*` em outro modal não autoriza `EMP.save`. |
| Retorno após salvar e cancelar | Pela tela Empresa, salvar registra uma auditoria, fecha o modal e foca o botão Editar empresa atual e conectado. Reabrir/cancelar retorna ao acionador e não altera as fontes; salvar depois do cancelamento é recusado. |

## Limites

A dirigida inicial do autor registra 29/29 em `company-form-first.txt`; após acrescentar a regressão da carga recusada, registra 30/30 em `company-form-verified.txt`. Após o complemento do foco pós-gravação, a dirigida final registra **31/31**, zero falhas, aproximadamente 12,37 segundos, em `company-form-final-targeted.txt`. Os registros foram lidos, sem repetir essas dirigidas. A ampla anterior de 604/604 antecede esta mudança. Nenhuma ampla posterior é atribuída sem término e resultado próprios.

Esta é uma revisão funcional em instâncias JSDOM isoladas. Não comprova árvore acessível real, leitor de tela, contraste, geometria, toque, zoom, ordem nativa de Tab ou apresentação. A parada por política de URL foi respeitada; não houve canal alternativo de automação. A aprovação funcional vale para os dez cenários após a correção e rechecagem de EMP-FORM-LOAD01 e do retorno de foco. Os estados dos demais formulários, os gates renderizados e o objetivo integral continuam abertos.
