> Atualização de 28/10/2026: o objetivo aprovado passou a ser o piloto operacional de uma unidade, com autoridade local e emissão/pagamentos externos. A implementação separada está em `mvp/`. O ADR-021 (`docs/adr/021-operacao-local.md`) substitui as decisões indicadas de topologia, identidade e escopo inicial. Os aceites de campo estão em `docs/mvp-backlog.md`; não foram concluídos por testes automatizados.

> Nota histórica de versão — 21/10/2026: referência original preservada abaixo. Esta especificação descreve produção e versões anteriores do protótipo. Naquela etapa, o desenvolvimento era exclusivamente a demonstração para investidores; os registros do apêndice mantêm seus limites e datas.

# Fechô ERP — Documentação técnica para desenvolvimento

Oct 20, 2026 · @Diogo

Este documento traduz o protótipo v10.2 (um único HTML com estado em memória) em especificação para construir a versão de produção: atores, requisitos, casos de uso, modelo de domínio e de dados, comportamento, arquitetura, regras fiscais e plano de entrega. Os diagramas estão em Mermaid, para colar em qualquer ferramenta ou repositório.

## 1. Escopo e premissas

O protótipo v10.2 prova o fluxo ponta a ponta de um bar-restaurante (salão, cozinha, caixa, fiscal, estoque, contabilidade e relatórios) com dados fictícios; a versão de produção precisa transformar esse comportamento em um sistema multiusuário, persistente e fiscalmente válido.

**O que o protótipo já demonstra**

- Operação: PDV com mesas e comandas, KDS por praça, painel de TV, App do Cliente por QR, delivery, reservas e fila de espera.
- Financeiro: caixa com abertura, sangria, suprimento e troca de turno, fiado e fidelidade, conciliação PagBank, fluxo de caixa projetado.
- Fiscal e contábil: NFC-e com contingência e rejeição, parametrização NCM/CFOP/CSOSN, apuração do Simples Nacional com segregação, plano de contas, lançamentos e balancete.
- Gestão: DRE, CMV real × teórico, ficha técnica, produção, perdas, rateio de gorjeta, engenharia de cardápio, preços por horário, trilha de auditoria e Central de Relatórios (18 relatórios).

**Premissas para o desenvolvimento**

- O protótipo é a fonte de verdade de comportamento e de telas; onde ele usa valores fixos (ex.: despesa fixa de R$ 800 na tela antiga de DRE), a produção deve calcular a partir de cadastro.
- Regime tributário: Simples Nacional, Anexo I, filial única em Brasília (DF), com previsão de multifilial.
- Adquirente inicial: PagBank (PIX e cartão). Emissão fiscal: NFC-e modelo 65 via provedor de documentos fiscais, sem comunicação direta com a SEFAZ no primeiro ciclo.
- Operação deve continuar offline para dinheiro e fiado; PIX, cartão, conciliação e transmissão fiscal aguardam conexão.
- Itens fiscais, prazos e alíquotas aqui descritos são o ponto de partida e devem ser validados pelo contador responsável antes de ir a produção.

**Fora do escopo desta especificação:** geração de ECD/ECF, folha de pagamento completa, NFS-e municipal (couvert artístico depende de definição de ISS com o contador) e integração direta com marketplaces além de iFood.

## 2. Atores e perfis de acesso

O protótipo define sete perfis internos; a produção mantém esses perfis como papéis padrão e adiciona permissões granulares por ação (ex.: cancelar item já enviado, aprovar sangria).

| Ator | Tipo | Responsabilidade principal |
| --- | --- | --- |
| Gerente | Interno | Opera e audita tudo: cadastros, estoque, fiscal, financeiro, relatórios, aprovações |
| Caixa | Interno | Abre e fecha caixa, recebe pagamentos, sangria e suprimento, fiado, emissão de NFC-e |
| Garçom | Interno | Abre comandas, lança pedidos, transfere mesa, pede a conta, acompanha cozinha |
| Cozinha | Interno | Consome fila do KDS por praça e marca pedidos como prontos |
| Painel TV | Interno (dispositivo) | Exibe pedidos em preparo e prontos, somente leitura |
| Músico | Interno (externo ao quadro) | Vê pedidos musicais por mesa |
| Contador | Externo | Consulta vendas, contabilidade, SPED e relatórios; sem acesso operacional |
| Cliente | Externo | Usa o App por QR: cardápio, pedido, chamar garçom, pedir conta e pagar via PIX |
| PagBank | Sistema | Processa PIX e cartão; envia webhooks de pagamento |
| Provedor fiscal / SEFAZ | Sistema | Autoriza, rejeita ou coloca NFC-e em contingência |
| iFood e marketplaces | Sistema | Enviam pedidos de delivery |
| Fornecedor | Externo | Recebe pedidos de compra e gera contas a pagar |

### Matriz de permissões (estado atual do protótipo)

Legenda: **T** = acesso total ao módulo, **L** = somente leitura, **—** = sem acesso. A produção deve registrar essa matriz em tabela de permissões, não em código.

| Módulo | Gerente | Caixa | Garçom | Cozinha | Painel TV | Músico | Contador |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Salão / PDV | T | T | T | — | — | — | — |
| Cozinha (KDS) | T | — | T | T | — | — | — |
| Painel TV | T | — | L | — | L | — | — |
| App do Cliente (QR) | T | — | T | — | — | — | — |
| Caixa e Tesouraria | T | T | — | — | — | — | — |
| Fiado e Fidelidade | T | T | — | — | — | — | — |
| Conciliação PagBank | T | T | — | — | — | — | — |
| Fiscal e Conformidade | T | T | — | — | — | — | — |
| Cadastros (produtos, clientes, fornecedores, equipe) | T | Clientes | — | — | — | — | Fornecedores |
| Estoque, CMV, produção, inventário | T | — | — | — | — | — | — |
| Tributos, Contabilidade e SPED | T | — | — | — | — | — | T |
| Histórico de Vendas | T | — | — | — | — | — | L |
| Central de Relatórios | T | — | — | — | — | — | T |
| Trilha de Auditoria | T | — | — | — | — | — | — |
| Palco / Músico | T | — | — | — | — | T | — |

**Regras de segurança já presentes:** apenas o Gerente cancela comanda com itens enviados à produção; apenas Caixa e Gerente operam o caixa; todo evento sensível grava na trilha de auditoria.

## 3. Requisitos funcionais

Prioridade em MoSCoW: **M** = obrigatório para entrar em produção, **S** = deve entrar no primeiro ciclo após o go-live, **C** = desejável. Cada requisito tem o módulo do protótipo como referência de comportamento.

| ID | Módulo | Requisito | Prio. |
| --- | --- | --- | --- |
| RF-01 | Salão / PDV | Abrir, transferir e cancelar comanda por mesa; mesas parametrizáveis de 1 a 40 | M |
| RF-02 | Salão / PDV | Lançar itens com observação, desconto limitado ao subtotal e serviço opcional de 10% | M |
| RF-03 | Salão / PDV | Bloquear venda de produto controlado sem saldo de estoque | M |
| RF-04 | Salão / PDV | Enviar itens à produção por praça (F2) e fechar conta (F4) com divisão por pessoa | M |
| RF-05 | Pagamento | Pagamento misto (dinheiro, PIX, cartão, fiado) com cálculo de falta e troco | M |
| RF-06 | Pagamento | Fiado só para cliente identificado e dentro do limite disponível | M |
| RF-07 | Pagamento | Offline: permitir dinheiro e fiado; bloquear PIX e cartão com mensagem clara | M |
| RF-08 | KDS | Fila por praça (Cozinha e Bar) com estados novo, em preparo e pronto, alerta de atraso e tempo médio | M |
| RF-09 | KDS | Painel de TV para o salão com pedidos em preparo e prontos | S |
| RF-10 | App do Cliente | Ler QR da mesa, pedir, chamar garçom, pedir conta, informar CPF e pagar por PIX | S |
| RF-11 | Caixa | Abertura com fundo de troco, sangria, suprimento, leitura parcial e fechamento com contagem de cédulas | M |
| RF-12 | Caixa | Troca de turno assistida: comandas abertas continuam; passagem gera nota automática ao próximo operador | M |
| RF-13 | Caixa | Conferência de turnos com status pendente, conferido ou divergente e justificativa obrigatória para diferença | M |
| RF-14 | Fiado e fidelidade | Cadastro com limite, quitação de dívida e resgate de pontos (mínimo de 20 pontos = R$ 10) | S |
| RF-15 | Conciliação | Importar eventos do PagBank e classificar como conciliado, divergente ou órfão | M |
| RF-16 | Fiscal | Emitir NFC-e por venda, tratar contingência, rejeição e reenvio; listar vendas sem nota | M |
| RF-17 | Fiscal | Parametrizar NCM, CEST, CFOP, CSOSN e origem por produto e impedir emissão com cadastro incompleto | M |
| RF-18 | Tributos | Calcular RBT12, faixa, alíquota efetiva e DAS com segregação de ICMS-ST e PIS/COFINS monofásico | M |
| RF-19 | Contabilidade | Plano de contas com mapeamento referencial, lançamentos por partidas dobradas, estorno e balancete | M |
| RF-20 | Contabilidade | Gerar lançamentos automáticos a partir de venda, compra, perda e produção | S |
| RF-21 | Estoque | Entrada por compra, inventário por contagem com impacto de custo, mínimo, validade e lote | M |
| RF-22 | Estoque | Ficha técnica com rendimento, fator de correção, custo e preço sugerido | M |
| RF-23 | Produção | Ordem de produção que baixa insumos e dá entrada no produto acabado com lote | S |
| RF-24 | Perdas | Registrar perda com motivo, setor, responsável, lote e valor | S |
| RF-25 | Compras | Cadastro de fornecedores com CNPJ válido, compra com geração de conta a pagar e baixa de pagamento | M |
| RF-26 | Cadastros | CRUD de produtos, clientes (CPF/CNPJ validado, consentimento LGPD), equipe e perfis, com inativação em vez de exclusão quando há histórico | M |
| RF-27 | Gestão | DRE gerencial, Curva ABC, CMV real × teórico, engenharia de cardápio e preços por horário | S |
| RF-28 | Gestão | Rateio de serviço (gorjeta) por pontos de perfil, com retenção da empresa e fechamento histórico | S |
| RF-29 | Relatórios | Central com 18 relatórios, alertas de pendência, exportação CSV, impressão em PDF e pacote do contador | M |
| RF-30 | Delivery e reservas | Receber pedidos de marketplaces, gerir reservas e fila de espera | C |
| RF-31 | Auditoria | Registrar quem, quando e o quê em todo evento sensível, sem permitir edição | M |
| RF-32 | Acesso | Autenticação por usuário, perfil com permissões granulares e bloqueio de perfis inativos | M |

## 4. Diagrama de casos de uso

O Mermaid não tem notação nativa de casos de uso; o diagrama abaixo usa a convenção UML: atores à esquerda e à direita, casos de uso como elipses dentro da fronteira do sistema, e relações de inclusão e extensão rotuladas.

```mermaid
flowchart LR
  GER([Gerente])
  CAI([Caixa])
  GAR([Garçom])
  COZ([Cozinha])
  CLI([Cliente])
  CON([Contador])
  subgraph SIS[Fechô ERP]
    direction TB
    UC1((UC01 Gerir comanda))
    UC2((UC02 Lançar e enviar pedido))
    UC3((UC03 Fechar conta e receber))
    UC4((UC04 Emitir NFC-e))
    UC5((UC05 Preparar pedido KDS))
    UC6((UC06 Operar caixa e turno))
    UC7((UC07 Conferir caixas))
    UC8((UC08 Conciliar PagBank))
    UC9((UC09 Gerir fiado e fidelidade))
    UC10((UC10 Gerir estoque e ficha técnica))
    UC11((UC11 Registrar compra e conta a pagar))
    UC12((UC12 Apurar Simples Nacional))
    UC13((UC13 Lançar contabilidade))
    UC14((UC14 Emitir relatórios))
    UC15((UC15 Consultar trilha de auditoria))
    UC16((UC16 Pedir pelo app QR))
    UC17((UC17 Ratear gorjeta))
  end
  PAG([PagBank])
  FIS([Provedor fiscal / SEFAZ])
  GAR --- UC1
  GAR --- UC2
  GAR --- UC3
  CAI --- UC3
  CAI --- UC6
  CAI --- UC9
  CAI --- UC8
  COZ --- UC5
  CLI --- UC16
  GER --- UC7
  GER --- UC10
  GER --- UC11
  GER --- UC12
  GER --- UC15
  GER --- UC17
  GER --- UC14
  CON --- UC13
  CON --- UC14
  UC3 -. include .-> UC4
  UC3 -. include .-> UC6
  UC2 -. include .-> UC5
  UC16 -. extend .-> UC2
  UC9 -. extend .-> UC3
  UC8 --- PAG
  UC3 --- PAG
  UC4 --- FIS
  UC11 -. include .-> UC13
  UC3 -. include .-> UC13
```

