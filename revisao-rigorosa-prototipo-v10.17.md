# Revisão rigorosa e revalidação do protótipo Fechô ERP v10.17

Data: 22/10/2026  
Escopo: build HTML v10.17 e módulos em `src/`, confrontados com a documentação técnica atualizada e com a especificação para desenvolvimento fornecida pelo usuário. A seção “Achados” registra o estado original antes das correções; a revalidação abaixo registra o estado atual do protótipo. A especificação de produção continua sendo referência, não prova de integração ou homologação.

## Achados

### P1 — Pagamento negativo passa pelo checkout e deixa venda sem contabilização

**Evidência:** `pay()` soma os quatro valores e verifica apenas se a soma cobre o total; não rejeita cada valor negativo antes de alterar caixa, comanda e histórico (`Fecho_ERP_v10_17.html:217–221`). O `min="0"` no input (`:214`) não é validação do handler e não impede o clique no fluxo atual.

**Reprodução:** em uma comanda de R$ 16, informei Dinheiro = R$ 17 e PIX = -R$ 1 com o app offline. O sistema aceitou a venda, aumentou a gaveta de R$ 100 para R$ 117, guardou `pay.pix = -1`, fechou a comanda e lançou uma exceção no gerador de NFC-e (“Pesos do rateio não podem ser negativos”). Não foi criado lançamento contábil da venda.

**Impacto:** uma entrada inválida altera caixa e conclui a comanda antes de falhar, deixando venda, caixa, NFC-e e razão em estados incompatíveis. Validar cada meio como número finito e não negativo, validar pagamentos/troco, e só então efetivar as mutações; idealmente, tornar o fechamento transacional para que falha posterior não deixe efeitos parciais.

### P1 — Conteúdo de cadastro/cenário importado executa como HTML

**Evidência:** `cat()` interpola o nome do produto diretamente em `innerHTML` (`Fecho_ERP_v10_17.html:224`). A edição/criação de produto aceita texto livre (`:262`), e o carregador de cenário (`:1005–1011`) valida só alguns campos superiores antes de substituir o estado. O nome do produto reaparece como HTML em mais telas. O importador de NF-e extrai `xProd` do XML (`:912`), escapa esse nome na prévia, mas o persiste em estoque (`nfeApply`, `:921+`); o nome do emitente também é persistido como fornecedor. Isso reabre a entrada não confiável em renderizações posteriores.

**Reprodução:** no Chromium real, alterar `S.P[0].n` para `<img src=x onerror=window.__xss=1>` e abrir Salão executou o handler (`window.__xss === 1`). Repeti carregando um JSON de cenário com esse nome e abrindo Salão, com o mesmo resultado. Portanto, não é apenas uma hipótese baseada em `innerHTML`.

**Impacto:** qualquer cenário/XML não confiável pode executar script na origem do protótipo ao renderizar. Corrigir com codificação contextual em todas as saídas HTML dinâmicas (texto e atributos), preferindo `textContent`/construção DOM; validar esquema/tipos e limites no importador; adicionar regressões para cenário e XML com payload HTML. Escapar somente a prévia não protege a persistência.

### P1 — “Couvert Artístico” entra como mercadoria no DAS e na receita contábil

**Evidência:** `freeze()` marca o produto como serviço por `bom: "Serviço"` (`src/sales.js:10`), mas `tax()` inclui todos os itens em `abc` sem excluir `kind === 'service'` (`:40–45`). `post()` divide receita apenas em mercadorias de cozinha/bar e credita `4.1.01` ou `4.1.02`, sem usar `4.1.03` (`:47–59`). Isso contradiz o ADR-03: couvert deve ser receita de serviço em `4.1.03`, fora da NFC-e de mercadoria, com NFS-e conforme o município (`Fecho_ERP_documentacao_tecnica_atualizada.md:1248,1290`).

**Reprodução:** venda isolada do item de demonstração id 6, “Couvert Artístico”, por R$ 8, aparece integralmente em `Sales.fin().rev` e gera DAS de aproximadamente R$ 0,68 pelo Anexo I; o lançamento contábil segue a classificação de mercadoria pela praça “Cozinha”. O teste existente que afirma que serviço não compõe receita/DAS cobre a gorjeta (`s.sv`), não esse item de serviço.

**Impacto:** a demonstração apresenta classificação fiscal e contábil divergente da própria decisão técnica aceita. Separar receitas e cálculo fiscal por atividade; não inferir tratamento completo de ISS/NFS-e sem a validação externa já reconhecida como pendente. Incluir teste específico do produto serviço, não apenas da gorjeta.

### P1 — Fluxos principais não operáveis por teclado

**Evidência:** os itens de navegação são `<a onclick>` sem `href`, papel ou `tabindex` (`Fecho_ERP_v10_17.html:308`); cards e outros controles repetem padrões não semânticos.

**Reprodução:** no Chromium, tentar focar o primeiro item de navegação não moveu o foco para ele. A varredura das telas encontrou 118 alvos `onclick` em elementos não semânticos sem papel ou `tabindex`.

