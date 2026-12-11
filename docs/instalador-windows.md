# Instalador Unificado Windows (`FechoERP-Setup.exe`)

O instalador único do **Fechô ERP** empacota em um único executável Windows x64 (`installer/out/FechoERP-Setup.exe`):

- **Servidor local (`mvp/`)** compilado + dependências de produção (sem symlinks pnpm) + **Node.js embutido** (`runtime/node.exe`)
- **Serviço nativo do Windows (`FechoERPServer`)** com reinício automático e logs rotativos diários em `C:\ProgramData\FechoERP\logs\`
- **Aplicativo Cliente Desktop (`desktop/`)** Electron empacotado
- **Assistente (Wizard) gráfico** com perfis de instalação, download/configuração assistida do **PostgreSQL**, geração/importação de **certificados HTTPS** e criação do primeiro usuário **Gerente**
- **Desinstalador gráfico (`FechoERP-Uninstall.exe`)** registrado em *Programas e Recursos* do Windows

---

## Perfis de instalação disponíveis

1. **Servidor + Cliente (Recomendado)**
   - Para o computador principal da loja.
   - Instala/configura PostgreSQL, banco `fecho`, papel restrito `fecho_app`, migrações, primeiro Gerente, certificado HTTPS, serviço `FechoERPServer`, regra de Firewall e o aplicativo desktop já pré-conectado.
2. **Somente Servidor**
   - Para máquina dedicada da loja.
   - Instala apenas a camada de servidor (PostgreSQL, Node.js embutido, HTTPS, Serviço do Windows e Firewall), sem o cliente desktop.
3. **Somente Cliente**
   - Para terminais/PDVs/KDS na rede local.
   - Instala apenas o aplicativo Electron, permite importar o arquivo `Fecho-ERP-Certificado-CA.cer` exportado pelo servidor na raiz confiável do Windows, testa `/health` em tempo real e grava `%APPDATA%\Fechô ERP\connection.json`.

---

## Fluxo do Wizard do PostgreSQL

- Ao avançar para a etapa **PostgreSQL**, o instalador verifica automaticamente se já existe um serviço `postgresql*` ou pasta em `C:\Program Files\PostgreSQL`.
- **Baixar e instalar automaticamente**: baixa o instalador oficial da EDB (PostgreSQL 16 Windows x64) com barra de progresso, executa a instalação silenciosa (`--mode unattended`), cria o banco `fecho`, aplica `admin.js migrate`, provisiona o papel `fecho_app` (`admin.js runtime-role`) com senha aleatória de 32 caracteres e cria o primeiro Gerente (`admin.js user`).
- **Usar PostgreSQL existente**: conecta ao host/porta informados, cria o banco caso ainda não exista, aplica migrações e configura/rotaciona o papel `fecho_app`.

---

## HTTPS e Certificados

Como o cliente desktop empacotado exige HTTPS confiável no Windows:

- **Modo padrão (Automático)**: gera uma Autoridade Certificadora local (`Fecho ERP Local Root CA`) e um certificado TLS para o servidor com SANs para `localhost`, `127.0.0.1`, nome da máquina e IPs da rede local. A CA é instalada automaticamente no repositório `LocalMachine\Root` do servidor e exportada como `Fecho-ERP-Certificado-CA.cer` na Área de Trabalho (e em `C:\ProgramData\FechoERP\tls\fecho-ca.cer`) para copiar aos computadores clientes.
- **Modo avançado**: permite selecionar arquivos `.pem` / `.key` próprios, validando expiração e integridade antes de configurar o servidor.

---

## Como gerar o instalador único

Pré-requisitos na máquina de build:
- Windows x64 (utiliza o compilador `csc.exe` nativo do .NET Framework 4.x)
- Node.js 22+ e Python 3.x
- Builds atualizados em `mvp/build/` (`pnpm build` dentro de `mvp/`) e `desktop/out/Fecho ERP-win32-x64/` (`pnpm package` dentro de `desktop/`)

Execute na raiz do repositório:

```powershell
node installer/scripts/build-installer.mjs
```

Ou clique duas vezes em `Gerar Instalador Fecho.cmd`.

### Saída gerada
- `installer/out/FechoERP-Setup.exe` — instalador único autocontido
- `installer/out/FechoERP-Setup.exe.sha256` — hash SHA-256 para conferência de integridade

### Opções úteis para desenvolvimento
- Compilar apenas os binários C# sem reempacotar o payload:
  ```powershell
  node installer/scripts/build-installer.mjs --compile-only
  ```
- Abrir o wizard apontando para uma pasta ou `.zip` externo de payload:
  ```powershell
  .\installer\bin\FechoERP-Setup-Stub.exe --payload .\installer\staging
  ```
