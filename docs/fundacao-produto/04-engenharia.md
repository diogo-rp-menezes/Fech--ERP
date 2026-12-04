# 04 — Modelo de domínio e engenharia

## Estrutura e autoridade

O MVP usa React/TypeScript no terminal, Electron como cliente desktop, Fastify como servidor local e PostgreSQL como fonte autoritativa. O servidor valida sessão e papel, executa comandos em transação, guarda identidade e resultado e publica invalidação depois do commit. Os clientes recuperam o estado autorizado. [ADR de autoridade local](../adr/021-operacao-local.md) · [ADR do cliente Electron](../adr/022-cliente-electron.md)

| Domínio | Responsabilidade e dados próprios | Fronteira |
|---|---|---|
| Identidade e operação local | Usuário, papel, terminal, sessão, loja, comandos e auditoria | Autorização em cada operação. O painel público consome projeção limitada |
| Atendimento e produção | Mesa, visita, comanda, pedido e ticket por estação | Recebe preço/catalogação, solicita consumo e entrega fatos ao fechamento |
| Catálogo e estoque | Mercadoria, unidade, preço, receita, conversão, saldo, movimento e lote | Fonte das descrições e quantidades. Envio/venda usam snapshots |
| Vendas, crédito e caixa | Venda, recebimentos, troco, turnos, títulos e ajustes | Mantém efeitos locais e identidade das referências externas |
| Compras e fiscal | Fornecedor, XML, conferência, recebimento, perfil fiscal e documento | Aprovação de ficha, confirmação física e autorização fiscal são decisões distintas |
| Tesouraria e contabilidade | Conta, título, liquidação, conciliação, partida e competência | Deriva posições de eventos, conserva versões, documentos e evidências |
| Canais e gestão | Reservas, app, marketplace, fidelidade, música, relatórios e alertas | Usa contratos autorizados. Projeções e simulações têm bases próprias |

Uma operação multiunidade depende de ADR específico sobre escopo e replicação. O piloto mantém uma loja por banco. Canal externo futuro recebe e armazena o evento autenticado sem exigir acesso direto de terceiros à LAN, ao PostgreSQL ou à sessão de operador. O servidor local continua a autoridade da operação do piloto.

## Dicionário de dados proposto

`uuid` é identidade interna, `idExt` é texto preservando zeros à esquerda, `¢` é inteiro de centavos e `dec` é decimal exato. Toda entidade mutável inclui versão. Eventos, snapshots e decisões são registros com origem e instante. Campos de destino complementam o esquema existente, que inclui colunas JSON para snapshots e linhas.

