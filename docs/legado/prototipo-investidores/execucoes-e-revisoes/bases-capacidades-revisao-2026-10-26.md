# Bases gerenciais e capacidades — revisão independente

26/10/2026. Mesmo juiz `/root/acceptance_review`, separado do implementador, sem troca de agente/modelo. Recorte de 1.2, 4.1, 4.2 e 6.2 do plano de UX. **Aprovado no alcance funcional de código/DOM descrito: nove de nove grupos próprios passaram**, sem erros JSDOM, no HTML SHA-256 `e33e4f94ce00a1bcbe36865f809aa7297a9a04af3dc60c4a81ffb9797dddc9e1`. Nenhum achado importante permanece aberto nos casos desta unidade. Não é aprovação visual nem promoção automática dos 45 itens/dez aceites.

## Proveniência e resultados preservados

O próprio revisor preparou e executou `management-basis-review.cjs`, usando o HTML montado e `tests/harness.cjs`, em instâncias isoladas, sequencialmente e após liberação explícita do executor do autor. Não substituiu módulos em memória. As fixtures de datas/vendas/histórico/preço são diagnósticas e não representam migração, importação ou operação física homologada.

Todas as evidências citadas pelo nome neste parecer ficam em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/`.

| Rodada própria | Horário UTC em 26/10 | Resultado real |
|---|---|---|
| Inicial | 04:52:24.815→04:52:28.320 | 2/9, exit 1, cerca de 4,01 s; sete comparações de pureza falharam; zero erros JSDOM. Preservada em `management-basis-review-before.json` e `management-basis-review-results.json`. |
| Após corrigir somente a fixture | 04:53:21.242→04:53:24.787 | 9/9, exit 0, cerca de 3,94 s; zero erros JSDOM; `inputsUnchanged=true`. Resultado em `management-basis-review-recheck-results.json`. |

Ambas registram hash inicial/final idêntico ao hash acima. A primeira fixture apagava `_o` e `_h` do produto 2 ao retirar a promoção; a rotina existente de horário os normalizava para `null` na navegação. O revisor corrigiu a preparação para declarar `_o=null` e `_h=null` desde o início, conservando a igualdade integral das fontes e todas as demais asserções. Não houve alteração no produto para fazer passar a prova.

Na consolidação, uma leitura Python das diferenças salvas confirmou que **cada uma das sete falhas iniciais continha somente os caminhos `/2/1/_o` e `/2/1/_h`** do snapshot próprio: posição 2 é `S.P`, posição 1 é o produto 2. Não havia alteração de receita, preço efetivo, estoque, histórico, razão ou auditoria nesses diffs. Evidência em `management-basis-review-provenance.json`, gerada pelo leitor de arquivos `management-basis-review-provenance.py`. Isso classifica o problema como preparação incompleta do experimento, preservando seu resultado reprovado.

A execução da repetição terminou antes da interrupção por limite de uso e antes da devolutiva final. Esta retomada consolidou a evidência já produzida: releu o script, os nove resultados completos e os hashes, sem repetir Node, suíte ou auditorias. O histórico de ferramenta conserva exit 0 e duração terminal; não existe transcript terminal separado salvo em arquivo. O finalizador do script grava os resultados e só usa exit 0 se todos os grupos passam e o hash permanece estável. `certutil` confirmou novamente o mesmo hash na consolidação.

## Julgamento das incoerências e das correções

A leitura do inventário textual do autor, no baseline `279c812…`, e das fontes confirmou uma contradição pertinente a 4.1/4.2: a DRE usa `finH()→Sales.all()` com todas as vendas e registros sintéticos, enquanto seu corpo ainda dizia “vendas de hoje”, “60 dias” e “competência”. Um contexto correto no topo não neutralizava os trechos contraditórios. O Histórico também fixava a quantidade de dias, confundia a referência datada com vendas de hoje e chamava uma estimativa sem segregação de DAS provisionado.

`src/owner-dashboard.js`, nos wrappers `V.dash` e `V.hist`, agora descreve o agregado, a premissa adicional de despesas, a quantidade e as datas carregadas, separando total sintético da referência datada e do mês. A consulta de origens explicita componentes/exclusões. Com receita sintética zero, o texto informa sem amostra e margem não apurada. O revisor apontou essa fronteira por leitura; o autor a reproduziu em RED e corrigiu antes das provas próprias. Os cálculos de negócio não foram alterados por esta unidade.

Em Saúde fiscal, o revisor classificou “NFC-e / Emite” como imprecisão relevante de 6.2. O predicado `fxok` verifica presença de NCM/CFOP/CSOSN: NCM `1` satisfaz presença, embora o emissor local recuse o formato. Os avisos sobre estimativa de DAS e validação profissional não delimitavam especificamente a capacidade declarada naquela coluna. `src/fiscal-context.js`, em `basicFieldsView`, conserva o predicado e usa “Campos básicos presentes/ausentes”, explicando que isso não valida emissão N1 nem autorização SEFAZ. Não houve pedido de tornar o emissor real ou alterar suas regras.

## Nove grupos próprios efetivamente observados

| Grupo | Prova e resultado |
|---|---|
| DRE acumulada | Seis vendas com snapshots, incluindo hoje, data anterior, antiga, futura, sem data e serviço; quatro registros sintéticos. Receita R$1.266,75 e CMV R$296,00 coincidiram com o agregado. Despesas fixas exibiram o rateio por quatro registros mais R$800, sem atribuir o adicional ao dia ou ao mês. Texto declarou todas as vendas e ausência de filtro mensal; fontes permaneceram iguais. |
| Total carregado × referência × mês | Total sintético R$1.000,00 ficou separado da referência R$10.359,75 e base mensal R$162,75. Origem mostrou saldo informado, sintético e detalhado, janela, uma venda sem data e duas fora da janela. DAS estimado sem segregação R$6,37 permaneceu distinto do segregado R$3,21. |
| Abrir origens | O `summary` de origens abriu e fechou o `details`; três redesenhos conservaram um único bloco e não mudaram as fontes. São cliques DOM, sem inferir gesto nativo ou visibilidade renderizada. |
| Preço/custo atual | Depois de alterar preço/custo atuais do produto para R$900/R$700, consultar DRE e Histórico conservou receita R$1.266,75, CMV R$296,00 e estimativa R$6,37 capturados nas bases. Não reescreveu snapshots, fontes ou lançamentos. |
| Histórico menor/maior | Um, três e 75 registros exibiram contagens, intervalos de datas e totais R$10,00/R$33,00/R$3.525,00 correspondentes. Não ficaram presos ao rótulo de 60 dias. |
| Sem histórico sintético | HD vazio com venda anterior de R$34,50 conservou zero sintético e a parcela detalhada na origem. CMV informou “Sem amostra” e margem bruta não apurada, sem margem fictícia de 100%. |
| Base toda vazia | Sem HD/SL/saldos informados, Histórico não atribuiu desempenho percentual e DRE mostrou ausência de base, sem NaN/Infinity. Fontes permaneceram iguais. |
| Retorno ao Dono | Dono com data anterior e receita diária R$34,50 abriu Histórico e voltou conservando data/valor, sem confundir o recorte diário com o agregado e sem alterar fontes. |
| Capacidade fiscal | NCM `22030000` e `1` mostraram campos básicos presentes; vazio mostrou ausentes. A coluna e explicação não prometeram emissão. Para `1`, o próprio `NFLocal.validateSale` recusou NCM inválido e a linha apresentou a pendência de formato. Nota/potencial de Saúde e fontes permaneceram iguais depois da consulta. |

O snapshot de pureza próprio compara SL, HD, produtos, cadastro fiscal, taxas, razão, chaves contábeis, auditoria, saldos-base, fechamentos gerenciais, gaveta, movimentos, documentos e decisões de serviço/compra. Exclui estado transitório de navegação; não excluiu `_o/_h` da comparação para esconder a primeira falha. As fixtures explicitam `ss:0` e snapshots, evitando confundir normalização conhecida de legado com alteração causada pelo rótulo novo.

## Evidência do autor, separada do julgamento próprio

Foram lidos `bases-capacidades-execucao-2026-10-26.md`, os resultados RED e o resumo `suite-management-fiscal-labels-files/summary.json`. O inventário anterior de 44 rotas/133 linhas foi preservado como `capabilities-and-bases-inventory-recon703.json/.txt`; é inventário textual inicial, incluindo texto oculto ou em `details`, não certificação de todas as declarações do produto.

O autor registrou dirigida 80/80 e ampla **709/709 em 57 arquivos**, zero falhas/cancelamentos/skips/TODO, `inputsUnchanged=true`, encerrada em 04:51:46.982 UTC. Também registrou quatro auditorias do mesmo HTML: 136 estados, 18 aberturas/155 campos, 44 rotas/94 campos iniciais e 924 tentativas de perfil/estado. O revisor não executou esses processos nesta unidade nem os conta entre seus nove grupos. Os inventários de campos se sobrepõem.

## Decisão e limites mantidos

As contradições de base/rótulo e a declaração de capacidade examinadas foram corrigidas para as fronteiras exercitadas. Recomendo aceitar funcionalmente esta unidade e continuar os gates restantes, mantendo 4.1 e 6.2 com alcance declarado. Isso não demonstra que cada indicador/rótulo/diálogo do produto foi reconciliado ou que o apresentador compreende todas as bases numa leitura breve. O relatório funcional de 55 linhas permanece histórico próprio; não foi reescrito nem automaticamente aprovado por este complemento.

Não houve GUI, navegador, Playwright, CDP, tentativa por canal alternativo, alteração de implementação/build/testes/harness ou suíte ampla pelo revisor. A nova tentativa nativa informada pelo autor voltou a parar por URL não confirmável, sem captura/ação; não foi reinterpretada como liberação visual.

A skill `C:/Users/diogo/.codex/skills/design-ux/SKILL.md` exige juiz separado sobre estado padrão renderizado largo/estreito e trace de interação. Esta revisão atende independência de código/DOM; não substitui essa prova renderizada. Layout, contraste, zoom, toque, leitor de tela, teclado nativo, legibilidade à distância, ensaio humano cronometrado, download observado, capturas atuais e pacote final continuam abertos. Nenhum Node de revisão está ativo. O objetivo integral não foi declarado concluído.
