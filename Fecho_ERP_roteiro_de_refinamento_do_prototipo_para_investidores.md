# Fechô ERP: roteiro para tornar o protótipo competente na rodada com investidores

21 de outubro de 2026 · Base: protótipo v10.2 e documentação técnica de 17 seções

**Leitura atualizada em 26/10/2026:** a análise e as recomendações abaixo preservam sua base histórica. Para a execução atual de UX, prevalecem `docs/plano-de-ataque-ux-2026-10-23.md` e `docs/matriz-aceite-ux-2026-10-25.md`. O HTML 264fa9… passou 787/787 testes e quatro auditorias DOM; o recorte textual de capacidades recebeu parecer independente 7/7. Isso não promove capturas, emulações ou walkthroughs antigos a validação renderizada atual. Ensaio humano de 7–10 minutos, dispositivos/temas/zoom, download observado e pacote final continuam abertos. N2/N3, integrações e validação profissional permanecem posteriores à captação, conforme a decisão do usuário. A ficha a preencher está em `validacao/ensaio-presencial.md`.

## 1. Objetivo e critério de “competente”

O protótipo tem hoje um único papel: convencer investidores a financiar o desenvolvimento. Nesse contexto, “competente” significa quatro coisas:

- **Honesto:** nada simulado é apresentado como real.
- **Consistente:** os números fecham entre telas e batem com a documentação.
- **Diferenciado:** mostra o que o PDV concorrente não mostra, isto é, financeiro, fiscal e contábil integrados.
- **À prova de pergunta:** cada afirmação fiscal ou contábil sobrevive a um contador ou a um dono de restaurante na plateia.

Fora de escopo nesta fase, por decisão do projeto: persistência em banco, infraestrutura, multiusuário real, segurança, mais de um adquirente e offline de verdade.

## 2. Como ler este documento

- **Prioridade:** P0 = antes de qualquer reunião; P1 = antes da rodada formal; P2 = se sobrar tempo.
- **Esforço:** P = até 1 dia; M = 2 a 5 dias; G = mais de uma semana. São estimativas minhas para uma pessoa com o código à mão e devem ser ajustadas ao seu time.
- **Coluna “Hoje”:** descreve o que encontrei lendo o código da v10.2. Não executei cada tela em navegador.

## 3. Grupo A: correções de consistência e credibilidade

São correções do que já existe. Quase todas são pequenas e têm retorno alto, porque erros visíveis custam credibilidade desproporcional diante de quem conhece o setor.