| Entidade | Atributos essenciais | Relação, integridade e privacidade |
|---|---|---|
| Estabelecimento | uuid, CNPJ, IE, inscrição municipal, razão, endereço, UF, município, fuso, CRT, vigências, emitente | Cadastro e regime versionados. CNPJ como texto, com DV e suporte alfanumérico quando o leiaute exigir |
| Usuário, papel, terminal e sessão | uuid, login, nome, situação, hash Argon2id, papel, escopo, terminal, expiração, revogação | Sessão e vínculo com terminal revogáveis. Segredos separados de auditoria e exportação |
| Mesa, visita e comanda | uuid, número por loja, capacidade, visita, estado, comanda, nome avulso opcional, cliente, abertura, turno, revisão | Mesa pode ter várias comandas. Visita delimita QR e acesso. Histórico de transferência preserva itens |
| Produto, categoria e preço | uuid, código comercial, nome, categoria, tipo, unidade, estação, ativo, mínimos, custo/valor em ¢, regra e vigência | Código único no escopo. Nome e classificação comercial/fiscal têm finalidades distintas |
| Ficha e componente | uuid, versão, produto, insumo, quantidade dec, unidade, fator, rendimento e perdas previstas | Ficha simples MVP. Aninhamento futuro requer detectar ciclo e resolver a versão consumida |
| Movimento, inventário e lote | uuid, item, local, qtd dec assinada, custo ¢, origem, motivo, instante, lote/validade, corte, contagem e aprovação | Estoque real derivável. Um efeito por evento. Lote liga insumos e produto. Contagem preserva corte e diferença |
| Pedido, item e ticket | uuid, comanda, canal, idExt, estação, qtd dec, nota, snapshots de preço/descrição/ficha, timestamps e status | Envio cria tickets por estação. Observações respeitam finalidade e escopo. Pagamento liga-se à venda |
| Venda e pagamento | uuid, comanda, turno, data operacional, itens, bruto/desconto/serviço/líquido ¢, forma, valor, troco, referência e estado | Venda e movimentos locais no mesmo commit. Uma comanda fechada por resultado autorizado. Serviço discriminado |
| Tentativa e evento externo | uuid, provedor, conta, ambiente, idExt, txid, e2e, valor ¢, versão da comanda, status, timestamps e hash | Unicidade por provedor, conta, ambiente e identidade. Callback autenticado, reprocessável e ordenado por regra do domínio |
| Turno, fechamento e ajuste | uuid, gaveta, operador, fundo, movimentos, contagem, esperado, diferença, retido, recolhido, evidência, origem e motivo | Abertura depende do recurso. Fechamento congelado. Ajustes registram valores, ator e fatos compensatórios |
| Cliente, título e baixa | uuid, nome, documento quando necessário, contato, finalidade, limite, venda origem, valor/saldo ¢, vencimento, baixa e alocações | Não misturar cadastro de fiado, consentimento de marketing e identidade fiscal. Baixas não somam como nova venda |
| Fornecedor, compra e recebimento | uuid, CNPJ, contato, chave XML, item XML, qCom/uCom, conversão, associação, justificativa, quantidade física, custo, parcelas | Documento original e hash protegidos. Recebimento parcial, devolução e passivo ligados à origem. Duplicidade por chave e item |
| Perfil fiscal de item e regra | uuid, mercadoria, versão, NCM, CEST/indicador, GTIN, origem, uTrib/fator, CFOP/CST/CSOSN e IBS/CBS quando aplicáveis, fonte, aprovador, vigência | Perfil descreve mercadoria. Regra de operação depende de regime, local, destinatário e contexto. Evidência de entrada não escolhe saída |
| Documento fiscal e evento | uuid, estabelecimento, modelo, série/número, chave, ambiente, XML original/assinado, protocolo, status da fonte, data, tipo e motivo | Chave/série por emitente e ambiente. Recibo da autoridade e situação manual têm distinção. Guarda e consulta auditáveis |
| Conta, despesa, liquidação e conciliação | uuid, conta, natureza, centro, competência, vencimento, bruto/taxa/líquido ¢, moeda, idExt, evidência e vínculo | Conciliação diferencia movimento bancário, recebível e venda. Ajustes preservam eventos de origem |
| Competência, lançamento e pacote | uuid, período, plano versionado, origem, partidas D/C, valores ¢, aprovador, estado, manifesto, leiaute, protocolo | Partidas balanceadas e origem única por efeito. Retificação tem vínculo. Período e critério constam no pacote |
| Serviço e distribuição | uuid, venda, natureza, período, política, elegível, peso, base, retenção/distribuição ¢, devolução e referência de folha | Preserva snapshot dos participantes e regra. Separa gorjeta, couvert, receita e serviço com classificação validada |
| Reserva, fila e mensagem | uuid, loja, intervalo, tamanho, prioridade, mesa, contato mínimo, status e prazo de guarda | Restrição de capacidade transacional. Sessão/contato expiram conforme finalidade |
| Benefício, repertório e fila musical | uuid, programa/repertório, vigência, saldo/peso, item, visita, pedido, decisão, origem e termo aplicado | Pontos em razão de eventos. Projeção pública sem contato. Dados tratados conforme finalidade |
| Auditoria e privacidade | uuid, comando, ator, escopo, ação, entidade, instante, hash/metadados, protocolo de titular e prazo | Acesso próprio, mascaramento, controle de exportação, política de retenção e trilha |

## Contratos e concorrência

| Contrato | Implementação de referência | Extensão e condição |
|---|---|---|
| Sessão | `POST /v1/auth/login`, `logout`, `/v1/users`, `/v1/terminals` | Decompor papéis por ação e estabelecimento. Testar revogação, acesso cruzado e sessão de visita |
| Visão operacional | `GET /v1/state`, `GET /v1/events` (WS) | Projetar por perfil. Evento após commit invalida a visão. Reconexão busca estado atual |
| Escrita | `POST /v1/commands` com `commandId`, comando tipado, versão, autenticação e origem | Validar conteúdo e entidade na mesma transação. Retransmissão do mesmo conteúdo devolve resposta estável |
| Catálogo fiscal e compras | Leituras `/v1/fiscal/products`, histórico, NCM e compras. Comandos `fiscal.productDraft`, `fiscal.productApprove`, `fiscal.purchaseImport`, `fiscal.purchaseReview` | Compras operacionais conferem XML e itens. Futuro recebimento grava efeitos de estoque e financeiro com idempotência e auditoria |
| Relatórios e auditoria | `GET /v1/reports/daily`, `GET /v1/audit` | Consulta de período, paginação, fonte, corte e exportação. Fixar política de acesso por relatório |
| Integrações futuras | Contratos simulados e registro de trabalhos. Consultar [sprints de pagamento e fiscal](../sprints-pagamentos-e-fiscal.md) | Identidade externa estável, estados de processamento, consulta de recuperação, tentativas limitadas, fila de revisão e assinatura quando exigida |

