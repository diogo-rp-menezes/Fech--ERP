# Auditoria de conclusão do plano de MVP

Objetivo preservado: uma unidade operar salão, cozinha, caixa e gestão mínima com dados persistentes, continuar na LAN sem internet, recuperar a operação e concluir dez dias de piloto acompanhado. A fonte é o plano aprovado na conversa e reapresentado no anexo do usuário. Esta auditoria não redefine o MVP como um conjunto menor de testes.

## Requisitos e prova atual

| Requisito do plano | Evidência atual | Julgamento e trabalho restante |
|---|---|---|
| Separar demonstração e operacional, preservar regras e baseline | `mvp/`, build separado, manifesto/snapshots Git e teste histórico da demonstração com hash conferido | Implementado como base de trabalho; aceite do produto continua dependendo dos demais itens |
| Equipe, responsável, estabelecimento e levantamento do parque | Checklist em `mvp-backlog.md`; nenhum cadastro de loja piloto foi fornecido | Não executado; documento não é recrutamento nem confirmação de infraestrutura |
| PostgreSQL, transações, migrações e persistência após reinício | Testes reais de banco, reinício da aplicação e container | Provado no ambiente local de teste; instalação no servidor da loja permanece pendente |
| Acesso local, Argon2id, sessão, PIN em terminal e autorização | Testes por API e SQL, sessões recuperadas por WAL | Implementado e exercitado; gestão de credenciais/dispositivos da loja ainda deve ser instalada e conferida |
| Nome local, HTTPS confiável e renovação monitorada | Configuração HTTPS, teste de imagem com certificado temporário e monitor de vencimento | Parcial: não há nome/endereço de loja fornecido, cadeia instalada nos dispositivos ou renovação operacional comprovada |
| Servidor único escritor, LAN e continuidade sem WAN | Backend local; duas sessões de navegador, dependências externas bloqueadas | Software exercitado; cortar WAN do estabelecimento e operar equipamentos físicos não foi executado |
| Comandos identificáveis, repetição segura, versões e conflitos | Comandos/resultados persistidos, testes concorrentes, formulários antigos recusados | Implementação de identidade/versão explícitas em29/10; testes finais de API/banco e jornadas reais aprovados após reinício do PC e ajuste da porta dev. Ver `mvp-conferencia-financeira-2026-10-29.md` |
| Publicação pós-commit e recuperação ao reconectar | Tabela de eventos, canal autenticado e consulta de estado; testes de duas sessões | Exercitado; latência e carga na rede da loja continuam sem medida |
| Produto → comanda → pedido → KDS → pagamento → fechamento | Testes de regras e navegador, com rascunho, perda de resposta e reenvio | Jornada implementada; teclado/toque e treinamento nos equipamentos escolhidos não estão certificados |
| Pagamentos externos, troco, desconto, serviço e fiado | Testes transacionais; referências registradas nos pagamentos | Implementado no núcleo. Referências, composição e CSV separados implementados em29/10; integração final aprovada e a conferência em loja permanece necessária |
| Estoque, entrada, contagem, ficha simples e perdas | Testes de saldo, custo, consumo, cancelamento e formulários concorrentes | Implementado no recorte simples; inventário inicial real não foi fornecido |
| Estornos com origem e conservação de caixa/recebíveis | Estorno do turno aberto, confirmação externa e proteção de documento/fiado | Parcial: a versão atual bloqueia estorno de turno fechado e de fiado já recebido. Esses bloqueios não encerram o requisito amplo de correções operacionais |
| XML externo, vínculo por chave/total e revisão de ambiguidades | Importação explícita, chave/DV, emitente, total, protocolo, unicidade e conferência manual | Software exercitado com fixtures; emissão/documentos reais e conferência pelo responsável do estabelecimento permanecem pendentes |
| Backup automatizado, cópia fora do equipamento e WAL | Scripts, timers e arquivamento atômico; testes lógico/PITR em volumes novos | Parcial: agendamento real, disco separado e cópia externa/nuvem não foram instalados. Destino e credenciais não foram fornecidos |
| Recuperação e metas RPO ≤15 min / RTO ≤4 h | Restore lógico, base com manifesto, WAL por nome/horário, alvo não alcançado recusado, 21 tabelas comparadas | Provado entre containers no mesmo computador; não comprova restauração em outro equipamento nem as metas físicas |
| Interromper atualização e recuperar | Conexão de migração encerrada de verdade, rollback de esquema/dados e reaplicação; versão incompatível recusada | Mecanismo de banco exercitado; atualização interrompida da instalação completa e retorno operacional precisam de ensaio próprio |
| Auditoria, relatórios diários e exportação | Eventos transacionais, histórico protegido, consulta e CSV | Referências e CSV separados conferidos em testes reais desta fase; falta conferência financeira/fiscal com dados do estabelecimento |
| Importação assistida de produtos/saldos e virada | Prévia JSON, lote transacional, identificadores únicos e checklist de modo sombra | Produtos/estoque implementados; origem de dados e inventário da loja ausentes. Clientes/dívidas históricas não são importados nesta versão |
| Nuvem com backups e telemetria | Logs locais, métricas de ensaio e instruções para cópia externa | Não implementado/configurado como destino remoto; não declarar entrega de exportação ou monitoramento em nuvem |
| Medir atendimento, fechamento, divergências, falhas e suporte | Timestamps operacionais e ficha diária | Parcial: a ficha não é medição. Ainda faltam baseline da loja e observações de uso |
| Dez dias acompanhados e nenhum bloqueador crítico aberto | Critérios documentados | Não executado; permanece critério de conclusão do objetivo |

## Ordem de continuação

Atualização em29/10/2026: múltiplas comandas, fundo retido e origem da próxima abertura, modal, clientes e classificação/roteamento/mínimo foram implementados após o primeiro ensaio. Consulte [evidências e limites da entrega](mvp-correcao-ensaio-2026-10-29.md). Essa evolução não encerra as pendências de campo nem os aceites financeiros. A fase seguinte implementou contexto explícito e conferência de recebimentos: ver [estado e verificação concluída](mvp-conferencia-financeira-2026-10-29.md).

Por decisão do usuário em 2026-10-28, o aplicativo desktop adota Electron ([ADR 022](adr/022-cliente-electron.md)). O cliente conecta ao servidor dedicado; não altera a autoridade do banco nem encerra os aceites físicos abaixo. A primeira jornada desktop é verificada com Electron real, reinício de perfil, sessão, rascunho, pedido persistido e KDS.

1. Conferir a versão tecnicamente validada com operadores e dados do estabelecimento; ensaios automatizados de concorrência, troca de turno, replay histórico e recuperação estão aprovados.
2. Ensaiar a conferência de recebimentos/referências implementada e desenvolver correções financeiras auditáveis que não reescrevam fechamentos antigos.
3. Fechar os mecanismos de preparação/renovação TLS, cópia externa e telemetria com configuração explícita do destino, mantendo operação local independente.
4. Revalidar os aceites técnicos sobre a versão resultante e preparar a instalação assistida. Quando houver estabelecimento, executar inventário, treinamento, ensaios físicos e dez dias acompanhados.

Os itens de campo continuam abertos mesmo quando uma rodada automatizada passa. A continuação de recuperação e migração está registrada em `mvp-recuperacao-pitr.md`; a primeira entrega permanece como evidência histórica distinta.
