# 06 — Diagramas e modelos

Os modelos abaixo cobrem estrutura, comportamento e interação. O capítulo de [engenharia](04-engenharia.md) define atributos e contratos, a [matriz](02-matriz.md) distingue o estado de cada capacidade e a [especificação funcional](03-requisitos-e-casos.md) descreve o aceite. Cada figura inclui a fonte PlantUML e a imagem vetorial para consulta em tamanho integral.

### 01 — Casos de uso da operação

Atores humanos, trilhas de salão, KDS, caixa e retaguarda do primeiro ciclo. UC-01 a UC-15.

![Casos de uso da operação](uml/01-casos-operacao.svg)

[SVG em tamanho integral](uml/01-casos-operacao.svg) · [Fonte PlantUML](uml/01-casos-operacao.puml)

### 02 — Casos de uso da expansão

Atores, canais, administração e integrações da evolução. UC-09, UC-13 e UC-16 a UC-28.

![Casos de uso da expansão](uml/02-casos-expansao.svg)

[SVG em tamanho integral](uml/02-casos-expansao.svg) · [Fonte PlantUML](uml/02-casos-expansao.puml)

### 03 — Classes de operação

Agregados e relações conceituais de atendimento, venda, pagamento e caixa. As multiplicidades descrevem o modelo de destino.

![Classes de operação](uml/03-classes-operacao.svg)

[SVG em tamanho integral](uml/03-classes-operacao.svg) · [Fonte PlantUML](uml/03-classes-operacao.puml)

### 04 — Classes fiscais e de abastecimento

Relações entre estabelecimento, classificação versionada, venda, compra, evidência e escrituração. A existência da classe não implica que seu fluxo esteja disponível.

![Classes fiscais e de abastecimento](uml/04-classes-fiscal.svg)

[SVG em tamanho integral](uml/04-classes-fiscal.svg) · [Fonte PlantUML](uml/04-classes-fiscal.puml)

### 05 — Componentes

Limites de responsabilidade do cliente, servidor e banco, com pontos de integração externa.

![Componentes](uml/05-componentes.svg)

[SVG em tamanho integral](uml/05-componentes.svg) · [Fonte PlantUML](uml/05-componentes.puml)

### 06 — Implantação

Topologia local e fronteiras de rede, com terminais, servidor e cópia externa de continuidade.

![Implantação](uml/06-implantacao.svg)

[SVG em tamanho integral](uml/06-implantacao.svg) · [Fonte PlantUML](uml/06-implantacao.puml)

### 07 — Pacotes

Dependências propostas entre módulos. As relações orientam extração incremental a partir do monólito modular.

![Pacotes](uml/07-pacotes.svg)

[SVG em tamanho integral](uml/07-pacotes.svg) · [Fonte PlantUML](uml/07-pacotes.puml)

### 08 — Atividade do turno

Jornada desde a abertura do caixa até a conferência, com desvios de produção e pagamento. UC-02 a UC-08.

![Atividade do turno](uml/08-atividade-turno.svg)

[SVG em tamanho integral](uml/08-atividade-turno.svg) · [Fonte PlantUML](uml/08-atividade-turno.puml)

### 09 — Sequência de fechamento de venda

Sessão, versão, idempotência, transação e invalidação após commit. UC-05.

![Sequência de fechamento de venda](uml/09-sequencia-venda.svg)

[SVG em tamanho integral](uml/09-sequencia-venda.svg) · [Fonte PlantUML](uml/09-sequencia-venda.puml)

### 10 — Sequência de pagamento integrado

Tentativa, confirmação por fonte autorizada, recuperação e conciliação. É um contrato de destino. UC-09.

![Sequência de pagamento integrado](uml/10-sequencia-pagamento.svg)

[SVG em tamanho integral](uml/10-sequencia-pagamento.svg) · [Fonte PlantUML](uml/10-sequencia-pagamento.puml)

### 11 — Sequência fiscal

Preparação e transmissão, com autorização, rejeição e resultado incerto. O adaptador depende de homologação. UC-12.

![Sequência fiscal](uml/11-sequencia-fiscal.svg)

[SVG em tamanho integral](uml/11-sequencia-fiscal.svg) · [Fonte PlantUML](uml/11-sequencia-fiscal.puml)

### 12 — Estados operacionais

Ciclos de comanda, pedido da cozinha e turno. As transições extraordinárias exigem autorização e motivo.

![Estados operacionais](uml/12-estados-operacao.svg)

[SVG em tamanho integral](uml/12-estados-operacao.svg) · [Fonte PlantUML](uml/12-estados-operacao.puml)

### 13 — Estados de classificação, compra e emissão fiscal

