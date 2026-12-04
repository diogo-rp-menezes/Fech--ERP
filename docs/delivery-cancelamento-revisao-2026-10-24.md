# Revisão independente — cancelamento de Delivery aceito

Data: 24/10/2026. Revisor separado do implementador, aplicando `design-ux` ao novo recorte de cancelamento. Não constitui aceite visual nem conclusão da etapa 8.

## Método e limites

Lidos `src/delivery-cancellation.js`, hooks em `delivery-operations.js`, `cmv.js`, testes e plano. Navegador permanece desativado no Work: não houve tentativa de contorno, aba operada, captura, trace real ou inspeção ampla/estreita. **Foco visível, contraste, overflow, hierarquia, alvos de toque e entendimento da revisão física não foram certificados.** DOM e transações abaixo foram examinados apenas pelo harness existente, em fixtures jsdom isoladas. Não houve alteração de implementação ou testes.

O implementador endurecia carga/tickets e rollback enquanto esta revisão ocorria. Foi executado `node --test --test-reporter=dot tests/delivery-cancellation.test.cjs`; os 14 casos presentes naquele momento passaram. A contagem é deste arquivo naquele build, não da suíte completa do projeto.

## Evidências funcionais

Os testes do arquivo exercitam: revisar/cancelar sem efeito; cancelamento com perda única; reconhecimento de destinação; revenda retornada somente após confirmação física; impossibilidade de retorno preparado forjado; custo/conta congelados; rollback por falha contábil/auditoria; permissões; novo/entregue fora desse fluxo; prévia obsoleta por KDS; pedido Saiu; carga sem repetir efeitos e com trilha adulterada; consulta em filtro e API pública de evidência CMV. Os testes acrescidos durante a rodada reforçavam carga e contabilidade pelo implementador.

Ensaios independentes adicionais do revisor:

| Caso | Resultado observado no harness |
| --- | --- |
| Apenas uma revenda; retorno físico integral confirmado | Cancelado desde Em preparo, saldo da cerveja 23→24, perda zero e postingKey null; nenhum dinheiro, ingrediente ou venda adicional. |
| Carregar esse cancelamento íntegro | Carga aceita; saldo permanece 24, sem repetir retorno. |
| Ticket iniciado/pronto/liberado pelo KDS; pedido Pronto; cancelamento por perda | Cancelado desde Pronto, perda R$7, chave DLC:900, saldo da cerveja permanece 23, ingredientes/gaveta/vendas preservados. |
| Carregar esse cancelamento íntegro | Carga aceita; saldo permanece 23, sem repetir perda/baixa. |
| Cancelamento de produto preparado + cerveja; consultar CMV | API pública contém evidência; linha usada pela tela e texto do módulo não contêm a evidência do Delivery (DLC-01). |

A política lida distingue: preparados perdidos sem segunda baixa; revenda íntegra retornada por conferência; baixa de ingredientes preservada; ausência de venda/comissão/recebível/devolução financeira; despesa contra estoque pelo custo do aceite. A revisão não verificou movimento físico nem integração externa real.

## Achado concreto

### DLC-01 — evidência do cancelamento não chega ao módulo CMV — major / P2

Local: hook final de `src/delivery-cancellation.js` versus closures de `row()` e `render()` em `src/cmv.js`.

Reprodução no harness: aceitar pedido 900 com um produto preparado e uma cerveja; revisar cancelamento, preencher motivo e reconhecimento, confirmar perda de ambos. `DeliveryCancellation.confirm()` retorna true. Então:

```text
CMV.evidence(1): inclui “Delivery #900 cancelado: 1 perdido(s) · custo capturado R$ 8,20”
CMV.row(1).evidence: não inclui essa evidência
go('cmv'); #main.textContent.includes('Delivery #900'): false
```

Motivo observado no código: sobrescrever a propriedade pública `CMV.evidence` não altera a função lexical `evidence` que `row` chama, nem a usada indiretamente pelo render. O teste atual da API pública passa sem provar a integração com a superfície consultada pelo operador.

Efeito: a perda do cancelamento fica registrada, porém o CMV não apresenta sua evidência vinculada, deixando a investigação do desvio sem a origem que o novo fluxo prometeu fornecer. Ajuste comunicado: integrar a fonte de cancelamentos na função efetivamente consumida pela linha/render ou fazer a linha consultar a API pública; testar tanto `CMV.row` quanto o texto do módulo renderizado no DOM. Nenhuma captura real foi usada nesta conclusão.

