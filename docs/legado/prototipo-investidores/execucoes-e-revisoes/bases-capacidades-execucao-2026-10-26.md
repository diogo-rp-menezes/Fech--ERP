# Bases gerenciais e declarações de capacidade

26/10/2026. Continuidade dos requisitos 1.2, 4.1, 4.2 e 6.2 do plano de UX. O parecer funcional anterior deixou esses alcances parciais; a inspeção visual permanece aberta.

## Inventário e problemas confirmados

O autor leu os textos das 44 rotas do Gerente em instâncias JSDOM isoladas, no HTML `279c812f2f2055f75e42e5903398054403aad399d259ec85f02700d9a341daab`. Início 04:27:51.892 UTC, fim 04:28:08.948 UTC; código 0, hash estável, nenhuma rota recusada ou erro JavaScript. Foram registradas 133 linhas com termos de capacidade/estimativa para leitura contextual, além dos textos completos dos painéis e rotas fiscais escolhidos. Não é um detector automático de promessas verdadeiras nem observação de visibilidade no navegador: inclui texto de `details` e elementos presentes no DOM.

O inventário anterior foi preservado como `capabilities-and-bases-inventory-recon703.json/.txt`. O script é `inventory-capabilities-and-bases.cjs`, no diretório `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/`. Os quatro JSONs de auditoria do mesmo HTML foram preservados em `auditoria-*-recon703.json`.

Foram confirmadas três incoerências de apresentação:

1. **Base e quantidade:** a DRE usa `Sales.all()` sobre histórico e todas as vendas do cenário, mas um trecho ainda dizia “vendas de hoje”, “60 dias” e “competência”. O Histórico também fixava 60 dias depois de carregar apenas dois registros ou nenhum, dizia “vendas de hoje” na referência datada e chamava o DAS sem segregação estimado de provisionado. O contexto correto no topo não eliminava os trechos contraditórios.
2. **Sem amostra:** com receita sintética zero, o Histórico mostrava CMV 0% e margem bruta 100%, usando um denominador artificial. Isso foi reproduzido com histórico vazio e com um registro de receita zero. A apresentação de falta de amostra foi corrigida; os totais guardados permanecem os mesmos.
3. **Capacidade fiscal:** a coluna “NFC-e / Emite” em Saúde usava apenas a presença de NCM, CFOP e CSOSN (`fxok`). NCM `1` já recebia “Emite”, embora o emissor local recusasse o formato. O revisor classificou a declaração como relevante para 6.2; o ajuste conserva o predicado básico e o emissor.

## Mudança no produto

`src/owner-dashboard.js` descreve a DRE como acumulado do cenário e identifica a premissa adicional de despesas, sem chamá-la de período mensal. O Histórico usa quantidade e datas dos registros carregados. Seus totais sintéticos ficam separados da referência datada e da receita-base mensal; um `details` permite conferir saldos informados, componentes sintéticos/detalhados, janela e exclusões. O DAS é identificado como estimado sem segregação. Sem receita sintética, margem e percentuais dependentes de receita não são inventados; sem vendas sintéticas, não há ticket médio apresentado como amostra.

`src/fiscal-context.js` apresenta “Campos básicos presentes/ausentes” e explica que a coluna verifica somente presença, sem validar emissão local N1 ou autorização da SEFAZ. Formato, códigos suportados e emitente continuam sendo conferidos pelo fluxo local existente. Os cálculos, snapshots, classificações básicas, regras do emissor e lançamentos não foram alterados.

## Verificação do autor

