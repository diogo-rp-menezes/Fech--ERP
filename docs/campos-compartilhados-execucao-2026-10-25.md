# Busca de vendas e seleção de XML

25/10/2026. Continuidade da etapa 9. Depois da ampla financeira de 599/599, o inventário `scripts/auditar-campos-inline-ux.cjs` percorreu os 43 destinos do menu e `ctb`, como Gerente. Inspecionou 94 campos no estado inicial. Não alterou campos nem executou importação.

## Problemas e correção

Dois controles não tinham nome explícito no DOM: a busca da tabela de Vendas e o seletor de arquivos XML em Compras. Ambos foram localizados na fonte; o seletor de arquivos é visível, não um input oculto excluído da árvore de interação. O inventário usa atributos e labels; não é um motor completo de nome acessível ou uma inspeção de leitor de tela. A ausência de nome explícito não foi generalizada a todas as formas de fallback de cada navegador.

Quatro testes falharam antes da correção. Além dos nomes, reproduziram perda de foco ao filtrar a busca, tanto no próprio campo quanto depois de mover o foco para um filtro da tabela. A atualização substituía os controles do conteúdo da página.

`src/runtime-guards.js` agora identifica a busca como “Buscar vendas” e o arquivo como “Selecionar XML de NF-e de compra”, com IDs estáveis. O seletor preserva tipo, seleção múltipla, tipos aceitos e handler de importação existente. Nenhum XML é confirmado pela atribuição do nome.

No conteúdo de Vendas, a atualização restaura o controle ativo por ID ou pela ação exata do filtro. Se a ação deixar de existir na nova lista, a busca é o destino de recuperação. O retorno não atua sobre outra rota nem sobre um modal aberto. O mecanismo existente de navegação continua responsável pelo histórico e retorno entre telas.

## Evidência

Build concluído; **26/26 testes direcionados passaram** em 9,23 segundos: quatro do novo recorte, 12 de navegação e dez de campos financeiros. O teste de busca sem resultado e sua limpeza compara vendas, histórico, conciliação, razão, contas, estoque e auditoria antes/depois, sem transformar consulta em alteração de negócio. Logs `shared-field-labels-red.txt` e `shared-field-labels-first.txt`.

Inventário repetido: **44 rotas, 94 campos iniciais, zero nomes explícitos ausentes e zero erros de rota/IDs/JavaScript** (`auditoria-inline-verificada.txt`). O JSON conserva hash, instante, cada controle e fonte de nome. Esses 94 campos e os 147 da auditoria de modais/páginas têm sobreposição; os números não são somados como controles únicos.

A primeira revisão independente passou em oito de nove cenários e encontrou **SHARED-QUERY01**: uma consulta como `Mesa "03" & <teste>` quebrava o atributo de valor da busca. A tabela interpolava o texto sem escape; o DOM perdia parte do valor e o handler. O achado não foi tratado como falha apenas do seletor do teste.

Um quinto teste reproduziu a falha (quatro passaram, um falhou) em `shared-query-review-red.txt`. O build passou a aplicar `safeHTML` à consulta no atributo da tabela compartilhada, conservando texto, handler e fluxo existentes. Build e dirigida posterior passaram em **27/27**, em 11,47 segundos (`shared-field-labels-verified.txt`).

A revisão independente foi interrompida por limite de uso após registrar o achado. O resultado inicial foi preservado como oito de nove; a nova asserção do autor não recebeu crédito como rechecagem independente. Depois do horário de retomada permitido, o revisor voltou à leitura e aguardou o fim da ampla antes de executar novos casos.

As auditorias posteriores ao escape passaram: 16 casos de formulário com 147 campos, inventário de 44 rotas com 94 campos iniciais e navegação com 924 tentativas, sem divergências nos respectivos recortes. Os logs terminam em `-shared.txt`. Os JSONs conservam o hash da versão corrigida.

A ampla completa deste ajuste passou: **604/604 testes em 46 arquivos**, zero falhas, cancelamentos, casos pulados ou TODO. Início 14:12:21 UTC, fim 14:16:10 UTC, duração 228,74 segundos; exit 0 confirmado em 75613. O manifesto confirmou HTML, harness, lista e conteúdo de todos os testes inalterados durante a execução. Resumo e resultados terminais por arquivo em `suite-shared-field-labels-files/summary.json`. O resultado anterior de 599/599 foi preservado em diretório separado.

O recheck final próprio do revisor passou em **9/9 cenários**, zero erros JavaScript, exit 0, em 2,94 segundos (14:16:30 UTC). SHARED-QUERY01 foi corrigido e rechecado: valor da consulta, estado do filtro, handler, ID e foco permanecem íntegros, e limpar não altera as fontes. Os oito outros cenários — arquivo/nomes, filtros, recuperação, modal, retorno e perfil — continuam verdes. Ver `campos-compartilhados-revisao-2026-10-25.md`. Essa aprovação funcional por recorte não substitui a revisão final do plano nem o artefato renderizado.

## Limites

O inventário cobre estado inicial de rotas do Gerente. Formulários condicionais, demais estados/perfis, validação/correção e teclado/leitura nativos continuam com prova própria ou pendente. Não houve GUI após a parada por política de URL, nem contorno por outro canal. Visual, apresentação cronometrada, capturas, revisão final do conjunto e pacote final permanecem abertos.
