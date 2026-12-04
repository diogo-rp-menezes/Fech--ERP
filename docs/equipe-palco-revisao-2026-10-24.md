# Revisão independente — Equipe e Palco

Data: 24/10/2026. Revisor separado do implementador, aplicando `design-ux` ao novo recorte da etapa 8. Não constitui aceite visual ou conclusão integral da etapa.

## Método e limite

Navegador desativado no Work, conforme autorização desta rodada: não foi tentado contorno nem operada aba do usuário. **Não há capturas, trace real, inspeção wide/narrow, contraste, overflow ou foco visível certificados.** A revisão usa leitura de `src/team-stage-operations.js/css`, testes, hooks do App, módulos de perda e relatório de rateio, com `tests/harness.cjs` em processos isolados de jsdom. Nenhuma implementação ou teste foi alterado.

O implementador estava acrescentando testes e corrigindo carga/identidades durante a revisão. A primeira execução observou os 17 testes originais passando e três testes novos de identidade em RED; posteriormente um novo teste de TEAM-02 ainda em RED foi capturado durante o trabalho do implementador. Não apresentar esses resultados transitórios como a suíte final da entrega. Rechecagens específicas serão registradas abaixo quando o build estiver confirmado.

## Evidências funcionais

Os testes originais exercitam: novo colaborador e cancelar/repetir salvar; nome/perfil/duplicidade; permissão; último gerente e turno aberto; ativação com motivo e efeito no rateio atual; exclusão sem vínculo com ID não reutilizado; bloqueio de nome/exclusão com OP; rollback de edição/ativação; busca/filtro/vazio; música por ID filtrado; nome/mesa/cancelar; recusa com motivo; Músico versus Caixa; App com mesa confirmada e offline; prévia alterada/reset/carga; estruturas inválidas; rollback ao marcar tocada.

Ensaios independentes adicionais do revisor:

| Caso | Evidência observada |
| --- | --- |
| Vínculos SS, TU, OP e PE, cada um isoladamente | Renomear e excluir Paula foram recusados para cada fonte; nenhum erro jsdom. |
| Palco: criar pedido com falha de auditoria | Retorna false; MU e AUD iguais ao estado anterior. |
| Palco: recusar com motivo e falha de auditoria | Retorna false; pedido e auditoria preservados, sem recusa parcial. |
| Rateio fechado e exclusão da equipe | Permitiu excluir identidade com distribuição registrada; relatório perdeu o nome (TEAM-01). |
| Perda nova após desativação | Colaborador inativo continuou na lista e pôde confirmar uma perda nova (TEAM-02). |

Os textos lidos explicam perfil como seletor demonstrativo, sem login/senha, música local sujeita ao repertório e ausência de áudio/integração externa. Isso é evidência de conteúdo e implementação, não observação de compreensão do usuário nem inspeção de rede.

## Achados concretos

### TEAM-01 — vínculo de rateio fechado não protege identidade — importante / P2

`links(e)` considera SS/TU/OP/PE por nome e não considera `S.RT.H.rows` por ID. O relatório `gor` resolve o nome da distribuição fechada a partir de `S.EQ` atual.

Reprodução em harness: criar Ana Rateio, ID 6; representar fechamento datado com `S.RT.H=[{id:1,date:Sales.today(),base:10,ret:0,dist:10,rows:[{id:6,v:10}]}]`. `Reports.query('gor').r` mostra Ana Rateio. `delEq(6)` oferece excluir “sem vínculo”; confirmar exclui o cadastro e o mesmo relatório passa a mostrar “Colaborador 6”, mantendo R$10. Renomear também não é bloqueado por esse vínculo e pode mudar a identificação retroativamente.

Efeito: distribuição registrada perde sua identificação legível apesar da promessa de preservar históricos. Ajuste comunicado: considerar rateio fechado no vínculo e na assinatura da revisão, protegendo nome/exclusão, ou congelar identificação no fechamento sem reescrever os registros anteriores.

### TEAM-02 — colaborador inativo continua responsável em perda nova — importante / P2

Integração com PE: a lista original de responsáveis usa `S.EQ.map` e o plano de perda só exige responsável não vazio, sem conferir sua ativação.

Reprodução em harness: desativar Paula Dias (ID 5) pelo fluxo Team com motivo. `PX.pe()` ainda contém Paula em `#x_resp`. Selecionar Paula, preencher evidência “Insumo vencido separado na conferência”, revisar e confirmar: `PX.peSave()` e `StockOperations.confirmLoss()` retornam true, criando PE com Paula enquanto `EQ.a=0`.

Efeito: nova responsabilidade é atribuída a colaborador retirado das escolhas operacionais, contrariando a expectativa da desativação. Ajuste comunicado: filtrar responsáveis ativos e validar novamente ao conferir/confirmar a perda, invalidando prévia aberta se a equipe mudou.