Leitura: os casos de uso UC03 (fechar conta) e UC04 (emitir NFC-e) concentram o risco fiscal; UC06 e UC07 concentram o risco de caixa. Os 17 casos de uso estão especificados na próxima seção; os quatro de maior risco (UC03, UC04, UC06 e UC07) vêm primeiro.

## 5. Especificação dos casos de uso críticos

### UC03 · Fechar conta e receber pagamento

| Campo | Descrição |
| --- | --- |
| Atores | Caixa, Garçom (primários); PagBank (secundário) |
| Pré-condições | Comanda aberta com ao menos um item; caixa aberto; usuário com permissão de recebimento |
| Fluxo principal | 1. Operador aciona Fechar conta (F4). 2. Sistema mostra total (subtotal + serviço − desconto). 3. Operador informa valores por forma de pagamento e, se desejar, divide por pessoa. 4. Sistema valida soma ≥ total e calcula troco. 5. Sistema baixa dinheiro na gaveta, cria venda, registra pagamentos e fecha a comanda. 6. Sistema dispara UC04 (NFC-e) e UC13 (lançamento contábil). 7. Sistema imprime cupom. |
| Fluxos alternativos | A1. Pagamento incompleto: bloqueia e informa o valor faltante. A2. Fiado sem cliente na comanda: bloqueia e pede o cliente. A3. Fiado acima do limite: bloqueia e informa o disponível. A4. Offline com PIX ou cartão: bloqueia e sugere dinheiro ou fiado. A5. Caixa fechado: bloqueia o recebimento. |
| Pós-condições | Venda registrada; comanda encerrada; gaveta atualizada; pontos de fidelidade creditados; NFC-e em fila de emissão |
| Regras | RN-02, RN-03, RN-04, RN-05, RN-06 |

### UC04 · Emitir NFC-e

| Campo | Descrição |
| --- | --- |
| Atores | Sistema (automático), Caixa (reenvio); Provedor fiscal / SEFAZ (secundário) |
| Pré-condições | Venda concluída; todos os itens com NCM, CFOP e CSOSN válidos |
| Fluxo principal | 1. Sistema monta o documento da venda. 2. Valida parametrização fiscal de cada item. 3. Transmite ao provedor. 4. Recebe autorização e grava número, chave e protocolo. 5. Venda passa a ter documento fiscal vinculado. |
| Fluxos alternativos | A1. Item sem parametrização: nota fica Rejeitada com a lista de itens a corrigir. A2. Sem conexão: nota entra em Contingência e é transmitida ao retornar a internet, dentro do prazo da UF. A3. Rejeição pela SEFAZ: operador corrige o cadastro e reenvia. |
| Pós-condições | NFC-e Autorizada, em Contingência ou Rejeitada, sempre rastreável à venda |
| Regras | RN-07, RN-08, RN-09 |

### UC06 · Operar caixa e troca de turno

| Campo | Descrição |
| --- | --- |
| Atores | Caixa, Gerente |
| Pré-condições | Usuário Caixa ou Gerente autenticado |
| Fluxo principal | 1. Operador abre o caixa com o fundo de troco contado. 2. Opera recebimentos, sangrias e suprimentos. 3. Na troca de turno, informa o total contado na gaveta. 4. Sistema calcula esperado × contado e registra a diferença. 5. Sistema gera nota de passagem com comandas abertas, contas pedidas, itens na produção e fiado vinculado. 6. Próximo operador abre o caixa assumindo as comandas. |
| Fluxos alternativos | A1. Sangria maior que o saldo da gaveta: bloqueia. A2. Encerrar dia: mesmo fluxo, sem próximo operador. A3. Comandas abertas não impedem o fechamento. |
| Pós-condições | Turno fechado com status Pendente de conferência; gaveta zerada para o próximo operador |
| Regras | RN-10, RN-11 |

### UC07 · Conferir caixas

| Campo | Descrição |
| --- | --- |
| Atores | Gerente |
| Pré-condições | Existem turnos fechados e não conferidos |
| Fluxo principal | 1. Gerente filtra por status, operador e data. 2. Abre um turno e revisa fundo, vendas por forma, sangrias, suprimentos, esperado e contado. 3. Marca como Conferido. |
| Fluxos alternativos | A1. Diferença ≠ 0: exige justificativa para conferir. A2. Marcar Divergente: exige motivo e mantém o turno no painel de pendências. |
| Pós-condições | Turno com status final e responsável pela conferência registrados na trilha de auditoria |
| Regras | RN-12 |

### UC01 · Gerir comanda

| Campo | Descrição |
| --- | --- |
| Atores | Garçom, Caixa, Gerente |
| Pré-condições | Usuário autenticado; mesa cadastrada |
| Fluxo principal | 1. Operador escolhe a mesa livre e abre a comanda. 2. Sistema cria a comanda com número sequencial e status Aberta. 3. Operador pode vincular cliente, ativar ou remover o serviço de 10% e aplicar desconto. 4. Sistema recalcula subtotal, serviço e total a cada alteração. |
| Fluxos alternativos | A1. Transferir mesa: sistema move a comanda para a mesa livre escolhida e atualiza o KDS. A2. Mesa já com comanda aberta: sistema abre a existente. A3. Desconto maior que o subtotal: bloqueia. A4. Cancelar sem itens enviados: qualquer operador cancela. A5. Cancelar com itens enviados: exige Gerente e motivo. |
| Pós-condições | Comanda Aberta, Cancelada ou Transferida; evento gravado na auditoria |
| Regras | RN-02, RN-13 |

### UC02 · Lançar e enviar pedido

| Campo | Descrição |
| --- | --- |
| Atores | Garçom (primário); Cozinha (secundário) |
| Pré-condições | Comanda aberta; produto ativo no cardápio |
| Fluxo principal | 1. Garçom busca o produto por nome ou código e informa quantidade e observação. 2. Sistema aplica o preço vigente (promocional ou por horário) e, se o produto controla estoque, valida e baixa o saldo. 3. Garçom aciona Enviar (F2). 4. Sistema separa os itens por praça, cria um pedido de produção para Cozinha e outro para Bar e marca os itens como enviados. |
| Fluxos alternativos | A1. Produto controlado sem saldo: bloqueia e mostra o saldo. A2. Reduzir ou remover item ainda não enviado: devolve saldo ao estoque. A3. Remover item já enviado: exige Gerente e gera aviso ao KDS. A4. Item adicionado depois do envio: apenas a diferença segue para a produção. |
| Pós-condições | Itens enviados; pedidos de produção em estado Novo; estoque atualizado |
| Regras | RN-01, RN-18 |

### UC05 · Preparar pedido (KDS)

| Campo | Descrição |
| --- | --- |
| Atores | Cozinha, Bar |
| Pré-condições | Existe pedido de produção na praça do operador |
| Fluxo principal | 1. Sistema exibe a fila da praça ordenada por tempo de espera, com mesa, itens e observações. 2. Operador inicia o preparo e o sistema registra a hora de início. 3. Operador marca pronto e o sistema registra a hora de conclusão. 4. Painel de TV e tablet do garçom mostram o pedido como pronto. 5. Garçom ou Gerente confere mesa/comanda/ticket e confirma a entrega; o pedido sai da fila e permanece no histórico. |
| Fluxos alternativos | A1. Tempo total atinge o prazo configurado para a praça (padrão 15 minutos): card destacado como atrasado. A1b. Entrega marcada por engano: Gerente corrige com motivo e devolve o ticket a Pronto, sem nova baixa ou medição. A2. Cancelamento autorizado: pedido some da fila com aviso. A3. Perda de conexão: KDS mostra aviso e retoma a fila ao reconectar sem duplicar pedidos. |
| Pós-condições | Tempos de preparo gravados para o relatório de desempenho da cozinha (REL-15) |
| Regras | Meta de 15 minutos parametrizável por praça |

### UC16 · Pedir pelo app do cliente (QR)

| Campo | Descrição |
| --- | --- |
| Atores | Cliente (primário); Garçom e PagBank (secundários) |
| Pré-condições | QR da mesa válido; comanda aberta ou abertura automática permitida pela configuração |
| Fluxo principal | 1. Cliente lê o QR e o app identifica a mesa. 2. Cliente navega pelo cardápio, escolhe itens e confirma. 3. Sistema inclui os itens na comanda e envia à produção conforme UC02. 4. Cliente pode chamar o garçom ou pedir a conta. 5. Para pagar, informa o CPF opcional, recebe o QR PIX e aguarda a confirmação. |
| Fluxos alternativos | A1. Mesa sem comanda: app cria a comanda ou avisa o garçom, conforme configuração. A2. Produto sem saldo: não aparece disponível. A3. PIX não confirmado em tempo: garçom é avisado para fechar a conta no caixa. A4. Chamada de garçom: gera alerta no tablet do salão. |
| Pós-condições | Itens na comanda; conta pedida ou paga; CPF vinculado à NFC-e quando informado |
| Regras | RN-01, RN-03, RN-20 |

### UC08 · Conciliar PagBank

| Campo | Descrição |
| --- | --- |
| Atores | Caixa, Gerente; PagBank (secundário) |
| Pré-condições | Integração configurada; ao menos um evento recebido |
| Fluxo principal | 1. Sistema recebe os eventos por webhook, valida a assinatura e grava o evento bruto. 2. Procura o pagamento correspondente pela referência. 3. Compara valores e classifica o evento como Conciliado, Divergente ou Órfão. 4. Operador abre a lista de pendências, analisa cada evento e registra a resolução. |
| Fluxos alternativos | A1. Evento repetido: ignorado pela chave de idempotência. A2. Divergente: operador ajusta o pagamento ou registra diferença de taxa com justificativa. A3. Órfão (PIX sem comanda): operador vincula a uma venda existente ou registra como recebimento sem origem para apuração. A4. Sem conexão: eventos acumulam no PagBank e são processados ao retornar. |
| Pós-condições | Eventos com status final; pendências aparecem nos alertas da Central de Relatórios |
| Regras | RN-05; resolução sempre com justificativa e trilha de auditoria |

### UC09 · Gerir fiado e fidelidade

| Campo | Descrição |
| --- | --- |
| Atores | Caixa, Gerente |
| Pré-condições | Cliente cadastrado com CPF ou CNPJ válido |
| Fluxo principal | 1. Operador consulta o cliente e vê limite, dívida, disponível e pontos. 2. Para quitar, informa o valor e a forma de recebimento. 3. Sistema abate a dívida, lança o recebimento no caixa e gera o comprovante. 4. Para resgatar pontos, operador informa a quantidade. 5. Sistema converte os pontos em desconto e baixa o saldo. |
| Fluxos alternativos | A1. Quitação maior que a dívida: bloqueia. A2. Resgate abaixo de 20 pontos: bloqueia. A3. Cliente sem consentimento LGPD: sistema pede o registro antes de armazenar dados de contato. A4. Alterar limite: exige Gerente. A5. Excluir cliente com dívida: bloqueia. |
| Pós-condições | Dívida e pontos atualizados; recebimento refletido na sessão de caixa e no lançamento contábil |
| Regras | RN-04, RN-06, RN-17, RN-20 |

### UC11 · Registrar compra e conta a pagar

