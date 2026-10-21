# Fechô ERP v10.3: Grupo A (correções de consistência)

Base: v10.2. Arquivo único, abre direto no navegador.

| ID | Estado | O que mudou |
| --- | --- | --- |
| A1 | Já existia | CPF/CNPJ com dígito verificador já validava em clientes e fornecedores. Falta o cadastro da empresa (não há tela de edição). |
| A2 | Feito | CPFs e CNPJ da empresa de exemplo agora são válidos. O cupom lê razão social e CNPJ de `S.emp`. |
| A3 | Feito | Provisão do DAS usa a alíquota efetiva da faixa (não mais 6% fixo) e lança em 4.2.01, dedução da receita. A conta 3.3.07 foi removida. DRE ajustada. |
| A4 | Feito | RBT12 e faturamento do mês = saldo inicial editável + vendas do sistema, com a origem escrita na tela. Limitação: as vendas não têm data, então todas contam como do mês corrente. |
| A7 | Feito | Removidas as definições antigas de `adv`, `delCp`, `closeM` e `cfOpen`. |
| A8 | Pendente | Depende do módulo NFC-e N1 (seção 5.5 do roteiro). |
| A9 | Feito | "SPED/ECD/EFD" virou "Exportação ao contador (layout ilustrativo)", com aviso sobre escopo e dispensa de EFD no Simples. |
| A14 | Feito | Prefixos de NCM monofásico e CSOSN de ST são parâmetros editáveis. Alerta de cadastro fiscal incompleto (NCM, CFOP, CSOSN, CEST). Lista inicial 2203, 2202, 2201 a confirmar com o contador. |
| A17 | Parcial | Faixa "Ambiente de demonstração" no topo. A tabela "estado atual × alvo" no documento técnico não foi tocada. |

Verificação: sintaxe dos 9 blocos de script, 35 telas renderizadas sem erro em jsdom, documentos validados por dígito verificador. Não testei em navegador real.

# v10.4: Grupo B, itens P0

| ID | Estado | O que mudou |
| --- | --- | --- |
| B2 | Feito | Nova tela **Painel do Dono** (menu Gestão): vendas, ticket, CMV e margem bruta, caixa em dinheiro (conta 1.1.01.01), DAS provisionado, checklist de fechamento (turnos, NFC-e, conciliação) com atalho para cada tela, botão "Fechar o dia" (bloqueia com pendências) e alertas prioritários. Cada número traz a origem. |
| B1 | Feito | **Importar XML de NF-e de compra** em Fornecedores e Compras: leitura local com DOMParser, prévia antes de confirmar, cria ou atualiza insumos (estoque e custo médio ponderado), gera contas a pagar pelas duplicatas, cadastra o fornecedor se novo (valida o CNPJ), lê NCM, CEST, CFOP e CSOSN e marca ICMS-ST retido (CSOSN 500). Bloqueia reimportação da mesma chave. Há um XML de exemplo embutido. |

Limitações: a quantidade da nota é tratada como unidade de uso do insumo (sem conversão por embalagem); o ST retido é só sinalizado, ainda não alimenta a tabela de CSOSN do DAS (A14); o casamento com insumos é por nome ou código.
Verificação: 9 blocos de script sem erro de sintaxe, 36 telas renderizadas e fluxo de importação completo testados em jsdom. Não testei em navegador real nem com XML real de fornecedor.

# v10.5: NFC-e N1 e A8

| ID | Estado | O que mudou |
| --- | --- | --- |
| NFC-e N1 | Feito | Cada NFC-e gera XML do modelo 65 (emitente, itens com NCM/CEST/CFOP/CSOSN, ICMSSN102 ou 500, PIS/COFINS CST 49, totais, pagamentos), chave de acesso de 44 dígitos com DV módulo 11 (tpEmis 9 em contingência), validações locais e DANFE com QR Code ilustrativo. Tela Fiscal ganhou o botão "XML e DANFE". |
| A8 | Feito | Fechar a conta no PDV emite a NFC-e automaticamente (autorizada, contingência ou rejeitada pela validação fiscal). |

