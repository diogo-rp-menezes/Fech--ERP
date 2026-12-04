# Revisão independente — capacidades e narrativa

26/10/2026. Mesmo juiz independente do plano, com leitura de fonte e provas finitas DOM/JSDOM. Recorte de 6.2, 9.3 e 10.A: lista/aviso de obrigações em Tributos, capacidades locais/externas na tabela atual/alvo e qualificação do campo cadastral no relatório LGPD.

**Parecer favorável às quatro alterações textuais no HTML `264fa9e4604d482bc60b671b5a08097fb2084e694532ceee9fa80833570d1d05`.** Não foi encontrado achado funcional ou semântico importante nesse recorte. A narrativa ficou proporcional às capacidades existentes, sem acrescentar promessa de integração, entrega de obrigação ou comprovação de consentimento. Isso não certifica legislação, conformidade de produção, todos os rótulos do ERP ou sua apresentação renderizada.

## Escopo confirmado e julgamento semântico

O revisor leu `docs/capacidades-narrativa-execucao-2026-10-26.md`, o diff fornecido, as alterações de `scripts/build.py` e `src/reports.js` e as fontes pertinentes de compra, conciliação, catálogo e fidelidade. A comparação própria dos HTMLs integrais confirmou exatamente quatro substituições de uma linha, nas linhas 649, 653, 1190 e 2027, sem inserção/remoção adicional. O baseline tem SHA `72225114b6b7d70476a196174414c090c2607172d814409f07d7ea6f24c4ead8`; a fonte normalizada de Reports atual está incluída literalmente no HTML novo. Essa verificação é do artefato concreto, não certificação genérica do mecanismo de build.

| Trecho | Relação com a capacidade existente | Julgamento localizado |
|---|---|---|
| Tributos: cinco obrigações, estado e aviso | A lista é estática; não oferece agenda atualizada, alarme ou comprovante de entrega. “A validar”, prazo/exigibilidade a conferir e aviso de lista ilustrativa representam essa fronteira. | Favorável. Retira datas genéricas e estados positivos de prontidão sem descrever uma função inexistente. Não se avaliou se cada obrigação é exigível para uma empresa real. |
| NF-e de compra na tabela atual/alvo | `StockOperations` já apresenta destino, unidade da nota e fator informado, prévia de saldo/custo e confirmação local. `importPurchase` aplica quantidade convertida, custo médio, movimentos e títulos; a conferência fiscal continua separada. | Favorável. “Revisão de destino e conversão por embalagem” descreve o fluxo manual existente. Validação com XML reais e conferência dos fatores continuam como trabalho de validação, sem promessa de inferência automática da embalagem ou homologação de importação. |
| Conciliação PagBank na tabela atual/alvo | `RECON.setFee` guarda tarifa informada como extrato simulado; `settle` exige evento conciliado e reconhece lançamento local no razão, com bruto, tarifa e líquido. O núcleo não realiza repasse externo. | Favorável. “Extrato de exemplo”, “tarifa informada” e “liquidação contábil local” distinguem a capacidade implementada da integração/importação de extrato real e repasse externo mantidos no alvo. O estado Simulado permanece coerente. |
| Cabeçalho/KPI/aviso do relatório LGPD | O booleano `CL.lgpd` já é apresentado no cadastro como autorização de fidelidade informada pelo cliente. Fidelidade consulta esse campo para resgate/acúmulo; não há, nesse registro, comprovante de consentimento guardado. | Favorável. Nome e aviso descrevem informação declarada, não prova de consentimento, conformidade, proteção de dados ou autenticação. As linhas e contagens continuam refletindo o mesmo campo. |

O título geral do relatório LGPD permanece um contexto de consulta de cadastro; o novo cabeçalho e o aviso limitam expressamente seu resultado. Não se atribui a essa consulta a função de auditoria jurídica ou de proteção de dados. Fiscal e Saúde, já qualificados por suas implementações atuais, não receberam alteração nesta unidade; a leitura da implementação antiga substituída não foi confundida com texto acessível no monitor atual.

## Provas próprias

O revisor executou **sete checagens aprovadas**, em um processo pequeno e serial: seis verificações de conteúdo/dados e uma de ausência de erros JavaScript nas duas instâncias isoladas. Código terminal **0**, de **17:49:09.581 a 17:49:11.126 UTC**. Hash inicial/final igual ao 264fa9…; baseline 722251… conferido. Não foram executados suíte ampla, auditorias, fluxos de importação/liquidação ou navegador.