| Campo | Descrição |
| --- | --- |
| Atores | Gerente; Contador (consulta); Fornecedor (externo) |
| Pré-condições | Fornecedor ativo com CNPJ válido; insumos cadastrados |
| Fluxo principal | 1. Gerente cria a compra informando fornecedor, itens, quantidades, custo e lote ou validade. 2. Sistema dá entrada no estoque e recalcula o custo médio. 3. Sistema gera a conta a pagar com vencimento pelo prazo do fornecedor. 4. Na data, Gerente baixa o pagamento e informa a forma. 5. Sistema dispara o lançamento contábil da compra e do pagamento. |
| Fluxos alternativos | A1. Fornecedor com CNPJ inválido: bloqueia o cadastro. A2. Pagamento parcial: mantém saldo em aberto. A3. Excluir título pago: bloqueia; correção por estorno. A4. Conta vencendo em até 7 dias: aparece nos alertas. A5. Fornecedor com título em aberto: só pode ser inativado. |
| Pós-condições | Estoque e custo médio atualizados; conta a pagar criada ou baixada; lançamento contábil gerado |
| Regras | RN-14, RN-17 |

### UC17 · Ratear gorjeta (serviço)

| Campo | Descrição |
| --- | --- |
| Atores | Gerente |
| Pré-condições | Período com serviço arrecadado; colaboradores ativos com perfil e pontos definidos |
| Fluxo principal | 1. Gerente escolhe o período de rateio. 2. Sistema soma o serviço de 10% arrecadado nas vendas pagas. 3. Sistema aplica a retenção parametrizada da empresa. 4. Sistema distribui o restante pelos pontos de cada perfil e mostra o valor por colaborador. 5. Gerente confirma e fecha o período. |
| Fluxos alternativos | A1. Retenção acima de 20% no Simples: sistema bloqueia e alerta sobre enquadramento. A2. Período já fechado: só leitura; correção por novo lançamento. A3. Colaborador sem pontos: fica fora da distribuição. |
| Pós-condições | Rateio fechado e imutável; valores disponíveis para o relatório REL-14 e para a folha e o eSocial |
| Regras | RN-02, RN-16 |

### UC10 · Gerir estoque e ficha técnica

| Campo | Descrição |
| --- | --- |
| Atores | Gerente |
| Pré-condições | Insumos e produtos cadastrados |
| Fluxo principal | 1. Gerente monta a ficha técnica do produto com os insumos, o rendimento e o fator de correção. 2. Sistema calcula o custo por porção e sugere o preço de venda pela margem alvo. 3. Em inventário, Gerente informa a contagem física de cada insumo. 4. Sistema calcula a diferença contra o saldo teórico, o impacto em reais e ajusta o estoque. 5. Perdas são registradas com motivo, setor, responsável e lote. |
| Fluxos alternativos | A1. Saldo abaixo do mínimo: item entra nos alertas de reposição. A2. Validade em até 3 dias: item marcado para uso prioritário. A3. Diferença de inventário acima de 5%: marca para investigação no CMV. A4. Produção: ordem de produção baixa os insumos e dá entrada no produto acabado com lote. |
| Pós-condições | Estoque ajustado com movimentos rastreáveis; custo de produtos atualizado |
| Regras | RN-01, RN-19 |

### UC12 · Apurar Simples Nacional

| Campo | Descrição |
| --- | --- |
| Atores | Gerente, Contador |
| Pré-condições | Faturamento dos 12 meses anteriores disponível; produtos com parametrização fiscal |
| Fluxo principal | 1. Sistema soma a receita bruta dos últimos 12 meses (RBT12). 2. Identifica a faixa e a alíquota efetiva. 3. Separa a receita de produtos com ICMS-ST e PIS/COFINS monofásico. 4. Calcula o DAS com e sem segregação e mostra a economia. 5. Compara o RBT12 com o sublimite de R$ 3,6 mi e o teto de R$ 4,8 mi. 6. Contador revisa e usa o resultado para o PGDAS-D. |
| Fluxos alternativos | A1. Produto sem parametrização: não entra na segregação e gera alerta. A2. RBT12 acima de 80% do sublimite: alerta de planejamento. A3. Mudança de tabela legal: nova vigência parametrizada, sem alterar apurações passadas. |
| Pós-condições | Apuração do mês gravada por competência e disponível em REL-09 |
| Regras | RN-15 |

### UC13 · Lançar contabilidade

| Campo | Descrição |
| --- | --- |
| Atores | Sistema (automático), Contador (revisão), Gerente |
| Pré-condições | Plano de contas com mapeamento referencial; evento de origem concluído |
| Fluxo principal | 1. A venda, a compra, o pagamento, a perda e a produção publicam eventos. 2. O motor contábil aplica o modelo de lançamento do evento (seção 16) e gera linhas de débito e crédito. 3. Sistema valida débitos = créditos e grava o lançamento com a origem. 4. Contador consulta o balancete e o razão. |
| Fluxos alternativos | A1. Lançamento manual: exige usuário, histórico e documento. A2. Lançamento desbalanceado: recusado com a diferença. A3. Correção: estorno com lançamento inverso, nunca edição. A4. Conta fora do plano: recusa e indica a conta. |
| Pós-condições | Lançamento balanceado e rastreável à origem; balancete atualizado |
| Regras | RN-14 |

### UC14 · Emitir relatórios

| Campo | Descrição |
| --- | --- |
| Atores | Gerente, Contador, Caixa (apenas conciliação e NFC-e) |
| Pré-condições | Perfil com permissão para o relatório |
| Fluxo principal | 1. Usuário abre a Central e vê os alertas que pedem ação. 2. Filtra por categoria e escolhe o relatório. 3. Define período, filial e, se aplicável, turno. 4. Sistema calcula e exibe indicadores, tabela, notas e base legal. 5. Usuário exporta em CSV, imprime em PDF ou gera o pacote do contador. |
| Fluxos alternativos | A1. Perfil sem permissão: relatório não aparece. A2. Período sem dados: mostra tabela vazia com a mensagem. A3. Relatório pesado: exibe dado da visão materializada com a hora da última atualização. |
| Pós-condições | Emissão e exportação registradas na trilha de auditoria |
| Regras | RN-20; catálogo na seção 13 |

### UC15 · Consultar trilha de auditoria

| Campo | Descrição |
| --- | --- |
| Atores | Gerente |
| Pré-condições | Perfil Gerente |
| Fluxo principal | 1. Gerente abre a trilha. 2. Filtra por usuário, período, módulo ou tipo de evento. 3. Sistema lista quem, quando e o quê, com destaque para eventos sensíveis (cancelamentos, descontos, sangrias, divergências, exclusões). 4. Gerente exporta o resultado. |
| Fluxos alternativos | A1. Tentativa de editar ou excluir evento: não existe operação; o banco recusa. A2. Evento com dado pessoal: exibido mascarado. |
| Pós-condições | Nenhuma alteração de dados; a própria consulta fica registrada |
| Regras | RNF-07 |

## 6. Modelo de domínio (diagrama de classes)

As classes derivam das estruturas do estado `S` do protótipo (produtos `P`, comandas `C`, vendas `SL`, turnos `TU`, notas `NF` e assim por diante). Valores monetários usam decimal de 2 casas; datas em UTC com fuso de Brasília na apresentação.

```mermaid
classDiagram
  class Usuario {
    +UUID id
    +String nome
    +Boolean ativo
    +autenticar()
  }
  class Perfil {
    +String nome
    +Permissao[] permissoes
  }
  class Produto {
    +UUID id
    +String codigo
    +String nome
    +Praca praca
    +Decimal preco
    +Decimal precoPromo
    +Decimal custo
    +Boolean controlaEstoque
    +Boolean ativo
  }
  class ParametroFiscal {
    +String ncm
    +String cest
    +String cfop
    +String csosn
    +String origem
    +estaCompleto() Boolean
  }
  class FichaTecnica {
    +Decimal rendimento
    +Decimal fatorCorrecao
    +Decimal custoPorcao
    +calcularCusto() Decimal
  }
  class Insumo {
    +String codigo
    +String unidade
    +Decimal saldo
    +Decimal minimo
    +Decimal custoMedio
    +Integer diasValidade
  }
  class Comanda {
    +Integer numero
    +Integer mesa
    +Boolean servico10
    +Decimal desconto
    +Status status
    +subtotal() Decimal
    +total() Decimal
    +enviarCozinha()
    +fechar()
  }
  class ItemComanda {
    +Integer quantidade
    +Integer enviados
    +String observacao
  }
  class PedidoProducao {
    +Praca praca
    +EstadoKDS estado
    +DateTime criadoEm
    +DateTime iniciadoEm
    +DateTime prontoEm
  }
  class Venda {
    +String codigo
    +Canal origem
    +Decimal desconto
    +Decimal total
  }
  class Pagamento {
    +FormaPagamento forma
    +Decimal valor
    +Decimal taxa
  }
  class NFCe {
    +Integer numero
    +String chave
    +StatusNFCe status
    +String mensagem
    +transmitir()
    +reenviar()
  }
  class SessaoCaixa {
    +Decimal fundo
    +Decimal esperado
    +Decimal contado
    +StatusConferencia status
    +abrir()
    +fechar()
  }
  class MovimentoCaixa {
    +TipoMov tipo
    +Decimal valor
    +String motivo
  }
  class Cliente {
    +String cpfCnpj
    +Decimal limiteFiado
    +Decimal divida
    +Integer pontos
    +Boolean consentimentoLGPD
  }
  class EventoAdquirente {
    +String numero
    +String meio
    +Decimal valor
    +StatusConc status
  }
  class Fornecedor {
    +String cnpj
    +Integer prazoDias
  }
  class ContaPagar {
    +Decimal valor
    +Date vencimento
    +Boolean pago
  }
  class Perda {
    +String motivo
    +Decimal quantidade
    +Decimal valor
  }
  class ContaContabil {
    +String codigo
    +TipoConta tipo
    +String contaReferencial
  }
  class LancamentoContabil {
    +Date data
    +String historico
    +Origem origem
    +Boolean estornado
    +estaBalanceado() Boolean
  }
  class TrilhaAuditoria {
    +DateTime quando
    +String evento
  }
  Usuario "*" --> "1" Perfil
  Produto "1" *-- "1" ParametroFiscal
  Produto "1" o-- "0..1" FichaTecnica
  FichaTecnica "*" --> "*" Insumo : consome
  Comanda "1" *-- "*" ItemComanda
  ItemComanda "*" --> "1" Produto
  ItemComanda "1" --> "0..*" PedidoProducao
  Comanda "*" --> "0..1" Cliente
  Comanda "1" --> "0..1" Venda : gera
  Venda "1" *-- "1..*" Pagamento
  Venda "1" --> "0..*" NFCe
  Venda "*" --> "1" SessaoCaixa
  SessaoCaixa "1" *-- "*" MovimentoCaixa
  SessaoCaixa "*" --> "1" Usuario : operador
  Pagamento "0..1" --> "0..1" EventoAdquirente : concilia
  Fornecedor "1" --> "*" ContaPagar
  Perda "*" --> "1" Insumo
  Venda "1" --> "*" LancamentoContabil : origina
  LancamentoContabil "*" --> "2..*" ContaContabil : D e C
  Usuario "1" --> "*" TrilhaAuditoria
```

Agregados sugeridos para a camada de domínio: **Comanda** (com seus itens), **Venda** (com pagamentos e NFC-e), **SessaoCaixa** (com movimentos), **LancamentoContabil** (com linhas de débito e crédito) e **Produto** (com parâmetro fiscal e ficha técnica). Cada agregado é gravado em uma única transação.

## 7. Modelo de dados (entidade-relacionamento)

Proposta para PostgreSQL. Toda tabela tem `id` UUID, `filial_id`, `criado_em`, `atualizado_em` e `criado_por`; as tabelas fiscais e contábeis são imutáveis após autorização (correção só por evento ou estorno).