Rótulos de simulação: assinatura XMLDSig e autorização SEFAZ aparecem como simuladas, ambiente fictício sem validade fiscal; o QR Code é ilustrativo e não escaneável; XML sem validação XSD (previsto no N2). Documentos históricos (1201 a 1203) são gerados sob demanda com 1 unidade por item.
Verificação em jsdom: DV recalculado de forma independente, XML bem formado, fechamento de conta via `pay()` (campos de pagamento simulados) gerou a NFC-e, 36 telas sem erro. Não testei em navegador real.

# v10.6: D1 (modo demonstração) e D3 (salvar e carregar cenário)

| ID | Estado | O que mudou |
| --- | --- | --- |
| D3 | Feito | Salvar no navegador (localStorage), carregar, baixar e importar cenário em arquivo JSON, com validação do arquivo. Os parâmetros do DAS (saldo inicial de RBT12 e mês, listas de NCM monofásico e ST) entram no cenário. |
| D1 | Feito | Tela **Modo Demonstração** (topo do menu): reiniciar cenário (também no link da faixa superior), interruptores para queda de rede, rejeição de NFC-e (liga e desliga), divergência de conciliação e estoque crítico, e roteiro de 8 passos com atalhos. |
| D4 | Parcial | Faixa "Ambiente de demonstração" em todas as telas; rótulos de simulação específicos por tela (PagBank, iFood) ainda não. |
| D2, D8 | Pendente | Semente de 60 dias; D8 só verificado em jsdom. |

Verificação em jsdom: reset devolve o estado inicial, salvar e carregar preservam os campos do DAS, arquivos inválidos são recusados, 37 telas sem erro. localStorage e download de arquivo não foram exercitados em navegador real (jsdom sem URL não oferece localStorage).

# v10.7: D2 (histórico de 60 dias) e D4 (rótulos de simulação)

| ID | Estado | O que mudou |
| --- | --- | --- |
| D2 | Feito, com limite | Histórico sintético de 60 dias (semente fixa, terminando ontem), em totais diários: vendas, mix, faturamento, CMV, formas de pagamento e quebra de caixa. História: restaurante de porte médio, cerca de R$ 115 mil/mês, ticket perto de R$ 92, CMV perto de 33%, 4ª faixa do Simples. RBT12 = saldo anterior (R$ 1.018.000, editável) + histórico + vendas de hoje; o mês passa a somar o histórico do mês corrente (saldo inicial do mês em zero). Nova tela **Histórico de 60 dias** (menu Gestão): KPIs, gráfico diário, média por dia da semana. Atalho como passo 9 do roteiro. |
| D4 | Feito | Aviso de simulação nas telas de Conciliação (PagBank/OFX) e Delivery (iFood). |
| D8 | Pendente | Console sem erro ainda só verificado em jsdom. |

Limites: o histórico não gera vendas individuais, NFC-e nem lançamentos contábeis, então DRE, Painel do Dono, curva ABC e razão continuam refletindo só as vendas do dia. Cenários salvos na v10.6 (sem histórico) carregam com histórico vazio e mantêm seus próprios saldos. Se o dia de hoje for início de mês, o faturamento do mês aparece baixo, porque soma só os dias já passados.

# v10.8: histórico de 60 dias nos relatórios

| ID | Estado | O que mudou |
| --- | --- | --- |
| D2 (ampliação) | Feito, com limite | DRE e Curva ABC (Gestão), relatório de ABC, DRE do relatório e apuração do Simples passam a usar o histórico de 60 dias somado às vendas de hoje (nova função `finH`). Despesas fixas do histórico = parâmetros mensais ÷ 30 × dias, mais R$ 800 do dia. O Painel do Dono segue diário e ganhou um bloco "Últimos 60 dias" com atalho. Caixa, gorjeta, CMV real x teórico e perdas continuam só com as vendas do dia. |

Limites: o razão contábil e a exportação ao contador não recebem lançamentos do histórico; NFC-e e conciliação também não. Cenários da v10.6 sem histórico seguem como antes.
Verificação: apenas sintaxe dos blocos de script. Não renderizei as telas alteradas.

Correção da v10.8: `finH`, `hdTot`, `hdMes` e `hdFx` passaram para o primeiro script (eram chamadas antes de existirem) e a tela do histórico usa `pp` no lugar de `pc`. Verificação: as 38 telas foram chamadas em um DOM simulado (sem erro de execução e sem "NaN" ou "undefined" no HTML); RBT12 de R$ 1.245.832, 4ª faixa, alíquota efetiva de 8,9%. Ainda sem teste em navegador real.

