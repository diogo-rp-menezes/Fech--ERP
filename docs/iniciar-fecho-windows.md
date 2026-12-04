# Abrir o Fechô com dois cliques

Na raiz do projeto, abra **Iniciar Fecho.cmd**. Ele localiza Node/pnpm, confere Docker Desktop, sobe o PostgreSQL local, instala dependências quando necessário, compila o servidor/interface e o cliente se as fontes mudaram, aguarda migrações e saúde do servidor e abre o Electron. Na primeira configuração do aplicativo, use `http://127.0.0.1:4310`; a conexão fica salva para os próximos usos.

Se o servidor atual foi aberto manualmente por `pnpm dev`, encerre esse terminal uma vez com Ctrl+C antes de usar o iniciador. Ele não encerra processos iniciados por outros caminhos. Nas próximas aberturas, um servidor atualizado iniciado pelo atalho é reutilizado. Ao atualizar o código, ele reconstrói e reinicia sua própria instância; uma janela Electron existente recebe uma solicitação de recarga após o reinício. Se ela foi aberta por uma versão antiga do cliente, feche e reabra essa janela uma vez.

Depois que o aplicativo abre, a janela de preparação termina. O servidor continua em segundo plano mesmo ao fechar o Electron. Para encerrá-lo, abra **Parar servidor Fecho.cmd**. Esse comando afeta apenas o servidor identificado como pertencente ao iniciador; mantém o PostgreSQL e o Docker disponíveis.

Logs de servidor (`server.log`), cliente (`desktop.log`) e estado de inicialização ficam em `mvp/.local/`, ignorados pelo Git. Falhas de instalação/build/migração interrompem a abertura e mostram a etapa e a mensagem. O iniciador só conclui depois que o próprio Electron confirma a abertura de sua janela; iniciar o executável sozinho não é considerado sucesso. A janela de preparação permanece aberta em caso de erro. Não há criação automática de usuário, carga de produtos, exclusão de dados ou instalação de dependências de sistema.

Este é o iniciador do ambiente local de desenvolvimento/ensaio neste Windows, com o banco Docker existente na porta15432 e servidor em loopback4310. Não substitui o provisionamento HTTPS do servidor dedicado na loja. A primeira instalação de pacotes ou do runtime Electron precisa de internet; aberturas sem alterações reutilizam os pacotes e builds locais.

## Diagnóstico e verificações

No PowerShell, quando necessário:

```powershell
.\scripts\Start-Fecho.ps1 -Check      # só confere ferramentas
.\scripts\Start-Fecho.ps1 -Rebuild    # força reconstrução
.\scripts\Start-Fecho.ps1 -ServerOnly # prepara apenas servidor
```

Os parâmetros são do script PowerShell; o arquivo CMD de abertura usa o fluxo normal sem argumentos. A política de execução é liberada apenas para o processo do iniciador, sem alterar a configuração permanente do Windows.

`cd mvp; pnpm test:launcher` exercita detecção de alterações, proteção da porta, prontidão, banco temporário real, build, início, reutilização, reinício e parada. O ensaio é Windows e usa o PostgreSQL de desenvolvimento; não migra o banco de trabalho do usuário. `cd desktop; pnpm test:electron` também verifica que a solicitação de recarga chega à instância existente preservando sua sessão.

## Evidências de29/10/2026

Quatro testes do iniciador aprovados, incluindo processo do cliente que falha imediatamente com registro de stderr e processo que sai0 sem confirmar janela. Ensaio real de servidor aprovado com PostgreSQL temporário: build, prontidão via IPC/saúde, reutilização do PID, reconstrução/reinício, preservação de listener de terceiros e parada somente da instância própria (`mvp/.validation/launcher-result.json`,07:00:56 UTC). O caminho Unicode do projeto foi exercitado.

Build e três testes de política do desktop aprovados; Electron real confirmou abertura inicial e segunda instância, recarga, sessão, rascunho e KDS. Suíte operacional35/35 aprovada. O bootstrap também foi executado de outra pasta, sem profile e somente com PATH persistido de usuário/máquina: Node e pnpm foram localizados. Não foi desligado o Docker do usuário para testar a inicialização do motor; quando indisponível, o script tenta abrir Docker Desktop oculto e aguarda até120 segundos.

Revisão independente pelo fluxo [Superpowers requesting-code-review](C:/Users/diogo/.codex/plugins/cache/openai-curated-remote/superpowers/7.0.1/skills/requesting-code-review/SKILL.md) aprovada após exigir a confirmação de janela e preservar o log do cliente. Nenhuma aplicação de migração ou carga ao banco operacional do usuário foi realizada nesses ensaios.

## Correção após reinício do Windows,29/10/2026

O Windows reservou a faixa55382–55481 para o sistema, impedindo o Docker de publicar a antiga porta55432. O PostgreSQL de desenvolvimento passou a usar15432, mantendo o mesmo volume `fecho-mvp-dev_fecho-dev-data` e os dados existentes. O iniciador e os testes usam essa porta por padrão; não é necessário alterar a conexão salva do Electron (servidor4310). Uma porta personalizada pode ser definida por `FECHO_DEV_DB_PORT`; Compose e iniciador usam o mesmo valor. A aplicação de produção não foi alterada.

## Correção do PATH em 30/10/2026

O bootstrap concatenava novamente o PATH de usuário a um PATH que já o continha. Na reprodução, o processo chegava a 8540 caracteres e o build falhava em localizar `tsc`, embora TypeScript e seus executáveis locais estivessem instalados. A regressão com duplicações extras reproduziu 18590 caracteres.

A preparação agora mescla as entradas sem duplicação, ignorando diferenças de caixa e barras finais e preservando a precedência de Node e pnpm. A alteração vale somente para o processo do iniciador; o PATH persistido de usuário/máquina não é modificado. `-Check` informa o tamanho do PATH preparado para diagnóstico.

Seis testes do iniciador aprovados, incluindo PowerShell sem profile, em outra pasta, com PATH duplicado acima do limite. O caso novo foi observado RED antes da correção e GREEN depois. A abertura completa passou: build de MVP e desktop, PostgreSQL saudável, servidor com HTTP200 em `/health` e janela Electron confirmada. Foi repetida com somente os PATHs persistidos de máquina/usuário, sem depender dos diretórios do terminal Codex. O aplicativo e seu servidor ficaram abertos para uso.

Evidências locais: `mvp/.validation/launcher-path-red.log`, `launcher-path-green.log`, `launcher-path-full-start.log`, `launcher-path-explorer-start.log` e `launcher-path-result.json`. Regras operacionais e esquema do banco não foram alterados por esta correção.