## Rechecagem restrita de DLC-01

Após aviso do build corrigido, o mesmo percurso foi repetido em harness: aceite e cancelamento de um preparado e uma cerveja, ambos por perda. Depois foi alterado o custo atual do preparado para R$999, mantendo o aceite original de R$8,20.

- `CMV.evidence(1)` retornou **uma** evidência do Delivery #900, com custo capturado R$8,20.
- `CMV.row(1).evidence` retornou **uma** evidência correspondente, também por R$8,20.
- Após `go('cmv')`, o texto do módulo incluiu as evidências dos dois produtos cancelados: duas ocorrências de Delivery #900 no total, uma por produto, sem duplicação na mesma linha.
- Nenhum erro jsdom foi observado.

Executado também `node --test --test-name-pattern="investigação do CMV" tests/delivery-cancellation.test.cjs`: **1/1 passou**. DLC-01 está corrigido no caso do harness/DOM reexecutado. Esta seção substitui o estado aberto do achado histórico acima e das linhas Nielsen afetadas abaixo. Não houve captura, execução de navegador ou aceite visual; tampouco nova exploração de outras frentes. Nenhum outro achado novo foi identificado nos percursos documentados.

## Nielsen localizado — código e harness

| Heurística | Evidência ou pendência | Resultado / ajuste |
| --- | --- | --- |
| 1. Estado visível | Cancelado, custo e destinação constam da consulta; origem da perda agora chega à linha e ao conteúdo DOM do CMV sem duplicação por produto. | DLC-01 corrigido no caso do harness/DOM; visibilidade real pendente. |
| 2. Mundo real | Separa perda de preparado, retorno de revenda, ingrediente consumido e ausência de reembolso. | Sem violação no cálculo dos casos exercitados; compreensão da conferência física não auditada. |
| 3. Controle/liberdade | Sair da revisão não cancela; retorno exige confirmação explícita, motivo e reconhecimento. | Passa no harness; acesso/descoberta das saídas e retorno visual pendentes. |
| 4. Consistência | Pedido continua consultável no filtro Cancelado; dados do aceite identificados como premissas sem recebível novo. | Conteúdo/estado verificados em testes; consistência visual não certificada. |
| 5. Prevenção | Só Gerente; novo usa recusa; entregue fica fora; conta/venda/período/estoque/ticket protegidos nos casos. | Passa nos casos exercitados; carga integral não certificada além dos testes citados. |
| 6. Reconhecimento | Produtos, custo e escolhas de destinação aparecem na prévia HTML. | Não pontuado visualmente: falta julgar leitura inicial e associação das confirmações. |
| 7. Eficiência | Revisão reúne escolhas e impacto, sem alterar dados antes de confirmar. | Não pontuado: teclado/foco e esforço em estreito pendentes. |
| 8. Minimalismo | Reutiliza estrutura Delivery e textos explicativos. | Não pontuado: não houve captura, reflow, contraste nem overflow medido. |
| 9. Recuperação | Motivos e reconhecimentos inválidos recusados; rollback de falha contábil/auditoria; erro programático na superfície ativa. | Funcional nos casos; foco visível e legibilidade não certificados. |
| 10. Ajuda | Explica ausência de segunda baixa e de efeito financeiro; aponta fluxo distinto para venda entregue. | Conteúdo presente; suficiência sem julgamento visual. |
| Retorno/posição | Prévia revogada ao fechar e consulta Cancelado disponível. | Não certificado por navegador. |
| Idempotência | Repetição recusada; carga íntegra não repete perda/retorno nos exemplos. | Passa nos casos de harness; duplo clique real/concorrência geral não certificados. |

## Pendências

DLC-01 corrigido na rechecagem restrita de linha/conteúdo DOM do CMV. Quando o navegador estiver autorizado, executar revisão física/erro/cancelar/confirmar/consulta em tamanhos amplo e estreito, com capturas e teclado. Nenhuma auditoria visual foi realizada nesta rodada.

As pendências anteriores e o plano completo permanecem abertos. Não marcar etapa 8 concluída. Arquivos de implementação/testes e alterações locais existentes foram preservados.
