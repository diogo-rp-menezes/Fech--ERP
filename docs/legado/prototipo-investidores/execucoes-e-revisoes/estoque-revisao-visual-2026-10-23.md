# Revisão independente: Dono, estoque e inventário

Data: 23/10/2026. Revisor separado da implementação, seguindo `design-ux`. Implementação consultada somente por leitura em `src/stock-operations.js/css`. Este relatório é a única escrita da revisão.

## Escopo e evidência

Prévia local: `http://127.0.0.1:8765/Fecho_ERP_v10_17.html`. O IAB do implementador não ficou disponível ao subagente; a revisão ocorreu em aba Chrome dedicada, autorizada, sem interação com abas do usuário. Dimensões aplicadas pela capacidade documentada `viewport`: 1365×900 e 390×844.

Tarefas: compreender o Painel do Dono com dados padrão; distinguir produtos, insumos e origem no estoque; inventário → preencher contagem → revisar impacto → cancelar; tentar quantidade negativa e confirmação sem motivo; abrir um alerta fiscal e retornar. Não foi confirmado nenhum ajuste de estoque no navegador. As ações foram feitas por controles da interface; `evaluate` foi usado apenas para ler dimensões e overflow.

Foram capturadas imagens reais nos dois temas: Dono largo/estreito; estoque largo/estreito; inventário e revisão; erro sem motivo; erro após cancelar. As imagens foram exibidas pelas chamadas de captura do CUA nesta revisão. O backend usado retorna bytes/imagens inline, sem caminho local; não foi inventado um mecanismo externo de captura/gravação. Portanto este documento não possui arquivos JPEG anexados em `validacao`. Isso limita a portabilidade da evidência, não transforma a inspeção em teste DOM.

A versão foi recarregada após os ajustes do implementador. As primeiras capturas da revisão com tabela estreita são históricas; as capturas posteriores mostram cartões com anterior, contado, diferença e impacto, sem corte horizontal no diálogo. O erro sem motivo foi reobservado dentro do diálogo. Após novo rebuild, a quantidade negativa depois de cancelar foi reobservada na própria página, com mensagem persistente e estoque disponível ainda igual a 1.

## Traço observado

1. No build inicial a página abre no Executivo; o Painel do Dono foi acessado pelo menu, mantendo dados padrão. Em 1365×900, os quatro indicadores e as duas áreas de decisão são legíveis nos dois temas.
2. Em 390×844, os indicadores empilham; as ações e o fechamento exigem rolagem vertical. A navegação geral vira uma faixa horizontal extensa. Não foi encontrado overflow global do documento: leitura geométrica informou largura de documento 390 e viewport 390.
3. Estoque → Contar estoque mostra produtos em UN; serviços ficam fora da contagem. A lista e suas ações ficam em tabela de largura mínima 650, em contêiner horizontal de aproximadamente 353 no celular.
4. Contado da Porção Carne na Lata preenchido com 0 → Revisar diferenças: disponível anterior 1, contado 0, diferença -1, impacto -R$4. Após o ajuste visual, cada valor aparece em cartão legível nos dois tamanhos.
5. Voltar sem ajustar preserva o campo contado em 0 e o disponível em 1; o foco retorna a Revisar diferenças. Nenhum ajuste foi confirmado.
6. Confirmar sem motivo é recusado com instrução de 10 a 300 caracteres. A mensagem no modal e a mensagem de quantidade negativa na página foram reobservadas após as correções de localização.
7. Painel do Dono → primeiro Resolver: inicialmente Fiscal herdava a rolagem e abria longe da evidência. Após correção e reload, a captura estreita mostrou o botão de retorno, título, indicadores e Documentos fiscais, com a rejeitada na primeira linha; leitura geométrica confirmou `main.scrollTop=0`. O retorno restaurou a origem em `scrollTop=590`.
8. Detalhe do Couvert recapturado no build atual: apresenta Serviço sem estoque, consumo de insumo ou produção, com ação Voltar. Não apresenta mais revenda/disponível.
9. Reauditoria final restrita ao catálogo estreito, após novo reload: `.stock-catalog` agora apresenta cartões com nome, disponível, origem, saldo de OP e botão Ver ficha e evidências no mesmo eixo vertical. Captura real em 390×844 confirmou o botão visível no primeiro produto e nos produtos após rolagem; o detalhe da cerveja abriu pelo botão. Leitura geométrica: catálogo `clientWidth=355`, `scrollWidth=355`; documento=390. O major de ação escondida lateralmente foi encerrado. Resta minor de texto: a linha Origem de produtos com ficha mantém texto em uma linha e fica cortada à direita. Viewport restaurado ao final.

## Avaliação das heurísticas

Passar nesta tabela significa apenas não observar violação no percurso indicado; não é aprovação genérica dos módulos.