- Três testes iniciais de bases falharam antes da correção (`management-basis-labels-red.txt`).
- A primeira bateria posterior ficou em 66/69: as três falhas restantes eram a fixture sem `ss`, normalizada pela navegação para `ss:0`. A preparação foi corrigida para declarar esse metadado; a comparação integral das fontes foi mantida. O log `management-basis-labels-directed.txt` foi preservado e não é apresentado como aprovação.
- Um quarto teste reproduziu a margem fictícia sem receita: 3/4 passaram e um falhou (`management-basis-empty-red.txt`). Depois da correção, a bateria passou 70/70 em 35,07 s, código 0 (`management-basis-labels-directed-verified.txt`).
- Dois testes de capacidade fiscal falharam antes do ajuste: presença básica positiva com recusa real do emissor para NCM inválido, e ausência de campo (`fiscal-capability-labels-red.txt`).
- Bateria final dirigida: **80/80**, zero falhas, 35,96 s, código 0 (`management-fiscal-labels-directed.txt`). Inclui seis casos novos, Dono/origens, contexto fiscal, financeiro, emissor local, guia/roteiro e as três histórias integradas.
- Build e sintaxe dos dois módulos alterados passaram. HTML atual: SHA-256 `e33e4f94ce00a1bcbe36865f809aa7297a9a04af3dc60c4a81ffb9797dddc9e1`.
- As quatro auditorias passaram no mesmo HTML: **136/136 estados**, 18 casos/155 campos, 44 rotas/94 campos iniciais e 924 tentativas de perfil/estado. O inventário de campos tem sobreposição. A matriz de estados conservou hash inicial/final igual, 04:45:01–04:46:13 UTC; nomes/inline/perfis terminaram em seguida.
- A suíte serial terminou com **709/709 em 57/57 arquivos**, zero falhas/cancelamentos/skips/TODO, código 0 e `inputsUnchanged=true`. Execução de 04:46:46.066 a 04:51:46.982 UTC, 300,92 s. Os 55 arquivos de teste anteriores e o harness conservaram hashes; foram incluídos somente `tests/management-basis-labels.test.cjs` e `tests/fiscal-capability-labels.test.cjs`. Manifesto, resumo e 57 TAPs em `suite-management-fiscal-labels-files/`.
- O executor geral 55547 também terminou com código 0. Fases em `management-fiscal-labels-files-execution.json`, saída em `management-fiscal-labels-verification.txt`. Build, sintaxe dos três módulos verificados, quatro auditorias e suíte estão terminais. Os 703/55 anteriores pertencem ao HTML anterior e foram preservados.

## Alcance e próximos gates

O mesmo juiz independente foi liberado após o término do executor serial e a confirmação de ausência de Node do autor. A primeira rodada própria terminou em 2/9: sete comparações de pureza detectaram `_o/_h:null` adicionados pela rotina de horário ao produto cuja fixture havia apagado esses metadados. O revisor identificou isso como normalização da fixture, preservou `management-basis-review-before.json` e declarou os metadados iniciais, mantendo a comparação de pureza.

O arquivo `management-basis-review-recheck-results.json`, encontrado na retomada do autor, registra **9/9 grupos próprios**, de 04:53:21.242 a 04:53:24.787 UTC, hash inicial/final igual a `e33e4f94ce00a1bcbe36865f809aa7297a9a04af3dc60c4a81ffb9797dddc9e1`, `inputsUnchanged=true` e zero erros JavaScript. O script próprio contém a preparação corrigida e finaliza com código 0 somente se os grupos passam e o hash permanece estável. Não foi encontrado transcript terminal separado para essa repetição; a devolutiva final do revisor foi interrompida por limite de uso, com indicação de tentar novamente às 5:57 AM. Não se infere fuso nem liberação por esse texto.

Os grupos registram DRE agregada com receita1266,75/CMV296, total sintético carregado1000 separado da referência10359,75 e mês162,75, exclusões1semdata/2foradajanela, históricos1/3/75registros, base vazia/semreceita, abertura das origens e retorno do Dono. A comparação fiscal distingue NCM válido, inválido `1` e ausente, preservando cálculo e a recusa real do emissor.

Na retomada de 26/10, o mesmo `/root/acceptance_review` consolidou `bases-capacidades-revisao-2026-10-26.md`: **9/9 grupos próprios aprovados no alcance funcional de código/DOM**, sem achado importante aberto nos casos da unidade. Confirmou a proveniência, o hash atual e o exit 0 conservado no histórico de ferramenta. O leitor próprio de diferenças confirmou que as sete falhas iniciais continham somente `_o/_h` normalizados para `null`; a fixture foi corrigida sem retirar a comparação de pureza. A rodada 2/9 permanece preservada. A consolidação usou leitura das evidências, sem nova execução Node, outro juiz ou modelo. A aprovação não promove automaticamente os 45 itens/dez aceites nem os gates renderizados.

O inventário é finito e textual; não certifica todos os diálogos/estados, compreensão do apresentador, vigência legal, layout, contraste, temas, zoom ou teclado nativo. A parada anterior do controle nativo por não conseguir confirmar a URL foi respeitada. Nenhuma navegação alternativa, captura, deck ou pacote final foi produzida. O objetivo integral permanece aberto.
