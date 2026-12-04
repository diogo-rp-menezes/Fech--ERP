# Continuação: recuperação e aplicativo desktop

Esta evidência complementa a primeira entrega de 2026-10-28. Não substitui os aceites de equipamentos, implantação e piloto em estabelecimento.

## Verificações executadas

- `mvp/pnpm verify:local --with-pitr`: build, 26 testes, jornada de navegador, restauração lógica e PITR aprovados. Resultado local em `mvp/.validation/check-results.json` às 07:47:35 UTC.
- PITR por nome e horário: 21 tabelas conferidas; sessão, venda e caixa recuperados. Arquivo corrompido, destino preenchido e alvo inalcançável recusados. Rollback após interrupção real de migração exercitado.
- `mvp/pnpm test:deployment`: imagem com HTTPS, usuário sem privilégio de root, papel de banco restrito, reinício e repetição de comando aprovados às 07:51:43 UTC.
- `desktop/pnpm build` e `pnpm test`: compilação e três testes de origem, rede/WebSocket e arquivos aprovados.
- `desktop/pnpm test:electron`: Electron real no Windows, banco temporário PostgreSQL; pareamento, autenticação, isolamento de Node/IPC, bloqueio de rede externa e novas janelas, sessão e rascunho após reinício, observação preservada no banco e exibição no KDS aprovados às 20:19:04 UTC.
- O ensaio integrado usa HTTP explicitamente habilitado somente em loopback na versão de desenvolvimento. Não comprova provisionamento de HTTPS confiável na loja nem funcionamento em equipamentos separados.
- `desktop/pnpm make`: instalador Windows x64 e ZIP gerados. Geração em diretório temporário ASCII contorna falha do editor de recursos Squirrel com o caminho Unicode do projeto. O aplicativo não foi instalado no Windows do usuário.
- Inspeção dos fuses do executável empacotado: RunAsNode, NODE_OPTIONS e inspeção Node desativados; criptografia de cookies, integridade ASAR e carregamento exclusivo do ASAR ativados.
- Auditoria de dependências de produção do desktop sem vulnerabilidades conhecidas na execução. Workflow Windows configurado; não há execução remota de CI confirmada nesta evidência.

## Artefatos 0.1.0

Instalador: `desktop/out/make/squirrel.windows/x64/FechoERP-Setup.exe`, 155004928 bytes.

SHA256: `4E0EAEEB386251797C1C8A55D32B431189E7784A3A85EDCDAB32EC73F7E0E6FB`.

ZIP: `desktop/out/make/zip/win32/x64/Fecho ERP-win32-x64-0.1.0.zip`, 158176098 bytes.

SHA256: `51C62C56BA3360E1BEE386C5B54D666734DD0CC9D4D6B9663048039CD81FA30E`.

O instalador não possui assinatura digital. Assinatura e canal de atualização continuam pendentes; não existe atualização automática configurada. Os binários são saídas locais ignoradas pelo Git e precisam ser publicados por um canal de distribuição definido antes do piloto.

## Próximo aceite

Ensaiar a jornada completa em dois terminais reais conectados ao servidor da loja, com certificado confiável, corte de internet e retomada após reinício. Antes do piloto, concluir as pendências financeiras, de infraestrutura e de campo da [matriz de requisitos](mvp-requisitos-e-evidencias.md). Electron é o cliente do servidor dedicado definido no [ADR 022](adr/022-cliente-electron.md).
