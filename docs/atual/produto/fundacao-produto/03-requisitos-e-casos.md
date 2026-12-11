# 03 — Especificação funcional

Cada caso de uso descreve o comportamento de destino. A [matriz](02-matriz.md) indica o recorte disponível. **AC-nn** identifica o primeiro ensaio de aceite do **UC-nn**. Em todos os fluxos de gravação, a sessão, o papel, o estabelecimento e a versão da entidade são conferidos no servidor.

## Regras transversais

| ID | Regra |
|---|---|
| RN-01 | Valor monetário em centavos ou decimal exato, nunca em ponto flutuante. Quantidade e fatores têm precisão por unidade. Desconto, tarifa, serviço, arredondamento e troco são componentes identificáveis. O rateio preserva o total em centavos com critério de desempate estável e auditável. |
| RN-02 | Cada operação tem identidade, usuário, horário, estabelecimento e versão de origem. Repetição do mesmo comando e conteúdo retorna o resultado anterior. Mesma chave com conteúdo diferente é conflito. |
| RN-03 | Pedido enviado, preço aceito, venda, pagamento, ajuste, fechamento, movimento e documento guardam sua origem. Correções geram novos registros com referência ao original. |
| RN-04 | Data do fato, competência, data operacional, vencimento e liquidação têm significados próprios. Guardar instante UTC e fuso do estabelecimento. A política de data operacional atravessando meia-noite exige validação no piloto. |
| RN-05 | Aprovação eletrônica, confirmação de venda, liquidação, autorização fiscal e baixa física são transições independentes. Resposta desconhecida exige consulta pela identidade original antes de repetir efeito externo. |
| RN-06 | Privacidade por finalidade. Tela pública, cozinha e canal do cliente recebem a projeção mínima. Dados fiscais, segredos, XMLs e arquivos de provedor exigem autorização e trilha. |
| RN-07 | Treinamento, homologação e operação têm identidades, dados e segredos separados. Promoção de cadastro, regra ou documento exige processo próprio. |
| RN-08 | Versões de classificação, preço, ficha, taxa, regime e política têm vigência. Operações já realizadas preservam os valores e critérios utilizados. |
| RN-09 | Cada efeito de estoque tem origem e política de retorno. Cancelar um pedido preparado não implica repor insumos. Reversão de estoque só registra a quantidade que voltou em condição aprovada. |
| RN-10 | Projeção e simulação têm premissas, cobertura e exclusões declaradas. Publicar um preço ou regra exige ação separada. |

## Operação, pagamento e controle

### UC-01 — Gerir equipe, terminal, acesso e auditoria

**Ator e entrada:** gerente ou responsável provisiona operador e terminal. Auditor ou contador consulta o escopo autorizado. **Fluxo:** criar identidade individual, atribuir perfil, associar terminal para PIN, testar acesso e revogar ou desativar quando necessário. Registrar mudanças e consultas sensíveis. **Exceções:** senha/PIN incorretos, sessão expirada, papel inválido ou terminal revogado. **Saída:** sessão restrita ao papel e trilha com ator, ação, entidade e motivo quando aplicável. **AC-01:** uma sessão revogada perde o acesso na próxima requisição. Cozinha recebe somente a projeção da estação. Exportação de auditoria exclui segredos.

### UC-02 — Abrir, editar e encaminhar comanda

**Ator e entrada:** garçom ou gerente com mesa selecionada. **Fluxo:** abrir uma ou mais comandas, nomear, localizar por mesa/número/nome, lançar itens e observações pelo catálogo ou código, revisar rascunho e confirmar envio. Transferência, divisão e junção passam por confirmação e preservam tickets, itens e responsabilidades já registradas. **Exceções:** mesa inválida, item indisponível, preço divergente, estoque insuficiente, conflito de versão ou resposta perdida. **Saída:** pedido e consumo persistidos e encaminhados à estação. **AC-02:** dois operadores editam a mesma versão e só um grava. Repetir o envio mantém um pedido e um conjunto de movimentos. Uma transferência preserva a identidade do item e a origem na estação.