| ID | Item | Hoje | O que fazer | Prior. | Esf. |
| --- | --- | --- | --- | --- | --- |
| A1 | Validação de CPF e CNPJ | Não encontrei validação por dígito verificador, apesar de RF-26 e RN-17 | Implementar módulo 11 nos cadastros de cliente, fornecedor e empresa; rejeitar inválidos | P0 | P |
| A2 | Dados de exemplo válidos | CPF 123.456.789-00; cupom com CNPJ 00.000.000/0001-00; CNPJ da empresa de exemplo sem garantia de dígito válido | Gerar CPFs e CNPJs fictícios válidos; cupom e cabeçalhos devem ler os dados da empresa cadastrada | P0 | P |
| A3 | Provisão do DAS | Alíquota fixa de 6% (S.aliq) lançada em 3.3.07, conta de despesa | Usar a alíquota efetiva da tela de Tributos; lançar em 4.2.01 como dedução da receita (LC-06) | P0 | M |
| A4 | RBT12 e faturamento do mês | Valores digitados (1.250.000 e 118.400) | Calcular do histórico de vendas mais um saldo inicial editável; mostrar a origem do número na tela | P0 | M |
| A5 | Taxas de adquirência | 1% (PIX) e 2,5% (cartão) fixos no código e nos relatórios | Parâmetro editável por forma de pagamento; reconhecer a tarifa real na liquidação (LC-09) com extrato simulado | P1 | M |
| A6 | Dinheiro em centavos inteiros | Ponto flutuante com funções de arredondamento | Migrar os cálculos para inteiros (ADR-08) ou, no mínimo, centralizar o arredondamento em uma função | P1 | M |
| A7 | Funções redefinidas | delCp, closeM, cfOpen e adv têm duas definições | Consolidar uma definição de cada | P0 | P |
| A8 | Fechar conta gera NFC-e | Hoje a venda vira pendência na tela Fiscal; o documento diz que a emissão é automática | Disparar a emissão ao confirmar o pagamento (ver seção 5) | P0 | depende |
| A9 | ECD e EFD | Geradores simplificados com rótulo SPED | Renomear para “Exportação para o contador” ou marcar como layout ilustrativo; o documento declara ECD e ECF fora de escopo e, para optantes do Simples, a EFD ICMS/IPI é em regra dispensada (confirmar a regra do DF) | P0 | P |
| A10 | Serviço de 10% como passivo | O documento prevê 2.1.02.02; o protótipo diverge | Criar as contas novas da seção 16.4 e lançar o serviço como passivo (LC-04) | P1 | M |
| A11 | CMV por natureza | Linha única 3.1.01 contra 1.1.04.03 | Separar por natureza (3.1.01, 3.1.02, 3.1.03) conforme LC-05 | P1 | M |
| A12 | Fundo de troco | Lançado contra capital | Transferência de Bancos para Caixa (LC-19) | P1 | P |
| A13 | Pagamento a fornecedor | Sai sempre de Caixa | Bancos ou Caixa conforme a forma (LC-12) | P1 | P |
| A14 | Segregação do DAS ampliada | Só CSOSN 500 (ICMS-ST) e NCM 2203 (monofásico) | Tabela configurável de NCMs monofásicos (confirmar a lista com o contador) e de ST; aviso quando o cadastro do produto estiver incompleto | P0 | M |
| A15 | Filtros nos 18 relatórios | Sem filtro de período, filial ou turno | Adicionar período e turno; cabeçalho padrão com razão social, CNPJ e data | P1 | M |
| A16 | Despesas fixas e DRE | Valores digitados em S.X.fx; o documento manda remover o valor fixo da tela antiga | Cadastro de despesas fixas alimentando a DRE | P1 | P |
| A17 | Alinhar documento e protótipo | Divergências pontuais (ex.: A8) | Tabela “estado atual × alvo” no documento e rótulo “alvo” nas telas que ainda simulam | P0 | P |

## 4. Grupo B: diferenciais que sustentam a tese

O salão e o KDS qualquer concorrente mostra. O que convence é o que acontece depois da venda.

- **B1. Importação de XML de NF-e de compra (P0, M).** Upload do XML no navegador (leitura com DOMParser) que cria a compra, atualiza estoque e custo médio, gera a conta a pagar, lê NCM, CEST e CSOSN do XML e sugere a parametrização fiscal do produto, marcando o ST retido. Alimenta a segregação do DAS (A14) e a saúde fiscal (B3). É a demonstração mais forte de ganho de tempo para o dono e para o contador.
- **B2. Painel do dono e fechamento do dia (P0, M).** Uma tela única com vendas, CMV, margem, saldo de caixa, NFC-e pendentes, conciliação, DAS provisionado e alertas. É o que o investidor vai lembrar.
- **B3. Saúde fiscal do cadastro (P1, M).** Pontuação de completude de NCM, CEST, CFOP e CSOSN por produto, com o impacto estimado em reais no DAS de cada correção.
- **B4. Simulador do DAS com cenários (P1, M).** “E se eu corrigir o cadastro?”, “e se passar de faixa?”, com alerta aos 80% do sublimite. Apresentar sempre como potencial, sujeito a cadastro correto e validação do contador.
- **B5. Conciliação com tarifa real e fluxo de tratamento (P1, M).** Divergente e órfão com resolução justificada, e diferença de taxa lançada como despesa.
- **B6. Pacote do contador (P1, M).** Arquivo compactado com CSVs, DRE, balancete, apoio ao DAS e relação de NFC-e, num layout genérico. Mencionar integração futura com os sistemas contábeis do mercado como roadmap, não como entregue.
- **B7. Engenharia de cardápio com simulador de preço e margem (P1, M).**
- **B8. Previsão de caixa de 30 dias (P2, M).**
- **B9. Alerta de desvio de CMV acima de 5% com causas prováveis (P2, M).**
- **B10. Fiado com aging e risco de inadimplência (P2, P).**

## 5. Grupo C: módulo próprio de emissão de NFC-e

### 5.1 Posição

Construir o emissor próprio é viável e legítimo, e dá a tese de tecnologia própria e controle de custo por nota. É também o item de maior risco técnico e operacional do projeto. A recomendação é construí-lo atrás de uma interface (o adaptador do ADR-01), com uma implementação própria e a possibilidade de manter um provedor como plano B. Assim a narrativa de “emissor próprio” continua verdadeira e o risco fica contido.

