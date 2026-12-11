# Carga financeira — revisão independente

Escopo: `src/finance-migration.js`, hook no build, `cash-forecast.js` e vínculos com Fiado/Conciliação/razão. Data do relatório: 25/10/2026. Sem edição de implementação ou testes pelo revisor. Não é validação exaustiva de migração financeira nem aceite do plano completo.

## Método e limite

Leitura estática e probes isolados pelo `tests/harness.cjs` (JSDOM), em memória, sem escrever fixtures na página ou arquivos de testes. Conforme solicitado, não houve tentativa adicional de CUA: o navegador estava desativado na revisão imediatamente anterior. Este recorte não requer GUI para a prova de integridade de carga; não contém inspeção ou aceite renderizado.

`node --test tests/finance-migration.test.cjs` concluiu **12/12**, exit 0, aproximadamente 52,5 s. Essa execução cobre os 12 casos existentes antes dos achados abaixo, não os testes adicionais que o implementador possa acrescentar depois.

## Achados confirmados

| ID | Reprodução concreta no harness | Severidade e efeito | Estado |
|---|---|---|---|
| FINM-01 | Criar venda `PROBE-FI`, cliente 30, data atual, item 2×1, pagamento fiado R$16; congelar, `Fiado.create` e `CX.sync`. Na cópia do JSON, remover somente o título dessa venda e reduzir `CL(30).d` em R$16. A carga aceita, conserva venda/razão e deixa o cliente com R$85 e nenhum título da venda nova. Variante: clonar o título com ID diferente e mesmo saleId, somar R$16 ao cliente; a carga aceita dois títulos e R$117 de dívida (85+16+16) para uma venda única. | Major de integridade: a validação título→venda e soma títulos→cliente não garante cardinalidade venda→título. É possível apagar ou duplicar uma obrigação nova por payload internamente coerente no saldo do cliente. | Reportado ao implementador. Recheck pendente. |
| FINM-02 | Criar venda `PROBE-PIX` de R$16, congelar/contabilizar; ingerir `PROBE-EXT` PIX, conferir tarifa R$0,10 e liquidar. No JSON, clonar o evento liquidado com n=`PROBE-EXT-DUP`; clonar seu lançamento com novo ID, ajustar `settlement.journalId` e criar `cz['LQ:PROBE-EXT-DUP']`. A carga aceita ambos. `RECON.isBooked` identifica dois eventos; a classificação dos dois passa a divergente por duplicidade. | Major de integridade: duas liquidações consomem a mesma origem/meio de R$16. O razão contém R$32 de crédito em Adquirentes e R$31,80 em Bancos para R$16 recebíveis. Cada evento isoladamente fecha, mas falta exclusividade/consumo agregado da origem. | Reportado ao implementador. Recheck pendente. |

Nos probes aceitos, o retorno de `demoLoad` foi o retorno normal sem valor; a aceitação foi comprovada pelo estado efetivamente carregado, não por coerção booleana. Ambos tiveram zero erros JS. As mutações foram somente na cópia de payload da instância isolada do harness.

Correções sugeridas: garantir exatamente um título por venda a prazo com origem rastreada, com regra de compatibilidade explícita para legado sem FI; impedir que eventos financeiros ativos/liquidados distintos consumam duas vezes a mesma origem e forma, mesmo com chaves de evento/lançamento diferentes. Rejeitar a carga inteira, preservando o cenário anterior.

## Evidências positivas e limites

| Invariante | Resultado observado |
|---|---|
| Títulos e saldos | Casos existentes rejeitam títulos inválidos/IDs repetidos/cliente inexistente, saldo incompatível, datas inválidas e estado contraditório. Não bastam para os dois sentidos da origem, conforme FINM-01. |
| Recebimento idempotente | Recarga preservou comprovante, título, razão e MOV; repetir a mesma chave não somou dinheiro outra vez. Alterações de payload, valor, alocação ou exclusão das contrapartes foram recusadas. |
| FI ausente legado | Carga legada derivou R$85 de saldo de cliente para LEG sem data/vencimento e não herdou comprovante da sessão anterior. Apagar FI conservando metadata nova foi recusado. Não se afirma cobertura de toda combinação histórica possível. |
| Extrato eletrônico de fiado | Ausência/contradição de receiptId, bruto ou contraparte foi recusada pelos testes atuais. |
| Liquidação | Tarifa, líquido, journalId e partidas incompatíveis foram recusados. Falta a restrição entre eventos de FINM-02. |
| Parâmetros | TX negativa/acima do limite, fixas não numéricas, CP negativo/estado inválido e CO negativo/data inválida foram recusados. Não foi fuzzing exaustivo de todos os campos. |
| Legado marcado liquidado | Carga sem settlement/LC permaneceu identificada como marcação legada. `RECON.isBooked` false e forecast incluiu exclusão explícita; não inventou disponibilidade projetada. |
| Partidas extras inválidas | Probe acrescentou linhas negativas balanceadas ao lançamento de um recebimento RC-FI. A carga foi recusada e o estado anterior preservado; não se confirmou bypass por esse caminho. |

O forecast lê eventos já contabilizados como excluídos do agendamento, e marcação legada sem contrapartida como excluída com motivo. Nenhuma leitura foi tomada como prova de saldo bancário externo, disponibilidade real ou conciliação completa da contabilidade.

## Estado da revisão

Os dois majors foram reportados enquanto abertos; o recheck posterior abaixo atualiza seu estado. Regressão ampla é conduzida pelo principal e não foi certificada neste relatório.

## Recheck restrito após correção

Após aviso de build novo pelo principal, os três probes independentes foram repetidos no HTML atual, com exatamente as construções descritas acima:

| Caso | Resultado da carga | Estado anterior preservado | Estado efetivo após recusa |
|---|---|---|---|
| FINM-01 apagar título e reduzir dívida | `demoLoad === false` | JSON de S idêntico ao anterior | Um título da venda; dívida R$101 (85 legado+16 novo). |
| FINM-01 duplicar título e aumentar dívida | `demoLoad === false` | JSON de S idêntico ao anterior | Um título da venda; dívida R$101. |
| FINM-02 duplicar liquidação com evento/razão/chave próprios | `demoLoad === false` | JSON de S idêntico ao anterior | Uma liquidação contabilizada para a venda PIX de R$16. |

Todos os probes tiveram zero erros JS. **FINM-01 e FINM-02 corrigidos para os payloads efetivamente rechecados.** Não restam achados importantes abertos nesta revisão restrita. Não se repetiu exploração de outros campos nem se declarou a migração financeira exaustivamente validada. O resultado 12/12 acima permanece identificado como execução anterior; as regressões adicionais/amplas do implementador não foram atribuídas ao revisor.