### UC-03 — Preparar, entregar e exibir pedidos

**Ator e entrada:** cozinha ou balcão recebe tickets enviados. **Fluxo:** listar por estação e prioridade, iniciar preparo, marcar pronto e confirmar entrega com papel permitido. Projetar estado e espera em TV pública quando habilitada. **Exceções:** ticket cancelado, ação repetida, desconexão, atraso e item preparado sem retorno físico. **Saída:** tempos por etapa e histórico de quem avançou. **AC-03:** evento confirmado aparece em outra sessão dentro da meta definida no piloto. Ticket pronto repetido conserva o mesmo evento. TV exibe somente identificador e estado autorizado.

### UC-04 — Cadastrar produtos e controlar estoque

**Ator e entrada:** gerente ou estoquista recebe descrição, unidade, categoria, tipo e destino operacional. **Fluxo:** criar produto, preço e situação, vincular ficha, informar mínimo, receber, perder ou contar saldo e justificar ajustes. Sessão de inventário fixa corte, captura contagens, trata movimentos concorrentes e exige conferência da diferença. **Exceções:** código repetido, fator inválido, ciclo de ficha, saldo insuficiente, produto desativado, divergência no corte. **Saída:** cadastro versionado, saldo derivável de movimentos e custo ligado à origem. **AC-04:** um ingrediente em milésimos de unidade é consumido conforme a ficha. O inventário com venda concorrente conserva ambos os fatos e calcula a diferença no corte escolhido.

### UC-05 — Receber a conta e registrar a venda

**Ator e entrada:** caixa com turno aberto, comanda revisada e preço vigente aceito. **Fluxo:** mostrar itens, desconto, serviço e total, confirmar formas e valores. Validar confirmação e referência de PIX/cartão externos, calcular troco em dinheiro e reservar fiado quando elegível. Gravar venda, parcelas de pagamento e efeitos locais em uma transação. Emitir comprovante com status fiscal conhecido. **Exceções:** diferença de centavos, limite vencido, retorno externo incerto, pagamento duplicado ou mudança concorrente. **Saída:** venda e recebimentos ligados à comanda, com snapshots. **AC-05:** pagamento misto cobre o total, troco afeta só dinheiro, repetição não recria a venda, nem aumenta dívida ou caixa. O piloto inclui dinheiro, PIX/cartão externos, fiado e serviço discriminado.

### UC-06 — Abrir, operar e passar o caixa

**Ator e entrada:** caixa autorizado em gaveta/turno elegível. **Fluxo:** contar fundo, receber vendas, registrar suprimento/sangria com motivo, iniciar contagem cega, contar e fechar, destinar recolhimento e fundo retido, abrir o próximo turno. Comandas abertas permanecem rastreáveis. **Exceções:** movimento durante contagem, diferença de fundo, gaveta insuficiente ou troca de turno concorrente. **Saída:** fechamento congelado e transferência rastreável. **AC-06:** movimento após a leitura da versão invalida a contagem. O fundo retido aparece no próximo turno e não vira receita. O fechamento original permanece consultável.

### UC-07 — Conferir, corrigir e estornar

**Ator e entrada:** gerente ou responsável financeiro seleciona venda ou fechamento, motivo e evidências por meio. **Fluxo:** comparar origem, caixa e extrato, classificar diferença, solicitar e aprovar ajuste conforme política. Estorno relaciona devolução, fiado, estoque e documento fiscal ao original. Correção após fechamento gera evento compensatório com competência e turno próprios. **Exceções:** fiado já baixado, restituição incerta, cancelamento fiscal pendente, estoque sem retorno ou papel insuficiente. **Saída:** original e correção reconciliáveis. **AC-07:** depois do fechamento, uma restituição confirmada cria um ajuste único e o relatório mantém o valor original e o líquido corrigido. Se o meio externo estiver incerto, conserva pendência e proíbe nova restituição até consulta.