### 5.2 Requisitos que o emissor precisa cumprir (verificados em fontes públicas)

- **Certificado digital** ICP-Brasil e-CNPJ, tipo A1 ou A3.
- **Credenciamento na SEFAZ** como emissor de NFC-e. No DF, o cadastro é feito no portal DEC com o certificado da empresa; material de mercado indica que o mesmo credenciamento cobre homologação e produção. Confirmar no portal DEC.
- **CSC (Código de Segurança do Contribuinte)**, com um código para homologação e outro para produção. Sem CSC ativo e parametrizado, a SEFAZ rejeita a autorização.
- **Boas práticas da SEFAZ para emissores:** emitir em tempo real como regra e tratar a contingência offline como exceção; não oferecer alternativa de controle de venda sem NFC-e; não fazer uso indevido dos webservices; tratar timeout, retorno à normalidade e notas pendentes.

### 5.3 Escopo funcional do módulo (checklist)

- Geração do XML do modelo 65 no leiaute vigente, incluindo as notas técnicas em vigor.
- Validação contra o XSD e regras locais: NCM de 8 dígitos, CFOP e CSOSN coerentes com o produto, forma de pagamento, troco, CPF na nota quando informado.
- Chave de acesso de 44 dígitos com dígito verificador correto.
- Assinatura digital do XML (XMLDSig) com o certificado.
- QR Code no padrão vigente, gerado com o CSC.
- Transmissão ao webservice da autorizadora com TLS mútuo, em modo síncrono.
- Tratamento de retorno: autorizada ou rejeitada, com catálogo de códigos de rejeição e orientação de correção.
- Em timeout: consultar a situação pela chave antes de reenviar, para não duplicar.
- Contingência offline (tipo de emissão 9), com DANFE de contingência e transmissão posterior.
- Cancelamento por evento, inutilização de numeração e consulta de status do serviço.
- Numeração e série controladas com unicidade por filial.
- DANFE NFC-e para impressão térmica, com QR Code.
- Armazenamento do XML com retenção conforme ADR-04 e fila de reenvio com retentativa.
- Prazos de contingência e de cancelamento: confirmar na legislação do DF e parametrizar por vigência.

### 5.4 Arquitetura

O navegador não consegue assinar com certificado ICP-Brasil e falar SOAP com TLS mútuo com a SEFAZ, então a emissão real exige um pequeno serviço fora do HTML (por exemplo, em Node ou no stack que o time dominar), rodando no computador da demonstração. O protótipo continua sendo o PDV e conversa com esse serviço por uma API local simples.

Não escreva a geração de XML e a assinatura do zero. Existem bibliotecas abertas consolidadas no mercado brasileiro (ACBr e sped-nfe, por exemplo) que cobrem o grosso do trabalho; verifique a licença de cada uma antes de decidir, porque isso afeta o modelo comercial. O diferencial do seu módulo fica na orquestração: regras fiscais por produto, fila, contingência, monitor de rejeições e integração com o restante do ERP.

### 5.5 Três níveis de maturidade para a demonstração

| Nível | O que mostra | Roda onde | Esforço | Prior. |
| --- | --- | --- | --- | --- |
| N1: fiel, sem rede | XML real do modelo 65 gerado da venda, validação das regras locais, chave de acesso com dígito correto, DANFE com QR Code de exemplo, “assinatura e autorização simuladas” rotuladas na tela | Só no HTML | M | P0 |
| N2: assinatura real | N1 mais assinatura XMLDSig e validação XSD num serviço local, com certificado de teste | HTML + serviço local | M a G | P1 |
| N3: homologação real | N2 mais envio ao ambiente de homologação da SEFAZ, protocolo de autorização, DANFE, consulta e contingência provocada desligando a rede | HTML + serviço local | G | P1 |

Recomendação: N1 já para as primeiras conversas e N3 antes da rodada formal. “Emitimos NFC-e real em homologação” é uma prova técnica forte. Pré-requisitos do N3: certificado A1 do CNPJ emitente, credenciamento no portal DEC, CSC de homologação e inscrição estadual. Em homologação as notas não têm validade fiscal, então diga isso explicitamente na demonstração.

### 5.6 Riscos e respostas

