# Descoberta de Equipe e Música

26/10/2026. Continuidade de 8.4 e 9.4 do plano. O relatório renderizado de 24/10 registrou EQ-MIN-01 e PAL-MIN-01: permissões extensas antes das ações da Equipe e Música depois dos controles demonstrativos, fora da superfície do App. A matriz usava as grafias EQ-MIN01/PAL-MIN01 para os mesmos dois achados. Esta unidade aplica a mudança estrutural e verifica seus efeitos funcionais; **não encerra os achados renderizados sem nova inspeção**.

Estado atual: HTML `72225114b6b7d70476a196174414c090c2607172d814409f07d7ea6f24c4ead8`, dirigida **69/69**, ampla **787/787 em 60 arquivos**, quatro auditorias correspondentes e parecer final favorável ao recorte funcional/estrutural em **10/10 casos próprios**. Além do caminho online, a confirmação de mesa já offline orienta o foco ao título, conservando o envio desabilitado. Os resultados anteriores abaixo mantêm seus hashes e limites. EQ-MIN-01/PAL-MIN-01 continuam abertos para rechecagem renderizada.

## Mudança

Na Equipe, nome, perfil, estado e quantidade de módulos continuam no cartão, seguidos das três ações existentes. “Ver módulos do perfil” expande uma região inicialmente oculta com a lista completa. O botão usa `aria-controls`/`aria-expanded` e muda para “Ocultar módulos do perfil”; não grava cadastro ou histórico. A divulgação usa botão e região, mantendo o `details` do histórico geral no seu lugar e preservando os testes anteriores.

O App do Cliente ganhou “Pedir música” na sua navegação. A área de Música usa a superfície do App, com confirmação da mesa, envio e consulta de pedidos dessa mesa. A seção antes anexada depois dos controles da demonstração foi removida; não se criam duas superfícies ou IDs de erro duplicados. O fluxo existente do Palco continua registrando origem/mesa e decidindo Pendente/Tocada/Recusada, sem acrescentar consumo, venda, cobrança ou integração externa.

Mudar de área preserva sacola, observações, busca, categoria e atendimento. A nova entrada posiciona o conteúdo no topo e foca o título. Após enviar pelo App, o foco retorna ao botão atual de pedir música. O estado permitido de navegação inclui `musica`, inclusive em cenário carregado.

O CSS permite que a navegação se organize em mais de uma linha quando a largura intermediária não comporta todos os destinos; no celular mantém a barra com cinco destinos e permite quebra do texto. Isso é uma escolha de implementação, **não uma medição de geometria, contraste ou toque**. A navegação fixa com cinco destinos exige rechecagem real, principalmente em largura estreita, zoom e com contagem da sacola.

## Provas do autor

`tests/guest-music-navigation.test.cjs` acrescenta seis casos de comportamento: preservar rascunho/consulta sem efeito de negócio; confirmar mesa sem criar atendimento automaticamente; enviar uma vez sem alterar conta/estoque; receber situação do Palco com texto seguro e isolamento de mesa; recusar envio offline conservando estado; carregar cenário sem reenviar música. Não foram criadas regressões que apenas repetem o texto da divulgação de permissões.

- RED no HTML anterior 3e87…: **0/6**, código 1, `guest-music-navigation-red.txt`. Esses casos expressam a nova navegação ainda ausente; não representam seis defeitos financeiros.
- Build e sintaxe de `src/guest-app.js` e `src/team-stage-operations.js` passaram.
- Dirigida: **69/69**, zero falhas/cancelamentos/skips/TODO, código terminal 0, 28,50 s. Inclui os seis novos e regressões de Guest, Team/Stage, navegação, histórias integradas e regras responsivas por código; não é ensaio renderizado. Log `complement-discovery-directed.txt`.
- HTML da primeira rodada: SHA-256 `d8c1413410a826221267dbdf9cd37edb3683dbf06e6fc896ee577c99077986a7`.

Evidências auxiliares ficam em `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/`. O HTML anterior 3e87… foi preservado em `complement-discovery-before.html`; os quatro JSONs anteriores foram preservados em `auditoria-*-complements781.json`. O inventário textual copiado conserva sua data/hash próprios, sem atribuição de execução nova.

Na primeira conferência, o mesmo revisor separado foi liberado depois do término da dirigida e da confirmação de ausência de Node do autor. A execução ampla e as quatro auditorias ficaram para depois das provas próprias terminais, evitando concorrência e verificação prematura de uma correção ainda em análise. Os resultados finais aparecem na última seção deste documento.

## Correção de continuidade encontrada pelo revisor

No primeiro build, o revisor registrou DISCOVERY-MUSIC-FOCUS01: focar e acionar “Confirmar Mesa” pela área de Música confirmava a mesa sem efeito de negócio, mas substituía o botão e deixava o foco em BODY. É uma observação DOM do novo percurso, não teste de teclado nativo. Registro próprio em `complement-discovery-review-navigation.json` e parecer provisório `complementos-descoberta-revisao-2026-10-26.md`.

O autor reforçou o caso de confirmação já existente: **5/6 passaram e um falhou**, código 1 (`guest-music-join-focus-red.txt`). A correção usa o destino explícito de `redraw` em `Guest.join` quando a área é `musica`; após confirmar, o botão atual de pedir música recebe foco. As demais áreas mantêm seu encaminhamento anterior. Não houve mudança no modelo de mesa ou de consumo.

Build e sintaxe passaram. A dirigida posterior passou **69/69**, zero falhas/cancelamentos/skips/TODO, código 0, 29,05 s (`complement-discovery-directed-verified.txt`). HTML dessa rodada online: SHA-256 `a21e41c5757ea0bd07ed4ee578a72ade00c74e983b8dc5242fdec3c8ed38b783`. O primeiro build foi preservado em `complement-discovery-before-focus.html`.