### UC-08 — Conceder, receber e acompanhar fiado

**Ator e entrada:** caixa ou gerente identifica cliente e verifica limite. **Fluxo:** registrar título com venda, saldo, condições e vencimento acordado, receber integral ou parcialmente, alocar por política explícita e emitir comprovante. Exibir carteira por faixa, atraso e saldo legado identificado. **Exceções:** cliente inativo, limite insuficiente, disputa, origem sem vencimento e estorno após baixa. **Saída:** dívida reconciliável e histórico de alocação. **AC-08:** R$ 10 recebidos em dívida de R$ 26 deixam R$ 16. A baixa não aumenta o faturamento da venda original. O título legado sem vencimento fica em classe própria.

### UC-09 — Integrar meios de pagamento e conciliar

**Ator e entrada:** caixa abre cobrança ou conferente importa extrato autorizado. **Fluxo:** manter identidade de tentativa, consultar/receber notificação, validar ambiente, conta, valor e referência, vincular ao pagamento e reconciliar bruto, taxa e líquido por liquidação. Processar orfandade, divergência, devolução e contestação em fila com motivo. **Exceções:** cobrança expirada, pagamento tardio, webhook repetido/fora de ordem, timeout, arquivo duplicado e confirmação de outro estabelecimento. **Saída:** evento original, resolução e saldo conciliado. **AC-09:** uma cobrança paga gera uma confirmação mesmo com resposta perdida e notificação duplicada. Extrato com bruto de R$ 100, taxa de R$ 3 e líquido de R$ 97 preserva cada valor e a liquidação no dia correto. Getnet, TEF e outros adaptadores têm homologação própria.

## Abastecimento, fiscal e gestão

### UC-10 — Registrar fornecedor, conferir compra e receber mercadoria

**Ator e entrada:** comprador/gerente recebe pedido, XML ou comprovante e mercadoria. **Fluxo:** manter fornecedor, importar XML processado e verificar destinatário e identidade, associar itens e revisar exceções. Conferir entrega e unidades, registrar recebimento total/parcial, custo de entrada e títulos/parcelas conforme fonte conferida. Vincular devolução ao recebimento. **Exceções:** XML repetido, chave com conteúdo divergente, mercadoria em unidade diferente, falta física, nota cancelada ou duplicata já registrada. **Saída:** documento preservado e efeitos separados com vínculo. **AC-10:** importar o mesmo XML duas vezes abre a mesma compra. Conferência por si só conserva estoque e passivo. Confirmar o recebimento de 2 caixas de 12 unidades cria 24 unidades e uma única obrigação conforme condições revisadas.

### UC-11 — Cadastrar estabelecimento, mercadoria e regras fiscais

**Ator e entrada:** gerente ou contador registra identificações, endereço, regime e estabelecimento. **Fluxo:** carregar versão do Classif, elaborar ficha de item com NCM, GTIN, CEST quando aplicável, origem, conversão e vigência. Registrar revisão e aprovar. Parametrizar separadamente as regras por operação, destinatário, jurisdição, modelo e vigência. **Exceções:** cadastro incompleto, versão concorrente, CNPJ/IE incompatível, NCM revogado ou combinação sem regra. **Saída:** perfis versionados e trilha. **AC-11:** alteração com vigência futura conserva a ficha ativa e histórico. Conferência de XML de entrada sugere evidência e conserva a regra de saída. Relatório de bloqueios identifica o dado ou a regra faltante.

### UC-12 — Vincular ou emitir documento e tratar retorno fiscal

