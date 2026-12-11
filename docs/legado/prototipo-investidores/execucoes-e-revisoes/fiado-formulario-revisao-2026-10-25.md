# Revisão independente do formulário de recebimento de fiado

25/10/2026. Recorte de 7.A, 8.A, 9.2 e 10.2: pedido de recebimento, revisão explícita, cancelamento/repetição, retorno para corrigir, permissão e recuperação de erros. Fontes lidas: `src/fiado.js`, wrappers de modal/navegação/carga, testes específicos e método da nova matriz de estados. Sem alteração do produto ou dos testes pelo revisor, sem GUI ou suíte ampla.

## Resultado provisório

O primeiro conjunto independente passou em **7/8 cenários**, com zero erros JSDOM. Evidências próprias em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/fiado-form-review-scratch.cjs` e `fiado-form-review-before.json`, execução com Node 24 do runtime, heap 512 MB e semi-space 8 MB. Um achado de retorno de foco permanece aberto.

**FID-FORM-FOCUS01 — confirmar recebimento deixa o foco em BODY.** Na página Fiado, focar o botão `Fiado.prompt(30)`, abrir, informar valor 1, revisar e confirmar. A baixa é efetuada e o modal fecha, mas o foco termina em `BODY`, pois `confirmUI` fecha o diálogo e depois redesenha a página. Cancelar antes da revisão retorna corretamente ao acionador ainda conectado. O achado foi comunicado antes de aprovar o retorno completo, dentro de 9.2. Não se alegou falha no cálculo ou na proteção de confirmação.

## Casos aprovados na primeira rodada

| Caso | Evidência independente |
|---|---|
| Invalidação nas duas etapas | Formulário e revisão são testados com fechar, Escape, reset e carga válida. Chamadas antigas de `receiveUI`, `confirmUI` e `editUI` são recusadas sem reabrir modal nem alterar as fontes. |
| Cópia de modal | Substituir formulário ou revisão por marcação idêntica invalida os pedidos, apesar dos mesmos IDs. |
| Voltar e corrigir | Reabre outro nó de formulário, conserva valor 12,34, PIX e nota com aspas/`&`/`<teste>`, mantém foco no valor e não altera fontes. Nota aparece como texto na revisão. Confirmar a revisão antiga é recusado; revisar novamente e confirmar funciona uma vez. |
| Carga recusada | Sintaxe inválida, shape vazio e perfil inválido preservam formulário ou revisão e permitem continuar a operação válida. |
| Cliente, base e perfil | Cliente diferente é recusado sem inutilizar a edição atual. Saldo alterado durante a revisão impede confirmar. Painel TV não abre, revisa ou confirma recebimento. |
| Validação e foco | Vazio, negativo e excesso de valor apontam `fi_value`; forma inválida aponta `fi_method`; observação longa aponta `fi_note`. As recusas preservam fontes; corrigir permite revisar/confirmar. |
| Falha de auditoria | Falha injetada em `log` reverte fontes e conserva revisão; restaurar auditoria permite confirmar uma vez, sem segundo efeito ao repetir. |

As fontes comparadas são títulos, comprovantes, clientes, dinheiro, movimentos, razão, chaves contábeis, auditoria, conciliação, vendas e histórico. As ramificações de cada cenário não são contadas como testes independentes. As fixtures de saldo alterado e falha de auditoria são diagnósticas e isoladas.

## Revisão do método da matriz de estados

`scripts/auditar-estados-formularios-ux.cjs` foi lido antes e depois dos ajustes. São **16 representantes**: 14 modais com oito estados cada e duas páginas inline com quatro estados cada, totalizando 120 tentativas. Não equivale a todos os inputs, formulários condicionais, perfis ou combinações. Os três primeiros casos editam produto 2, cliente 31 e fornecedor 1 existentes; equipe, reserva e fila usam criação. OP, perda e recebimento têm revisão e confirmação separadas.

A comparação de fontes inclui vendas e histórico, além dos cadastros, operações, caixa, razão, parâmetros `X`/`TX` e auditoria. Mede abertura depois de `go`; não prova pureza de toda navegação. A fase inválido/corrigir exige botão de ação presente. As chamadas antigas depois de cancelamento/carga/permissão são diretas, de propósito; o perfil Painel TV é aplicado ao estado para verificar a recusa do controlador, não para testar descoberta ou navegação por perfil.

Nos fluxos de duas etapas, save-repeat repete a confirmação final, não toda a cadeia de revisão. Os parâmetros inline aplicam ao `change`; reaplicar pode gerar outra entrada na auditoria e não recebe crédito de confirmação com token. Cancelamento/reset/carga de pedido são N/A nessas duas páginas. O foco inválido é registrado e não pontuado como aprovação de teclado.

O auditor passou a capturar o hash antes/depois e falhar caso o HTML mude. A primeira rodada **116/120** está preservada em `auditoria-estados-formularios-inicial.json`; suas quatro falhas de Fiado não foram escondidas por uma repetição. A rodada seguinte registra **120/120**, 16 casos, zero falhas e `inputsUnchanged=true`, em `auditoria-estados-formularios-second.txt` e JSON correspondente. Esse resultado foi lido, não reexecutado por este revisor, e não comprova o foco pós-confirmação que o recheck próprio reproduziu como falha.

## Limites

A dirigida do autor registrou 72/72 em `fiado-form-state-first.txt`, conforme informado; não foi repetida pelo revisor. A ampla posterior ainda não é atribuída. A aprovação funcional do retorno aguarda a correção e rechecagem de FID-FORM-FOCUS01.

Foco, `blur`, Escape e modais são estados DOM explícitos, sem comprovar teclado nativo, leitor de tela, contraste, layout, zoom, toque ou equipamento físico. A parada por política de URL foi respeitada; não houve navegador nem canal alternativo. A matriz de estados é evidência funcional finita, não aceite visual ou conclusão do objetivo integral.

## Atualização do autor após a interrupção do revisor

O revisor foi interrompido por limite de uso antes de reexecutar FID-FORM-FOCUS01 na versão corrigida. O autor acrescentou uma regressão, observou oito casos aprovados e um reprovado, conservou o contexto de origem do recebimento e restaurou o foco após a confirmação. Se a quitação retirar o botão de receber, o destino passa a ser a consulta dos títulos do mesmo cliente na página atual. A dirigida do autor passou 73/73; a matriz de estados repetida passou 120/120, com hash inicial/final idêntico.

Esses são resultados do autor. O resultado independente anterior permanece **7/8** e o achado fica **corrigido pelo autor, aguardando rechecagem independente**. O JSON anterior não foi sobrescrito. O limite de uso não foi contornado por outro agente ou modelo. A conclusão independente deste recorte e a aprovação visual permanecem pendentes.