| Risco | Resposta |
| --- | --- |
| Layout e regras mudam com frequência (notas técnicas) | Assinar o feed de notas técnicas; suíte de testes com casos de rejeição; responsável fiscal no time |
| Reforma Tributária | Manter campos de IBS e CBS no modelo do item (ADR-07); a obrigatoriedade para o Simples está suspensa e sem data, então não é urgência de demonstração |
| Responsabilidade por nota rejeitada ou errada | Plano B com provedor atrás da mesma interface; piloto em uma loja antes de abrir |
| Segurança do certificado e da chave privada | Na demo, certificado de teste ou do CNPJ próprio fora do repositório; em produção, cofre de segredos |
| Regras por UF ao crescer | Webservices, prazos e parâmetros versionados por UF e vigência desde o início |
| Homologação não garante produção | Piloto controlado e monitor de fila fiscal parada (ADR-15) |
| Custo de manter equipe fiscal própria | Levantar cotações reais de provedores e comparar com o custo da equipe antes de levar o número ao investidor; não usar estimativas de memória |

### 5.7 Narrativa para o investidor

O argumento é duplo: controle e margem (sem custo por nota de terceiros, ao custo de manter o emissor) e velocidade de evolução (campos novos e regras fiscais entram sem depender de fornecedor). O contra-argumento honesto é a manutenção contínua; mostre que ela está endereçada pelo adaptador, pelo plano B e pela suíte de testes.

## 6. Grupo D: acabamento da demonstração

- **D1. Modo demonstração (P0, M).** Botão para reiniciar o cenário, cenários guiados e interruptores para provocar situações: queda de rede, rejeição de NFC-e, divergência de conciliação, estoque crítico.
- **D2. Dados de exemplo coerentes (P0, M).** Semente de cerca de 60 dias (ADR-20) cuja história bate com o discurso: faturamento, faixa do Simples, CMV, quebras de caixa.
- **D3. Salvar e carregar cenário (P0, P).** O estado hoje se perde ao recarregar. Gravar um instantâneo em localStorage ou exportar e importar um arquivo JSON resolve a demonstração sem backend.
- **D4. Rótulos de simulação visíveis (P0, P).** Faixa discreta “Ambiente de demonstração” e marcas nas telas que ainda simulam (NFC-e N1, PagBank, iFood).
- **D5. Roteiro de 7 a 10 minutos (P1, P).** Troca de turno, fechamento de conta com NFC-e, conciliação com divergência, importação de XML, DAS e pacote do contador.
- **D6. Telas de arquitetura-alvo e roadmap (P1, P).** Uma tela ou slide mostrando o que é protótipo e o que será construído, para alinhar expectativa.
- **D7. Responsividade para tablet e PDV (P1, M).** Atalhos F2, F4 e F8 funcionando e toque confortável.
- **D8. Desempenho e erros (P0, P).** Console sem erros em todas as telas e renderização rápida com a semente completa.

## 7. Grupo E: pacote do investidor (fora do protótipo)

Não vi pitch deck nem plano financeiro no que foi enviado. Se já existem, ótimo; se não, esta lacuna pesa mais que qualquer item técnico.

- **E1. Validação:** conversas com donos de bar e restaurante, cartas de intenção ou o próprio Carne na Lata como piloto com números reais.
- **E2. Modelo de receita e preço:** por loja, por mês, por nota ou comissão. O documento técnico não define.
- **E3. Concorrência e diferencial:** por que trocar de PDV, ou como integrar a PDVs existentes.
- **E4. Uso dos recursos:** time, prazo e custo por fase (as fases 0 a 6 já existem; faltam durações e valores).
- **E5. Parecer do contador:** uma página validando as premissas tributárias (couvert, ST, gorjeta, segregação do DAS).
- **E6. Riscos e mitigações:** aproveitar a seção 15 do documento técnico.
- **E7. Hipóteses de métricas:** preço médio, churn e custo de aquisição, marcadas como hipóteses.

## 8. Sequência sugerida

As durações são estimativas minhas para uma pessoa dedicada; ajuste ao seu time.

| Onda | Itens | Duração aproximada |
| --- | --- | --- |
| 1 (P0) | A1, A2, A3, A4, A7, A9, A14, A17, B1, B2, NFC-e N1 (com A8), D1, D2, D3, D4, D8 | 3 a 4 semanas |
| 2 (P1) | A5, A6, A10 a A13, A15, A16, B3 a B7, NFC-e N2 e N3, D5 a D7, E1 a E6 | 4 a 6 semanas |
| 3 (P2) | B8 a B10 e refinamentos | conforme tempo |

