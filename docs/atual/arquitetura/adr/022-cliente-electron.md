# ADR 022 — Aplicativo desktop com Electron

Data: 2026-10-28. Estado: aceito por decisão do usuário.

O Fechô adota Electron para o aplicativo desktop. O servidor dedicado na loja continua responsável por autenticação, autorização, transações, PostgreSQL e publicação de eventos. O aplicativo carrega a interface React a partir da mesma origem HTTPS da API e do WebSocket. A queda da internet não interrompe o acesso pela rede local; a indisponibilidade do servidor impede novas gravações.

O instalador contém somente o cliente. Não instala PostgreSQL nem cria outro banco escritor em cada caixa. Navegadores continuam disponíveis para terminais de salão e cozinha. A implantação do servidor e sua recuperação seguem o ADR 021.

No primeiro uso, uma tela local solicita o endereço do servidor e verifica seu endpoint de saúde. A operação exige certificado confiável no equipamento. HTTP é aceito somente em loopback, mediante opção explícita de desenvolvimento e fora do pacote distribuído. Não há exceção automática para certificado inválido.

A janela operacional não recebe acesso ao Node.js nem ponte IPC. Usa sandbox, isolamento de contexto, restrição de rede e navegação à origem configurada e recusa de novas janelas e permissões. Somente a configuração local recebe uma ponte limitada a consultar configuração, conectar e sair. Sessão e rascunhos ficam no perfil do aplicativo; o servidor preserva os registros confirmados.

O pacote Windows usa Electron Forge, ASAR e fuses para impedir execução como Node e carregamento fora do ASAR. O instalador inicial é para validação assistida. Assinatura de código, distribuição e atualização do cliente precisam de canal e certificado definidos antes de implantação ampla. Atualizar o cliente não executa migrações no servidor.

Referências: [segurança do Electron](https://www.electronjs.org/docs/latest/tutorial/security), [Electron Forge](https://www.electronforge.io/config/configuration).
