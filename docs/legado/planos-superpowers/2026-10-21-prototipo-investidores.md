# Protótipo para investidores — plano de implementação

> **For agentic workers:** Use superpowers:executing-plans, com agentes especialistas para tarefas sequenciais e revisão independente. Execução já autorizada pelo usuário no objetivo; não repetir confirmação.

**Goal:** concluir o protótipo de demonstração com números coerentes, fluxos demonstráveis e limites explícitos.

**Architecture:** preservar o HTML autocontido e os padrões existentes. Módulos de desenvolvimento em `src/` são integrados em uma nova versão do HTML; o arquivo entregue não depende desses módulos externos. Reutilizar os cálculos centrais e evitar controles que apenas aparentem funcionar.

**Tech Stack:** HTML, CSS, JavaScript, testes Node sem dependências, verificações Python e navegador do Codex.

**Spec:** `Fecho_ERP_roteiro_de_refinamento_do_prototipo_para_investidores.md`, changelog atual e esclarecimento do usuário de 21/10/2026: foco no protótipo para investidores, antes do desenvolvimento real.

## Global Constraints

- Dados fictícios identificados. Não alegar integração, homologação ou parecer profissional inexistente.
- N2/N3, certificado/CSC, entrevistas e parecer de contador ficam em roadmap: usuário informou que ainda não existem.
- Preservar a v10.16 e os cenários; não reenviar dados a terceiros sem autorização específica.
- Trabalhar no checkout atual, com itens funcionais sequenciais e revisão independente.
- Documento técnico de 17 seções fornecido pelo usuário durante a execução e preservado em docs/referencias; critérios de produção permanecem separados dos de demonstração.

## Review Focus

- Serviço de 10% não pode entrar na receita nem no DAS; testar venda com e sem serviço e desconto.
- Valores com meio centavo, estornos e somas devem usar política única de arredondamento.
- Dados sem data/turno não podem aparecer como registros filtrados com precisão inexistente.
- Reprocessar uma ação não pode duplicar lançamento, importação ou liquidação.
- Cenário vazio, produto inativo e receita zero devem produzir estados legíveis, sem NaN/Infinity.

## Sequência de tarefas

- [x] 1. A1/A2: empresa editável e validação de documento; preservar letras do CNPJ onde aplicável e impedir emissão N1 com chave incompatível.
- [x] 2. A6 e revisão A3/A4/A10: moeda centralizada, receita sem gorjeta, provisão usando a base correta e conferência entre telas. Testes de centavos, desconto, gorjeta, zero e estorno.
- [x] 3. D5/A17: roteiro com troca de turno e pacote, estado atual × alvo documentado com evidência.
- [x] 4. B5/A5: tratamento justificado de divergentes/órfãos, tarifa cobrada e diferença contabilizada, sem duplicidade.
- [x] 5. B7: simulador de preço e margem integrado à engenharia de cardápio, alteração apenas mediante ação explícita.
- [x] 6. B9: desvio de CMV acima de 5%, causas prováveis com evidência e ação de investigação.
- [x] 7. B10: aging do fiado com títulos/vencimento reais no cenário fictício, recebimentos e risco rastreáveis.
- [x] 8. B8: caixa de 30 dias a partir de saldos e vencimentos, sem duplicar valores já liquidados.
- [x] 9. A15/D2: datas e turnos nos dados necessários; filtros efetivos nos 18 relatórios, cabeçalhos e exportações coerentes; explicitar relatórios de posição.
- [x] 10. B1/A14/B3: validar chave/DV, emitente/CNPJ, modelo e número, consistência dos itens/duplicatas e repetição antes de mutar; evidência chega à revisão fiscal B3, com sugestão NCM/CEST revisável e CFOP/CSOSN de saída preservados.
- [ ] 11. D7/D8: ajustes responsivos e testes de teclado; 44 telas e três roteiros completos passaram em Chromium desktop/celular; emulações touch de tablet retrato (768×1024) e PDV paisagem (1024×768) não encontraram alvos abaixo de 40 px; checklist para o ensaio físico/presencial em `validacao/ensaio-presencial.md`; falta executar esse ensaio.
- [x] 12. D6/E2/E3/E4/E6/E7: tela, minuta e deck de 9 slides preparados com referências e premissas claramente hipotéticas; E1/E5 seguem como validações externas pendentes.
- [x] 13. Auditoria final A1–A17/B1–B10/C/D1–D8/E1–E7 para escopo da demonstração; revisão independente, correções, documentação e ZIP final. E1/E5/N2/N3 continuam identificados como dependências pós-captação; D7 ainda aguarda aparelho físico e ensaio conduzido.

