# Recuperação com backup base e WAL

Complementa `mvp-implantacao.md`. O ensaio automatizado usa servidores e volumes distintos no mesmo computador. A recuperação em outro equipamento, a custódia do disco externo e as metas físicas de RPO/RTO continuam pendentes.

## Gerar uma base confiável

O serviço PostgreSQL de produção monta `infra/archive-wal.sh` como somente leitura. O arquivador publica cada WAL de forma atômica, sincroniza a gravação e aceita repetição somente quando o conteúdo é idêntico. Arquivo divergente provoca falha e preserva o original. Não reaproveite um diretório de arquivo para outro cluster independente.

Execute o backup base pelo timer instalado ou manualmente no host Linux:

```sh
cd /opt/fecho/mvp
sh infra/base-backup.sh
```

A saída identifica `/archive/base/IDENTIFICADOR`. A base só é publicada após `pg_basebackup` terminar e gerar `base.tar.gz`, `pg_wal.tar.gz`, `backup_manifest` e `SHA256SUMS`. Falhas deixam um diretório `.partial-*` para diagnóstico, sem anunciar conclusão. O manifesto do PostgreSQL usa SHA256 e será conferido por `pg_verifybackup` antes da recuperação. Não remova segmentos WAL necessários às bases retidas.

O diretório montado em `/archive` precisa estar em disco separado e ter permissões de escrita para o usuário PostgreSQL. Essas condições não são estabelecidas apenas por definir uma variável no Compose.

## Preparar uma recuperação isolada

No computador de recuperação, instale a mesma versão principal de PostgreSQL e tenha a imagem `postgres:17` disponível. Copie a base escolhida e a cadeia WAL completa para um diretório confiável, preservando hashes e permissões. Não use `pg_dump` como base para replay de WAL.

Execute a partir de `mvp/`:

```text
pnpm recovery:pitr prepare --archive-directory /media/fecho-backup/archive --backup-id IDENTIFICADOR --target-time 2026-10-28T03:00:00-03:00
```

Em ambiente de Docker com arquivo em volume nomeado, use `--archive-volume NOME` em vez de `--archive-directory`. Também é possível usar `--target-name PONTO_NOMEADO` em vez de horário. Exatamente uma origem e um alvo são obrigatórios. Horários exigem fuso explícito; o sufixo UTC `Z` é convertido para `+00:00` na configuração, preservando microssegundos.

A ferramenta cria nomes novos `fecho-recovery-*`. Ela monta o arquivo de backups somente para leitura, verifica os hashes de transporte e do PostgreSQL, recusa diretório de dados preenchido e inicia o novo servidor **sem rede**, configurado para pausar no alvo. Não modifica o servidor original, não troca a conexão da aplicação e não aceita tablespaces externos nesta versão. Em falha de preparação, o volume novo é identificado e preservado para diagnóstico.

Uma resposta `aguardando_verificacao` significa que o servidor foi iniciado, e não que o alvo já foi alcançado. Consulte a fase:

```text
pnpm recovery:pitr inspect --container fecho-recovery-IDENTIFICADOR
```

O estado esperado é `inRecovery: true` e `pauseState: paused`. Se o alvo não existir na cadeia disponível, o PostgreSQL encerra a recuperação com erro; a ferramenta não libera esse servidor como se tivesse recuperado tudo. Consulte `docker logs NOME` nesse caso.

## Conferir antes de liberar

O banco permanece somente leitura. Verifique o ponto solicitado, último turno, comandas abertas, vendas, documentos externos, dívida de clientes, estoque e movimentos de gaveta. Compare com o emissor e os comprovantes externos: operações posteriores ao ponto escolhido não aparecerão nessa recuperação e precisam ser tratadas no processo de conferência.

O ensaio automatizado compara os hashes do conteúdo das 21 tabelas do MVP no alvo, incluindo resultados de comandos e sessões; ele também demonstra que uma venda criada depois da base é recuperada pelo WAL. Essa evidência não substitui a conferência dos dados reais da loja.

Depois da conferência, a liberação é explícita:

```text
pnpm recovery:pitr promote --container fecho-recovery-IDENTIFICADOR --confirm-reviewed
pnpm recovery:pitr inspect --container fecho-recovery-IDENTIFICADOR
```

O resultado deve mostrar `inRecovery: false`. O servidor continua isolado da rede. A promoção não realiza virada automática da aplicação nem reativa arquivamento de produção.

## Virada assistida para o volume recuperado

Faça a virada em janela combinada com o gerente. O responsável deve garantir que nunca haverá duas instâncias aceitando vendas da mesma loja.

1. Pare a aplicação e o PostgreSQL originais e preserve seus volumes. Registre qual imagem, backup, alvo e conjunto de comprovantes foram conferidos.
2. Após promover e conferir a recuperação, pare também o container temporário de recuperação. Mantenha o seu volume de dados.
3. Defina `FECHO_RECOVERY_DATA_VOLUME` com o volume novo retornado pela ferramenta. Defina `FECHO_ARCHIVE_PATH` para um diretório de arquivo de produção preparado e protegido; preserve a cadeia anterior para investigação.
4. Confira a configuração combinada antes de subir serviços:

```sh
docker compose --env-file infra/.env -f infra/compose.production.yml -f infra/compose.recovery.yml config --quiet
docker compose --env-file infra/.env -f infra/compose.production.yml -f infra/compose.recovery.yml up -d postgres
```

O arquivo adicional muda somente a origem do volume de dados para um volume externo já existente. A configuração de produção reativa o arquivamento WAL e monta o arquivador; suas opções de linha de comando prevalecem sobre a configuração de isolamento usada no ensaio.

5. Confira credenciais e versão de aplicação: o backup físico preserva os papéis e senhas daquele instante. Aplique migrações necessárias com usuário administrativo. Uma aplicação que não possui todas as migrações registradas no banco agora recusa inicialização.
6. Gere e confira um novo backup base e um backup lógico, e verifique o arquivador e os timers. Somente então inicie a aplicação com os mesmos dois arquivos Compose e teste a jornada do turno.
7. Mantenha o arquivo adicional de recuperação nos comandos posteriores da instalação. Não execute um `up` somente com a configuração antiga, pois ele voltaria a apontar ao volume original. Registre isso no serviço de inicialização e na passagem de suporte.

Não execute `down -v` nem copie uma restauração por cima do diretório original. Para voltar a uma imagem anterior, ela deve conter todas as migrações já aplicadas e ser compatível com os dados; caso contrário, use uma recuperação em banco separado.

## Verificação reproduzível

```text
pnpm test:pitr
pnpm verify:local --with-pitr
```

O teste cria e remove apenas recursos próprios. Exercita alvo por nome e por horário, venda posterior à base, exclusão de mudanças posteriores, gaveta, sessão, resultado idempotente, comparação de 21 tabelas, promoção explícita, base corrompida, alvo inexistente, WAL divergente, repetição de arquivo e recusa de destino preenchido. Evidência em `mvp/.validation/pitr-result.json`.

Referências técnicas: [PostgreSQL 17 — arquivamento e recuperação](https://www.postgresql.org/docs/17/continuous-archiving.html), [verificação de backup](https://www.postgresql.org/docs/17/app-pgverifybackup.html) e [relato oficial sobre o fuso UTC na configuração de recuperação](https://www.postgresql.org/message-id/176174633246.766.9007870231358623029%40wrigleys.postgresql.org).
