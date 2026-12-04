# Matriz de aceite, perfis e histórias funcionais

Atualização de 26/10: `validacao/ensaio-presencial.md` agora enumera os 13 passos na ordem literal de `DemoGuide`, começando pela passagem de turno. Separa orçamento de tempo real, inclui registro por história, repetição, configuração e localização do pacote no gerenciador de downloads. Os campos permanecem vazios: é preparação do ensaio, sem comprovação de execução humana. O roteiro original de refinamento passou a identificar explicitamente como históricos os walkthroughs/emulações anteriores. Os resultados abaixo conservam sua data e método próprios.

25/10/2026. Continuidade das etapas9/10, com o objetivo integral ainda ativo. A matriz em `matriz-aceite-ux-2026-10-25.md` percorre itens e aceites das dez frentes, identifica evidência funcional/DOM e revisão visual parcial e conserva os gates abertos. Não redefine sucesso em torno do código já pronto.

## Varredura de navegação

`scripts/auditar-perfis-ux.cjs` usou21 instâncias isoladas: sete perfis × padrão/offline/sem movimento. Cada execução tentou43destinos e`ctb`. Nas924tentativas, conferiu aceitação/recusa, rota efetiva, menu por perfil, conteúdo e erros JS ou NaN/Infinity/undefined visíveis no DOM. Zero divergências; exit0. O JSON conserva cada tentativa, instante e hash do HTML. A varredura foi repetida depois da mudança do roteiro; não se usa o hash do build anterior como evidência atual.

Fixtures sem movimento esvaziam operações na instância isolada, preservando os cadastros necessários. Isso não é importação de cenário homologada, teste de todos os formulários, contraste, geometria ou autenticação real. Uma tela preenchida após uma rota negada não recebe crédito como destino visitado: aceitação/recusa e rota atual são verificadas separadamente.

## Roteiro e percursos

O roteiro conserva13passos e orçamento total510segundos, agrupados em atendimento, fiscal/contador e dono. O tempo é estimado, não cronometrado. Os textos agora explicam antes/depois com motivo e declaração, pacote conferido, serviço separado e histórico carregado. Abrir passo exige Gerente, índice válido e rota aceita antes de qualquer ação auxiliar. Três testes novos foram observados vermelhos por ausência de agrupamento, contrato de recusa e instruções antigas, depois passaram após a alteração.

As três histórias de `tests/jornadas-integradas.test.cjs` partem de `demoReset` e ações públicas/controladores/DOM, sem modificarS para tornar o resultado possível. Atendimento acompanha pedido do App, entrega por KDS, pagamento misto com troco e passagem de turno conservando comandas. Gestão compara origem e relatório da mesma base, percorre Radar/origem/destino/retorno e verifica bloqueio de fechamento sem alterar vendas. Fiscal confirma compra, revisa evidência e decisão, consulta cenário/relatório, inspeciona arquivo e produz o ZIP real na fronteira do download DOM, sem recomputar uma prévia diferente.

O listener do teste impede a navegação do link de download e captura o Blob real produzido. Ele confere assinatura ZIP, presença do CSV e conteúdo inspecionado. Não prova gravação pelo gerenciador de downloads, arquivo aberto em Excel, transmissão externa ou validade fiscal. B6 continua responsável pela lista exata de membros/CRC/conteúdo.

Os primeiros ensaios encontraram erros do próprio teste: formatadorR está no escopo lexical e não emwindow; a moeda do relatório usa espaço não separável; o total do DAS está nosKPIs, não numa linha arbitrária da tabela. Foram corrigidas as consultas/assertions para comparar valor numérico e o campo correto, sem alterar cálculo do produto. Uma edição intermediária do teste expandiu o token especial de substituiçãoJS`$'` e gerou sintaxe inválida; o arquivo foi corrigido e reexecutado antes de atribuir verde.

Dirigido inicial:8/8 (`journeys-guide-targeted.txt`), incluindo três testes de guia, três histórias e dois testes anteriores do roteiro. Ampla inicial583/583, zero falhas,226,4s (`suite-journeys-first.txt`), exit0 confirmado em6101. Após ampliar assertions das mesmas histórias, dirigida **8/8** em `journeys-extended-targeted.txt`,10,2s. A ampla estabilizada ampliada passou **583/583**, zero falhas,228,8s (`suite-journeys-verified.txt`), exit0 confirmado em21292. O HTML do produto não mudou nessa ampliação de testes. A revisão independente reexecutou8/8ampliados e confirmou limites/documentação em `ensaio-jornadas-revisao-2026-10-25.md`. A rodada de campos da ficha é posterior e registra sua verificação separadamente.

## Limites e próximos gates

Os percursos ampliados incluem a liquidação do eventoPIX real gerado pela venda (tarifa e razão, sem segunda receita ou efeito na espécie), detalhe doXML/DANFE local armazenado sem mutação, seleção do fechamento na Conferência, histórico e alvo, além da comparação Tributos/Saúde/Hoje. São as mesmas três histórias e8testes dirigidos, agora com asserções adicionais; não13testes independentes nem simples navegação por todas as telas.

Os percursos funcionais não executam fisicamente cada interação e não medem duração. Navegação por13destinos três vezes também não equivale a três histórias operadas. Continuam abertos ensaio real completo, leitura sem apoio do desenvolvedor, desktop/PDV/tablet/celular, temas/zoom, foco nativo, capturas e pacote final. O walkthroughPlaywright histórico foi identificado como tal, sem apagar a evidência antiga ou rodá-lo como se seus seletores estivessem atuais.

A tabela estado atual×alvo e a ficha de ensaio físico recebem referências atuais, mantendo as evidências antigas datadas. A ficha preparada não substitui o preenchimento pelo apresentador ou a revisão renderizada independente. Nenhum ZIP final, deck ou captura nova é produzido por esta rodada. A última tentativa de automação foi interrompida porque o controle não conseguiu confirmar a URL do navegador com segurança; não se usa outro caminho para contornar essa proteção.

Ruling: os critérios financeiros do plano pedem clareza, conciliação, idempotência, permissão e consequências das operações existentes. Restituição operacional completa de uma operação já vinculada permanece limite declarado; não adicionar um módulo novo apenas para substituir um gate visual ou narrativo. O estorno contábil isolado continua protegido.