**Ator e entrada:** operador fiscal seleciona venda, emitente, modelo e ambiente habilitados. **Fluxo:** no piloto, vincular XML do emissor externo e registrar a conferência. Para emissão própria, reservar numeração, gerar XML conforme leiaute, validar, assinar, transmitir, consultar resultado e guardar documento, protocolo e eventos. Gerar DANFE/QR conforme modelo. Tratar rejeição, cancelamento, inutilização quando aplicável e contingência autorizada. Encaminhar serviço ao fluxo fiscal correspondente. **Exceções:** ausência de A1/credenciamento, retorno perdido, duplicidade, prazo, erro de classificação ou ambiente. **Saída:** status demonstrável pela fonte e vínculo da venda. **AC-12:** timeout seguido de consulta converge para uma única chave autorizada. XML externo permanece identificado como conferência até evidência da autoridade. Serviço sem regra resolvida vai para revisão.

### UC-13 — Apurar, escriturar e preparar entrega ao contador

**Ator e entrada:** contador seleciona estabelecimento, regime, competência e versão da regra. **Fluxo:** reconciliar documentos, receitas, ajustes e lançamentos, segregar bases, apurar ou simular, aprovar competência, gerar pacote com dados de origem, manifesto, pendências e leiautes aplicáveis. Escriturar com partidas dobradas quando o módulo contábil estiver em escopo. Registrar transmissão ou protocolo externo quando aplicável. **Exceções:** competência incompleta, item sem classificação, falta de evidência, revisão da regra ou reabertura. **Saída:** cálculo reproduzível, exportação e revisão rastreáveis. **AC-13:** um pacote recomposto da mesma versão tem os mesmos dados e totais. Retificação tem vínculo ao original. Balancete fecha débitos e créditos. Cenário não altera escrituração nem se apresenta como declaração entregue.

### UC-14 — Produzir lotes e medir custo

**Ator e entrada:** produção abre lote a partir de ficha vigente e insumos disponíveis. **Fluxo:** registrar quantidades planejadas e reais, lotes de entrada, rendimento, perdas, validade, custo e saída de acabado. Calcular consumo e CMV teórico pelas fichas/snapshots e real pelas fronteiras de inventário e movimentos reconhecidos. **Exceções:** validade vencida, substituição de insumo, rendimento fora da tolerância, lotes sem inventário ou devolução. **Saída:** genealogia, custo e razões de divergência. **AC-14:** venda de item já produzido consome o lote acabado uma vez. A comparação indica quais ajustes estão sustentados por evidência e deixa a diferença residual como investigação.

### UC-15 — Consultar indicadores, relatórios e fechar o dia gerencial

**Ator e entrada:** gerente, proprietário ou contador seleciona período, loja, turno, canal e base autorizada. **Fluxo:** consultar vendas, DRE, ABC, histórico, indicadores, alertas e pendências. Abrir as origens, exportar/ imprimir com filtros e data de corte, revisar fechamento gerencial. **Exceções:** ausência de histórico, indicador sem denominador, dados agregados incompatíveis, período ou escopo insuficiente. **Saída:** relatório com referência, base, cobertura e pendências. **AC-15:** total do painel reconcilia com seus registros. Período vazio aparece como ausência de dados. A exportação reproduz os filtros e separa fatos, estimativas e registros sem período conhecido.

### UC-16 — Gerir despesas, títulos e projeção de caixa

**Ator e entrada:** tesouraria seleciona conta, saldo de abertura, horizonte e premissas. **Fluxo:** registrar obrigações e vencimentos, liquidar com comprovante, projetar entradas e saídas por data e risco. Separar despesas fixas estimadas de títulos reais. **Exceções:** título sem vencimento, baixa parcial, conta vencida, duplicidade e agenda externa incompleta. **Saída:** posição atual, agenda, exclusões e desvio previsto versus realizado. **AC-16:** entrada liquidada desaparece da previsão futura e aparece no realizado. Despesa fixa hipotética afeta cenário sem criar obrigação pagável.

### UC-17 — Apurar serviço e ratear gorjeta

