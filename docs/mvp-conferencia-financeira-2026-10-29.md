# Conferência e rastreabilidade financeira — 29/10/2026

Próxima fase escolhida após a separação de Clientes e Receber fiado. [Especificação](fase-conferencia-financeira-spec.md) e [plano de execução](superpowers/plans/2026-10-29-conferencia-financeira.md).

## Implementação

- Novos pagamentos, recebimentos de fiado, sangrias/suprimentos e estornos informam identidade e versão do turno conferido. O servidor valida dentro da transação: omissão em comando novo retorna422; turno fechado/substituído ou versão alterada retorna409. Não há escolha implícita do turno atual.
- A consulta idempotente permanece anterior à mutação: a identidade original e o mesmo payload confirmado retornam o resultado anterior mesmo após fechar o caixa. Os campos de turno são estruturalmente opcionais somente para permitir consultar comandos históricos já confirmados; comandos antigos ainda não gravados não recebem contexto automaticamente.
- Formulários identificam caixa, operador e data. Alteração exige **Conferir caixa atualizado**. Referências e aprovação externa já marcadas permanecem preenchidas. Conferir saldo de cliente também preserva os campos. Movimento de caixa continua visível e bloqueado quando outro terminal fecha o turno; **Novo movimento** inicia outra revisão após sucesso.
- A contagem de fechamento agora guarda identidade e versão juntas. Uma contagem antiga não passa a apontar para o caixa sucessor se ele abrir com a mesma versão.
- Gestão mostra dinheiro líquido de troco, cartão e PIX, separados entre vendas e dívidas recebidas. Fiado novo fica como valor a receber. Totais ficam visíveis no celular, com tabela de composição rolável por toque/teclado.
- Cada venda mostra mesa/comanda, turno, horário, formas, referências e troco. Recebimentos de dívida têm área própria com cliente, referência, turno e alocações às vendas. CSV de vendas mantém uma linha por venda e acrescenta formas/referências; CSV de recebimentos mantém uma linha por recibo, mesmo quando abate várias vendas. Textos perigosos recebem proteção contra fórmulas.
- Não há novas migrações, dependências ou reescrita de histórico. Estornos após fechar o turno ou com fiado já recebido continuam indisponíveis, com orientação explícita. Não há conciliação automática com maquininha, banco ou emissor.

## Estado atual após reinício do PC

**Verificação automatizada desta fase concluída.** `pnpm verify:local --with-pitr` passou os nove gates: build,42 testes de API/banco, três jornadas anteriores de navegador, jornada financeira real, jornada isolada, restauração lógica e PITR. Electron real e iniciador real também passaram. O ensaio WAL recuperou venda posterior ao backup e comparou21 tabelas, excluindo alterações posteriores ao alvo. Trata-se de servidores isolados no mesmo computador; recuperação física em outro equipamento e piloto continuam pendentes.

O Windows reservou a porta antiga55432 após o reinício. O PostgreSQL de desenvolvimento passou a15432 usando o mesmo volume de dados, confirmado por inspeção. O iniciador propaga a porta ao Compose e ao backend; `FECHO_DEV_DB_PORT` permite configuração. O endereço do Electron continua `http://127.0.0.1:4310`. Nova regressão de porta e validação de URL passou5/5, incluindo recusa de parâmetros que poderiam redirecionar a conexão. Os testes continuaram usando somente bancos temporários; o volume do usuário não foi apagado ou recriado.

Resultados em `mvp/.validation/check-results.json`, `financial-phase-browser.json`, `recovery-result.json`, `pitr-result.json`, `launcher-result.json` e `desktop/.validation/electron-result.json`. Consolidação versionada: `mvp-conferencia-financeira-verificacao-2026-10-29.json`. Revisão independente da retomada encerrada sem achados importantes pendentes após corrigir a validação de URL.

## Evidência anterior à retomada