```mermaid
erDiagram
  FILIAL ||--o{ USUARIO : emprega
  PERFIL ||--o{ USUARIO : classifica
  PERFIL ||--o{ PERFIL_PERMISSAO : concede
  FILIAL ||--o{ MESA : possui
  PRODUTO ||--o| PARAMETRO_FISCAL : tem
  PRODUTO ||--o| FICHA_TECNICA : possui
  FICHA_TECNICA ||--o{ FICHA_ITEM : compoe
  INSUMO ||--o{ FICHA_ITEM : usado_em
  INSUMO ||--o{ LOTE : estoca
  INSUMO ||--o{ MOVIMENTO_ESTOQUE : movimenta
  MESA ||--o{ COMANDA : recebe
  CLIENTE ||--o{ COMANDA : consome
  COMANDA ||--|{ ITEM_COMANDA : contem
  PRODUTO ||--o{ ITEM_COMANDA : vendido_como
  ITEM_COMANDA ||--o{ PEDIDO_PRODUCAO : gera
  COMANDA ||--o| VENDA : fecha_em
  SESSAO_CAIXA ||--o{ VENDA : registra
  SESSAO_CAIXA ||--o{ MOVIMENTO_CAIXA : tem
  USUARIO ||--o{ SESSAO_CAIXA : opera
  VENDA ||--|{ PAGAMENTO : recebe
  VENDA ||--o{ NFCE : documenta
  PAGAMENTO ||--o| EVENTO_ADQUIRENTE : concilia
  CLIENTE ||--o{ FIADO_TITULO : deve
  FORNECEDOR ||--o{ COMPRA : fornece
  COMPRA ||--|{ COMPRA_ITEM : lista
  COMPRA ||--o{ CONTA_PAGAR : gera
  ORDEM_PRODUCAO ||--o{ MOVIMENTO_ESTOQUE : baixa
  PERDA ||--o{ MOVIMENTO_ESTOQUE : baixa
  CONTA_CONTABIL ||--o{ LINHA_LANCAMENTO : recebe
  LANCAMENTO ||--|{ LINHA_LANCAMENTO : compoe
  VENDA ||--o{ LANCAMENTO : origina
  USUARIO ||--o{ AUDITORIA : gera
  PRODUTO {
    uuid id PK
    string codigo UK
    string nome
    string praca
    decimal preco
    decimal preco_promo
    decimal custo
    boolean controla_estoque
    boolean ativo
  }
  PARAMETRO_FISCAL {
    uuid produto_id PK
    string ncm
    string cest
    string cfop
    string csosn
    string origem
  }
  COMANDA {
    uuid id PK
    int numero
    int mesa
    string status
    boolean servico
    decimal desconto
    uuid cliente_id FK
    uuid sessao_abertura FK
  }
  VENDA {
    uuid id PK
    string codigo UK
    string origem
    decimal total
    uuid sessao_id FK
  }
  PAGAMENTO {
    uuid id PK
    uuid venda_id FK
    string forma
    decimal valor
    decimal taxa
  }
  NFCE {
    uuid id PK
    int numero
    string chave UK
    string status
    string protocolo
    uuid venda_id FK
  }
  SESSAO_CAIXA {
    uuid id PK
    uuid operador_id FK
    decimal fundo
    decimal esperado
    decimal contado
    string status_conferencia
  }
  LANCAMENTO {
    uuid id PK
    date data
    string origem
    string documento
    boolean estornado
  }
  LINHA_LANCAMENTO {
    uuid id PK
    uuid lancamento_id FK
    string conta_codigo FK
    char tipo
    decimal valor
  }
```

### Restrições e índices essenciais

| Tabela | Restrição ou índice | Motivo |
| --- | --- | --- |
| lancamento + linha\_lancamento | Gatilho: soma de débitos = soma de créditos | Partidas dobradas (RN-14) |
| nfce | Único (filial, serie, numero) e único (chave) | Numeração fiscal sem duplicidade |
| pagamento | Soma por venda ≥ total da venda | Venda sem recebimento incompleto |
| fiado\_titulo | Soma em aberto por cliente ≤ limite | Limite de crédito (RN-04) |
| sessao\_caixa | No máximo uma sessão aberta por filial | Um caixa físico por vez |
| comanda | Único (filial, mesa) com status aberta | Uma comanda aberta por mesa |
| auditoria | Somente inserção; sem UPDATE nem DELETE | Imutabilidade da trilha |
| produto | Inativação lógica; exclusão só sem histórico | Preserva vendas passadas |

## 8. Diagramas de sequência

### 8.1 Fechar conta com NFC-e e lançamento contábil (UC03, UC04)

O recebimento é confirmado ao operador sem esperar a SEFAZ: a nota segue por fila e o resultado aparece depois no painel fiscal.

```mermaid
sequenceDiagram
  autonumber
  actor Op as Caixa/Garçom
  participant PDV as PDV (cliente web)
  participant API as API ERP
  participant PAG as PagBank
  participant FIL as Fila de eventos
  participant FIS as Provedor fiscal
  participant CTB as Contabilidade
  Op->>PDV: Fechar conta (F4)
  PDV->>API: GET comanda e total
  API-->>PDV: Subtotal, serviço, desconto, total
  Op->>PDV: Informa pagamento misto
  alt Contém PIX ou cartão
    PDV->>API: Solicita cobrança
    API->>PAG: Cria cobrança
    PAG-->>API: QR ou autorização
    API-->>PDV: Aguardando confirmação
  end
  PDV->>API: POST fechar conta
  API->>API: Valida limite de fiado, caixa aberto, soma >= total
  API->>API: Transação: venda, pagamentos, gaveta, pontos, fecha comanda
  API->>FIL: Publica VendaConcluida
  API-->>PDV: Recibo e troco
  FIL->>FIS: Emitir NFC-e
  alt Autorizada
    FIS-->>FIL: Chave e protocolo
    FIL->>API: Atualiza nota Autorizada
  else Rejeitada
    FIS-->>FIL: Motivo da rejeição
    FIL->>API: Nota Rejeitada com itens a corrigir
  else Sem conexão
    FIL->>API: Nota em Contingência
  end
  FIL->>CTB: Gerar lançamento da venda
  CTB-->>API: Lançamento balanceado
```

### 8.2 Webhook do PagBank e conciliação (UC08)

```mermaid
sequenceDiagram
  autonumber
  participant PAG as PagBank
  participant WH as Receptor de webhook
  participant CON as Conciliador
  participant DB as Banco de dados
  actor Ger as Gerente/Caixa
  PAG->>WH: Evento de pagamento
  WH->>WH: Valida assinatura e idempotência
  WH->>DB: Grava evento bruto
  WH->>CON: Processa evento
  CON->>DB: Busca pagamento por referência
  alt Valor igual
    CON->>DB: Marca Conciliado
  else Valor diferente
    CON->>DB: Marca Divergente
    CON-->>Ger: Alerta na Central de Relatórios
  else Sem pagamento vinculado
    CON->>DB: Marca Órfão (PIX direto)
    CON-->>Ger: Alerta de recebimento sem comanda
  end
  Ger->>CON: Resolve pendência com justificativa
  CON->>DB: Registra resolução e trilha de auditoria
```

### 8.3 Troca de turno e conferência de caixa (UC06, UC07)

```mermaid
sequenceDiagram
  autonumber
  actor A as Operador atual
  actor B as Próximo operador
  actor G as Gerente
  participant API as API ERP
  A->>API: Encerrar turno com total contado
  API->>API: Esperado = fundo + dinheiro + suprimentos - sangrias
  API->>API: Diferença = contado - esperado
  API->>API: Monta nota de passagem (comandas, contas pedidas, produção, fiado)
  API-->>A: Turno fechado, status Pendente
  B->>API: Abrir caixa com contagem da gaveta
  API-->>B: Mostra nota de passagem
  G->>API: Filtra turnos pendentes
  API-->>G: Lista com diferenças
  alt Diferença igual a zero
    G->>API: Conferido
  else Diferença diferente de zero
    G->>API: Conferido ou Divergente + justificativa
    API->>API: Exige justificativa preenchida
  end
  API->>API: Grava responsável e trilha de auditoria
```

## 9. Diagramas de estado

Cada máquina de estados deve ser implementada como transições explícitas no domínio, com evento de auditoria por transição.

### 9.1 Comanda

```mermaid
stateDiagram-v2
  [*] --> Aberta : abrir na mesa
  Aberta --> Aberta : lançar item, aplicar desconto
  Aberta --> ContaPedida : pedir conta (garçom ou app)
  ContaPedida --> Aberta : reabrir para novo item
  Aberta --> Paga : pagamento completo
  ContaPedida --> Paga : pagamento completo
  Aberta --> Cancelada : cancelar (sem itens enviados)
  Aberta --> Cancelada : cancelar com itens enviados (só Gerente)
  ContaPedida --> Cancelada : cancelar (só Gerente)
  Paga --> [*]
  Cancelada --> [*]
```

### 9.2 Pedido na produção (KDS)

```mermaid
stateDiagram-v2
  [*] --> Novo : enviar à cozinha ou bar
  Novo --> EmPreparo : iniciar preparo
  EmPreparo --> Pronto : marcar pronto
  Pronto --> Entregue : confirmar entrega
  Entregue --> Pronto : corrigir com motivo (Gerente)
  Novo --> Cancelado : cancelamento autorizado
  EmPreparo --> Cancelado : cancelamento autorizado
  Entregue --> [*]
  Cancelado --> [*]
  note right of EmPreparo
    Alerta de atraso quando o tempo
    total atinge o prazo da praça
  end note
```

### 9.3 NFC-e

```mermaid
stateDiagram-v2
  [*] --> Pendente : venda concluída
  Pendente --> Rejeitada : item sem parametrização fiscal
  Pendente --> Contingencia : sem conexão
  Pendente --> Autorizada : SEFAZ autoriza
  Rejeitada --> Pendente : cadastro corrigido, reenviar
  Contingencia --> Autorizada : transmitida ao voltar a conexão
  Contingencia --> Rejeitada : SEFAZ rejeita
  Autorizada --> Cancelada : evento de cancelamento no prazo legal
  Autorizada --> [*]
  Cancelada --> [*]
```

### 9.4 Turno de caixa e conferência

```mermaid
stateDiagram-v2
  [*] --> Aberto : abrir caixa com fundo
  Aberto --> Aberto : venda, sangria, suprimento
  Aberto --> Pendente : fechar com contagem
  Pendente --> Conferido : gerente confere (justifica se houver diferença)
  Pendente --> Divergente : gerente marca com motivo
  Divergente --> Conferido : apuração concluída com justificativa
  Conferido --> [*]
```

## 10. Diagrama de atividades: da venda ao fechamento

O fluxo mostra o ciclo de uma venda com as raias de responsabilidade (salão, cozinha, caixa, fiscal e retaguarda) e os desvios obrigatórios.

```mermaid
flowchart TB
  subgraph SAL[Salão]
    A1([Cliente senta]) --> A2[Abrir comanda na mesa]
    A2 --> A3[Lançar itens]
    A3 --> A4{Produto controla estoque?}
    A4 -- Sim e sem saldo --> A5[Bloquear item e avisar]
    A5 --> A3
    A4 -- Não ou com saldo --> A6[Baixar estoque e enviar à produção]
  end
  subgraph COZ[Cozinha e Bar]
    B1[Pedido novo no KDS] --> B2[Iniciar preparo]
    B2 --> B3[Marcar pronto]
    B3 --> B4[Garçom retira e entrega]
  end
  subgraph CX[Caixa]
    C1[Pedir conta] --> C2[Fechar conta]
    C2 --> C3{Caixa aberto?}
    C3 -- Não --> C4[Abrir caixa com fundo]
    C4 --> C5
    C3 -- Sim --> C5[Registrar pagamento misto]
    C5 --> C6{Soma maior ou igual ao total?}
    C6 -- Não --> C7[Mostrar valor faltante]
    C7 --> C5
    C6 -- Sim --> C8{Há fiado?}
    C8 -- Sim --> C9{Cliente dentro do limite?}
    C9 -- Não --> C7
    C9 -- Sim --> C10[Somar dívida do cliente]
    C8 -- Não --> C11
    C10 --> C11[Concluir venda e creditar pontos]
  end
  subgraph FIS[Fiscal e contabilidade]
    D1[Montar NFC-e] --> D2{Itens parametrizados?}
    D2 -- Não --> D3[Nota Rejeitada: corrigir cadastro]
    D3 --> D1
    D2 -- Sim --> D4{Conexão disponível?}
    D4 -- Não --> D5[Nota em Contingência]
    D5 --> D6
    D4 -- Sim --> D6[Transmitir e autorizar]
    D6 --> D7[Lançar contabilidade da venda]
  end
  subgraph RET[Retaguarda]
    E1[Conciliar PagBank] --> E2[Conferir caixa do turno]
    E2 --> E3[Apurar DAS e emitir relatórios]
  end
  A6 --> B1
  B4 --> C1
  C11 --> D1
  D7 --> E1
```

