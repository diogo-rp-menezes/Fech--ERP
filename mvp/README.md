# Fechô operacional

Aplicação separada da demonstração v10.17. O servidor da loja mantém a autoridade sobre PostgreSQL; navegadores usam a mesma origem para interface, REST e WebSocket. Internet não é necessária para a operação local. A rede e o servidor da loja precisam estar disponíveis.

**Estado:** implementação para ensaio e implantação assistida. Os testes automatizados não encerram os aceites de equipamento, recuperação física e dez dias de piloto.

As correções do primeiro ensaio (várias comandas por mesa, fundo retido, modal de recebimento, clientes e tipos de produto) estão em [roteiro de atualização e teste](../docs/legado/mvp-historico/mvp-correcao-ensaio-2026-10-29.md). No treinamento, em **Laboratório → Produtos para ensaio**, o gerente pode carregar produtos e fichas. A repetição preserva o saldo. `pnpm test:feedback` exercita essa jornada em banco temporário e integra `verify:local`.

Na operação, a aba **Fiscal** reúne [cadastros fiscais versionados e conferência de compras](../docs/atual/operacao/fiscal-operacao.md). `pnpm test:fiscal-operation-ui` valida a jornada em navegador.

## Iniciar no Windows para desenvolvimento

Requer Node 22.22+, pnpm 11.3 e Docker ativo. Execute a partir desta pasta:

```powershell
pnpm install --frozen-lockfile
pnpm db:dev
$env:DATABASE_URL='postgres://fecho:fecho-development-only@127.0.0.1:15432/fecho'
pnpm db:migrate
$env:FECHO_USER='gerente'
$env:FECHO_NAME='Responsável pela loja'
$env:FECHO_PASSWORD=Read-Host 'Defina senha com pelo menos 12 caracteres' -MaskInput
$env:FECHO_PIN=Read-Host 'Defina PIN com 6 a 12 dígitos' -MaskInput
pnpm user:create
Remove-Item Env:FECHO_PASSWORD,Env:FECHO_PIN
pnpm build
pnpm dev
```

Abra `http://127.0.0.1:4310`. A senha do PostgreSQL acima pertence apenas ao ambiente de desenvolvimento, limitado à interface de loopback. Não existe usuário/senha de aplicação pré-cadastrado. `Read-Host -MaskInput` requer PowerShell 7; as credenciais não são gravadas nos arquivos de configuração.

O usuário gerente cria os demais em **Equipe** e cadastra o navegador para troca por PIN. PIN exige esse cadastro. Senha funciona em outros navegadores. Cinco erros bloqueiam a conta por dez minutos; há também limite de tentativas por endereço de origem.

## Ensaio operacional

1. Em **Cadastros**, configure a loja; cadastre produtos e entradas de estoque. Produto preparado usa ficha simples com ingredientes e não controla saldo direto próprio.
2. Em **Caixa**, abra o turno com fundo contado.
3. Em **Salão**, abra a mesa, adicione itens ao rascunho e envie. O rascunho não é pedido confirmado.
4. Em outro navegador, entre como Cozinha. Inicie preparo e marque pronto. Garçom ou Gerente confirma entrega.
5. Receba no Salão. Cartão/PIX exigem confirmação e referência do sistema externo; o Fechô não aciona a maquininha. Fiado exige cliente e limite disponível.
6. Confira vendas em **Gestão**. O total vendido inclui fiado; serviço permanece discriminado. Vincule o XML do emissor existente e registre a conferência manual.
7. Conte e feche o caixa. Movimento ocorrido durante a contagem invalida a versão conferida; use **Iniciar nova contagem**. Comandas abertas passam ao próximo turno.
8. Em **Gestão**, selecione a data operacional e abra **Conferir caixas fechados**. Cada turno mostra o fechamento registrado, a composição da gaveta e a passagem. A consulta compara o esperado registrado com o saldo pelos movimentos e aponta divergência para revisão.

Quando a resposta de um comando se perde, a interface guarda a identificação e oferece **Conferir pedido pendente**. Essa consulta/repetição não duplica efeitos. Bloqueia outros comandos até resolver a incerteza. Pedidos pendentes e rascunhos são separados por usuário no armazenamento desse navegador. Não apague o armazenamento enquanto houver confirmação pendente.

Se outra pessoa modificar um produto, ficha, contagem ou comanda durante a revisão, o servidor recusa a versão antiga. Feche e reabra o formulário para conferir a base atual. Reabrir o editor de produto restaura os valores mais recentes; erros de gravação preservam os campos abertos.

## Importação assistida

O [inventário com a loja aberta](../docs/atual/operacao/inventario-com-loja-aberta.md) fica em **Cadastros → Estoque e inventário**. Inicie conectado, conte, salve no coletor e sincronize depois. O ajuste preserva as saídas posteriores à contagem. Movimento na janela exige recontagem do produto.

Converta a origem para o formato de `infra/catalog.example.json`, até 500 produtos por lote. Valores monetários são centavos; quantidade é milésimos da unidade (`24000` significa 24 UN). Revise nome, unidade, custo, preço e inventário físico antes de aplicar.