Dependências: A3 depende de A4; B1 alimenta A14 e B3; A8 depende do módulo fiscal (N1); N3 depende de certificado A1, credenciamento e CSC, que têm prazo de terceiros e devem ser pedidos no início da onda 1.

## 9. Definição de pronto da demonstração

- Console sem erro em todas as telas, com o roteiro rodando três vezes seguidas sem falha.
- Nenhum número fixo sem origem rotulada na tela.
- Todos os documentos de exemplo válidos e o cupom com os dados da empresa.
- NFC-e N1 gerada a cada venda, com chave de acesso correta e rótulo de simulação; N3 funcionando antes da rodada formal.
- Nenhum termo ou tela sugerindo obrigação ou integração que não existe (ECD, EFD, SEFAZ, PagBank, iFood).
- Premissas tributárias revisadas pelo contador, com a economia do DAS apresentada como potencial.
- Cenário salvo e carregável para recuperar a demonstração após qualquer erro.

## 10. Pendências que dependem de contador ou SEFAZ-DF

- Enquadramento e ISS do couvert artístico no DF (ADR-03).
- Lista de NCMs monofásicos e de produtos com ICMS-ST aplicáveis ao cardápio (A14).
- Prazos de contingência, de cancelamento e de inutilização de NFC-e no DF (ADR-05).
- Tratamento da gorjeta e da parcela retida (ADR-17).
- Obrigatoriedade de ECD e EFD para o enquadramento da empresa no DF.
- Requisitos de credenciamento no portal DEC e eventual homologação do software emissor.
- Calendário da Reforma Tributária para o Simples: a obrigatoriedade dos campos de IBS e CBS na NF-e e na NFC-e estava prevista para 2027 e foi suspensa, sem nova data; acompanhar as próximas notas técnicas.

Este documento é uma análise técnica e de produto, não parecer jurídico nem contábil.

## Fontes consultadas

- Requisitos de emissão de NFC-e: material da Oobj sobre credenciamento por estado e boas práticas de emissores; blog da NFe.io sobre CSC; central de ajuda da Alterdata sobre pré-requisitos; fóruns do Projeto ACBr sobre o credenciamento no DF.
- Reforma Tributária nas notas fiscais: nota técnica 2025.002 v1.51 (acompanhamento no fórum do Projeto ACBr) e artigos do Contábeis e do Bling sobre os prazos do Simples.
- EFD para optantes do Simples: respostas da Fazenda de São Paulo e Protocolo ICMS 03/2011; variações estaduais documentadas, por exemplo em Alagoas.

## Apêndice: estado de implementação (protótipo v10.17 em andamento)