Cada tarefa inclui teste que reproduz o problema, implementação, testes de contrato e atualização de evidências. A tarefa só recebe marca concluída quando o comportamento foi verificado. Pendências externas não são marcadas como implementadas.

## Registro de execução

- Base preservada em commit antes das alterações. Auditoria inicial encontrou A3/A4 com serviço dentro de slTot e taxa de provisão sem segregação; B1 ainda não sugere fiscal do produto.
- Esclarecimento de escopo: protótipo completo para demonstração; desenvolvimento real e homologação posteriores à captação.

- Tarefa 1: módulo empresa + integração concluídos; revisão independente sem bloqueadores. IE ajustada para número ou ISENTO. Testes módulo e integração passaram. Fonte CNPJ alfa: manual oficial RFB no módulo.

- Tarefa 2: Sales/Money integrados. 14 testes passaram, incluindo gorjeta, desconto, preço fracionário, histórico, delivery, retry parcial, receita zero, reset, rateio e pagamento em dinheiro. Achados da revisão independente corrigidos com casos RED→GREEN. Política: preços de venda normalizados a centavos; provisão usa cadastro vigente ao contabilizar, sem reescrever lançamentos já feitos. Estado legado continua em reais por compatibilidade, usando fronteira central em centavos.

- Tarefa 3: roteiro de 13 passos (535 s estimados), botão real de troca de turno e abertura direta do pacote; teste passou. Matriz atual × alvo criada em docs/estado-atual-e-alvo.md. Referência técnica original copiada sem alterações do Desktop.

- Tarefa 4: conciliação integrada com referência explícita, justificativa, tarifa cobrada e LC-09. Revisão independente encontrou três falhas de legado/projeção; corrigidas com RED→GREEN. Guardas também estão no CX.sync. Tarifa R$1,50 sobre bruto R$120,00 (contratada R$1,20) liquidada pela UI e registrada em captura. Provocação guiada gera venda fictícia vinculada para resolução demonstrável.

- Tarefas 5, 6 e 9: simulador de cardápio separado do cadastro até a ação explícita do Gerente; CMV alerta acima de 5% e apresenta perdas/contagens vinculadas como evidência; central de relatórios consulta dados sem mutá-los e diferencia movimento, vencimento, competência e posição atual. Testes cobrem centavos, cenário vazio, histórico imutável, São Paulo na virada civil, recortes inclusivos e ausência de turno.
- N1 complementar: o documento demonstrativo local usa snapshots de produto, exclui couvert e gorjeta, reparte descontos e pagamentos em centavos e bloqueia serviço puro ou parâmetros inválidos antes de gerar XML. Não há assinatura, transmissão ou validade fiscal.

- Tarefa 7: novos lançamentos de fiado geram título com vencimento demonstrativo de 14 dias. A baixa pode ser parcial, preserva centavos e segue o vencimento mais antigo. Saldos iniciais sem origem não recebem vencimento inventado e aparecem como lacuna no aging.

- Tarefa 8: calendário de 30 dias parte da gaveta observada e agenda somente eventos abertos com data conhecida. Recebíveis já liquidados, divergências, duplicidades, tarifa não conferida, vencimento legado e saldo de fiado sem data ficam explicitamente fora em vez de duplicar ou inventar liquidez.

- Tarefa 10: a NF-e de compra é validada antes da importação; uma chave inválida ou divergente não altera estoque, fornecedor, contas a pagar nem lista de chaves. Duplicatas exigem valor positivo, vencimento válido (quando declarado) e soma correta; vencimento é mantido para o B8. Sugestões incluem número da linha e conflitos NCM/CEST bloqueiam aplicação automática. CFOP e CST/CSOSN de entrada nunca são copiados para a saída.