# v10.9: nome Fechô ERP, A16, D6

| ID | Estado | O que mudou |
| --- | --- | --- |
| Nome | Feito | "Carne na Lata" como nome do sistema virou "Fechô ERP" no aplicativo do cliente, no painel de TV e nos dois documentos. Foram mantidos o prato "Porção Carne na Lata", a razão social do restaurante de exemplo (S.emp) e a menção ao restaurante como piloto (E1). |
| A16 | Feito | Tela **Despesas fixas** (Cadastros): editar, incluir e remover; a folha não pode ser removida. Entra no cenário salvo. |
| D6 (e parte da A17) | Feito | Tela **Protótipo × alvo** (Gestão) e passo 10 do roteiro. |

# v10.10: A10 a A13 (razão contábil)

| ID | Estado | O que mudou |
| --- | --- | --- |
| A10 | Feito | O serviço de 10% (valor pago acima dos itens menos desconto) vai para a nova conta 2.1.02.02 Gorjetas a repassar, e não para a receita. A provisão do DAS passa a incidir só sobre a receita, sem o serviço. |
| A11 | Feito | CMV da venda separado por natureza: 3.1.01 (cozinha) ou 3.1.02 (bar), contra 1.1.04.01 (matéria-prima) ou 1.1.04.03 (revenda, quando a ficha é "Revenda"). 3.1.03 Embalagens ainda não é usada. |
| A12 | Feito | Cada abertura de turno lança o fundo de troco como transferência de Bancos (1.1.01.02) para Caixa geral (1.1.01.01). |
| A13 | Feito | "Pagar" na conta a pagar pergunta a forma: Bancos (PIX ou transferência) ou Caixa geral (dinheiro). |

Limites: o pagamento em dinheiro não baixa a gaveta física do caixa (S.din) e fica desabilitado quando a gaveta não cobre o valor. A contabilização continua pelo botão de eventos pendentes, como antes. Lançamentos já feitos antes da v10.10 em cenários salvos não são reclassificados.
Verificação em DOM simulado: 40 telas sem erro; venda com serviço de R$ 3,40 foi para 2.1.02.02; CMV dividido entre 3.1.01 e 3.1.02; pagamento em dinheiro creditou 1.1.01.01; nenhum lançamento desbalanceado. Sem teste em navegador real.

# v10.11: tela contábil antiga fora do menu

A tela "Contabilidade Integrada" (diário simplificado, lógica anterior ao razão novo) saiu do menu e do atalho de módulos, que agora aponta para "Contabilidade e exportação" (razão, balancete e pacote ao contador). Motivo: ela ainda tratava o serviço de 10% como receita e o CMV em linha única, contradizendo a tela nova. O código permanece no arquivo, sem acesso pela interface. Verificação: 39 telas acessíveis no DOM simulado sem erro (a antiga continua chamável por código).

# v10.12: A5 (taxas de adquirência editáveis)

| ID | Estado | O que mudou |
| --- | --- | --- |
| A5 | Parcial | Tela **Taxas de adquirência** (Cadastros): percentuais de PIX (1%) e cartão (2,5%) editáveis, em `S.TX`, salvos no cenário. Substituem as constantes em DRE, Painel Executivo, histórico de 60 dias, relatório de formas de pagamento, fluxo de caixa projetado e conciliação. Falta reconhecer a tarifa real na liquidação (LC-09), com extrato simulado. |

Verificação em DOM simulado: 41 telas sem erro; mudar cartão para 3,5% e PIX para 0,5% alterou as taxas do período e os rótulos do fluxo de caixa; reiniciar o cenário devolveu 2,5%.

# v10.13: A5 fechado (liquidação do adquirente com tarifa)

| ID | Estado | O que mudou |
| --- | --- | --- |
| A5 | Feito | Na tela de Conciliação, novo bloco **Liquidação do adquirente (extrato simulado)**: lista os recebimentos conciliados, com bruto, tarifa (pelos percentuais da tela Taxas de adquirência) e líquido. "Liquidar e contabilizar" lança, por recebimento, débito em Bancos (líquido) e em 3.3.06 Tarifas de adquirentes, contra crédito em 1.1.01.03 Adquirentes a receber (LC-09). Divergentes e órfãos não liquidam. Sem duplicidade em novo clique. |