**Impacto:** usuários de teclado não conseguem alcançar/ativar várias ações essenciais; leitores de tela não recebem os controles como ações. Usar botões/links reais, estados de foco visíveis e nomes acessíveis; cobrir navegação e fluxos de venda por teclado.

### P2 — Conferência exibe `NaN%` sem turnos

**Evidência:** o percentual divide por `rows.length` sem tratar zero (`Fecho_ERP_v10_17.html:419`).

**Reprodução:** com `S.TU=[]` e tela `conf`, o cálculo resulta em `NaN%`.

**Impacto:** estado vazio produz indicador inválido. Exibir 0% ou “sem turnos” e adicionar teste de estado vazio.

### P2 — Modal não expõe diálogo nem administra foco

**Evidência:** o modal só injeta conteúdo e exibe o overlay (`Fecho_ERP_v10_17.html:193`); o contêiner é um `div` sem `role="dialog"` ou `aria-modal` (`:38`).

**Reprodução:** ao abrir modal no Chromium, o foco permaneceu em `BODY`, fora do diálogo; `role` e `ariaModal` estavam ausentes.

**Impacto:** teclado e leitor de tela podem operar o fundo coberto e não percebem a mudança de contexto. Aplicar semântica de diálogo, mover/trapar foco, permitir fechar de modo acessível e restaurar o foco ao fechar.

### P2 — Recebimento de fiado por PIX/cartão é aceito no modo offline

**Evidência:** `receive()` valida apenas o método (`src/fiado.js:13–18`); não verifica `S.on` antes de baixar o título, criar o movimento e debitar “Bancos” (`:14–17`). A própria interface informa que PIX e cartão ficam pausados offline (`Fecho_ERP_v10_17.html:196`), e a documentação de estado define dinheiro/fiado como fluxo offline, deixando PIX/cartão dependentes de conexão.

**Reprodução:** com `S.on=false`, criei um título fictício de R$ 10 e chamei `Fiado.receive(30, 5, 'pix', ...)`. A chamada foi aceita, o saldo caiu para R$ 5 e foi criado lançamento contábil como recebimento bancário.

**Impacto:** a interface pode registrar como recebido um pagamento eletrônico que não foi confirmado durante a desconexão. Bloquear PIX/cartão offline ou apresentar o registro como pendente sem liquidar o título até confirmação.

## Revalidação após implementação

Os sete achados originais foram corrigidos no escopo de demonstração:

- **Checkout:** pagamentos inválidos são bloqueados antes das mutações e a finalização tem rollback se uma etapa posterior falhar. Corrigi também um bug introduzido na guarda: a validação agora lê `cmd`/`tot` do escopo real e permite PIX exato online; o teste percorre o pagamento PIX até a NFC-e local.
- **HTML não confiável:** saídas dinâmicas de cadastro são escapadas; cenários com marcação são rejeitados antes de substituir o estado; o nome trazido por XML continua texto no estoque.
- **Serviço:** Couvert Artístico fica fora do Anexo I e é lançado em `4.1.03`; o escopo tributário de ISS/NFS-e permanece explicitamente pendente de validação profissional.
- **Teclado e diálogo:** navegação/cards recebem ativação por teclado; modais expõem semântica e foco. Corrigi também o ciclo de modais encadeados do fechamento de turno para manter o fundo inerte enquanto outro modal está aberto e restaurá-lo apenas ao fechar o último.
- **Estado vazio:** conferência sem turnos mostra percentual válido.
- **Fiado offline:** PIX/cartão não baixam título nem contabilizam recebimento sem conexão.

**Verificação atual:** `npm test` passou com 85/85; `node validacao/walkthrough-demo.cjs` percorreu três vezes os 13 passos, incluindo turno, venda/NFC-e ilustrativa, conciliação, importação XML, cenário fiscal, simulador e ZIP; `git diff --check` não reporta erros de espaço. `npm run build` gerou novamente o HTML v10.17 a partir dos módulos de origem. Testes direcionados cobrem cada correção e regressão da guarda de pagamento.

A revisão de código também identificou nota livre de passagem ainda não escapada e perda de foco no fechamento de caixa seguido do relatório. Ambas foram corrigidas: a nota é codificada em todos os pontos de exibição, e o relatório agora substitui o diálogo de fechamento sem fechar/reabrir o modal. Há testes de regressão com payload HTML e com transferência de foco após a tela ser recriada. Os testes do DOM e Chromium não substituem ensaio físico ou auditoria completa com tecnologia assistiva. Não foi executado teste presencial nesta etapa.

## Limites do protótipo (não classificados como defeitos novos nesta revisão)

O produto continua sendo uma demonstração local, sem backend de autorização/autenticação ou isolamento de dados. Não usar dados reais/sensíveis nem tratar as saídas fiscais como apuração autorizada. A homologação fiscal, o piloto e o parecer externo permanecem pendentes conforme informado pelo usuário.