| Item | Estado |
| --- | --- |
| A1 | Feito no protótipo: empresa editável com validação CNPJ numérico/alfanumérico e DV de CPF no formulário legado; consultar limites na matriz atual × alvo |
| A2, A3, A4, A7, A8, A9 | Feito (listas de NCM e CSOSN a confirmar com o contador) |
| A14 | Demonstração implementada com evidência B1→B3 e revisão explícita de NCM/CEST; lista fiscal aplicável e tratamento de ST aguardam XML real e contador |
| A16 | Feito: tela Despesas fixas alimenta DRE, Painel Executivo e histórico |
| A17 | Matriz complementar atualizada em docs/estado-atual-e-alvo.md; referência técnica original preservada e versão comentada disponível |
| B1, B2, NFC-e N1 | Feito no cenário demonstrativo: B1 bloqueia divergências entre itens, componentes reconhecidos e total antes de mutar; N1 gera chave de 44 dígitos com DV local. XMLDSig, XSD e SEFAZ seguem fora do protótipo. |
| D1, D2, D3, D4, D8 | D1–D4 implementados; D2 usa totais diários sem vendas individuais. A passagem Chromium de 44 telas pertence à versão histórica de seu relatório. No HTML atual há auditorias DOM e ampla787/787; erros, geometria e overflow atuais ainda exigem revisão renderizada. |
| D5 | Guia atual de 13 passos, três histórias e 510s estimados. As três passagens Chromium preservadas são históricas, com versão e seletores anteriores; não comprovam o ensaio do HTML atual. Percursos funcionais DOM e pareceres estão datados em docs/. Ensaio humano cronometrado e download observado continuam pendentes. |
| D6 | Feito: tela Protótipo × alvo |
| A10, A11, A12, A13 | Feito: serviço de 10% como passivo (2.1.02.02), CMV por natureza, fundo de troco por Bancos e pagamento a fornecedor por Bancos ou Caixa |
| A5 | Feito: taxas editáveis e liquidação do adquirente com tarifa lançada em 3.3.06 (LC-09); a diferença entre tarifa contratada e cobrada fica para a B5 |
| B3 | Feito no protótipo v10.17: nota por produto e impacto estimado no DAS, com valor a validar separado; evidências e sugestões NCM/CEST de compras pendentes aparecem na tela com decisão explícita; dados de entrada não são promovidos a classificação de saída nem alteram o DAS |
| B4 | Feito: simulador com cenários de cadastro e de faturamento, faixas e alertas ao sublimite; o ICMS acima do sublimite não é calculado |
| A6 | Alternativa mínima concluída: política central de arredondamento e rateio em centavos. Estado legado em reais, sem alegar migração integral de produção |
| A15, B5, B7 | Feitos; filtros de período/turno, conciliação auditável e simulador de preços isolado |
| B1/A14 | Feito no protótipo v10.17: guarda local valida chave, parcelas e vencimentos antes de mutar; preserva vencimento no B8; sugestões NCM/CEST são explícitas, identificam a linha, bloqueiam conflito e aparecem também na revisão B3. Associação direta exige nome de item normalizado único; divergências ou nomes duplicados precisam de associação manual. IDs de ação são internos e não incorporam campos externos do XML. NCM/CEST só mudam por ação; CFOP/CSOSN de saída permanecem intocados. Validar regras e vínculo em XMLs reais com contador continua pendente. |
| D7 | Ajustes e verificações Chromium/emulação touch anteriores mantêm a versão de suas evidências (tablet768×1024 e PDV1024×768); a medição histórica de40px não certifica todos os controles do HTML atual. Revisão renderizada atual, dispositivos físicos e ensaio conduzido pelo apresentador continuam pendentes. |
| D6/E2–E7 | Minuta de investidor em docs/pacote-investidor-hipoteses.md e deck editável de 9 slides em material-investidor/Fecho_ERP_pitch_investidor_v1.pptx; preço, prazos e métricas marcados como hipótese, sem alegar validação |
| N2, N3, E1 e E5 reais | Roadmap após captação, conforme escopo esclarecido pelo usuário |
| B6 | Feito: pacote ZIP genérico com índice, orientações, diário, plano, balancete, duas DREs, DAS e segregação, origens do faturamento e relação de NFC-e; integração com sistemas contábeis é roadmap |

### B6 — limites de leitura

- Diário, balancete e DRE contábil usam a competência selecionada no razão. O balancete inclui saldo anterior e somente contas analíticas, sem duplicar grupos.
- DRE gerencial e apoio ao DAS são incluídos somente no mês corrente e usam as contas já existentes no protótipo. Não há apuração histórica. O histórico sintético de 60 dias não possui lançamentos nem notas individuais, por isso as bases gerencial e contábil são distintas.
- NFC-e e vendas sem nota são instantâneos de todo o cenário, independentes da competência. Os registros não possuem data completa confiável para filtragem mensal. Chaves existentes são preservadas, sem gerar novos XML ou autorizações durante a exportação.
- A prévia identifica competência aberta, eventos pendentes, desbalanceamento, contas fora do plano, notas pendentes e cadastro incompleto. Exportar não contabiliza nem fecha o mês.
- Layout CSV genérico UTF-8, separado por ponto e vírgula, decimal vírgula; sem SPED ou integração homologada. ZIP local sem bibliotecas externas.

### Demonstração de Caixa e Conferência — etapa 3

Na tela Caixa, explique o turno e a composição do fundo de R$ 150. Em “Passar o caixa”, conte R$ 140 e retenha R$ 100; a revisão apresenta falta de R$ 10 e recolhimento de R$ 40. Justifique e confirme. Assuma com Renata, conte R$ 100 e marque ciência: as três comandas continuam, identificadas pelo turno de origem. É uma passagem demonstrativa, sem fechamento oficial ou transmissão.

Na Conferência, selecione um fechamento e informe evidências por meio. A decisão de apuração tem motivo e confirmação próprios. A prévia de correção demonstra os efeitos na referência de conferência; original, motivo e estorno continuam consultáveis. A correção não refaz venda, extrato, razão ou gaveta ativa. Mais detalhes em `docs/caixa-ux-2026-10-23.md`.