1. Tributos mostrou cinco linhas com “A validar”, classe de aviso, lista ilustrativa e ausência de agenda/alerta/entrega; as fontes comparadas permaneceram iguais.
2. As linhas de compra e conciliação na tabela atual/alvo mostraram as capacidades locais e a fronteira externa previstas, sem mudança nas fontes.
3. Fiscal e Saúde conservaram texto normalizado e fontes comparadas perante o baseline.
4. As consultas `nfc`, `sim` e `cnf` conservaram integralmente resultados, linhas, KPIs e avisos, com referência fixa de consulta e sem alterar as fontes.
5. `lgp` conservou todas as linhas e os valores dos KPIs do cenário inicial, mudando o cabeçalho, nome do KPI e aviso previstos. A consulta permaneceu pura no snapshot.
6. Uma fixture isolada com três clientes — autorização verdadeira, falsa e ausente — produziu contagem 3/1 e os mesmos critérios de contato informado/ausente. O vazio produziu 0/0. Os metadados do CSV incluíram o novo cabeçalho e aviso; não foi acionado download real.
7. Nenhuma das duas instâncias gerou erro JavaScript.

O snapshot de fontes inclui produtos, fiscal, notas, vendas detalhadas/histórico sintético, razão/chaves, auditoria, parâmetros, empresa, clientes, títulos, conciliação, insumos, fiado/recebimentos, gaveta, movimentos e turnos. Ele é distinto dos estados transitórios de navegação. As fixtures foram usadas apenas em instâncias isoladas e não constituem dados reais ou homologação.

Evidência própria em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/`:

- `capability-narrative-review.cjs` e `capability-narrative-review-results.json`: método e resultados das sete checagens.
- `capability-narrative-review-read.py` e `capability-narrative-review-read-results.json`: comparação dos HTMLs/fontes, integridade das provas próprias e leitura dos manifestos/resumos do autor.

Os 10/10 anteriores de Equipe/Música pertencem ao 722251… e não foram transportados como casos executados neste hash. A comparação de quatro linhas é uma evidência separada de continuidade de código.

## Verificações do autor conferidas por leitura

`capability-narrative-files-execution.json` está `passed`, modo completo, com término em **17:44:10.683383 UTC**. O resumo `suite-capability-narrative-files/summary.json` registra **787/787 em 60/60 arquivos**, zero falhas/cancelamentos/skips/TODO, `inputsUnchanged=true`, de **17:39:02.651858 a 17:44:10.667401 UTC**. O manifesto confere com os arquivos atuais; os 60 testes e o harness mantêm os mesmos hashes do manifesto da rodada 722251…. Não houve teste novo ou modificado. A dirigida 25/25 é declarada no relato/log do autor, não execução deste revisor.

Os quatro JSONs atuais têm o hash 264fa9…: **176/176 fases em 23 casos** (21 modais e duas páginas inline), **18 aberturas/155 campos**, **44 rotas/94 campos iniciais** e **924 tentativas de perfil/estado**, sem falhas nos respectivos resultados. A matriz terminou em 17:38:30.517 UTC e o último auditor em 17:39:02.474 UTC. O alcance permanece finito e anterior: não se somam inventários sobrepostos nem se atribuem estados novos por mudar texto.

Esses resultados pertencem ao autor. O revisor os conferiu por leitura e não os reexecutou. Não há condição de ampla/auditorias pendente para este recorte no artefato observado.

## Limites e decisão

Aceite recomendado para fidelidade semântica e preservação funcional das quatro linhas alteradas, nos caminhos exercitados. Não é aprovação do plano integral, de todos os textos e capacidades, da legislação tributária, de LGPD ou de operação real. A alteração não acrescenta agenda, transmissão, consulta externa, autenticação ou persistência.

Continuam abertos os gates de revisão renderizada independente, inclusive EQ-MIN-01/PAL-MIN-01, teclado nativo, temas/zoom/dispositivos, ensaio humano cronometrado, download observado, capturas e pacote. A parada por confirmação de URL foi respeitada, sem navegador ou canal alternativo. Não houve alteração de implementação, build, testes ou harness, nem substituição de revisor/modelo. Todos os processos próprios terminaram.