**Ator e entrada:** gerente/folha usa política e acordo validados, período, base e elegíveis. **Fluxo:** separar valores cobrados e devolvidos, capturar política, pesos e participantes, conferir retenções aplicáveis, publicar distribuição e exportar para folha. Registrar correções por reversão. **Exceções:** regra sem vigência, colaborador inelegível, período encerrado, divergência e repetição. **Saída:** distribuição, valor retido e conciliação. **AC-17:** distribuído mais retenções autorizadas reproduzem a base ao centavo. Mudança posterior de peso preserva a apuração anterior. Relatório mantém o original e a reversão.

## Canais, complementos e escala

### UC-18 — Usar o app do cliente na mesa

**Ator e entrada:** cliente lê QR ou abre sessão de visita autorizada. **Fluxo:** navegar e buscar cardápio, ver preço/disponibilidade, montar sacola com observações, revisar, enviar, acompanhar, pedir atendimento/conta e pagar quando habilitado. Mostrar serviço opcional e termos conforme canal. **Exceções:** token expirado ou mesa trocada, produto indisponível, preço alterado, envio repetido e confirmação externa pendente. **Saída:** pedido e estado compartilhados com salão/KDS. **AC-18:** QR de visita encerrada não acessa a próxima comanda. Dois envios do mesmo token de operação geram um pedido. Alteração de preço exige nova confirmação.

### UC-19 — Atender delivery de canais externos

**Ator e entrada:** operador recebe evento de marketplace ou pedido manual identificado. **Fluxo:** normalizar canal, preço, taxa, entrega, identificação mínima e itens, confirmar aceite, produzir e despachar. Reconciliar pagamentos e repasses. Registrar cancelamento e efeitos por etapa. **Exceções:** webhook repetido, produto sem equivalente, atraso, cancelamento em preparo e chargeback. **Saída:** ordem interna e estado externo rastreáveis. **AC-19:** evento repetido gera uma ordem. Cancelamento depois do preparo registra a perda ou recuperação justificada e restituição uma única vez. Canal e taxa aparecem no relatório.

### UC-20 — Reservar e gerir fila

**Ator e entrada:** atendente ou cliente informa horário, tamanho do grupo e contato mínimo. **Fluxo:** validar capacidade e intervalo, confirmar, alterar, cancelar ou registrar no-show. Entrada em fila conserva ordenação e prioridade explícita. Ao sentar, alocar mesa/visita. **Exceções:** concorrência pela última vaga, atraso, restrição de recursos e contato inválido. **Saída:** histórico e capacidade atualizada. **AC-20:** duas requisições pela mesma capacidade confirmam apenas o que cabe. Cancelamento libera a vaga, e o histórico preserva a transição.

### UC-21 — Simular e publicar preço

**Ator e entrada:** gerente usa catálogo, custos, volumes, promoções, taxas e períodos. **Fluxo:** calcular contribuição e popularidade, comparar cenários, preparar preço por canal/horário, detectar sobreposição, publicar com vigência e regra de prioridade. **Exceções:** ausência de custo, margem indeterminada, choque de regras, fuso e preço já aceito. **Saída:** cenário independente e preço versionado publicado quando confirmado. **AC-21:** preço aceito às 16h59 conserva o snapshot ao atravessar as 17h. Relatório explica se os volumes de uma simulação são hipóteses ou observações.

### UC-22 — Receber e moderar pedido musical

**Ator e entrada:** cliente com visita ativa ou atendente envia pedido permitido. **Fluxo:** consultar repertório, enfileirar, moderar, atender ou recusar com estado visível. Expor somente o necessário ao músico e ao painel. **Exceções:** spam, sessão expirada, repertório indisponível ou conteúdo indevido. **Saída:** fila ordenada e histórico de atendimento. **AC-22:** tentativa de outra mesa ou sessão expirada é recusada. Músico consegue atender a fila sem acessar conta ou contato do cliente.

### UC-23 — Administrar pontos e benefícios

