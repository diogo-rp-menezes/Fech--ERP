# 05 — Conformidade, decisões e entrega

## Matriz de aplicabilidade

As fontes foram consultadas em 10/11/2026. Cada implantação precisa registrar estabelecimento, jurisdição, regime, canal, período, versão e responsável que confirmou a aplicação. As regras de negócio da demonstração são exemplos. Parecer, contrato, homologação e evidência operacional fecham decisões distintas.

| ID | Tema e incidência | Requisito de produto | Evidência e responsável |
|---|---|---|---|
| RC-01 | NFC-e modelo 65 no DF, quando aplicável | Habilitar emitente e ambiente, controlar chave/série, schema, A1 e parâmetros aplicáveis ao QR. Guardar XML, protocolo e eventos. Tratar contingência e cancelamento conforme a UF e o leiaute | Contador e responsável técnico conferem credenciamento, manual, consulta, rejeição e contingência em homologação. [Receita do DF](https://www.receita.fazenda.df.gov.br/aplicacoes/CartaServicos/servico.cfm?codCategoriaServico=96&codServico=772&codSubCategoria=218&codTipoPessoa=7) · [Notas técnicas NF-e/NFC-e](https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=04BIflQt1aY%3D) |
| RC-02 | NF-e de entrada, classificação e reforma do consumo | Separar situação informada do XML, assinatura/situação na autoridade e recebimento físico. Versionar NCM, CEST, origem, regras de ICMS e IBS/CBS por operação e regime. Tratar CNPJ alfanumérico e chaves pelo leiaute | Contador valida casos por produto, canal e vigência. Assinatura e consulta ao fisco ainda são lacunas da conferência atual. [Classif](https://www.gov.br/receitafederal/pt-br/assuntos/aduana-e-comercio-exterior/classificacao-fiscal-de-mercadorias/download-ncm-nomenclatura-comum-do-mercosul) · [Convênio ICMS 142/18](https://www.confaz.fazenda.gov.br/legislacao/convenios/2018/CV142_18) · [LC 214/2025 atualizada](https://www2.camara.leg.br/legin/fed/leicom/2025/leicomplementar-214-16-janeiro-2025-796905-normaatualizada-pl.pdf) · [Nota técnica do CNPJ alfanumérico](https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=2%2FTP%2FAP+Pb4%3D) |
| RC-03 | Serviço, ISS e NFS-e, quando a natureza exigir | Registrar natureza, município, código, local de incidência e retenção aplicáveis. Encaminhar ao emissor/leiaute da jurisdição | Contador confirma tratamento para cada serviço e couvert, com exemplos e comprovante. [Documentação técnica NFS-e](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual) |
| RC-04 | Simples, PGDAS-D e DEFIS, quando aplicáveis | Preservar RBT12 e origem, regime de reconhecimento, segregações, competência, exceções e vínculo com apuração oficial. Simulador deixa premissas visíveis | Contador compara um período conhecido com a declaração e guarda recibo do canal competente. [Receita Federal — Simples Nacional](https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/cobrancas-e-intimacoes/orientacoes-para-regularizacao-de-pendencias-simples-nacional) |
| RC-05 | Escrituração fiscal e contábil conforme enquadramento | Capturar fatos, documentos, itens, inventários, ajustes e partidas desde a origem. Mapear obrigações e leiaute por estabelecimento e competência. Exportar, validar, retificar e reconciliar | Contador define EFD ICMS/IPI e blocos aplicáveis, EFD-Contribuições, ECD/ECF e demais obrigações. Aprovar arquivos e procedimentos no destino. [Mapa detalhado de SPED](../modelagem-fiscal-sped.md) · [Guia EFD ICMS/IPI](https://www.gov.br/sped/pt-br/assuntos/comunicados/efd-icms-ipi/nova-versao-do-guia-pratico-da-efd-icms-ipi-2) · [Normas específicas CFC](https://cfc.org.br/tecnica/normas-brasileiras-de-contabilidade/normas-especificas/) |
| RC-06 | Pix, cartão, PSP e adquirente | Confirmar pelo provedor autorizado e evidência vinculada ao estabelecimento. Validar retorno e tratar devolução, contestação e resposta perdida. Usar referências e tokenização onde aplicável. Delimitar dados de cartão e escopo PCI | Responsável financeiro e engenharia validam contrato, equipamento, credenciais, integração e responsabilidade PCI com adquirente. [Banco Central — Pix Cobrança](https://www.bcb.gov.br/estabilidadefinanceira/pix-cobranca) · [PCI SSC — terceirização do processamento](https://www.pcisecuritystandards.org/faqs/does-pci-dss-apply-to-merchants-who-outsource-all-payment-processing-operations-and-never-store-process-or-transmit-cardholder-data/) |
| RC-07 | Relação de consumo, oferta, preço e venda eletrônica | Exibir preço total, condições, adicionais e serviço com clareza. Registrar oferta aceita, confirmação e tratamento de cancelamento. Nos canais enquadrados em comércio eletrônico, exibir identificação, atendimento e fluxo de direitos aplicáveis | Operação e jurídico revisam cardápio, QR presencial, marketplace, políticas de cancelamento e diferenciação por meio. [CDC](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm?pkid=QC6bPmLG5f25IwJ1682726400020) · [Decreto 7.962/2013](https://legislacao.presidencia.gov.br/atos/?ano=2013&ato=61ccXTE5ENVpWT68f&numero=7962&tipo=DEC) · [Lei 13.455/2017](https://www2.camara.leg.br/legin/fed/lei/2017/lei-13455-26-junho-2017-785093-publicacaooriginal-153193-pl.html) |
| RC-08 | LGPD e incidentes | Inventariar dados e finalidades, documentar base e papéis, controlar acesso, retenção, exportação, correção e eliminação conforme a classe. Manter resposta a incidente e comunicação quando exigida | Responsável de privacidade valida fluxos de CPF, fiado, marketing, reservas, funcionários e fornecedores, incluindo contratos e incidentes. [LGPD](https://www2.camara.leg.br/legin/fed/lei/2018/lei-13709-14-agosto-2018-787077-normaatualizada-pl.html) · [Regulamento ANPD de incidentes](https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-aprova-o-regulamento-de-comunicacao-de-incidente-de-seguranca) |
| RC-09 | Gorjetas, serviço e folha | Registrar base, colaboradores, política e vigência aprovadas. Manter trilha de distribuição, devolução e exportação, com retenção quando validada para a situação | Contador, folha e jurídico validam convenção/acordo, natureza fiscal e regra de distribuição. Percentuais da demonstração são parâmetros de cenário. [CLT, art. 457](https://www2.camara.leg.br/legin/fed/declei/1940-1949/decreto-lei-5452-1-maio-1943-415500-normaatualizada-pe.html) |
| RC-10 | Acessibilidade dos canais | Aplicar foco visível, teclado, nome acessível, feedback, contraste e reflow em fluxos críticos. Avaliar WCAG 2.2 AA como critério de engenharia | Design, QA e operadores testam em dispositivo e tecnologia assistiva. [LBI, art. 63](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13146.htm?lang=pt) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/) |
| RC-11 | Boas práticas de alimentos e regras sanitárias locais | Quando produção/lotes entrarem no escopo, registrar validade, lote, insumos, descarte, destino e evidências conforme processo validado. Confirmar informação de ingredientes e alergênicos pelo tipo de oferta | Operação e responsável sanitário definem rotinas, legislação local e campos úteis. O licenciamento e a inspeção são da operação do estabelecimento. [Anvisa — controle sanitário](https://www.gov.br/anvisa/pt-br/assuntos/alimentos/controle-sanitario/) · [RDC 216/2004](https://bvsms.saude.gov.br/bvs/saudelegis/anvisa/2004/res0216_15_09_2004.html) |
| RC-12 | Execução musical pública, couvert e termos de canal | Se habilitado, registrar repertório, moderação e oferta de couvert separada. Validar direitos da operação e termos de plataformas antes de usar conteúdo externo | Estabelecimento e jurídico conferem direitos, contratação e comunicação ao consumidor. [Lei 9.610/1998, art. 68](https://www.planalto.gov.br/ccivil_03/leis/l9610.htm?rel=outbound) |

## Rastreabilidade dos controles

O caso de uso aponta para seu ensaio de aceite pelo mesmo número. A tabela agrupa casos prioritários por controle. A evidência de entrega deve incluir também as dependências e os casos adjacentes afetados.

| Controle | Casos a verificar | Evidência complementar |
|---|---|---|
| RC-01 e RC-02 · Documento e mercadoria | UC-10, UC-11, UC-12 | Casos fiscais revisados por contexto, fonte e vigência. Protocolo e retorno da autoridade em homologação, quando aplicável |
| RC-03 a RC-05 · Serviço, apuração e escriturações | UC-12, UC-13, UC-16, UC-17 | Mapa por obrigação, versão de leiaute, reconciliação, erros/retificação e comprovante do responsável |
| RC-06 · Pagamentos | UC-05, UC-07, UC-09 | Homologação de perda de resposta, autenticação, divergência, devolução, conciliação e delimitação PCI |
| RC-07 · Oferta e consumo | UC-05, UC-18, UC-19, UC-21, UC-23 | Versão da oferta, preço total, confirmação, alteração e atendimento ao consumidor por canal |
| RC-08 · Privacidade | UC-01, UC-08, UC-18, UC-20, UC-22, UC-23, UC-28 | Inventário, acessos negativos, prazo por classe e ensaio de incidente. Ver RNF-05 e RNF-09 |
| RC-09 · Gorjeta e folha | UC-05, UC-07, UC-17 | Regra vigente, soma preservada, devolução e relatório conferido pelo responsável |
| RC-10 · Acessibilidade | UC-02, UC-03, UC-05, UC-08, UC-18, UC-25 | Aceite manual de teclado, leitor de tela e toque. Ver RNF-06 e RNF-10 |
| RC-11 · Alimentos | UC-04, UC-10, UC-14, UC-18 | Registro de recebimento/lote, descarte, rotulagem aplicável e recuperação do vínculo |
| RC-12 · Música e couvert | UC-17, UC-18, UC-22 | Aprovação do estabelecimento, direitos, comunicação ao consumidor e trilha de moderação |

## Sequência de entrega e evidência

| Fase | Pacotes e dependências | Aceite |
|---|---|---|
| H0 | Consolidar fonte e versão reproduzível. Validar salão, KDS, recebimento, caixa, fiado, estoque, carga, permissões e restauração. Definir loja, equipamentos, emissor, suporte e destino de backup | Build em checkout identificado, concorrência e retry, ensaio em dois terminais, corte de WAN, restauração em outro equipamento, dois turnos em modo sombra e dez dias acompanhados |
| H1 | Perfis fiscais e regras de saída, recebimento físico e exceções pós-fechamento. PIX C6 Empresas como hipótese de primeira homologação conforme acesso contratado, NFC-e DF em trilha independente | Casos reais anonimizados ou fictícios validados, reconciliação física e financeira, sandbox com estados desconhecidos e homologação com protocolo quando aplicável |
| H2 | Fornecedores, contas a pagar, conciliação, custos, lotes, tesouraria, indicadores, contabilidade e pacote fiscal | Contagem física, extrato, documentos, balancete e competência com valores reconciliados e responsável identificado |
| H3 | App QR, delivery, reservas/fila, fidelidade, horário, palco e TV | Teste de isolamento de sessão, concorrência, fluxo do consumidor, uso com acessibilidade e canais contratados |
| H4 | Multiunidade e consolidação após medida de carga e decisão de isolamento | Sem acesso cruzado. Transferências e consolidação idempotentes. Restauração e observabilidade por unidade |

## Riscos e decisões em aberto

| ID | Risco ou questão | Decisão e prova de encerramento |
|---|---|---|
| D-01 | Loja, turnos, equipamentos e suporte do piloto | Nomear responsáveis e registrar inventário de dispositivos, impressoras, PSP, emissor, volume e procedimentos |
| D-02 | Correção pós-fechamento e fiado já recebido | Modelar eventos compensatórios por cenário e validar com caixa/contador antes de implementar |
| D-03 | Regras fiscais sem contexto suficiente | Registrar operação, regime, CFOP/CST/CSOSN/cClassTrib, serviço, contingência e vigências em casos assinados pelo responsável |
| D-04 | Efeito externo confirmado com resposta perdida | Homologar identidade, consulta, deduplicação, devolução e exceções antes de ativar |
| D-05 | Estoque/custo ou contas a pagar com duplicidade | Definir momento do recebimento, alocação de custos, devolução, unidade, corte e vínculo da parcela |
| D-06 | Base de métricas inconciliável | Aprovar dicionário com fórmula, origem, corte, cobertura e reconciliação por indicador |
| D-07 | Privacidade, cobrança e gorjeta variam por operação | Aprovar finalidades e prazos, política de crédito, acordo e responsabilidades por estabelecimento |
| D-08 | Perda de disco, rede local ou certificado TLS | Ensaiar restauração, nome local e distribuição de confiança. Medir perda, tempo e comunicação |
| D-09 | Expansão de módulos antes de consolidar fonte e teste | Fechar versão candidata e registrar lacunas com IDs. Vincular cada mudança a caso de uso, risco e resultado |
| D-10 | Lançamento de canal e multiunidade amplia superfície | ADR por canal, controle de acesso/contrato, aceite público e dimensionamento medido |

## Roteiro de verificação por mudança

1. Identificar CAP, UC, AC e controles RC/RNF afetados. Registrar ator, versão e estado anterior com exemplo de loja.
2. Testar regra e transição com casos normais, borda, versão concorrente, perda de resposta e negação de papel. Conferir efeitos cruzados em estoque, caixa, fiscal e auditoria.
3. Exercitar interface, retorno de foco, tamanho de terminal e leitura do erro. Usar dados fictícios ou anonimizados e banco de teste.
4. Para integração, simular a falha, validar sandbox e homologar ambiente, contrato e formatos com o responsável. Guardar só evidências permitidas.
5. Validar build, migração e recuperação. Em campo, registrar equipamento, versão, início/fim, resultado, desvios e responsável.
6. Atualizar matriz somente após evidência. Mudança de escopo recebe decisão, motivo, impacto e identificação das capacidades preservadas ou retiradas.

**Registro mínimo de aceite:** CAP/UC/AC, versão de código e esquema, loja/ambiente, pré-condições, dados de teste, passos, esperado, resultado observado, evidência, responsável, data e pendências. Teste de código, ensaio operacional e homologação externa ficam identificados no registro.