- Integração B1→B3: evidências pendentes da compra agora também aparecem em Saúde fiscal, com NF-e, item, códigos de entrada e revisão explícita; a ação atualiza somente NCM/CEST, mantendo a trilha da decisão no Fiscal. Teste específico e regressão total passaram (67/67). CPF também passou a validar DV no formulário legado de cliente (A1).

- Revisão independente posterior encontrou riscos na associação fiscal: nome diferente com mesmo NCM gerava falso vínculo; `nItem` externo entrava em ID usado por handler inline; nomes duplicados podiam retornar mais de um produto. Corrigidos com match por nome normalizado único, bloqueio de duplicidades e ID composto só de chave/índice/ID interno numéricos; testes de correspondência cruzada, duplicidade e payload malicioso passam. Adicionado teste de integração do pagamento no PDV até uma NFC-e local única.

- Revisão final da rodada: build v10.17; suíte completa 73/73; `git diff --check` limpo. Chromium headless em dois tamanhos passou pelas 44 telas, revisou visualmente o B1→B3 e não registrou erros no console. Capturas em `validacao/captura-desktop.png`, `validacao/captura-mobile.png` e `validacao/b3-bridge-mobile.png`.

- Consistência da interface: atualizada a explicação antiga da nota B3 que dizia não haver cruzamento das compras; agora descreve evidência revisável, match único por nome e preservação da classificação de saída.

- Tarefa 11 (parcial): HTML responsivo com alvos de toque, tabelas roláveis, foco visível e atalhos suprimidos durante digitação. JSDOM percorre as telas e os 13 destinos; Chromium headless verificou 44 telas em desktop (1365×900) e celular (390×844), sem erros de console, página sem overflow horizontal e tabelas roláveis em viewport móvel. Emulações touch em tablet retrato (768×1024) e PDV paisagem (1024×768) não encontraram alvos abaixo de 40 px nem erros de console. O ensaio reproduzível `validacao/walkthrough-demo.cjs` percorreu o roteiro completo três vezes e executou as ações principais; captura B3 confirma o vínculo visível em celular. Faltam inspeção em dispositivos físicos e ensaio conduzido por apresentador.

- Tarefa 12: minuta do pacote investidor criada em docs/pacote-investidor-hipoteses.md. Comparação se limita ao que as páginas oficiais publicam; modelo de receita e métricas não são apresentados como fatos. O custo foi deixado como fórmula para inserir cotações, e E1/E5/N3 continuam pendências externas.

- Auditoria final independente: identificou riscos no DV/estrutura local do N1 e na consistência de valores B1; foram corrigidos com testes, incluindo a tag ICMS compatível com CSOSN 102/103/500. Limites do importador CNPJ numérico e do N1 sem validade fiscal estão documentados; LEIA-ME separa evidência histórica v10.16 da validação atual.
- Material para apresentação: deck editável de nove slides com capturas do protótipo, problema e solução como hipótese, fluxo demonstrável, fronteiras do produto, modelo comercial por validar e uso de recursos por fórmula. Não contém preço, orçamento ou tração inventados.
- Validação adicional: B6 agora tem teste integrado que constrói o ZIP do HTML v10.17 e confere os 13 arquivos, o índice, CRC e apoio DAS frente a Tributos. Suíte atual: 74/74. Pitch exportado pelo Microsoft PowerPoint para PDF e PNG; inspeção visual dos nove slides não encontrou cortes de texto nem quebras que prejudiquem leitura. PDF acompanha o pacote do investidor.

- Revalidação dos sete achados de `revisao-rigorosa-prototipo-v10.17.md`: corrigidas validação/atomicidade do pagamento (incluindo PIX exato online), saídas HTML de dados não confiáveis (incluindo nota livre de passagem), classificação do couvert, acionamento/foco por teclado, estado de conferência sem turnos, fechamento/relatório no mesmo diálogo e recebimento eletrônico offline. `npm test` 85/85; três passagens do roteiro de 13 passos em Chromium; build v10.17 regenerado. Mantidos como pendências externas apenas os ensaios e validações que dependem de dispositivo, contador, piloto, certificado ou SEFAZ.
