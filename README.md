# Fechô ERP

O repositório contém a demonstração e a aplicação operacional, com cliente desktop Electron:

| Aplicação | Entrada | Estado |
|---|---|---|
| Demonstração para investidores | `Fecho_ERP_v10_17.html` | HTML autocontido, cenários fictícios e regras locais; preservado como referência |
| Operação local para piloto | `mvp/` | React/TypeScript, Fastify, PostgreSQL e WebSocket; ensaios automatizados e implantação assistida |
| Aplicativo desktop | `desktop/` | Electron; conecta à operação pelo servidor local da loja |

Para iniciar e testar o operacional, veja [mvp/README.md](mvp/README.md). O PostgreSQL de desenvolvimento usa Docker na porta local 15432 e volume próprio. Não existe credencial padrão de aplicação.

**No Windows, abra [Iniciar Fecho.cmd](Iniciar%20Fecho.cmd)** para preparar o banco, compilar quando necessário, iniciar o servidor e abrir o Electron. Veja o [guia do iniciador](docs/atual/operacao/iniciar-fecho-windows.md). Para encerrar apenas o servidor desse iniciador, use `Parar servidor Fecho.cmd`.

Para executar e empacotar o aplicativo Windows, veja [desktop/README.md](desktop/README.md) e o [ADR 022](docs/atual/arquitetura/adr/022-cliente-electron.md). O cliente desktop mantém o servidor dedicado como autoridade dos dados.

- [Decisão de arquitetura local](docs/atual/arquitetura/adr/021-operacao-local.md)
- [Implantação, backups e recuperação](docs/atual/operacao/mvp-implantacao.md)
- [Entregas e aceites do piloto](docs/atual/produto/mvp-backlog.md)
- [Índice completo da documentação](docs/README.md)

A aprovação do MVP depende de equipamentos reais, estabelecimento, emissão externa conferida e dez dias operacionais acompanhados. Esses aceites não são declarados por testes de navegador.

## Demonstração preservada

```text
python scripts/build.py
node --test --test-concurrency=2 tests/*.test.cjs
```

O build da demonstração continua usando a base v10.16 e os módulos `src/`. O build do operacional ocorre dentro de `mvp/` e não reescreve o HTML demonstrativo.

## Baseline de fontes

`cd mvp && pnpm baseline` gera `docs/atual/produto/mvp-baseline.json` com SHA256 dos arquivos-fonte. `pnpm baseline --snapshot` também cria um snapshot em `refs/fecho/baselines/*`, sem alterar a branch, o índice ou as alterações locais existentes. O snapshot inclui trabalho anterior e não atribui sua autoria a esta implementação; exclui mídias e evidências históricas.

Liste snapshots por `git for-each-ref refs/fecho/baselines/`. Para revisar ou recuperar em pasta separada, use `git archive` da referência escolhida. Não faça reset da árvore de trabalho para recuperar uma baseline. Para transportar essa referência a outro repositório, use `git bundle create arquivo.bundle refs/fecho/baselines/REFERENCIA` ou envie essa referência explicitamente; um push apenas da branch não a inclui.
