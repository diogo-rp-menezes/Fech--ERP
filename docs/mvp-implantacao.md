# Implantação assistida e recuperação do MVP

Procedimento para o responsável técnico. Não registra instalação em estabelecimento nem substitui os testes físicos do backlog. Execute comandos de aplicação a partir de `mvp/`.

## Preparar a loja

- Servidor dedicado Linux com Docker Engine/Compose, Node 22.22+ e pnpm 11.3 para as ferramentas do host. Banco e aplicação devem iniciar após reinício do equipamento.
- Nobreak no servidor e equipamentos de rede; relógio correto; endereço estável; DNS local resolvendo o nome escolhido mesmo sem WAN. Somente a LAN autorizada alcança a porta 443. PostgreSQL de produção não publica porta no host.
- Certificado e chave correspondentes ao nome da loja em `mvp/infra/tls/cert.pem` e `key.pem`. A cadeia precisa ser confiável em cada navegador. Não ensaiar a implantação com exceções de certificado. O processo de aplicação usa o usuário não privilegiado `node` e precisa ler esses arquivos.
- Disco de backup separado, com diretórios protegidos. O caminho `FECHO_ARCHIVE_PATH` deve existir e permitir escrita ao usuário PostgreSQL do container (verifique o UID da imagem usada). Habilitar criptografia do disco e definir custódia de chaves e acesso físico.
- Emissor existente, equipamento de pagamentos, impressoras e responsáveis identificados. Esta aplicação não oferece driver de impressão térmica, TEF ou contingência fiscal própria; valide o parque antes da virada.

## Instalar

Crie `mvp/infra/.env`, fora do Git, usando valores exclusivos da loja. As senhas abaixo são placeholders, não credenciais utilizáveis. Codifique caracteres reservados das senhas nas URLs.

```dotenv
POSTGRES_PASSWORD=SUBSTITUIR_SENHA_ADMINISTRATIVA
DATABASE_URL=postgres://fecho_app:SUBSTITUIR_SENHA_EXECUCAO@postgres:5432/fecho
APP_ORIGIN=https://fecho.loja
FECHO_ARCHIVE_PATH=/media/fecho-backup/archive
FECHO_BIND_IP=0.0.0.0
```

Use o mesmo conjunto de opções em todos os comandos Compose:

```sh
docker compose --env-file infra/.env -f infra/compose.production.yml build app
docker compose --env-file infra/.env -f infra/compose.production.yml up -d postgres
```

Defina `FECHO_ADMIN_DATABASE_URL` no shell com a URL administrativa **interna do Compose**, apontando ao host `postgres`. Defina `FECHO_RUNTIME_PASSWORD` com pelo menos 20 caracteres e o mesmo valor codificado em `DATABASE_URL`. Não coloque segredos no histórico de shell nem em capturas.

```sh
docker compose --env-file infra/.env -f infra/compose.production.yml run --rm \
  -e DATABASE_URL="$FECHO_ADMIN_DATABASE_URL" app node build/scripts/admin.js migrate
docker compose --env-file infra/.env -f infra/compose.production.yml run --rm \
  -e DATABASE_URL="$FECHO_ADMIN_DATABASE_URL" -e FECHO_RUNTIME_PASSWORD \
  app node build/scripts/admin.js runtime-role
```

O papel `fecho_app` possui somente as operações de banco necessárias à aplicação. Não pode alterar o esquema ou apagar histórico; migrações usam credenciais administrativas. O provisionador recusa sobrescrever um papel existente. Para ambientes novos, use um cluster dedicado ao Fechô.

Defina `FECHO_USER`, `FECHO_NAME`, `FECHO_PASSWORD`, `FECHO_PIN` e opcionalmente `FECHO_ROLE` no ambiente do responsável. Crie o primeiro gerente:

```sh
docker compose --env-file infra/.env -f infra/compose.production.yml run --rm \
  -e FECHO_USER -e FECHO_NAME -e FECHO_PASSWORD -e FECHO_PIN -e FECHO_ROLE \
  app node build/scripts/admin.js user
docker compose --env-file infra/.env -f infra/compose.production.yml up -d app
```

Apague as credenciais temporárias do ambiente do shell. Abra a origem HTTPS em dois equipamentos e confirme login, pedido e KDS. O servidor recusa certificado expirado e informa o vencimento em `/health`; renovação e distribuição de confiança continuam responsabilidade da instalação.

## Agendar e verificar backups

Instale as unidades fornecidas como `fecho-backup.service/.timer`, `fecho-base-backup.service/.timer` e `fecho-monitor.service/.timer` em `/etc/systemd/system/`. Ajuste os caminhos `/opt/fecho/mvp` e `/media/fecho-backup` à instalação. Não altere somente um caminho: confira Compose, unidades e monitor juntos.

O backup lógico roda a cada cinco minutos, usa `pg_dump` em formato custom, escreve primeiro `.partial` e só publica o arquivo completo com manifesto SHA256. O backup base diário usa `pg_basebackup` com WAL inicial. O PostgreSQL arquiva segmentos WAL continuamente no disco montado, com `archive_timeout=60s`. Manter a cadeia de WAL desde os backups base; não excluir segmentos por idade sem conferir a cadeia.

Em `/etc/fecho/monitor.env`, configure:

```dotenv
FECHO_BACKUP_DIRECTORY=/media/fecho-backup/logical
TLS_CERT_FILE=/opt/fecho/mvp/infra/tls/cert.pem
APP_ORIGIN=https://fecho.loja
NODE_EXTRA_CA_CERTS=/etc/fecho/ca.pem
```

