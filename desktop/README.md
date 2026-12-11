# Fechô ERP desktop

Cliente Electron do servidor local da loja. A interface, a autenticação e as transações continuam no servidor `mvp/`. Decisão: [ADR 022](../docs/atual/arquitetura/adr/022-cliente-electron.md).

## Usar

Abra o aplicativo e informe a origem HTTPS fornecida na instalação do servidor, por exemplo `https://fecho.loja.local`. O certificado precisa ser confiável no Windows. Entre com um usuário provisionado no servidor. O menu **Fechô → Conexão da loja** permite reconectar ou alterar o endereço.

Internet não é necessária para o cliente acessar o servidor pela rede local. A rede e o servidor precisam estar disponíveis. O servidor dedicado, seu nobreak e seus backups fazem parte da implantação separada.

## Desenvolver e verificar

Node 22.13 ou superior, pnpm 11.3.0; PostgreSQL e build da interface em `../mvp` para o ensaio integrado.

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm test
pnpm test:electron
pnpm start
```

Para desenvolvimento com o servidor HTTP no mesmo computador:

```powershell
$env:FECHO_DESKTOP_ALLOW_LOOPBACK_HTTP = '1'
pnpm start
```

Essa opção é ignorada pelo aplicativo empacotado e não permite HTTP na rede da loja. Os testes usam um perfil próprio e banco temporário; não reutilizam o perfil normal do operador.

## Gerar distribuição Windows x64

```powershell
pnpm make
```

Saída em `out/make/`: instalador Squirrel e ZIP do aplicativo. A geração não instala o aplicativo no computador. O pacote ainda não tem assinatura de código; a distribuição para o piloto exige conferir origem e hash, provisionar o certificado HTTPS do servidor e ensaiar no equipamento escolhido. Não existe atualização automática configurada.
