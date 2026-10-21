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
- [ ] 10. B1/A14: revisar importação XML e sugestão fiscal, validar emitente/chave e impedir duplicidade.
- [ ] 11. D7/D8: responsividade e toque, F2/F4/F8, roteiro executado três vezes, console e estados vazios.
- [ ] 12. D6/E2/E3/E4/E6/E7: materiais de demonstração e hipóteses para investidores, fontes verificadas para comparações; E1/E5 como validações externas pendentes.
- [ ] 13. Auditoria final A1–A17/B1–B10/C/D1–D8/E1–E7; revisão independente, correções, documentos e ZIP final.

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
