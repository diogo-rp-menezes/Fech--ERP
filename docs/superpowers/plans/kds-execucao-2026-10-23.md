# Execução — Cozinha/KDS e Painel do Salão

Plano: docs/plano-de-ataque-ux-2026-10-23.md, etapas 1 e 2. Objetivo ativo do usuário: implementar Cozinha/KDS conforme esse plano.

## Decisões e registro

- Ruling: usar a branch existente `codex/prototipo-investidores` e o checkout atual — o usuário trabalha no mesmo HTML e há alterações anteriores que devem ser preservadas; nenhum reset, commit agregado ou cópia incompleta para outro worktree.
- Ruling: limitar a execução às etapas 1 e 2 — as demais oito frentes são um plano futuro, não foram pedidas neste objetivo.
- Ruling: usar Sites no perfil local existente — o objetivo é editar o protótipo local, sem solicitação de publicação; a restrição anterior do navegador não será contornada com servidor, outro navegador ou hospedagem.
- Pre-flight: envio de Cliente/PDV produz tickets; KDS consome e entrega; PDV transfere/cancela; Cliente acompanha por ID. A integração deve preservar esses identificadores e o consumo único de estoque.
- Ruling: substituir avanço implícito por ação com estado/versão esperados — impede clique repetido ou comando obsoleto. Entrega terá confirmação e correção auditada pelo gerente.

## Tarefas

- [x] 1. Provar falhas e corrigir UX-01 a UX-05.
- [x] 2. Implementar tickets/lotes estruturados e transições guardadas.
- [x] 3. Implementar KDS, filtros, relógios e SLA real por praça.
- [x] 4. Implementar TV privada e integração Cliente/PDV.
- [x] 5. Reauditar, corrigir, executar regressões e documentar evidências.
- [x] 6. Inspecionar visualmente por caminho autorizado, empacotar e auditar conclusão.

## Evidências

Testes RED em `validacao/kds-red.txt`; demais resultados serão registrados após execução. Inspeção visual permanece não demonstrada enquanto o acesso ao artefato continuar indisponível.

- Progresso: 35 testes KDS aprovados; revisão independente P1s corrigidos. Suíte completa reexecutada após últimos ajustes: 167/167 aprovados; git diff --check sem erros de whitespace.
- Ruling posterior: o usuário autorizou todos os recursos locais para conferência; prévia HTTP restrita ao loopback foi aberta com sucesso no navegador. Depois o navegador foi desativado nas configurações Work; não contornar.
- Inspeção: KDS inicial largo/estreito observado; melhorias na descoberta das etapas e scroll aplicadas e cobertas por testes. Avaliação final e TV aguardam reativação do navegador.

- Nova tentativa após usuário informar liberação da configuração: rejeitada novamente por “Local browser use is disabled in Work settings”. O objetivo fica ativo; não há prova da conferência visual final.

- Último achado P2 da revisão: redraw perdia a coluna mobile, embora refresh a preservasse. Corrigido com teste RED→GREEN; agora35 cenários KDS e167 testes completos aprovados. Conferência visual final continua pendente.

- Conclusão: acesso local restabelecido; inspeção final e reauditoria independente concluídas. Fila móvel compactada, contraste e foco corrigidos. 37 cenários KDS e 169 testes completos aprovados. Evidências em `validacao/kds-revisao-visual.md`; entrega `fecho14.zip`. Registro anterior de bloqueio é histórico. As etapas 3–10 continuam futuras.