Máquinas de estado independentes. O perfil aprovado adquire vigência pela data. Conferência da compra, recebimento físico e autorização fiscal têm transições próprias.

![Estados de classificação, compra e emissão fiscal](uml/13-estados-fiscal.svg)

[SVG em tamanho integral](uml/13-estados-fiscal.svg) · [Fonte PlantUML](uml/13-estados-fiscal.puml)

### 14 — Entidades relacionais do MVP

Recorte de tabelas e chaves das migrações atuais. As relações mostram os vínculos escolhidos para operação e conferência fiscal.

![Entidades relacionais do MVP](uml/14-entidades-mvp.svg)

[SVG em tamanho integral](uml/14-entidades-mvp.svg) · [Fonte PlantUML](uml/14-entidades-mvp.puml)

### 15 — Objetos de um fechamento

Instâncias ilustrativas da venda de R$ 32,00 e do troco de R$ 18,00 no cenário de treinamento. UC-05 e UC-24.

![Objetos de um fechamento](uml/15-objetos-fechamento.svg)

[SVG em tamanho integral](uml/15-objetos-fechamento.svg) · [Fonte PlantUML](uml/15-objetos-fechamento.puml)

### 16 — Estrutura interna do servidor

Portas conceituais de entrada e persistência, com módulos participantes e publicação de eventos.

![Estrutura interna do servidor](uml/16-estrutura-interna.svg)

[SVG em tamanho integral](uml/16-estrutura-interna.svg) · [Fonte PlantUML](uml/16-estrutura-interna.puml)

### 17 — Comunicação no KDS

Participantes e ordem de mensagens no avanço de pedido. UC-03.

![Comunicação no KDS](uml/17-comunicacao.svg)

[SVG em tamanho integral](uml/17-comunicacao.svg) · [Fonte PlantUML](uml/17-comunicacao.puml)

### 18 — Visão geral das interações

Encadeamento de envio, produção, recebimento, conciliação e conferência fiscal.

![Visão geral das interações](uml/18-visao-interacoes.svg)

[SVG em tamanho integral](uml/18-visao-interacoes.svg) · [Fonte PlantUML](uml/18-visao-interacoes.puml)

### 19 — Temporização da atualização do KDS

Instantes ilustrativos do lançamento. A escala desenhada não é uma medição do MVP. Ver RNF-03.

![Temporização da atualização do KDS](uml/19-temporizacao.svg)

[SVG em tamanho integral](uml/19-temporizacao.svg) · [Fonte PlantUML](uml/19-temporizacao.puml)

### 20 — Perfil de rastreabilidade

Convenção documental para capacidades, casos de uso e decisões. Os identificadores continuam mantidos nos capítulos, sem dependência de uma ferramenta de modelagem.

![Perfil de rastreabilidade](uml/20-perfil-rastreabilidade.svg)

[SVG em tamanho integral](uml/20-perfil-rastreabilidade.svg) · [Fonte PlantUML](uml/20-perfil-rastreabilidade.puml)

### 21 — Classes de tesouraria e contabilidade

Alocação de títulos, liquidação e movimentos conciliados. A escrituração conserva fato de origem, partidas e versão exportada. UC-09, UC-13 e UC-16.

![Classes de tesouraria e contabilidade](uml/21-classes-gestao.svg)

[SVG em tamanho integral](uml/21-classes-gestao.svg) · [Fonte PlantUML](uml/21-classes-gestao.puml)

### 22 — Classes dos canais do cliente

Visita, sessão, reserva, fila, pedido externo, oferta, música e fidelidade no modelo de destino. UC-18 a UC-23.

![Classes dos canais do cliente](uml/22-classes-canais.svg)

[SVG em tamanho integral](uml/22-classes-canais.svg) · [Fonte PlantUML](uml/22-classes-canais.puml)

### 23 — Estados da tentativa de pagamento

Confirmação no provedor, alocação à venda, revisão e devolução. A conciliação bancária tem ciclo próprio. UC-05, UC-07 e UC-09.

![Estados da tentativa de pagamento](uml/23-estados-pagamento.svg)

[SVG em tamanho integral](uml/23-estados-pagamento.svg) · [Fonte PlantUML](uml/23-estados-pagamento.puml)

### 24 — Inventário com operação aberta

Referência conectada, captura local, envio posterior e aprovação com preservação das saídas posteriores. CAP-15 e UC-04. O [manual do inventário](../inventario-com-loja-aberta.md) descreve os limites de relógio, estoque geral e movimentação física.

![Inventário com operação aberta](uml/24-inventario-aberto.svg)

[SVG em tamanho integral](uml/24-inventario-aberto.svg) · [Fonte PlantUML](uml/24-inventario-aberto.puml)