## 11. Arquitetura de produção e implantação

Proposta, não herdada do protótipo: um monólito modular com fila de eventos e cliente offline-first. Começar por um monólito reduz custo operacional para um restaurante único e deixa os limites dos módulos prontos para extração futura.

### 11.1 Componentes

```mermaid
flowchart TB
  subgraph CLI[Clientes]
    PDV[PDV e Caixa - PWA offline]
    KDS[KDS e Painel TV]
    APP[App do Cliente - QR]
    BO[Retaguarda e Relatórios]
  end
  subgraph BE[Servidor - monólito modular]
    GW[API REST e WebSocket]
    AUTH[Acesso e perfis]
    OPE[Operação: comanda, pedido, KDS]
    FIN[Financeiro: caixa, fiado, contas a pagar]
    EST[Estoque e produção]
    FISC[Fiscal e tributos]
    CTB[Contabilidade]
    REL[Relatórios]
    AUD[Auditoria]
  end
  subgraph INF[Infraestrutura]
    DB[(PostgreSQL)]
    Q[[Fila de eventos]]
    OBJ[(Armazenamento de arquivos)]
    CACHE[(Cache)]
  end
  subgraph EXT[Integrações externas]
    PAG[PagBank]
    NFE[Provedor de NFC-e]
    IFD[iFood]
  end
  PDV --> GW
  KDS --> GW
  APP --> GW
  BO --> GW
  GW --> AUTH
  GW --> OPE
  GW --> FIN
  GW --> EST
  GW --> FISC
  GW --> CTB
  GW --> REL
  OPE --> Q
  FIN --> Q
  Q --> FISC
  Q --> CTB
  Q --> EST
  OPE --> DB
  FIN --> DB
  EST --> DB
  FISC --> DB
  CTB --> DB
  REL --> DB
  AUD --> DB
  GW --> CACHE
  FISC --> OBJ
  FIN <--> PAG
  FISC <--> NFE
  OPE <--> IFD
  OPE -. eventos .-> AUD
  FIN -. eventos .-> AUD
```

### 11.2 Implantação e operação offline

```mermaid
flowchart LR
  subgraph LOJ[Loja - Filial 01]
    D1[Terminal PDV]
    D2[Tablet do garçom]
    D3[Tela da cozinha]
    D4[Impressora fiscal e térmica]
    RT[Roteador com 4G de contingência]
  end
  subgraph NUV[Nuvem]
    LB[Balanceador com TLS]
    AP[Aplicação - 2 instâncias]
    PG[(PostgreSQL gerenciado com réplica)]
    BK[(Backup diário e retenção fiscal)]
  end
  D1 --> RT
  D2 --> RT
  D3 --> RT
  D4 --> D1
  RT --> LB
  LB --> AP
  AP --> PG
  PG --> BK
```

### 11.3 Decisões de arquitetura

| Decisão | Escolha proposta | Motivo |
| --- | --- | --- |
| Estilo | Monólito modular com um módulo por contexto (operação, financeiro, estoque, fiscal, contábil) | Menor custo e complexidade para uma loja; fronteiras claras para evoluir |
| Cliente | PWA com fila local (IndexedDB) | Dinheiro e fiado precisam funcionar sem internet, como no protótipo |
| Sincronização | Eventos idempotentes com chave de operação gerada no cliente | Reenvio seguro após queda de conexão, sem duplicar venda |
| Tempo real | WebSocket para KDS, painel de TV e chamadas de garçom | Atualização imediata sem polling |
| Banco | PostgreSQL com transações por agregado | Integridade de partidas dobradas, estoque e caixa |
| Fiscal | Provedor de documentos fiscais via fila com retentativa | Isola a SEFAZ e suporta contingência |
| Pagamentos | Webhook com assinatura, idempotência e conciliação assíncrona | PagBank pode reenviar eventos |
| Segurança | Autenticação por token, RBAC por permissão, TLS, criptografia de CPF em repouso, trilha imutável | LGPD e auditoria |
| Observabilidade | Logs estruturados, métricas por módulo e alertas de fila fiscal parada | Detectar nota presa antes do fechamento do dia |

## 12. Regras de negócio, fiscais e de conformidade

As regras abaixo foram extraídas do comportamento do protótipo; as de natureza fiscal e legal estão marcadas para validação pelo contador antes do go-live.

| ID | Regra | Origem |
| --- | --- | --- |
| RN-01 | Produto que controla estoque não pode ser vendido sem saldo; cancelar item devolve o saldo | Protótipo |
| RN-02 | Desconto não excede o subtotal; serviço de 10% é opcional e alimenta o rateio de gorjeta | Protótipo |
| RN-03 | A soma dos pagamentos deve cobrir o total; troco só é calculado sobre dinheiro | Protótipo |
| RN-04 | Fiado exige cliente identificado e dívida + novo fiado ≤ limite; cliente com dívida ou comanda aberta não pode ser excluído | Protótipo |
| RN-05 | Sem conexão: dinheiro e fiado funcionam; PIX, cartão, webhook e conciliação ficam pausados | Protótipo |
| RN-06 | Resgate de fidelidade exige no mínimo 20 pontos e vale R$ 10; o acúmulo segue o ADR-02 (1 ponto a cada R$ 10 pagos) | Protótipo + a definir |
| RN-07 | NFC-e só é emitida com NCM de 8 dígitos, CFOP e CSOSN em todos os itens; caso contrário a nota é rejeitada com a lista de itens | Protótipo |
| RN-08 | Nota em contingência é transmitida ao retornar a conexão, dentro do prazo da legislação da UF | Protótipo + validar |
| RN-09 | Venda sem NFC-e é pendência crítica exibida nos alertas e no painel fiscal | Protótipo |
| RN-10 | Sangria não pode exceder o saldo da gaveta; toda sangria e suprimento exige motivo | Protótipo |
| RN-11 | A troca de turno não exige fechar comandas; elas seguem abertas e entram na nota de passagem | Protótipo |
| RN-12 | Diferença de caixa diferente de zero exige justificativa para conferir; Divergente exige motivo | Protótipo |
| RN-13 | Cancelar comanda com itens já enviados à produção exige perfil Gerente | Protótipo |
| RN-14 | Lançamento contábil exige débitos = créditos; correção é por estorno, nunca por edição | Protótipo + NBC |
| RN-15 | DAS pela alíquota efetiva (RBT12 × alíquota nominal − parcela a deduzir) ÷ RBT12, com segregação de ICMS-ST (CSOSN 500, CFOP 5.405) e PIS/COFINS monofásico; alerta ao passar de 80% do sublimite de R$ 3,6 mi e do teto de R$ 4,8 mi | Protótipo + LC 123/2006, validar |
| RN-16 | Retenção da empresa sobre o serviço limitada a 20% no Simples Nacional; distribuição por pontos de perfil | Protótipo + Lei 13.419/2017, validar |
| RN-17 | CPF e CNPJ validados por dígito verificador; cadastros com histórico são inativados, não excluídos | Protótipo |
| RN-18 | Preço promocional prevalece sobre o preço base; preços por horário (happy hour) sobrepõem ambos na janela configurada | Protótipo |
| RN-19 | CMV teórico vem da ficha técnica, o real do inventário; desvio acima de 5% fica marcado para investigação | Protótipo |
| RN-20 | Cadastro de cliente registra consentimento LGPD; CPF aparece mascarado em relatórios | Protótipo + Lei 13.709/2018 |

### Obrigações acompanhadas pelo sistema

| Obrigação | Periodicidade | Como o sistema apoia |
| --- | --- | --- |
| DAS (PGDAS-D) | Mensal, vencimento dia 20 | Apuração com segregação e relatório de apoio |
| DEFIS | Anual, até 31/03 | Lembrete no painel de conformidade |
| eSocial e FGTS Digital | Conforme calendário oficial | Lembrete; gorjeta rateada entra como base de folha |
| NFC-e | Contínua | Fila, contingência, painel de rejeitadas e vendas sem nota |
| ECAD (música ao vivo) | Conforme licença | Pendência acompanhada no painel de conformidade |
| Alvará, Vigilância Sanitária e AVCB | Conforme vencimento | Alerta antecipado de vencimento |
| Controle de validade e lote (RDC 216/2004) | Contínua | Relatório de estoque e validade com lote |

Os prazos e as alíquotas devem ser parametrizados em tabela versionada por vigência, não fixados no código, para absorver mudanças legislativas sem nova implantação.

## 13. Módulo de relatórios

A Central de Relatórios do protótipo já calcula os 18 relatórios abaixo sobre o estado em memória. Na produção, cada um vira uma consulta parametrizada sobre o banco, com os filtros de período, filial e turno que o protótipo ainda não tem.

| ID | Relatório | Categoria | Fontes de dados | Perfis |
| --- | --- | --- | --- | --- |
| REL-01 | Vendas por forma de pagamento e canal | Vendas | venda, pagamento | Gerente, Contador |
| REL-02 | Curva ABC e margem de contribuição | Vendas | item\_comanda, produto, ficha\_tecnica | Gerente |
| REL-03 | DRE gerencial mensal | Financeiro | venda, lancamento, despesa\_fixa, apuracao\_simples | Gerente, Contador |
| REL-04 | Contas a pagar por vencimento | Financeiro | conta\_pagar, fornecedor | Gerente, Contador |
| REL-05 | Fiado: recebíveis e exposição de crédito | Financeiro | cliente, fiado\_titulo | Gerente |
| REL-06 | Fechamento de caixa e quebras por turno | Financeiro | sessao\_caixa, movimento\_caixa | Gerente |
| REL-07 | Conciliação com adquirente (PagBank) | Financeiro | evento\_adquirente, pagamento | Gerente, Caixa |
| REL-08 | NFC-e: emissão, rejeições e vendas sem nota | Fiscal | nfce, venda, parametro\_fiscal | Gerente, Caixa, Contador |
| REL-09 | Apuração do Simples Nacional (DAS) | Fiscal | venda, produto, parametro\_fiscal, rbt12 | Gerente, Contador |
| REL-10 | Balancete de verificação | Contábil | lancamento, linha\_lancamento, conta\_contabil | Gerente, Contador |
| REL-11 | CMV real × teórico | Estoque | item\_comanda, ficha\_tecnica, movimento\_estoque | Gerente |
| REL-12 | Posição de estoque, ruptura e validade | Estoque | insumo, lote | Gerente |
| REL-13 | Perdas e desperdício | Estoque | perda, movimento\_estoque | Gerente |
| REL-14 | Rateio de serviço (gorjeta) | Pessoas | venda, usuario, perfil, rateio | Gerente |
| REL-15 | Desempenho da cozinha (SLA de preparo) | Operação | pedido\_producao | Gerente |
| REL-16 | Trilha de auditoria | Compliance | auditoria | Gerente |
| REL-17 | LGPD e qualidade do cadastro de clientes | Compliance | cliente | Gerente |
| REL-18 | Painel de conformidade e obrigações | Compliance | calendario\_obrigacao, nfce, sessao\_caixa, filial | Gerente, Contador |

### Requisitos de produção do módulo