Verificações aprovadas: TypeScript, build web/servidor, sete testes puros de domínio/conferência/entrada de recuperação, quatro testes do iniciador, três de política Electron e jornada renderizada isolada do novo fluxo, incluindo contagem antiga com identidade/versão preservadas diante de um turno sucessor com a mesma versão. A jornada usa o aplicativo compilado com respostas controladas, exercitando mudança de versão, troca de turno, valores/referências/aprovação preservados, atualização de saldo, movimento após fechamento e gestão em1440px/390px. Ela **não valida PostgreSQL**.

Evidências locais ignoradas pelo Git: `mvp/.validation/financial-ui-isolated.json`, capturas `financial-ui-isolated-desktop.png`/`financial-ui-isolated-mobile.png`. Revisão independente pelo fluxo Superpowers requesting-code-review avaliou transações, repetição histórica, exportação e preservação dos formulários; os dois problemas de preservação encontrados foram corrigidos. A revisão adicional conferiu a identidade congelada da contagem e as capturas.

Regressão do protótipo: a primeira rodada teve725/787 aprovados. O relógio real estava no happy hour e alterou preços-base de cenários que esperavam preço normal. Foi acrescentado relógio fixo **somente no harness de teste**, com regressões do preço normal e da simulação explícita de happy hour (RED observado;2/2 finais). Os timestamps dos testes KDS passaram a usar o mesmo relógio do navegador, preservando asserções e cenários. O HTML demonstrativo permaneceu com SHA256 `264fa9e4604d482bc60b671b5a08097fb2084e694532ceee9fa80833570d1d05`. Rodada ampla final **789/789 aprovada**, preservando os787 testes anteriores e acrescentando2 de relógio. Log: `mvp/.validation/financial-phase-prototype-green.log`.

### Histórico do bloqueio por ambiente — resolvido

O Docker Desktop ficou em `stopping` após falta de memória virtual informada nos seus logs. PostgreSQL na porta55432 não respondeu. A tentativa final dos cinco testes de banco desta fase falhou no hook de preparação por timeout de conexão, antes de executar as operações. Resultado em `mvp/.validation/financial-phase-final-db.log`; não equivale a aprovação nem a defeito demonstrado na regra financeira.

Os dois primeiros testes do contrato haviam passado antes da indisponibilidade do motor; a suíte ampliada e a versão final aguardavam execução com banco real; passaram na retomada descrita acima. Nenhuma migração ou carga foi aplicada ao banco de trabalho do usuário. Não foram encerrados Docker, aplicativos ou bancos de terceiros para recuperar o ambiente.

Comandos usados na retomada, executados em `mvp/`:

```powershell
pnpm verify:local --with-pitr
pnpm test:launcher
```

E, em `desktop/`, `pnpm test:electron`. A suíte principal inclui os cinco testes novos de banco; `test:financial` é a jornada nova com API/PostgreSQL reais e também está no verificador e CI. O ensaio isolado complementa essa jornada. Esses gates passaram na retomada e encerram a pendência automatizada desta fase.

## Conferência assistida

1. Abrir pelo **Iniciar Fecho.cmd**, após o Docker estar disponível; ele reconstrói e reinicia sua própria instância ao detectar as fontes alteradas.
2. Em duas sessões, abrir recebimento de uma comanda e registrar um suprimento na outra. Conferir bloqueio, dados preservados e atualização explícita do caixa. Repetir com passagem de turno.
3. Conferir venda100: dinheiro30, cartão20, PIX10, fiado50 e troco10. Venda permanece100, dinheiro líquido20, recebido nas vendas50 e fiado novo50.
4. Receber15 de dívida anterior. Total recebido do dia sobe a65 sem aumentar o total vendido. Conferir comprovantes e arquivos de vendas/recebimentos separados.
5. Conferir estorno permitido no turno original e restrições visíveis para turno fechado ou fiado já recebido.

Continuam necessários: mecanismos de correção financeira após fechamento, configuração de TLS/cópia externa/telemetria, parque físico, estabelecimento confirmado, treinamento e dez dias de piloto. Esta fase não declara o MVP operacional aceito em loja.