Limites: a tarifa liquidada é a parametrizada (não há diferença entre tarifa contratada e cobrada, prevista na B5); prazos simplificados, com repasse imediato; o fluxo de caixa projetado ainda trata o líquido já liquidado como saldo de qualquer forma.
Verificação em DOM simulado: 41 telas sem erro; na liquidação do cenário inicial, adquirentes a receber foi a zero, tarifas somaram R$ 6,75, Bancos subiu R$ 335,25 e nenhum lançamento ficou desbalanceado.

# v10.14: B3 (saúde fiscal do cadastro)

| ID | Estado | O que mudou |
| --- | --- | --- |
| B3 | Feito | Nova tela **Saúde fiscal do cadastro** (Retaguarda, após Tributos; visível também ao perfil Contador). Cada produto ativo recebe nota de 0 a 100: NCM com 8 dígitos (25), CFOP (15), CSOSN (15), CEST quando o CSOSN é 500 (15), CFOP coerente com o CSOSN (10), coerência com a categoria (10) e igualdade com a ficha técnica (10). A nota geral é ponderada pela receita. O impacto em reais usa a mesma conta da tela de Tributos (faixa, alíquota efetiva, participação do produto na receita, listas de NCM monofásico e CSOSN de ST). Separa três valores: economia potencial de alta confiança (categoria de referência não atendida), valor a validar com o contador (ficha técnica diverge do produto) e redução do DAS que depende de corrigir o cadastro (CEST ou CFOP ausentes). Botão "Corrigir" abre a parametrização fiscal já existente. |
| B3 (ligações) | Feito | Alerta no Radar do Gerente quando há pendência; linha com a nota na tela de Tributos; provocação **Cadastro fiscal sem ST na cerveja** no Modo Demonstração; novo passo 7 no roteiro, que passa a ter 11 passos. |

Regras de referência (a confirmar com o contador): Cervejas e Chopp esperam NCM do grupo 2203 e CSOSN 500; Sem álcool espera NCM do grupo 2201 ou 2202, sem exigir ST. Serviços (Couvert) ficam fora da nota, porque NCM não se aplica; o enquadramento depende do contador (ADR-03).

Dados de exemplo ajustados: o padrão de CFOP das fichas técnicas passou de 5.102 para 5.101 (produção própria), e o NCM da ficha do Torresmo passou de 1601.00.00 para 1602.49.00, igual ao do produto. Antes, a nova tela marcava os dois pratos como divergentes só por causa desses valores. A ficha da Caipirinha (CSOSN 500, CFOP 5.405) continua diferente do produto (CSOSN 102) de propósito: aparece como a validar, sem entrar na economia.

Limites: compras com ST retido no XML (B1) ainda não são cruzadas com o produto vendido; o NCM só é checado por tamanho, sem tabela oficial; a economia é potencial e depende de o código fiscal estar correto; não há correção em lote, cada produto é corrigido pela tela existente.
Verificação: no DOM simulado, 41 telas sem erro; no cenário inicial, nota 98, com uma única pendência (Caipirinha, R$ 493,21/mês a validar); com a cerveja sem ST, economia potencial de R$ 535,47/mês, igual à variação real do DAS com segregação na tela de Tributos ao corrigir; CEST ausente na cerveja mostra R$ 783,23/mês de redução em risco; NCM ausente na cerveja mostra R$ 247,76/mês. Em Chromium real, as 41 telas percorridas sem erro de execução e a nova tela renderizada e inspecionada em captura.

# v10.15: B4 (simulador do DAS com cenários)

| ID | Estado | O que mudou |
| --- | --- | --- |
| B4 | Feito | Nova tela **Simulador do DAS** (Retaguarda, após Saúde fiscal; visível também ao perfil Contador). Três blocos: (1) "E se eu corrigir o cadastro?", com o DAS atual, corrigindo só o de alta confiança e corrigindo tudo, com diferença por mês e por ano; (2) "E se o faturamento mudar?", com variação percentual, meses à frente e escolha do estado do cadastro, comparando RBT12, faixa, alíquota efetiva, DAS sem e com segregação e uso do sublimite e do teto, com curva da alíquota efetiva por RBT12; (3) tabela das seis faixas do Anexo I, com quanto falta e em quantos meses o cenário cruza cada uma. Alertas aos 80% do sublimite de R$ 3,6 mi e ao ultrapassá-lo, na tela e no Radar do Gerente. |
| B4 (ligações) | Feito | Provocação **RBT12 perto do sublimite** no Modo Demonstração (leva o RBT12 a cerca de R$ 2,95 mi e restaura); novo passo 8 no roteiro, que passa a ter 12 passos. A B3 passou a expor, por produto, o cadastro atual e o corrigido, usados pelo simulador. |