- Todo relatório recebe período (dia, semana, mês, intervalo livre), filial e, quando aplicável, turno e operador; o cabeçalho impresso repete esses filtros.
- Cabeçalho padrão: razão social, CNPJ, filial, competência, data e hora de emissão, usuário emissor e número do documento; cada emissão e cada exportação grava evento na trilha de auditoria.
- Exportação em CSV (UTF-8 com BOM, separador ponto e vírgula) e em PDF gerado no servidor; o pacote do contador gera todos os CSV do período em um único arquivo compactado.
- Alertas da tela inicial (NFC-e rejeitada, venda sem nota, evento órfão, turno sem conferência, conta vencendo em 7 dias, insumo abaixo do mínimo) devem ser calculados por consulta indexada, sem varrer o histórico.
- Relatórios pesados (DRE, CMV, balancete) usam visões materializadas atualizadas por evento ou a cada 15 minutos; relatórios operacionais leem direto do banco.
- Dados pessoais saem mascarados por padrão; o Contador não vê CPF completo.
- Agendamento: envio do pacote do contador por e-mail no dia 5 de cada mês e resumo diário do Gerente no fechamento do dia.
- O DRE usa a receita do período e os custos fixos cadastrados; o valor de despesa fixa fixado no código da tela antiga de DRE deve ser removido.

## 14. Requisitos não funcionais e critérios de aceite

As metas abaixo são propostas iniciais para uma operação de uma loja e devem ser confirmadas com o dono do restaurante.

| ID | Categoria | Requisito | Meta proposta |
| --- | --- | --- | --- |
| RNF-01 | Desempenho | Adicionar item à comanda e atualizar totais no PDV | Resposta percebida como imediata (abaixo de 200 ms no cliente) |
| RNF-02 | Desempenho | Fila do KDS atualizada após envio do pedido | Abaixo de 2 s com conexão |
| RNF-03 | Disponibilidade | Operação de salão e caixa sem internet | 100% das vendas em dinheiro e fiado funcionam offline |
| RNF-04 | Disponibilidade | Servidor em horário de funcionamento | 99,5% mensal |
| RNF-05 | Integridade | Sincronização após queda | Nenhuma venda duplicada ou perdida (operações idempotentes) |
| RNF-06 | Segurança | Dados pessoais e autenticação | TLS em trânsito, CPF criptografado em repouso, senha com hash forte, bloqueio por tentativas |
| RNF-07 | Auditoria | Trilha de eventos | Somente inserção, retida por no mínimo 5 anos |
| RNF-08 | Fiscal | Retenção de XML das NFC-e | Conforme prazo legal (confirmar com o contador) |
| RNF-09 | Backup | Banco de dados | Backup diário com teste de restauração mensal |
| RNF-10 | Usabilidade | PDV em tela de toque, teclado e atalhos F2, F4 e F8 | Operável por usuário novo após treinamento curto |
| RNF-11 | Compatibilidade | Navegadores e dispositivos | Chrome e Edge atuais, tablet Android, terminal Windows; layout responsivo com tema claro e escuro |
| RNF-12 | Manutenibilidade | Cobertura de testes das regras RN-01 a RN-20 | Teste automatizado por regra, com os fluxos UC03, UC04 e UC06 em teste ponta a ponta |
| RNF-13 | LGPD | Direitos do titular | Exportar e anonimizar dados de cliente sob solicitação |

### Critérios de aceite (Gherkin)

```gherkin
Funcionalidade: Fechar conta

  Cenário: Pagamento misto com troco
    Dado uma comanda aberta na mesa 3 com total de R$ 40,00
    E o caixa está aberto
    Quando o operador informa R$ 20,00 em PIX e R$ 30,00 em dinheiro
    Então a venda é registrada com duas formas de pagamento
    E o troco exibido é de R$ 10,00
    E a gaveta aumenta em R$ 20,00

  Cenário: Fiado acima do limite
    Dado um cliente com limite de R$ 200,00 e dívida de R$ 185,00
    E uma comanda de R$ 30,00 vinculada a ele
    Quando o operador lança R$ 30,00 em fiado
    Então o pagamento é bloqueado
    E a mensagem informa o disponível de R$ 15,00

  Cenário: Pagamento por PIX sem conexão
    Dado que o sistema está offline
    Quando o operador tenta receber em PIX
    Então o pagamento é bloqueado
    E a mensagem sugere dinheiro ou fiado

Funcionalidade: NFC-e

  Cenário: Item sem parametrização fiscal
    Dado uma venda com o produto Couvert Artístico sem NCM, CFOP e CSOSN
    Quando a NFC-e é emitida
    Então a nota fica Rejeitada
    E a mensagem lista o produto a corrigir

  Cenário: Emissão em contingência
    Dado que o sistema está offline
    Quando uma venda é concluída
    Então a NFC-e fica em Contingência
    E é transmitida automaticamente ao voltar a conexão

Funcionalidade: Caixa

  Cenário: Sangria maior que a gaveta
    Dado uma gaveta com R$ 150,00
    Quando o operador registra sangria de R$ 200,00
    Então a operação é bloqueada

  Cenário: Conferência com diferença
    Dado um turno fechado com diferença de R$ 8,00
    Quando o gerente tenta marcar como Conferido sem justificativa
    Então a ação é recusada e a justificativa é exigida

Funcionalidade: Contabilidade

  Cenário: Lançamento desbalanceado
    Dado um lançamento com débitos de R$ 100,00 e créditos de R$ 90,00
    Quando o usuário tenta salvar
    Então o sistema recusa e indica a diferença de R$ 10,00
```

## 15. Plano de implementação, riscos e dívidas técnicas

O plano ordena as entregas por dependência e por risco: primeiro o que protege o dinheiro e o fisco, depois o que melhora a operação e a gestão. Durações dependem do tamanho da equipe e ficam para a estimativa conjunta.

| Fase | Entrega | Requisitos | Critério de saída |
| --- | --- | --- | --- |
| 0. Fundação | Repositório, CI, banco, autenticação, perfis e permissões, trilha de auditoria, cliente PWA com fila offline | RF-31, RF-32, RNF-03, RNF-05, RNF-06 | Login por perfil e evento auditado de ponta a ponta; venda criada offline sincroniza sem duplicar |
| 1. Núcleo de venda | Cadastro de produtos e parâmetro fiscal, mesas, comanda, itens, estoque simples, pagamento misto, fiado | RF-01 a RF-07, RF-17, RF-26 | Cenários Gherkin de fechar conta aprovados |
| 2. Produção | KDS por praça, painel de TV, tempo real por WebSocket | RF-08, RF-09 | Pedido enviado aparece no KDS e retorna como pronto |
| 3. Caixa e fiscal | Sessão de caixa, troca de turno, conferência, NFC-e com contingência e rejeição, integração PagBank e conciliação | RF-11 a RF-16 | Cenários de caixa e NFC-e aprovados; homologação do provedor fiscal e do PagBank concluída |
| 4. Retaguarda | Compras e contas a pagar, ficha técnica, inventário, perdas, produção, plano de contas e lançamentos automáticos | RF-19 a RF-25 | Balancete fecha com os lançamentos gerados pelas vendas |
| 5. Gestão | DRE, apuração do Simples, CMV, rateio, engenharia de cardápio, preços por horário, Central de Relatórios | RF-18, RF-27 a RF-29 | 18 relatórios conferidos pelo contador com dados reais de um mês |
| 6. Canais | App do cliente por QR, delivery, reservas e fila de espera | RF-10, RF-30 | Pedido pelo QR chega ao KDS e paga por PIX |

### Dívidas técnicas do protótipo que não devem ser portadas

| Ponto no protótipo | Efeito | Tratamento na produção |
| --- | --- | --- |
| Estado global único em memória (S) e perda de dados ao recarregar | Sem persistência nem multiusuário | Banco de dados e API; cliente só mantém fila offline |
| Funções sobrescritas em camadas ao longo das versões (ex.: fechamento de caixa e exclusão de conta a pagar redefinidas) | Comportamento difícil de rastrear | Implementar cada regra uma vez, no domínio, com testes |
| Despesa fixa de R$ 800 no código da tela antiga de DRE e curva de pedidos por hora fixa em Indicadores | Números que não refletem a operação | Calcular a partir de cadastro e do histórico |
| Telas duplicadas de fornecedores (Fornecedores e Compras, e Fornecedores cadastro) | Dois caminhos para o mesmo cadastro | Unificar em um único módulo de fornecedores e compras |
| Couvert Artístico sem parametrização fiscal | NFC-e rejeitada para o item | Aplicar o ADR-03 (serviço separado com NFS-e) e confirmar o ISS com o contador antes do go-live |
| Taxas de adquirência fixas (PIX 1% e cartão 2,5%) | Líquido estimado, não real | Ler a taxa efetiva do extrato do PagBank na conciliação |
| Permissões fixas em código por perfil | Mudança exige nova versão | Tabela de permissões editável pelo Gerente |

### Riscos principais

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| Integração fiscal e prazo de homologação | Bloqueia o go-live | Iniciar a homologação na fase 3 em paralelo ao desenvolvimento |
| Regras tributárias mudam ou são mal interpretadas | Imposto calculado errado | Parâmetros versionados por vigência e validação mensal do contador |
| Queda de internet no horário de pico | Perda de venda ou de nota | Cliente offline-first, 4G de contingência e fila fiscal com retentativa |
| Resistência da equipe ao novo fluxo de caixa e troca de turno | Operação paralela em papel | Treinamento por perfil e piloto em um turno antes da virada |
| Migração de cadastros, saldos de estoque e fiado | Saldo inicial incorreto | Inventário e conferência de fiado antes da virada, com carga validada |

## 16. Modelos de lançamento contábil

Esta seção define, para cada evento do sistema, as contas de débito e crédito que o motor contábil (UC13) deve gerar. Os códigos de conta são os do plano do protótipo; contas marcadas como nova precisam ser criadas. A classificação de itens tributários e trabalhistas deve ser validada pelo contador responsável antes do go-live.

### 16.1 Regras do motor contábil

- Todo lançamento nasce de um evento de negócio e carrega origem, documento (número da compra, chave da NFC-e, id do turno) e filial; lançamentos manuais exigem histórico e documento.
- Idempotência: a chave do evento impede gerar duas vezes o mesmo lançamento quando uma fila reenvia a mensagem.
- Data do lançamento é a data operacional do turno, não a data do relógio; uma venda após a meia-noite no turno da noite pertence ao dia em que o turno abriu.
- Débitos = créditos (RN-14); só contas analíticas recebem linha; conta inativa é recusada.
- Período contábil fechado pelo contador bloqueia novos lançamentos e estornos; correção posterior entra no período aberto com histórico explicando.
- Correção é por estorno com vínculo ao lançamento original, nunca por edição ou exclusão.
- Evento que falha na geração vai para uma fila de exceções visível ao Gerente e ao Contador, sem travar a operação.
- Valores em centavos inteiros; arredondamento apenas na apresentação e na emissão fiscal.

### 16.2 Modelos por evento

