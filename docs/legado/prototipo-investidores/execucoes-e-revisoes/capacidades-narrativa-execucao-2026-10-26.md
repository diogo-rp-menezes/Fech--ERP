# Capacidades e narrativa da apresentação

26/10/2026. Continuidade de 6.2, 9.3 e 10.A do plano de UX. Ajuste textual do autor, sem nova funcionalidade fiscal, financeira ou de proteção de dados. O plano integral permanece aberto.

## Evidência e alteração

A consulta das quatro rotas `fiscal`, `trib`, `saude` e `alvo`, e dos relatórios `nfc`, `sim`, `cnf` e `lgp`, foi registrada no HTML `72225114b6b7d70476a196174414c090c2607172d814409f07d7ea6f24c4ead8`. O monitor já qualificava corretamente seus estados locais; as antigas mensagens de prontidão presentes na base não eram, por si, prova de mensagem acessível no monitor atual, que substitui essa implementação.

Foram localizadas três discrepâncias nos textos efetivamente consultados:

- “Protótipo × alvo” ainda colocava conversão por embalagem e tarifa na liquidação no trabalho futuro, embora os respectivos fluxos locais já estivessem implementados. Agora descreve revisão da conversão e tarifa informada com liquidação contábil local; integração, extrato real e repasse externo permanecem no alvo.
- Tributos mostrava uma lista estática de obrigações com etiquetas positivas “Previsto”, datas genéricas e “Alerta antecipado de vencimento”. Agora informa “Obrigações a conferir”, com situação “A validar” e o limite da lista ilustrativa. Não se afirma calendário atualizado, alerta automático ou cumprimento de obrigação. Não se alterou o cálculo tributário.
- O relatório LGPD chamava o booleano do cadastro de “Consentimento atual”, sem distinguir declaração de comprovante. Agora usa “Autorização de fidelidade informada” e esclarece seu alcance. Linhas e contagens usam os mesmos dados; não houve alteração da regra de acúmulo/resgate, autenticação ou novo tratamento de dados.

As correções estão em `scripts/build.py` e `src/reports.js`; a base v10.16 permanece preservada. O diff entre o HTML anterior integral e o atual contém quatro linhas alteradas: declaração da lista, apresentação dessa lista, linha da tabela atual/alvo e relatório LGPD. Não foram criados testes que apenas repetissem esse texto; foram reutilizadas as regressões existentes e comparados os resultados antes/depois.

## Verificação do autor

HTML atual: `264fa9e4604d482bc60b671b5a08097fb2084e694532ceee9fa80833570d1d05`.

Build e sintaxe de Reports passaram. A bateria direcionada passou **25/25**, zero falhas/cancelamentos/skips/TODO, em 16,08 segundos; terminal 0, sessão 22690. Abrange relatórios, contexto/capacidade fiscal, guia, roteiro e bases gerenciais. O título histórico do teste de duração verifica um orçamento estimado, sem comprovar ensaio humano.

O probe posterior abriu as mesmas quatro rotas corretas, sem erro JavaScript ou mudança nas fontes de negócio comparadas. Fiscal e Saúde mantiveram o texto; Tributos e alvo tiveram as alterações previstas. As linhas e valores de KPI dos quatro relatórios permaneceram iguais; apenas LGPD mudou na comparação integral. Os probes mantiveram os respectivos hashes inicial/final. Isso é observação de código/DOM, sem captura ou navegador.

As quatro auditorias do novo hash passaram, incluindo **176/176 estados de formulário** (17:36:55.785–17:38:30.517 UTC) e **924 tentativas de perfil/estado** (fim 17:39:02.474 UTC). Abertura/nomes e controles inline também terminaram sem divergências, às 17:38:35.962 e 17:38:38.292 UTC. O método e o alcance são os anteriores; não foram criados estados adicionais por mudar o texto.

A ampla terminou **787/787 em 60/60 arquivos**, zero falhas/cancelamentos/skips/TODO, terminal 0 na sessão 71084. Início **17:39:02.651858**, fim **17:44:10.667401 UTC**, duração 308,02 segundos. O executor terminou `passed` às 17:44:10.683383 UTC, todas as fases com código 0. `inputsUnchanged=true`; o manifesto corresponde ao HTML atual e aos arquivos atuais. Os 60 arquivos de testes e o harness têm os mesmos hashes da rodada 722251…; nenhum teste foi incluído ou modificado. A inclusão literal normalizada do Reports atual no HTML também foi conferida, além dos três módulos da unidade anterior. Isso não se apresenta como certificação de todas as fontes do build.

Evidências em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/`:

- `capability-narrative-before.html` e `capability-narrative-before.json`: baseline integral e consulta anterior, preservados.
- `capability-narrative-after.json` e `capability-narrative-comparison.json`: consulta posterior e comparação finita.
- `capability-narrative-probe.cjs`, `read-capability-narrative.cjs` e `capability-narrative-diff.py`: métodos de consulta/leitura; o diff está em `capability-narrative-diff.txt`.
- `capability-narrative-directed.txt`: 25 regressões existentes.
- `capability-narrative-files-execution.json`, `capability-narrative-verification.txt` e `suite-capability-narrative-files/summary.json`: executor concluído, quatro auditorias, manifesto e 60 TAPs da suíte completa.

Os quatro JSONs de auditoria do HTML anterior foram preservados como `auditoria-*-discovery787.json`. A cópia do inventário antigo de capacidades conserva seu próprio hash/data; o sufixo não significa que ele tenha sido executado no baseline 722251….

## Fronteira de aceite

O mesmo juiz concluiu esta unidade no HTML 264fa9… e recomenda aceite das quatro alterações textuais, sem achado funcional ou semântico importante no recorte. Executou **7/7 checagens próprias**, terminal 0, das **17:49:09.581 às 17:49:11.126 UTC**. Seis verificações comparam conteúdo/dados e uma confere ausência de erro JavaScript nas duas instâncias. Conferiu as fontes pertinentes de compra/conciliação/cadastro/fidelidade, as quatro linhas do HTML, a ampla e as auditorias por leitura, sem repetir essas baterias. Uma fixture própria de LGPD com autorização verdadeira/falsa/ausente e outra vazia preservaram contagens e metadados CSV, sem download real. Ver `capacidades-narrativa-revisao-2026-10-26.md`, `capability-narrative-review-results.json` e `capability-narrative-review-read-results.json`.

Este é um recorte textual de quatro rotas/quatro relatórios, sem certificação de todos os rótulos, diálogos, estados e combinações do ERP. O parecer independente de dez casos de Equipe/Música pertence ao HTML 722251… e não recebe crédito por estas mudanças. O limite de uso observado anteriormente não foi tratado como prova de indisponibilidade permanente: uma solicitação desta nova unidade ao mesmo juiz foi aceita e executada, sem troca de agente ou modelo. Não se inferiu horário de reset. Todos os processos próprios estão encerrados e não há condição de ampla/auditorias pendente para este recorte.

A parada por confirmação de URL continua respeitada, sem novo acesso gráfico ou canal alternativo. Continuam abertos revisão renderizada independente, teclado nativo, temas/zoom/dispositivos, ensaio humano cronometrado, download observado, capturas e pacote final. Não foram criados ZIP, deck, commit agregado ou publicação.