Como projeta: o faturamento do mês é o da tela de Tributos, multiplicado pela variação. O RBT12 projetado cresce linearmente a partir da média mensal do próprio RBT12: RBT12 × (1 + variação × meses ÷ 12). Não há sazonalidade.

Limites: o faturamento do mês da tela de Tributos ainda é parcial, e o simulador usa o mesmo número para manter os valores iguais entre as telas; acima do sublimite de R$ 3,6 mi o ICMS sai do DAS e o simulador não calcula esse valor (a curva cai nessa faixa por isso); o "a validar" pode aumentar o DAS se a ficha técnica estiver errada; não há persistência dos parâmetros do cenário, que voltam ao padrão ao reiniciar ou carregar um cenário.
Verificação: no DOM simulado, 42 telas sem erro; a linha "Hoje" do simulador é igual à da tela de Tributos (DAS com segregação R$ 5.440,41, DAS sem segregação R$ 7.007,65, economia R$ 1.567,25); corrigir a cerveja sem ST dá R$ 535,47/mês, igual à B3 e à variação real do DAS; "corrigindo tudo" é igual a alta confiança mais a validar (R$ 1.028,68); +30% em 12 meses dá exatamente RBT12 × 1,3; limites dos campos respeitados; provocação do sublimite aciona os alertas e a restauração e o reinício a desfazem. Em Chromium real, as 42 telas percorridas sem erro de execução e a nova tela inspecionada em captura.


# v10.16: B6 (pacote do contador)

| Item | Estado | Entrega |
| --- | --- | --- |
| B6 | Feito | Pacote ZIP local com 13 arquivos no mês corrente: LEIA-ME.txt, indice.csv, plano_contas.csv, diario.csv, balancete.csv, dre_contabil.csv, dre_gerencial.csv, apoio_das.csv, segregacao_das.csv, origens_faturamento.csv, nfce_cenario.csv, vendas_sem_nfce_cenario.csv e conferencias.csv. |
| Acesso | Feito | Botão na Contabilidade e exportação, na aba Exportação ao contador e na Central de Relatórios. Acessível aos perfis Gerente e Contador. Os CSVs individuais dos relatórios continuam disponíveis; o antigo download múltiplo foi substituído pela prévia do ZIP. |
| D5 | Parcial | Passo 9 agora demonstra o pacote do contador. O roteiro continua em 12 passos; ainda falta explicitar a troca de turno. |
| D6 | Atualizado | Tela Protótipo × alvo distingue o ZIP entregue da integração futura com sistemas contábeis do mercado. |

**Bases e formato.** Diário, balancete e DRE contábil usam a competência escolhida e reutilizam sal() e dre(). O balancete tem saldo anterior e somente contas analíticas. A DRE gerencial segue a mesma conta do relatório mensal; o DAS e a segregação reutilizam xTax(), igual à tela Tributos. A origem do faturamento aparece em arquivo separado. CSVs com BOM UTF-8, CRLF, ponto e vírgula, decimal vírgula, valores sem R$ ou agrupador, cabeçalhos estáveis e textos escapados. Valores negativos continuam numéricos; textos que podem ser interpretados como fórmulas recebem apóstrofo de proteção. Importar códigos e chaves como texto para preservar zeros e dígitos.

**Conferências.** A prévia e o arquivo conferencias.csv mostram débitos/créditos, lançamentos desbalanceados, contas ausentes do plano analítico, eventos a contabilizar, período aberto/fechado, cadastro fiscal incompleto e pendências de NFC-e. A exportação não contabiliza eventos, não fecha períodos e não modifica os cadastros; registra a geração na auditoria.