```powershell
pnpm import:catalog infra/catalog.example.json
# Com o servidor ligado e as credenciais do gerente no ambiente:
pnpm import:catalog caminho/do/arquivo-conferido.json --apply
```

A primeira execução é somente prévia. A aplicação é transacional e a referência externa é única. A repetição do mesmo arquivo pelo mesmo gerente consulta o mesmo comando; outro lote não pode reutilizar as referências. A ferramenta não importa cenário fictício do protótipo, XML de compra, clientes ou dívidas históricas. Fiado anterior permanece no sistema de origem até haver migração financeira conferida; não invente vendas para reproduzir saldos.

## Interfaces e regras

- `POST /v1/auth/login`, `POST /v1/auth/logout`: sessão local em cookie HttpOnly, SameSite Strict e Secure em HTTPS.
- `GET /v1/state`: visão autorizada por perfil. Cozinha recebe apenas tickets necessários, sem recebimentos e cadastros de clientes.
- `POST /v1/commands`: `{ commandId, command }`. Contratos completos em `shared/commands.ts` e `GET /v1/openapi.json`, autenticado. Toda mutação exige `X-Fecho-Request: 1` e origem permitida.
- `GET /v1/events`: WebSocket autenticado, somente leitura. Eventos confirmados invalidam a visão; reconexão recupera estado atual. Eventos não carregam nomes de cliente nem credenciais.
- `GET /v1/reports/daily?date=AAAA-MM-DD[&format=csv]`, `GET /v1/audit`, `/v1/users`, `/v1/terminals` têm restrições de acesso no servidor.

Pedidos baixam estoque ao envio; fichas simples não se aninham. Cancelamento preserva consumo de preparo; retorno automático exige confirmação de revenda física. Valores e nomes enviados ficam congelados no pedido/venda. Entradas com custo informado recalculam o custo médio do saldo direto.

Estorno requer turno original aberto, caixa suficiente e fiado ainda não recebido. Cartão/PIX exigem referência da restituição já confirmada externamente. Documento vinculado exige registro de cancelamento externo antes do estorno. Correções posteriores ao turno e estorno de fiado já recebido exigem evolução financeira específica; ficam bloqueados nesta versão.

XML externo: valida sintaxe, chave/DV, modelo, emitente da loja, total e protocolo informado. Não verifica assinatura, situação atual na SEFAZ ou validade tributária. O status inicial é **XML vinculado · conferir no emissor**. A escolha da venda e a conferência são explícitas; documentos e vendas não podem ser vinculados duas vezes. O suporte de vínculo atual aceita CNPJ numérico e alfanumérico.

Quando há serviço destacado, o gerente seleciona se compara o XML ao total da conta ou à venda sem esse serviço. A escolha fica registrada e não representa decisão tributária. A conferência deve respeitar o documento efetivamente emitido e a orientação do responsável fiscal.

## Verificar

```powershell
pnpm build
pnpm test
$env:FECHO_BROWSER_CHANNEL='msedge' # ou pnpm exec playwright install chromium
pnpm test:browser
pnpm test:recovery
pnpm test:pitr # backup base e WAL em servidores isolados
pnpm test:deployment # Docker: imagem final, HTTPS e reinício; requer db:dev
pnpm audit --prod --audit-level=moderate
```

Os testes criam bancos `fecho_test_*` e `fecho_restore_*` e removem somente os próprios bancos temporários. A URL administrativa de teste pode ser definida em `FECHO_TEST_DATABASE_URL`; o padrão aponta ao PostgreSQL isolado de desenvolvimento. O ensaio de recuperação usa `pg_dump/pg_restore` dentro do container `fecho-mvp-dev-postgres-1`; personalize `FECHO_PG_CONTAINER` e `FECHO_PG_USER` quando necessário.

Na raiz do repositório, a suíte original continua disponível por `node --test --test-concurrency=2 tests/*.test.cjs`. Evidências automatizadas do operacional ficam em `.validation/`, ignoradas pelo Git. Nenhum teste automatizado equivale a desligar fisicamente o roteador da loja ou restaurar outro computador.

Veja `../docs/atual/operacao/mvp-implantacao.md`, `../docs/atual/produto/mvp-backlog.md` e `../docs/atual/arquitetura/adr/021-operacao-local.md` para implantação e aceites restantes.

O [plano de execução local](../docs/atual/produto/fundacao-produto/plano-execucao-local.md) organiza as próximas entregas. `pnpm verify:local` inclui as jornadas fiscais, o turno de treinamento em três sessões Chromium e o ensaio de recuperação lógica. `pnpm verify:local --ci` usa as mesmas verificações de aplicação, com a recuperação exercitada no trabalho separado de continuidade.

O procedimento de recuperação com WAL está em `../docs/atual/operacao/mvp-recuperacao-pitr.md`. `pnpm verify:local --with-pitr` inclui esse ensaio na verificação local. Recuperação lógica recusa banco preenchido e usa transação única; PITR prepara um volume novo, pausa no alvo e exige conferência antes da promoção.