**Ator e entrada:** gerente publica política e cliente participa de acordo com os termos e a base definida. **Fluxo:** creditar, consultar, reservar/resgatar, expirar e corrigir benefício com vínculo à venda. Separar autorização de comunicação. **Exceções:** saldo insuficiente, expiração, estorno de venda, concorrência ou solicitação do titular. **Saída:** razão de pontos e termos aplicados. **AC-23:** duas sessões disputando o mesmo resgate consomem no máximo o saldo disponível. Cancelar a venda reflete a correção de pontos conforme a regra vigente.

### UC-24 — Treinar e reproduzir cenário

**Ator e entrada:** instrutor abre ambiente identificado e escolhe cenário. **Fluxo:** carregar dados fictícios, operar turnos em sessões, simular falta de rede e respostas externas, conferir resultados e arquivar evidência. **Exceções:** tentativa de ação simulada na operação, porta em uso ou ambiente incorreto. **Saída:** roteiro reproduzível e dados separados. **AC-24:** repetir o cenário conserva os saldos previstos. Rotas e comandos de laboratório recusam acesso no ambiente operacional.

### UC-25 — Operar em terminais e recuperar o serviço

**Ator e entrada:** operador e suporte usam loja instalada, cópia verificada, terminais e periféricos registrados. **Fluxo:** abrir aplicativo, executar jornada por teclado ou toque, simular queda de WAN, reiniciar e restaurar em equipamento isolado. Conferir pedido, estoque, recebimento, último WAL recuperável e reentrada dos terminais. **Exceções:** falha da LAN, disco indisponível, TLS vencido, fila de impressão parada e evento externo incerto. **Saída:** tempos, perdas e plano de retomada registrados. **AC-25:** corte físico de WAN conserva a jornada local elegível, falha da autoridade sinaliza operações pendentes, e restauração reproduz o corte aprovado. Navegação tem foco perceptível e modal devolve foco ao controle de origem.

### UC-26 — Gerir múltiplas unidades

**Ator e entrada:** proprietário ou administrador com escopo por unidade. **Fluxo:** manter entidades legais, unidades, catálogos e permissões, transferir estoque com saída/entrada correlacionadas, consolidar posições por origem e período. **Exceções:** unidade offline, transferência parcialmente recebida, documentos por emitente e tentativa de acesso cruzado. **Saída:** visão consolidada rastreável e dados isolados por escopo. **AC-26:** usuário de uma unidade não lê nem altera outra. Consolidação exclui dupla contagem da transferência interna e identifica atraso de sincronização.

### UC-27 — Migrar e virar uma instalação

**Ator e entrada:** responsável de implantação importa catálogo, saldos, clientes e títulos aprovados. **Fluxo:** mapear origem, executar prévia e simulação de corte, conferir contagens, totais e duplicatas, aplicar lote idempotente, guardar reconciliação e plano de retorno. **Exceções:** unidade desconhecida, referência repetida com conteúdo diferente, saldo sem origem ou arquivo parcial. **Saída:** base inicial com manifesto e lote de origem. **AC-27:** prévia não grava. Repetir lote confirmado preserva saldo. Diferença de inventário ou dívida permanece explicada e aprovada no corte.

### UC-28 — Atender titular e responder a incidente

**Ator e entrada:** responsável por privacidade recebe solicitação ou sinal de incidente. **Fluxo:** autenticar solicitante com proporcionalidade, localizar dados por finalidade, responder, corrigir ou restringir conforme hipótese legal, registrar retenção obrigatória e controlar expurgo. Para incidente, classificar risco, conter, preservar evidência e executar comunicação conforme a regra aplicável. **Exceções:** identificação insuficiente, dado de terceiro, obrigação de guarda e incidente envolvendo fornecedor. **Saída:** protocolo, prazo, decisão e trilha restrita. **AC-28:** exportação contém só dados do titular. Restrição remove dados do fluxo de marketing enquanto documentos com obrigação de guarda permanecem sob acesso controlado.