**Limites.** DRE gerencial e apoio ao DAS só existem para o mês corrente; competências anteriores geram 9 arquivos e registram a omissão dos quatro arquivos gerenciais/tributários. Histórico sintético e premissas não possuem contrapartida integral no razão. NFC-e e vendas sem nota retratam todo o cenário, sem filtro mensal, pois não há data completa confiável nesses registros. Não são exportados XML ou DANFE; chaves existentes são preservadas, sem criar documentos. NFC-e N1 é simulada e sem validade fiscal. Apuração fiscal e classificação dos itens continuam sujeitas à validação do contador. Sem integração com sistemas contábeis, sem envio ao governo e sem SPED. Os 18 relatórios gerais não estão todos dentro do ZIP: continuam disponíveis individualmente na Central; a B6 reúne os arquivos de apoio contábil/fiscal descritos acima.

**Correção de inicialização.** O HTML anterior terminava as extensões sem render() final: o primeiro menu e os números ficavam desatualizados até o primeiro clique. A v10.16 atualiza a tela após registrar todas as extensões e corrige o título do navegador para v10.16.

**Validação em 21/10/2026.** Navegador do Codex: 42 telas percorridas, sem erros capturados de execução; pacote baixado pela interface; CRC de todos os membros conferido por leitor ZIP independente. Outubro: 13 arquivos, débitos = créditos = R$ 41.747,13; DRE contábil = −R$ 40.277,13; DRE gerencial = −R$ 7.405,22; DAS sem segregação = R$ 7.007,65 e com segregação = R$ 5.440,41. Setembro: 9 arquivos, débitos = créditos = R$ 85.000,00. Acesso no perfil Contador conferido. Teste automatizado sem dependências verifica saldos anteriores, filtro mensal, bases históricas, idempotência, estornos, desbalanceamento, vazio, perfis, CSV seguro e números negativos; ZIP com nome/conteúdo Unicode também validado.

Próximos itens de implementação da Onda 2: A6, A15, B5 e B7, além das pendências externas e documentais já registradas.


# v10.17 em andamento — consistência e roteiro de demonstração

- A1: cadastro Empresa e Filial exclusivo do Gerente, CNPJ numérico e alfanumérico (DV local), referência preservada em S.emp; emitente não suportado pelo N1 é bloqueado explicitamente.
- A6: Money centraliza conversão em centavos e arredondamento simétrico, com rateio cujo resto vai ao maior item (ADR-08). O estado legado permanece em reais por compatibilidade; isso atende a alternativa mínima do roteiro, não à migração integral de produção.
- A3/A4/A10: receita líquida de desconto sem gorjeta; participações somam 100%; provisão por venda usa a classificação vigente ao contabilizar e a mesma fórmula de segregação da apuração. Eventos já contabilizados são preservados.
- Preço/custo da venda e distribuição da receita sintética ficam congelados no cenário; alterar produto não recalcula o passado. Preço unitário é normalizado a centavos.
- Eventos contábeis da venda, CMV e DAS têm chaves independentes para permitir recuperar uma falha parcial. Recebimento divergente continua visível como evento pendente.
- Delivery: bruto em recebível de marketplace (subconta 1.1.01.04), comissão separada em 3.3.09 conforme LC-24, sem misturar tarifa de adquirente.
- Gorjeta: rateio usa o serviço detalhado efetivamente arrecadado; conserva centavos, impede repetição e gera LC-23 em memória (gorjeta para salários e encargos), sem pagamento nem integração com folha.
- A13: pagamento em dinheiro reduz a gaveta e registra a saída; não se repete no segundo clique.
- Datas novas de venda seguem a data operacional do turno; apresentação usa America/Sao_Paulo.
- D5: roteiro de 13 passos, com troca de turno e pacote do contador; o primeiro botão abre o fluxo real de passagem.
- A17: documentação técnica recebida pelo usuário preservada sem alterações em docs/referencias e matriz complementar atual × alvo em docs/estado-atual-e-alvo.md. Passagens históricas da especificação não foram reproduzidas como comportamento atual.

Verificações desta etapa: 16 testes Node passaram (incluindo 2.003 rateios de propriedade), além do módulo A1 isolado. No navegador, troca de turno preservou as três comandas, abertura assistida funcionou e conta com desconto/serviço foi paga em dinheiro + PIX; evidência em validacao/v17-pagamento-misto.png. A validação final integral e os diferenciais restantes continuam em andamento.