| ID | Evento (gatilho) | Débito | Crédito | Observações |
| --- | --- | --- | --- | --- |
| LC-01 | Venda recebida em dinheiro | 1.1.01.01 Caixa geral | 4.1.01 Vendas de alimentos, 4.1.02 Vendas de bebidas ou 4.1.03 Serviços (nova), conforme o item | Valor líquido do desconto incondicional; um crédito por natureza de receita |
| LC-02 | Venda recebida em PIX ou cartão | 1.1.01.03 Adquirentes a receber | Mesmas contas de receita do LC-01 | Valor bruto da venda |
| LC-03 | Venda em fiado | 1.1.02.01 Clientes (fiado) | Mesmas contas de receita do LC-01 | Vincula o título ao cliente |
| LC-04 | Serviço de 10% cobrado na conta | Mesma conta de recebimento da venda | 2.1.02.02 Gorjetas a repassar (nova) | Não é receita da empresa (Lei 13.419/2017), validar com o contador |
| LC-05 | CMV da venda | 3.1.01 CMV Alimentos, 3.1.02 CMV Bebidas ou 3.1.03 CMV Embalagens | 1.1.04.01 Matéria-prima, 1.1.04.02 Embalagens, 1.1.04.03 Revenda ou 1.1.04.04 Em elaboração, conforme a origem do custo | Custo da ficha técnica no custo médio do momento; uma linha por natureza |
| LC-06 | Provisão do DAS na venda | 4.2.01 Simples Nacional sobre vendas (nova, hoje 3.3.07) | 2.1.03.01 Simples Nacional a recolher | Alíquota efetiva com segregação; dedução da receita bruta, validar |
| LC-07 | Ajuste mensal do DAS | 4.2.01 (ou crédito se a provisão excedeu) | 2.1.03.01 (ou débito) | Diferença entre a provisão diária e o valor apurado no PGDAS-D |
| LC-08 | Pagamento do DAS | 2.1.03.01 Simples Nacional a recolher | 1.1.01.02 Bancos conta movimento | Data do pagamento |
| LC-09 | Liquidação do adquirente | 1.1.01.02 Bancos (valor líquido) e 3.3.06 Tarifas de adquirentes (taxa real) | 1.1.01.03 Adquirentes a receber (valor bruto) | Taxa vem do extrato do PagBank, não de percentual fixo |
| LC-10 | Recebimento de fiado | 1.1.01.01 Caixa geral, 1.1.01.02 Bancos ou 1.1.01.03 Adquirentes, conforme a forma | 1.1.02.01 Clientes (fiado) | Baixa o título do cliente |
| LC-11 | Compra de insumo ou mercadoria | 1.1.04.01, 1.1.04.02 ou 1.1.04.03 conforme o item | 2.1.01.01 Fornecedores nacionais | Inclui frete rateado; sem crédito de imposto no Simples, validar |
| LC-12 | Pagamento a fornecedor | 2.1.01.01 Fornecedores nacionais | 1.1.01.02 Bancos (ou 1.1.01.01 se for dinheiro) | Data da baixa |
| LC-13 | Perda registrada | 3.1.04 Perdas normais, 3.2.01 Evitáveis, 3.2.02 Comerciais ou 3.2.03 Sinistro, conforme o motivo | Estoque de origem (1.1.04.01 a 1.1.04.04) | Mapeamento de motivo na tabela 16.3 |
| LC-14 | Cortesia | 3.3.01 Despesa com cortesias | Estoque de origem do item | Registra o custo do item, não o preço de venda |
| LC-15 | Doação | 3.3.02 Doações | Estoque de origem do item | Exige documento da doação |
| LC-16 | Ordem de produção (consumo de insumos) | 1.1.04.04 Estoque em elaboração | 1.1.04.01 e 1.1.04.02 | O CMV da venda do preparo baixa 1.1.04.04 |
| LC-17 | Ajuste de inventário, falta | 3.2.01 Perdas evitáveis | Estoque contado | Diferença acima de 5% marca investigação (RN-19) |
| LC-18 | Ajuste de inventário, sobra | Estoque contado | 3.1.01, 3.1.02 ou 3.1.03 conforme o grupo | Reduz o CMV do período |
| LC-19 | Abertura de caixa e suprimento | 1.1.01.01 Caixa geral | 1.1.01.02 Bancos conta movimento | Fundo de troco não é capital |
| LC-20 | Sangria | 1.1.01.02 Bancos conta movimento | 1.1.01.01 Caixa geral | Depósito do valor retirado da gaveta |
| LC-21 | Quebra de caixa, falta | 3.3.08 Quebras de caixa (nova) | 1.1.01.01 Caixa geral | Só após conferência pelo Gerente |
| LC-22 | Quebra de caixa, sobra | 1.1.01.01 Caixa geral | 2.1.04.01 Sobras de caixa a apurar (nova) | Fica em passivo até a apuração da causa |
| LC-23 | Rateio de gorjeta (fechamento) | 2.1.02.02 Gorjetas a repassar | 2.1.02.01 Salários a pagar (parcela distribuída) e 2.1.03.02 Encargos sobre gorjeta a recolher (nova, parcela retida) | Tratamento da parcela retida e dos encargos validado com o contador |
| LC-24 | Comissão de marketplace | 3.3.09 Comissões de marketplace (nova) | 1.1.01.03 Adquirentes a receber | A receita bruta entra integral pelo LC-02 |
| LC-25 | Folha, aluguel e despesas fixas | 3.3.03, 3.3.04 e demais contas de despesa | 2.1.02.01, 2.1.01.01 ou 1.1.01.02 | Lançamento recorrente pelo Gerente ou importado do contador |
| LC-26 | Cancelamento ou devolução de venda | Inverso de LC-01 a LC-06 | Inverso de LC-01 a LC-06 | Estorno vinculado e devolução do estoque; NFC-e cancelada ou documento de devolução |

### 16.3 Mapeamento de motivo de perda para conta

| Motivo | Conta de débito |
| --- | --- |
| Aparas e rendimento já previstos na ficha técnica | 3.1.04 Perdas normais de produção |
| Erro de preparo, quebra ou avaria, vencimento ou validade, sobra de preparo descartada | 3.2.01 Perdas evitáveis |
| Devolução, troca, contestação de cliente, garantia de fornecedor | 3.2.02 Perdas comerciais |
| Furto, roubo, incêndio, enchente, falta de energia | 3.2.03 Perdas por sinistro |

### 16.4 Contas a criar ou ajustar no plano

| Conta | Situação | Motivo |
| --- | --- | --- |
| 4.1.03 Serviços (couvert artístico) | Nova | Receita de serviço separada da mercadoria (ADR-03) |
| 4.2 Deduções da receita, 4.2.01 Simples Nacional sobre vendas | Nova; mover a 3.3.07 | O imposto sobre vendas é dedução da receita bruta, não despesa operacional |
| 2.1.02.02 Gorjetas a repassar | Nova | O serviço de 10% é passivo, não receita |
| 2.1.03.02 Encargos sobre gorjeta a recolher | Nova | Parcela retida para encargos |
| 2.1.04.01 Sobras de caixa a apurar | Nova | Sobra de caixa fica em passivo até conferência |
| 3.3.08 Quebras de caixa | Nova | Falta de caixa conferida |
| 3.3.09 Comissões de marketplace | Nova | Despesa de canal de delivery |
| Códigos do plano referencial | Revisar com o contador | No protótipo as contas de receita aparecem com códigos de referência da mesma família das contas de custo |

### 16.5 Exemplo conferido com a venda D-01 do protótipo

| Evento | Conta | Débito | Crédito |
| --- | --- | --- | --- |
| Venda | 1.1.01.01 Caixa geral | R$ 150,00 |  |
| Venda | 1.1.01.03 Adquirentes a receber | R$ 342,00 |  |
| Venda | 4.1.01 Vendas de alimentos |  | R$ 140,00 |
| Venda | 4.1.02 Vendas de bebidas |  | R$ 352,00 |
| CMV | 3.1.01 CMV Alimentos | R$ 178,40 |  |
| CMV | 1.1.04.03 Estoque revenda |  | R$ 178,40 |
| DAS | 3.3.07 Simples Nacional sobre vendas | R$ 29,52 |  |
| DAS | 2.1.03.01 Simples Nacional a recolher |  | R$ 29,52 |
| Total |  | R$ 699,92 | R$ 699,92 |

O lançamento da venda fecha em R$ 492,00 de cada lado; somando CMV e DAS, o total é R$ 699,92 de débito e de crédito.

### 16.6 Divergências do protótipo a corrigir na produção

- O CMV do protótipo (v10.10) já separa por natureza: Alimentos e Bebidas por praça, contra Matéria-prima ou Revenda conforme a origem (LC-05). Embalagens (3.1.03) e Em elaboração ainda não são usados.
- O Simples Nacional é lançado na conta 3.3.07, dentro de despesas operacionais; a produção usa dedução da receita (LC-06).
- O fundo de troco do protótipo (v10.10) é lançado como transferência de Bancos para Caixa a cada abertura de turno (LC-19).
- Não existe conta para o serviço de 10% nem para quebras e sobras de caixa.
- Os lançamentos de demonstração não incluem tarifas de adquirente por venda; a produção reconhece a tarifa real na liquidação (LC-09).
- O pagamento a fornecedor do protótipo (v10.10) pede a forma e sai de Bancos ou de Caixa (LC-12); o pagamento em dinheiro ainda não baixa a gaveta física do caixa.

## 17. Registro de decisões (ADR)

As pendências que estavam em aberto foram resolvidas adotando o padrão que sistemas de gestão de alto nível usam hoje. Todas entram como Adotada; a última coluna indica quem confirma antes do go-live. Reverter uma decisão exige registrar um novo ADR com o motivo.

| ID | Tema | Decisão adotada | Prática de mercado que a sustenta | Validar com |
| --- | --- | --- | --- | --- |
| ADR-01 | Provedor fiscal | Emissão de NFC-e por provedor de API, atrás de uma interface própria (adaptador); prova de conceito em homologação com dois provedores, escolha final por SLA, contingência offline, suporte ao DF, custo por nota e webhooks | Isolar o fornecedor evita dependência e facilita troca; exemplos de mercado: Focus NFe, PlugNotas e NFe.io | Dono e contador |
| ADR-02 | Fidelidade | 1 ponto a cada R$ 10 pagos (exclui serviço e fiado não quitado); 20 pontos valem R$ 10 (retorno aproximado de 5%); validade de 12 meses; estorno dos pontos em cancelamento; todos os parâmetros editáveis | Programas de pontos separam acúmulo, resgate e expiração em regras configuráveis | Dono |
| ADR-03 | Couvert artístico | Tratado como serviço separado da mercadoria: receita em 4.1.03, fora da NFC-e de mercadoria, com NFS-e conforme o município | Segregar receita por atividade evita enquadramento errado no Simples e rejeição de nota | Contador (ISS no DF e anexo do Simples) |
| ADR-04 | Retenção de XML e auditoria | XML de NFC-e guardado por 6 anos (5 anos de prazo decadencial mais margem), em armazenamento de objetos com versionamento e bloqueio contra exclusão; trilha de auditoria por 5 anos; dados pessoais anonimizados após o prazo | Retenção imutável é padrão para documentos fiscais | Contador |
| ADR-05 | Cancelamento e inutilização de NFC-e | Cancelamento por evento dentro do prazo da UF (parametrizado por vigência), só Gerente, justificativa com no mínimo 15 caracteres; fora do prazo, estorno com documento de devolução orientado pelo contador; inutilização automática de lacunas de numeração | Fluxo por evento é o do leiaute oficial; a regra por UF muda e não deve ficar fixa no código | Contador |
| ADR-06 | Multifilial | Modelo multifilial desde o primeiro dia: filial em todas as tabelas, série, CSC e certificado por filial, permissões por filial, relatórios consolidáveis; operação inicial com uma filial | Adicionar filial depois custa muito mais do que nascer preparado | Dono |
| ADR-07 | Reforma Tributária | Motor tributário isolado e versionado por vigência, campos de IBS e CBS previstos no item fiscal, nenhuma regra tributária fora do motor | Mudança legislativa vira dado, não novo código; base legal: EC 132/2023 e LC 214/2025 | Contador |
| ADR-08 | Dinheiro | Valores em centavos inteiros em todo cálculo; arredondamento só na apresentação e na emissão fiscal; rateios entregam o resto ao maior item | Evita erro de ponto flutuante e diferença de centavos entre venda, nota e contabilidade | Time de desenvolvimento |
| ADR-09 | Identificadores e tempo | UUID v7 (ordenável por tempo); datas em UTC no banco e America/Sao\_Paulo na tela; data operacional do turno para vendas após a meia-noite | Chaves ordenáveis ajudam índice e sincronização offline | Time de desenvolvimento |
| ADR-10 | Autenticação | OAuth 2.0 e OpenID Connect com provedor gerenciado; MFA para Gerente e Contador; PIN ou crachá no PDV com troca rápida de operador; hash de senha Argon2id; aprovação por PIN do Gerente em ações sensíveis | Login rápido no salão e proteção forte no backoffice | Time de segurança |
| ADR-11 | Estoque e CMV | Custo médio ponderado móvel; baixa por ficha técnica na venda (CMV permanente) com inventário para ajuste; FEFO na saída por validade | Padrão em food service pela simplicidade e pela rastreabilidade de validade | Contador |
| ADR-12 | Conciliação | Correspondência automática por referência com tolerância zero no valor; taxa real lida do extrato do PagBank; diferença de taxa ajusta a despesa; janela de liquidação de 1 dia para mais ou menos | Tolerância zero com exceções visíveis evita erro silencioso | Gerente |
| ADR-13 | Offline e filas | Padrão outbox transacional com chave de operação gerada no cliente e fila com retentativa e fila de mensagens mortas | Garante entrega e evita duplicidade em queda de conexão | Time de desenvolvimento |
| ADR-14 | Continuidade | Recuperação para qualquer ponto até 15 minutos antes (RPO de 15 min), retorno do serviço em até 4 horas (RTO de 4 h), réplica em outra zona, teste de restauração mensal | Metas típicas para varejo com operação diária | Dono e infraestrutura |
| ADR-15 | Observabilidade | OpenTelemetry para logs, métricas e rastros; alertas para fila fiscal parada por mais de 10 minutos, falha de webhook e divergência de conciliação | Detectar nota presa antes do fechamento do dia | Time de desenvolvimento |
| ADR-16 | Contabilidade | Período fechado pelo contador, lançamento automático por evento com idempotência, estorno em vez de edição, imposto sobre vendas como dedução da receita | Fechamento mensal travado é prática contábil padrão | Contador |
| ADR-17 | Gorjeta | Retenção parametrizada por regime tributário (20% no Simples, 33% nos demais), serviço contabilizado como passivo e nunca como receita | Lei 13.419/2017; passivo evita distorcer receita e imposto | Contador |
| ADR-18 | API e contratos | REST com OpenAPI 3, versionamento /v1, testes de contrato com PagBank e provedor fiscal, webhooks com assinatura HMAC e proteção contra reenvio | Contrato explícito reduz quebra entre equipes e integrações | Time de desenvolvimento |
| ADR-19 | Qualidade e entrega | Pirâmide de testes com teste automatizado por regra RN, ambientes dev, homologação e produção, CI/CD com migração de banco automatizada e feature flags | Entrega contínua com segurança | Time de desenvolvimento |
| ADR-20 | Dados de DEV | Banco limpo populado por script versionado que simula uma operação de 60 dias (vendas, rejeições, divergências, estoque crítico), com CPF e CNPJ válidos gerados e sem pessoas reais; emissão de NFC-e só no ambiente de homologação da SEFAZ | Seed reprodutível dá o mesmo cenário a todos e respeita a LGPD | Time de desenvolvimento |
| ADR-21 | Acessibilidade | Telas de operação em WCAG 2.2 nível AA, navegação completa por teclado, contraste conferido nos temas claro e escuro | Padrão internacional e exigência de grandes clientes | Time de design |
| ADR-22 | LGPD | Base legal registrada por finalidade, consentimento para fidelidade e marketing, encarregado (DPO) nomeado, retenção e anonimização por prazo, registro das operações de tratamento | Lei 13.709/2018 | Dono e jurídico |