O mesmo revisor foi novamente liberado depois desse executor terminal e da confirmação de recursos e ausência de Node do autor. Sua primeira fixture de Equipe usava a API de busca sem digitar o campo e esperava que o valor do input tivesse mudado; esse resultado foi preservado e a preparação foi corrigida para usar os controles. Não se tratou como defeito de produto. O foco e os grupos restantes estão em rechecagem, antes das quatro auditorias e da ampla finais.

O parecer consolidado dessa rodada aprovou **9/9 casos próprios** no a21…, em três processos seriais terminais com código 0, de 07:27:22.434 a 07:28:04.124 UTC, hash estável e zero erros JS. A integração inicial 3/4 também ficou preservada: a fixture media foco depois de uma segunda chamada recusada, cujo erro corretamente recebia foco. A medição de sucesso foi antecipada à repetição, mantendo as demais asserções. A recomendação era favorável ao alcance estrutural exercitado, condicionada às verificações finais do autor. Os minors renderizados continuaram abertos.

## Confirmação de mesa já offline

Ao consolidar, o juiz apontou por leitura um condicional não exercitado: se a mesa fosse confirmada já offline, o novo botão de pedido estaria desabilitado e não receberia foco. O autor reforçou o caso offline existente e reproduziu **5/6**, uma falha, código 1 (`guest-music-offline-join-red.txt`). A confirmação não teve efeito financeiro indevido; a falha era o foco em BODY.

A correção escolhe o título da área como destino offline e o botão de pedido online, somente na área de Música. O bloqueio de envio continua existente. Build e sintaxe passaram; dirigida final **69/69**, zero falhas/cancelamentos/skips/TODO, código 0, 28,90 s (`complement-discovery-offline-directed.txt`). O HTML atual é o 722… informado no início. O a21… foi preservado em `complement-discovery-before-offline.html`.

Após o executor terminal, o mesmo juiz foi liberado para rechecagem nesse hash, incluindo o condicional offline e os grupos relevantes. As quatro auditorias e a ampla ainda aguardam essas provas terminais; não se atribuem os nove casos do a21… automaticamente ao novo hash.

## Rechecagem e verificação final

O juiz repetiu os três lotes no 722…: **Equipe 2/2, navegação 4/4 e integração 4/4, total 10/10**, todos terminais com código 0, hash inicial/final estável e zero erros JavaScript. Execução própria de 07:34:06.338 a 07:34:32.309 UTC. O novo caso confirmou mesa já offline com rascunho/busca presentes, exigiu foco no título e envio desabilitado, preservou fontes e permitiu recuperar a conexão sem envio automático. O caminho online continuou focando o acionador. Os nove casos do a21… e as fixtures anteriores permanecem separados.

O parecer próprio foi favorável ao recorte estrutural e funcional exercitado, inicialmente condicionado às verificações finais do autor. O adendo final conferiu seus resultados e declarou essa condição satisfeita. Não aprova os dois apontamentos visuais. O revisor não alterou produto/testes/harness, não executou ampla/auditorias e confirmou todos os processos terminais antes da liberação ao autor.

As quatro auditorias passaram no mesmo hash: **176/176 estados**, 18 aberturas/155 campos, 44 rotas/94 campos iniciais e 924 tentativas por perfil/estado. A matriz começou em 07:35:23.658 UTC e terminou em 07:36:50.917 UTC, hash inicial/final igual; o último auditor terminou em 07:37:19.871 UTC. O método não foi ampliado por esta unidade e os inventários de campos se sobrepõem.

A suíte completa terminou com **787/787 em 60/60 arquivos**, zero falhas/cancelamentos/skips/TODO, `inputsUnchanged=true`, código terminal 0. Execução de 07:37:19.995780 a 07:42:14.278272 UTC, duração 294,28 s. Resumo, manifesto e 60 TAPs em `suite-complement-discovery-files/`; executor serial `complement-discovery-files-execution.json`, saída em `complement-discovery-verification.txt`. O manifesto conserva os 59 arquivos anteriores e o harness; somente `tests/guest-music-navigation.test.cjs` foi acrescentado. O teste original de Delivery conserva SHA `dbdad919016fc2599f14fcec16d57d152e14f01d39a3a8b27e90623c4d36509d`. As provas próprias e essas auditorias não são somadas como casos distintos de uma cobertura exaustiva.

Após a execução terminal, o mesmo juiz conferiu por leitura os resultados, o manifesto e o hash e gravou o adendo final em `complementos-descoberta-revisao-2026-10-26.md`: condição de ampla/auditorias satisfeita e parecer favorável ao recorte exercitado, sem novo achado funcional confirmado. A ferramenta do revisor encerrou depois por limite de uso, mas o adendo já estava salvo e foi lido pelo autor. Não houve substituição do julgamento, novo modelo ou nova execução de suas provas pelo autor.

A reconferência posterior do autor encontrou o mesmo hash do HTML, todos os arquivos do manifesto ainda correspondentes e os textos atuais dos três módulos alterados presentes no artefato. Não foi necessário repetir testes verdes. O objetivo integral permanece aberto pelos alcances ainda declarados na matriz, incluindo a revisão renderizada dos dois minors, ensaio e entrega final.

## Limites

O controle nativo continua sem confirmação segura da URL; não houve nova tentativa por outro canal. A avaliação atual não certifica visibilidade, legibilidade, largura dos cinco destinos, teclado nativo, leitor de tela ou descoberta por primeiro usuário. Os dois minors ficam com implementação estrutural aplicada e reauditoria renderizada pendente. Ensaio real, capturas, material e pacote final continuam abertos. Nenhum ZIP, commit ou push foi produzido.
