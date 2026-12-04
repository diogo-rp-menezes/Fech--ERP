# ADR-021 — Autoridade local para o primeiro piloto

Decisão aprovada pelo usuário em 28/10/2026 e implementada em `mvp/`.

## Contexto e decisão

O primeiro MVP atende uma unidade e deve manter salão, cozinha e caixa durante queda de internet. Usar servidor dedicado na loja, PostgreSQL, nobreak e rede local. Clientes React/TypeScript usam API Fastify e WebSocket por HTTPS na mesma origem. O servidor é o único escritor; clientes não reconciliam bancos independentes.

Transações serializam mutações da loja por bloqueio consultivo PostgreSQL e conferem versões dos registros. A escolha favorece integridade e simplicidade para o piloto; a carga suportada precisa ser medida antes de ampliar lojas ou terminais. Comandos têm identidade e resultado persistidos. Eventos só ficam visíveis após commit e o canal em tempo real publica invalidações, não dados financeiros.

Identidade local: Argon2id, sessões revogáveis, PIN em navegador cadastrado e autorização no servidor. Substitui a dependência de OIDC gerenciado da proposta anterior para este piloto. Não existe autenticação na nuvem que precise responder para abrir um turno.

Pagamentos usam maquininha/PIX externos, confirmados pelo operador. Emissão permanece no sistema existente, com vínculo e conferência documental; não há emissão própria. O backend operacional não reutiliza o estado global nem aceita o arquivo de cenário fictício como banco real.

## Efeito sobre decisões anteriores

- ADR-10: substituída a identidade dependente de provedor gerenciado pelo acesso local neste piloto. Federações e MFA gerenciado ficam posteriores.
- ADR-13: preservada identidade de operação e publicação pós-commit. A fila transacional está no servidor local; navegador guarda rascunho e confirmação pendente, sem aceitar vendas independentes quando perde a LAN.
- ADR-14 e topologia da seção 11: autoridade sai da nuvem. RPO de 15 minutos/RTO de quatro horas continuam metas a comprovar fisicamente. Backup lógico, arquivamento WAL e procedimento de recuperação são entregues como ferramentas, sem atribuir aceite de desastre a um teste no mesmo host.
- ADR-01: emissão própria adiada; emissor existente permanece responsável. Nenhuma homologação é declarada.
- ADR-06: uma loja por instalação/banco no piloto; operação multifilial e SaaS ficam fora da versão inicial. Esta escolha limita a ampliação até uma decisão explícita de isolamento/consolidação.
- ADR-09: UUIDv4 gerado por `crypto.randomUUID` identifica registros e comandos neste recorte; a ordenação usa timestamps explícitos, sem presumir ordem temporal pelo identificador. UTC no banco e data operacional do turno são preservados.

## Limites e critérios de revisão

Queda de energia, falha do servidor ou perda da rede local podem interromper a loja. Terminais bloqueiam gravações quando o servidor não responde. Avaliar alta disponibilidade local após medir impacto no piloto; nuvem inicialmente recebe cópias e telemetria, sem editar a operação.

Reavaliar após dez dias acompanhados, testes nos equipamentos, restauração em outro computador e medição da carga real. Não ampliar escopo antes de concluir a jornada de venda e fechamento no estabelecimento.