O erro de versão deve devolver conflito tratável. O terminal mantém o rascunho e oferece recarregar ou refazer a conferência. Erros de validação informam campo ou condição, sem expor o conteúdo de segredos. A escrita local usa transação e bloqueio conforme ADR 021. A chamada externa usa registro durável antes da tentativa e não mantém bloqueio transacional enquanto aguarda rede. Uma resposta desconhecida preserva o estado pendente para consulta posterior.

O contrato de exportação inclui estabelecimento, competência, tipo de data, versão do leiaute e da regra, filtros, quantidade de registros e hash quando houver manifesto. CSV protege contra interpretação de células como fórmula, respeita escopo e codificação, e identifica valores desconhecidos. O ZIP da demonstração serve de evidência de intenção do pacote. Formato de entrega contábil e fiscal deve ser verificado no destino.

## Catálogo dos 18 relatórios demonstrados

Todos estão sob **CAP-36**. Os identificadores abaixo vêm de [src/reports.js](../../src/reports.js). A produção deve registrar as origens e os critérios de cada relatório e entregar as consultas por fase.

| ID no protótipo | Relatório e base proposta |
|---|---|
| vpg | Vendas por meio e canal, data da venda e forma de recebimento com fiado discriminado |
| abc | ABC e margem, com critério, receita e custo por item |
| dre | DRE gerencial mensal por competência, com dados reais e estimativas separados |
| cp | Contas a pagar por vencimento, situação e saldo |
| fia | Posição de fiado, títulos e atraso com saldos de origem desconhecida separados |
| cxa | Fechamentos e quebras por turno, original e correções |
| con | Conciliação por adquirente, evento, bruto, taxa, líquido e liquidação |
| nfc | Documentos, rejeições e vendas sem vínculo por ambiente, tipo e status |
| sim | Simples por competência, segregação, versão e situação da apuração |
| bal | Balancete por conta, saldos e movimentos vinculados ao diário |
| cmv | CMV real e teórico por fronteira de inventário e ficha aplicada |
| est | Estoque, ruptura e validade com corte explícito |
| per | Perdas por item, motivo, quantidade e impacto de custo |
| gor | Rateios, participantes, pesos e retenção por apuração |
| sla | Tempos e atrasos por estação, com denominador e exclusões |
| aud | Ações por período, papel e entidade, com escopo e exportação |
| lgp | Qualidade do cadastro e situação de tratamento, com dados mínimos |
| cnf | Controles e obrigações por estabelecimento, regra e vigência |

## Requisitos não funcionais verificáveis

| ID | Requisito e ensaio | Estado do valor |
|---|---|---|
| RNF-01 | Fechar um turno com WAN desconectada e LAN ativa. Registrar login, pedidos, cozinha, meio manual permitido e conferência | Exigência do piloto. Prova física pendente |
| RNF-02 | Recuperar cópia em outro equipamento e reconciliar último evento, registros, XML e acesso. RPO de até 15 min e RTO de até 4 h | Metas do ADR 021. Medir no campo |
| RNF-03 | Em dois terminais físicos, medir envio confirmado até atualização visível no KDS. Alvo de até 2 s na rede do piloto | Meta da jornada. Volume e percentil de aceite a definir com a loja |
| RNF-04 | Exercitar concorrência, queda entre commit e resposta, repetição, falha de impressão e reenvio externo. Comparar contagens e montantes | Zero venda, restituição ou movimento duplicado no conjunto de ensaios |
| RNF-05 | Servir HTTPS em produção com certificado confiável, credenciais locais e papel SQL mínimo. Testar autorização negativa, revogação, rate limit, CSRF, isolamento e ausência de segredos em logs | Configuração de produção e evidência por versão |
| RNF-06 | Navegar com teclado e leitor de tela, foco, contraste, feedback e toque. WCAG 2.2 AA como meta de engenharia das interfaces web | Meta proposta e sujeita a teste manual. [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) |
| RNF-07 | Medir duração de pedidos, lentidão, espaço, backups, expiração TLS e filas externas. Identificar unidade e correlação sem dados pessoais desnecessários | Limiares e plantão a acordar. Ver alertas existentes no [procedimento de implantação](../mvp-implantacao.md) |
| RNF-08 | Reproduzir build de checkout identificado, aplicar migrações com checksum, ensaiar atualização e recuperar o banco compatível | Gate de cada implantação. Registrar versões de runtime e dependências |
| RNF-09 | Processar dados pessoais somente com finalidade e autorização adequadas. Testar exportação, guarda, acesso e incidente pelo UC-28 | Requisito de destino. [LGPD](https://www2.camara.leg.br/legin/fed/lei/2018/lei-13709-14-agosto-2018-787077-normaatualizada-pl.html) |
| RNF-10 | Exercitar terminais e periféricos no parque da loja. Configurar data, moeda, unidade e relógio. Medir pico de terminais, pedidos e dados retidos | Dimensionar no piloto antes de prometer capacidade ou disponibilidade |