### Dependem de dado externo para fechar

- ADR-01: a escolha entre os dois provedores só se confirma após a prova de conceito em homologação.
- ADR-03 e ADR-05: o prazo de cancelamento e o enquadramento do couvert dependem da legislação do DF e da orientação do contador.
- ADR-07: o tratamento da transição da Reforma Tributária para optantes do Simples deve ser confirmado pelo contador a cada nova regulamentação.


## 18. Estado atual da demonstração e alvo após captação

# Fechô ERP — estado atual e alvo

Referência de trabalho em 21/10/2026. A documentação técnica original está preservada em `docs/referencias/Fecho_ERP_documentacao_tecnica_para_desenvolvimento_original.md`. O usuário definiu como objetivo atual um protótipo demonstrável para investidores; produção e homologação serão posteriores à captação.

| Área | Estado verificável no protótipo | Alvo posterior / pendência |
| --- | --- | --- |
| Empresa (A1/A2) | Cadastro do Gerente; DV de CNPJ numérico e alfanumérico; formulário legado de cliente valida o DV do CPF; dados em relatórios e ZIP | Consulta cadastral e validação oficial de IE/IBGE |
| Dinheiro (A6) | Money centraliza centavos, arredondamento e rateio; preço unitário canônico em centavos | Estado legado em reais por compatibilidade; migração integral do domínio conforme ADR-08 na produção. Rateio já entrega o resto ao maior item |
| Receita e DAS (A3/A4/A10) | Gorjeta fora da receita; descontos distribuídos; provisão usa segregação no momento da contabilização | Apuração oficial e ajuste mensal após revisão do contador; lançamentos já contabilizados não são reescritos por simulações |
| Histórico de venda | Preço/custo capturados no cenário; alterações posteriores não mudam vendas anteriores | Evidência de piloto com documentos reais; snapshots legados capturados na migração do cenário |
| Serviço de 10% | Passivo; rateio de valores detalhados, conservando centavos, sem repetição e com reclassificação LC-23 em memória | Folha completa e pagamento dos encargos; classificação a confirmar com contador |
| Fornecedor em dinheiro (A13) | Baixa da gaveta e crédito em Caixa; novo clique não paga outra vez | Conciliação bancária real |
| Contabilidade | Plano, diário, saldos anteriores, balancete, estorno e eventos pendentes; retry de CMV/imposto independente | Fechamento oficial, revisão do plano e cobertura completa dos modelos LC da especificação de produção |
| Pacote do contador (B6) | ZIP genérico com 13 arquivos no mês corrente; 9 na competência anterior | Integração homologada com software contábil, SPED, apuração histórica |
| Roteiro (D5) | 13 passos, duração estimada de 9 minutos; três passagens completas automatizadas no Chromium executaram turno, venda/NFC-e, conciliação, importação XML, cenário fiscal, simulador e download do pacote; sem erro de JavaScript | Ensaio conduzido por apresentador com investidor e teste em tablet/PDV físico |
| Conciliação (B5) | Vínculo por venda/meio/valor, justificativa, tarifa real, LC-09, idempotência e trilha; legado corrigível | Integração PagBank real e importação de extratos de produção |
| App do Cliente (23/10) | Catálogo com busca/categorias; detalhes; sacola editável; observações; lotes de cozinha por ID; conta e pagamento PIX demonstrativo transacional; insumos compartilhados com PDV; encerramento externo e nova comanda | Backend/sessão autorizada por mesa, sincronização e PIX real; inspeção visual desta nova tela pendente por restrição de acesso file://. Ver docs/app-cliente-ux-2026-10-23.md |
| Cardápio (B7) | Matriz histórica de popularidade/margem e simulador isolado de preço, volume, taxas e contribuição; aplicação explícita preserva histórico | Elasticidade e despesas fixas por produto não modeladas |
| Caixa 30 dias (B8) | Calendário de eventos abertos/datados a partir da gaveta; liquidações, duplicidades e dados sem data excluídos com motivo | Saldo bancário integrado e calendário financeiro real |
| CMV (B9) | Alerta acima de 5%; perdas e contagens vinculadas como evidência, hipótese marcada como investigação | Inventários em duas fronteiras para análise histórica por intervalo |
| Fiado (B10) | Títulos para novos fiados, vencimento demonstrativo de 14 dias, baixa parcial por antiguidade, aging/risco; saldo inicial sem data continua desconhecido | Política real de crédito, cobrança e migração de histórico |
| Relatórios (A15) | 18 relatórios, consultas por natureza/período/turno, CSV e impressão; posição e competência explícitas | Registros legados sem data completa continuam identificados como desconhecidos |
| XML de compra (B1) / saúde fiscal (B3) / segregação (A14) | Importação local valida chave/DV, CNPJ, modelo, número, valores por item (quantidade × custo), soma dos itens, componentes reconhecidos do total, duplicatas/parcelas e repetição antes de mutar; preserva vencimento no contas a pagar/B8; evidência de entrada aparece na revisão B3 e no Fiscal; associação direta exige nome normalizado único, IDs da ação não usam campos externos do XML e conflitos/duplicidades bloqueiam aplicação; CFOP/CSOSN de entrada não substituem os de saída nem mudam o DAS automaticamente | Importador demonstrado com CNPJ numérico; componentes não reconhecidos não importam e exigem revisão; nomes diferentes ou duplicados exigem associação manual; validar regras e vínculo com XMLs reais e contador; validar segregação de saída e tratamento de ST com parecer profissional |
| NFC-e N1 | XML local demonstrativo para mercadorias; chave numérica de 44 dígitos com DV calculado; desconto e pagamentos separados, snapshots, bloqueios locais e serviço puro separado; sem assinatura/SEFAZ | XMLDSig, validação XSD, transmissão/retorno SEFAZ, N2/N3 e validade fiscal são roadmap; chave correta não significa documento autorizado |
| Interface (D7/D8) | Atalhos F2/F4/F8 preservados; layout adaptável, toque e foco visível; Verificação histórica de 44 telas sem erro no Chromium headless em desktop/celular, anterior aos redesenhos do App do Cliente e do PDV; emulação touch em tablet retrato (768×1024) e PDV paisagem (1024×768) sem alvos abaixo de 40 px, sem overflow horizontal da página e com tabelas roláveis localmente; três roteiros automatizados completos sem erro | Dispositivos físicos e avaliação conduzida por apresentador/investidor ainda pendentes; JSDOM permanece teste complementar |
| Material investidor (D6/E2–E7) | Tela Protótipo × alvo, minuta e deck editável de 9 slides com comparação pública, modelo de receita, prazos/custeio por fórmula, riscos e métricas explicitamente hipotéticas | Testar preço e posicionamento em entrevistas; substituir prazos/custos e métricas por evidência; E1/E5 externos ainda faltam |
| Produção | Não implementada nesta fase | Backend, banco, multiusuário, autorização, integrações reais, retenção e observabilidade |

| PDV (23/10) | Mapa e catálogo separados; comanda ativa; busca/código/EAN, quantidades e notas por envio; transferência e cancelamento coerentes com KDS; enviados protegidos; recebimento misto vinculado à cobrança, com rollback e integração ao cliente, caixa, fiado, fiscal e contabilidade | Validação visual real do redesenho, equipamentos físicos, cancelamento parcial de enviados, perdas e backend/autorização de produção |

| Cozinha/KDS e TV (23/10) | Tickets e lotes identificáveis, relógios separados, filtro/prazo por praça, estado/versão, confirmação e correção de entrega com histórico; integração Cliente/PDV; TV oculta dados operacionais; SLA alinhado às medições | Conferência visual final aprovada para demonstração (desktop, celular, tablet, TV e diálogos); equipamento físico, produção multiusuário e autenticação reais seguem para a etapa real. Ver docs/kds-ux-2026-10-23.md |

## Fontes e decisões

- CNPJ alfanumérico: [manual oficial de DV da Receita Federal](https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/documentos-tecnicos/cnpj/manual-dv-cnpj.pdf) e [primeiro CNPJ alfanumérico emitido](https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/julho/receita-federal-gera-o-primeiro-cnpj-em-formato-alfanumerico).
- A referência técnica possui descrições históricas de versões antigas. Esta matriz informa o estado atual sem alterar silenciosamente o original.
- Parecer contábil, piloto real, certificado, CSC e credenciamento não foram fornecidos e não serão simulados como entregues.

- Alinhamentos após recebimento da referência: LC-23 cria Salários/Encargos a partir da gorjeta; LC-24 separa comissão em 3.3.09; datas operacionais seguem abertura do turno em America/Sao_Paulo. O recebível de marketplace usa subconta 1.1.01.04 na demonstração.

## Caixa e Conferência — etapa 3, 23/10/2026

Resumo por turno/operador/data operacional; gaveta separada de vendas, recebimentos e eletrônico a conferir. Contagem cega, revisão, diferença justificada, fundo retido e abertura com ciência das comandas; encerramento de dia tem decisão distinta. A passagem preserva comandas e produção. Conferência tem fila, evidências por meio, decisão de apuração, prévia de correção e estorno com motivo. Original e revisão aparecem separados no relatório; a correção não reescreve venda, razão, extrato ou gaveta ativa.

Implementação em `src/cash-operations.js/css`, integração com PDV/MOV/fiado/relatórios e 30 regressões específicas. Renders desktop/celular claro/escuro, 320 px e tablet foram inspecionados; juiz independente aprovou as tarefas sem blocker/major. Perfil é guarda demonstrativa local; evidências são declaradas, sem acesso automático a extrato. Documentação e limites: `docs/caixa-ux-2026-10-23.md`.