| Heurística | Achado localizado / avaliação | Severidade | Tratamento |
| --- | --- | --- | --- |
| 1. Visibilidade do estado | Passa no recorte: data/origem/amostra de vendas aparecem no Dono; revisão mostra anterior, contado e impacto. Erros agora aparecem na superfície ativa. | — | Preservar. |
| 2. Correspondência com o mundo real | Passa no fluxo principal: produto vendido, insumo, revenda, ficha, contagem e motivo são nomeados. Detalhe de serviço corrigido e recapturado. | — | Preservar distinções. |
| 3. Controle e liberdade | Passa no cancelamento: Voltar sem ajustar fecha a revisão, conserva a contagem digitada e não aplica saldo. | — | Preservar saída explícita. |
| 4. Consistência e padrões | O botão desabilitado Registrar fechamento conferido tem a mesma aparência verde de ação disponível, embora a árvore indique disabled e o bloqueio textual esteja presente. | Minor / P2 | Dar aparência e cursor de indisponibilidade, mantendo o motivo textual. |
| 5. Prevenção de erros | Passa nas tentativas observadas: negativo é recusado, motivo vazio é recusado e ajuste requer uma segunda ação explícita. Guardas de OP/assinatura foram inspecionadas no código; não equivalem a ensaio visual de todos os estados. | — | Manter validação antes de efeitos e revalidar regressões automatizadas. |
| 6. Reconhecimento em vez de memorização | Major corrigido e recapturado em 390×844: catálogo em cartões mantém identidade, saldo e botão de evidências visíveis, sem rolagem lateral do catálogo. | — no acesso à ação | Preservar reflow; permitir quebra de linha no texto Origem, que ainda fica cortado em fichas. |
| 7. Flexibilidade e eficiência | As quatro ações principais do estoque são diretas; navegação geral estreita exige percorrer longa faixa dos destinos. É dívida transversal já prevista na etapa 9. | Major / P2 transversal | Agrupar/acessar destinos por tarefa; não bloquear a etapa 5 apenas por essa dívida conhecida. |
| 8. Estética e minimalismo | Passa quanto a legibilidade e hierarquia nas capturas dos dois temas. No celular, cabeçalho/faixa/menu consomem cerca de 220 px, e o empilhamento de quatro KPIs adia os alertas. | Minor / P2 transversal | Compactar chrome em futura harmonização; considerar resumo gerencial antes de indicadores secundários. |
| 9. Diagnóstico e recuperação | Os dois erros de superfície foram corrigidos e recapturados. Resta mensagem antiga de quantidade inválida na página depois de corrigir para 0, abrir revisão válida e cancelar. | Minor / P2 | Limpar erro ao iniciar ação válida ou quando a entrada corrigida deixa de ser inválida. |
| 10. Ajuda e documentação | Passa no recorte: instruções curtas explicam reservas, campos vazios, motivo e efeito da confirmação, junto da tarefa. | — | Preservar ajuda contextual. |
| Retorno / posição de rolagem | Passa nos percursos observados após correção: cancelar conserva campos/foco; Fiscal abre no topo e retorno restaura posição da origem. | — | Preservar; demais destinos ainda exigem ensaio próprio. |
| Idempotência | Não houve envio mutante válido no navegador por escopo da revisão. No código novo, OP exige Planejada, assinatura e diálogo atual; confirmação do inventário revoga request. Revisão de repetição/rollback exige testes próprios. | Não certificado visualmente | Não marcar aceitação de idempotência apenas por capturas ou inspeção de guardas. |

## Achados de código novos, separados da inspeção visual

- Corrigido e reexecutado no harness: após OP, produto=21 e ficha=21; após contagem do produto para 1, saldo dos lotes rastreados=0 e ficha=1. A confirmação mutante ocorreu apenas no harness, não no navegador.
- Corrigido e capturado no navegador: detalhe do Couvert apresenta serviço sem estoque, consumo ou produção.
- A política de rendimento fracionário de ficha intermediária KG/L sem produto merece checagem: `finishProduction` usa validação inteira quando não há produto vinculado. É apontamento de código, não reprodução visual concluída.

## Correções reavaliadas nesta rodada

- Revisão de inventário: tabela cortada substituída por cartões; recapturada em desktop claro e celular claro/escuro.
- Erro sem motivo no diálogo: recapturado dentro do diálogo.
- Erro de contagem depois do cancelamento: após novo reload, recapturado na página ativa; saldo anterior preservado.
- Alerta fiscal e retorno: após novo reload, destino capturado no topo com retorno e documento rejeitado visíveis; origem restaurada para a posição rolada.
- Detalhe de serviço: recapturado sem texto de revenda ou saldo disponível.
- Catálogo estreito: cartões recapturados em 390×844; botões de evidência visíveis por produto, sem overflow horizontal do catálogo. Detalhe da cerveja aberto pelo controle correspondente. Esse major está encerrado.

## Pendências priorizadas ao final desta revisão

1. Minor/P2: linha Origem de produto com ficha fica cortada no cartão estreito; permitir quebra de linha no conteúdo.
2. Minor/P2: aparência verde de ação disponível no fechamento desabilitado do Dono.
3. Minor/P2: erro antigo continua visível após corrigir o campo, abrir revisão válida e cancelar; limpar mensagem obsoleta.
4. Dívidas transversais de navegação e chrome móvel permanecem na etapa 9; não constituem uma nova aprovação ou bloqueio genérico da etapa 5.

Não foi observado bloqueador no fluxo específico inventário → revisão → cancelar após as correções reavaliadas. Isso não aprova genericamente as etapas 4–5. O objetivo completo do plano continua aberto para as etapas 6–10.

Não foram reavaliados visualmente nesta rodada todos os formulários de produção/ficha/perdas, importação XML final, confirmação positiva de inventário, fechamento positivo do Dono, estados alternativos completos das etapas 4–5, teclado completo, zoom ou dispositivo físico. Não há aprovação genérica dessas etapas.