Ambos os achados foram comunicados ao implementador. As reproduções acima descrevem o momento anterior às correções; não equivalem à situação de qualquer build posterior sem rechecagem.

## Rechecagem restrita dos dois achados

Após aviso do build corrigido, três probes independentes do revisor passaram:

1. **TEAM-01:** criar Ana Rateio e distribuição fechada de R$10 vinculada ao ID. Renomear e excluir foram recusados. Inativar com motivo continuou permitido. O mesmo relatório `gor` preservou “Ana Rateio” após a inativação, sem trocar o nome histórico por identificação genérica.
2. **TEAM-02, perda nova:** após desativar Paula, seu nome não constou de `#x_resp`. Inserir uma opção forjada somente na fixture jsdom e selecionar Paula não contornou a guarda: revisão recusada, PE/IN/P/MV iguais ao estado anterior.
3. **TEAM-02, prévia aberta:** revisar perda com Paula ainda ativa; simular sua inativação na fixture antes de confirmar. A confirmação retornou false, preservando PE/IN/P/MV. Nenhum erro jsdom foi observado nos três probes.

Também foi executado `node --test --test-name-pattern="colaborador em rateio|inativação remove" tests/team-stage-operations.test.cjs`: **2/2 passaram**. As contagens 62/62 direcionados e suíte ampla em execução foram informadas pelo implementador; não constituem execução integral deste revisor.

TEAM-01 e TEAM-02 estão corrigidos nos casos de código/harness reexecutados. Esta seção substitui seu estado aberto na reprodução histórica acima e nas linhas Nielsen afetadas abaixo. Nenhuma implementação/teste foi alterado, nenhuma outra frente foi ampliada e não há aceite renderizado.

## Nielsen localizado — evidência de código/harness

| Heurística | Evidência ou pendência | Resultado / ajuste |
| --- | --- | --- |
| 1. Estado visível | Ativo/inativo e Pendente/Tocada/Recusada explícitos; ações têm eventos. | Conteúdo/estado funcionais; feedback visível não auditado. |
| 2. Mundo real | Perfil não cria credencial; marcar tocada não reproduz áudio; recusa mantém motivo. Nome no rateio protegido na rechecagem. | Sem violação nos casos funcionais revistos; clareza visual pendente. |
| 3. Controle/liberdade | Cancelar revoga solicitações; exclusão/ativação e resultado musical são conferidos. | Passa no harness; retorno real/foco/posição pendentes. |
| 4. Consistência | Perda nova remove inativo e recusa seleção forjada ou inativação após prévia. | TEAM-02 corrigido nos probes; apresentação visual pendente. |
| 5. Prevenção | Último gerente, turno aberto, vínculos nomeados e rateio fechado protegidos nos casos reexecutados. | TEAM-01 corrigido nos probes. Aceite de carga/identidade integral não certificado pelo revisor. |
| 6. Reconhecimento | Busca/filtro, motivos e origem de música presentes no HTML. | Não pontuado visualmente; falta julgar hierarquia, leitura inicial e descoberta. |
| 7. Eficiência | Busca preservada após editar; música usa ID em vez de índice filtrado. | Passa no harness; teclado, seleção e número de passos em telas reais pendentes. |
| 8. Minimalismo | CSS prevê quebra, largura máxima e alvos 44px, botões empilhados no estreito. | Não pontuado; CSS não comprova reflow ou ausência de overflow. |
| 9. Recuperação | Motivos inválidos recusados; falha de auditoria não deixa alteração parcial nos casos exercitados; erro recebe foco programático. | Funcional; visibilidade e foco real não certificados. |
| 10. Ajuda | Explica efeito da ativação, identidade legada, fila local e ausência de áudio. Guarda de perda agora corresponde à expectativa de ativação. | Conteúdo/guarda presentes; suficiência visual pendente. |
| Retorno/posição | Infraestrutura de modal preserva saída; busca/filtro não dependem de índice. | Não certificado em navegador. |
| Idempotência | Solicitação/sig/estado impedem confirmação repetida ou obsoleta; identidade musical persistente. | Passa nos exemplos funcionais; duplo clique real e concorrência geral não certificados. |

## Pendências

TEAM-01/02 corrigidos no recorte de harness rechecado. Quando houver navegador disponível, renderizar estado inicial amplo/estreito e executar tarefas de Equipe e Palco por controles, com capturas, teclado, filtros, erros e retorno. Não há aceite visual nesta rodada.

As pendências anteriores, a etapa 8 e o restante do plano permanecem abertos. Implementação, testes e alterações locais de outros trabalhos foram preservados.