O monitor falha se não houver backup completo com menos de 15 minutos, se restar menos de 10% de espaço ou se o certificado vencer em menos de 14 dias; também verifica a saúde HTTP. Proteja o arquivo de ambiente. Uma unidade em falha fica visível ao responsável local; não existe envio automático de mensagens nesta versão.

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now fecho-backup.timer fecho-base-backup.timer fecho-monitor.timer
sudo systemctl start fecho-backup.service fecho-base-backup.service
systemctl status fecho-backup.service fecho-base-backup.service fecho-monitor.service
docker exec fecho-loja-postgres-1 psql -U fecho -d fecho \
  -c "SELECT archived_count,failed_count,last_archived_time,last_failed_time FROM pg_stat_archiver"
```

O monitor de arquivo lógico não prova a integridade da cadeia WAL. Confira `pg_stat_archiver`, faça restauração periódica e investigue qualquer crescimento de falhas. Defina retenção, cópia cifrada fora da loja e capacidade com o responsável; credenciais/destino de nuvem não foram fornecidos. Durante perda de WAN, o backup local no disco separado deve continuar.

A unidade de monitoramento também verifica se o arquivamento WAL está ligado e se houve falha posterior ao último sucesso. Isso identifica falhas de operação; a recuperação da cadeia continua exigindo restauração ensaiada.

## Restaurar com segurança

O teste reproduzível `pnpm test:recovery` cria uma comanda num banco temporário, exporta e restaura num banco novo, confere conteúdo e remove apenas os bancos criados pelo ensaio. Não escreve por cima do banco original. Seu resultado mede recuperação lógica no mesmo host; não comprova recuperação de disco perdido.

Para uma restauração real:

1. Interrompa gravações e preserve os volumes originais e logs. Registre horário da última venda confirmada e qual backup será usado.
2. Prepare outro host ou cluster isolado com a mesma versão principal de PostgreSQL. Verifique SHA256 do arquivo e do manifesto de origem.
3. Crie banco novo `fecho_restore_` seguido de UUID sem hífens. O helper `restoreDump` em `scripts/backup.mjs` aceita somente esse padrão; exige banco já criado e nunca apaga/recria o banco de produção.
4. Use `pg_restore --no-owner --no-acl --exit-on-error` no banco novo. Reaplique as permissões do papel de execução no cluster de recuperação, pois dumps lógicos não incluem os papéis globais.
5. Abra uma instância isolada da aplicação apontando ao banco restaurado. Confira usuários, caixa, comandas abertas, vendas, saldo de clientes, estoque, documentos e identificadores de comandos.
6. Só então altere a URL de conexão da instalação, mantendo o original para investigação. Não reutilize simultaneamente dois escritores para a mesma loja.

Para recuperação em um ponto posterior ao dump, use backup base e WAL preservados: extraia `base.tar.gz` em um **diretório de dados novo e vazio**, e `pg_wal.tar.gz` em seu `pg_wal`; configure `restore_command` para copiar os segmentos arquivados, `recovery_target_time` para o instante escolhido e crie `recovery.signal`. Suba o cluster isolado com a mesma versão principal e acompanhe os logs até alcançar o alvo. Confira o resultado com a operação antes de promover. Esse caminho exige ensaio pelo responsável por PostgreSQL e não foi certificado pelo teste lógico entregue.

A continuação da implementação acrescentou ferramenta e ensaio próprios de PITR, descritos em `mvp-recuperacao-pitr.md`. Use esse procedimento para verificar o manifesto PostgreSQL, pausar no alvo e preparar a virada sem sobrescrever o volume original. O teste lógico anterior permanece uma evidência distinta.

No exercício físico, registre duração total, idade da última venda recuperada e o equipamento usado. Metas de RPO ≤15 minutos e RTO ≤4 horas só recebem aceite após essa medição.

## Atualizar e voltar de versão

Antes de uma atualização: janela combinada, backup completo verificado, imagem anterior identificada e migrations revisadas. Nunca altere o conteúdo de uma migração já aplicada: o checksum impede execução. Use novas migrações numeradas; nesta fase, priorize mudanças compatíveis com a imagem anterior.

Aplique migrações com credencial administrativa e rode o ensaio da jornada na versão nova. O papel de execução pode verificar migrations existentes, mas não aplica DDL. Em falha, volte à imagem anterior se o esquema continuar compatível. Caso contrário, restaure em banco novo e confira antes de trocar a conexão. Não execute `down -v`, `DROP DATABASE` no banco operacional ou restauração por cima do volume como tentativa de atualização.

A inicialização agora recusa banco com migração registrada que não está presente na imagem. Não contorne essa checagem apagando registros de migração; selecione uma imagem compatível ou um banco recuperado e conferido. A interrupção real de uma migração é exercitada nos testes PostgreSQL, conferindo rollback do esquema e dos dados e reaplicação idempotente.

## Passagem ao estabelecimento

Treine abertura, envio, preparo, entrega, pagamento externo, confirmação pendente, contagem e recuperação. Execute os turnos de modo sombra previstos no backlog. Registre como operar o emissor e a maquininha durante uma interrupção do Fechô, sem presumir que eles terão a mesma disponibilidade. Inclua um telefone de suporte autorizado, horário de atendimento e responsável pela decisão de retorno ao sistema anterior.
