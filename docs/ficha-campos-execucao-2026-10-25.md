# Campos da composição de ficha técnica

Recorte da etapa 9, em 25/10/2026. A auditoria `scripts/auditar-formularios-ux.cjs` abriu 14 formulários do Gerente e inspecionou 140 campos no DOM. Encontrou 12 sem nome acessível na composição da ficha: ingrediente, quantidade e fator bruto em quatro linhas. O diagnóstico não mede layout, leitor de tela, foco nativo ou todas as validações.

`src/recipe-fields.js` preserva os controladores e a validação do editor. Acrescenta IDs e nomes contextuais para ingrediente, quantidade líquida/unidade, fator bruto e remoção. Os nomes acompanham a seleção. Após a atualização da composição, restaura o foco de quem estava editando; se `change` ocorre após `blur`, conserva o campo seguinte. Adicionar foca o novo ingrediente; remover foca o sucessor ou o botão Adicionar na ficha vazia. Editar o rascunho não grava a ficha automaticamente.

Quatro testes falharam antes da implementação. A primeira tentativa continuou falhando porque o seletor CSS de prefixo com parêntese não identificou os controles no JSDOM, apesar de seus atributos coincidirem com a expressão regular. A verificação de existência por esse seletor foi retirada; cada controle é identificado pelo handler do editor. Não se atribuiu esse resultado ao navegador real.

A dirigida corrigida passou em **67/67** casos: quatro testes de campos, 25 de jornada e 38 de estoque, em 37 segundos. Dois testes adicionais de fronteira — ficha vazia/última remoção e atualização de nome/unidade — passaram sem outra mudança de produção. Os seis testes específicos passaram em `recipe-fields-boundaries.txt`. A auditoria repetida resultou em **14 formulários, 140 campos e zero divergências** de nome, IDs, abertura e foco DOM.

A revisão independente conferiu sete cenários, incluindo reindexação, vazio, `blur`, salvar inválido/corrigir/salvar pelo núcleo, ausência de efeito no estoque e nome especial mantido como texto. Resultado **7/7**, sem erro JSDOM. Seu relatório registra o alcance próprio; a suíte inteira do autor não lhe é atribuída.

Build e sintaxe passam. A primeira ampla desta versão (`suite-recipe-fields-verified.txt`) apresentou falhas fatais de alocação do Node em três arquivos; foi interrompida sem resultado verde. A auditoria simultânea também teve falhas de processo. Não houve inferência de falha funcional nem atribuição de aprovação a essas execuções. Uma medição posterior do Windows mostrou cerca de 18 GB de memória física disponível; portanto, a causa das falhas de alocação não foi estabelecida como esgotamento da memória da máquina.

A auditoria de perfis foi repetida e terminou com 924 tentativas e zero divergências (`auditoria-perfis-retry.txt`, exit 0). A ampla `suite-recipe-fields-serial.txt` perdeu seu processo antes do resumo final; a inspeção posterior não encontrou processo ativo, e o log incompleto não recebeu aprovação.

A execução completa posterior terminou com **589/589 testes em 44 arquivos**, zero falhas, cancelamentos, casos pulados ou TODO. O executor serial `run-complete-suite.py` chamou o Node padrão de testes para cada arquivo, sem filtros ou novas tentativas, e conservou os resultados terminais individuais em `suite-recipe-fields-files/summary.json` e nos arquivos TAP. Início 10:15:07 UTC, fim 10:18:27 UTC, exit 0 confirmado em 84736. O manifesto de HTML, harness e todos os arquivos de teste permaneceu idêntico durante a execução. O resultado anterior de 583/583 pertence ao estágio anterior aos seis testes de campos e ao novo módulo.

O recorte posterior de nomes/foco/remoção em taxas e despesas financeiras altera o HTML e tem sua própria verificação; a aprovação de 589/589 não é atribuída automaticamente a essa versão posterior.

Os gates visuais, apresentação cronometrada, download observado no navegador, capturas, revisão final do conjunto e pacote final continuam abertos. Não houve automação de interface após a interrupção por política de URL.
