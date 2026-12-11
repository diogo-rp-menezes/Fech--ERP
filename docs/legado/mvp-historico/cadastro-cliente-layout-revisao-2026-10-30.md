# Revisão independente — proporção dos campos do cliente

Data: 30/10/2026. Escopo: cadastrar, conferir, editar e salvar os dados de um cliente no formulário existente. Revisão por agente que não implementou o polimento, conforme `design-ux`; sem executar build, testes ou banco e sem editar a aplicação.

## Evidências

Inspecionadas as seis capturas frescas `mvp/.validation/customer-fields-create-{1440,600,390}.png` e `customer-fields-edit-{1440,600,390}.png`, o CSS e a estrutura de `CustomerFields`. O resultado aprovado `customer-ui-result.json` de **14:50:01Z** registra medidas dos campos nas três larguras, sequência de Tab e persistência de telefone/e-mail/observações multilinha. O revisor não repetiu essa jornada.

Evidência final adicional: inspecionados `desktop/.validation/customer-fields-zoom-200.png` (captura inteira por `webContents.capturePage`) e `.json` aprovado. O zoom nativo 2 reduziu o viewport de 1426×754 para 713×377 CSS px. O diálogo ocupa de x=8 a 705,2 e de y=8 a 368,8; ações terminam em y=356 dentro da altura de 377. A imagem confirma campo/rótulos ampliados, conteúdo com rolagem vertical e Cancelar/Cadastrar visíveis, sem recorte horizontal. O revisor não executou Electron nem o ensaio.

| Heurística | Avaliação localizada | Severidade | Ajuste |
|---|---|---|---|
| Visibilidade do estado | Passa: título distingue criar/editar; edição identifica cliente/telefone; campo focado tem contorno nítido e ações de salvar/cancelar permanecem visíveis. | — | Nenhum. |
| Correspondência com mundo real | Passa: nome e notas recebem espaço; limite ocupa campo menor, telefone intermediário e e-mail a maior parcela restante. | — | Nenhum. |
| Controle e liberdade | Passa no escopo: Cancelar edição e X continuam presentes; notas podem ser escritas em múltiplas linhas e redimensionadas verticalmente. | — | Nenhum. |
| Consistência | Passa: criação e edição usam a mesma organização e ordem de campos; janela/rodapé seguem o padrão de tarefa existente. | — | Nenhum. |
| Prevenção de erros | Passa no escopo: rótulos completos acompanham os controles; situação e limite preservam restrições existentes. Nenhuma mudança de regra/API faz parte do polimento. | — | Nenhum. |
| Reconhecimento | Passa: todos os campos têm rótulo visível; telefone/e-mail não dependem de placeholder para serem identificados. | — | Nenhum. |
| Eficiência | Passa: sequência DOM/Tab mantém nome→limite→telefone→e-mail→notas; grade de três/duas/uma colunas adapta-se ao espaço sem ordenar foco de modo diferente. | — | Nenhum. |
| Minimalismo | Passa: largura ampla reduz altura ocupada por campos curtos; layout estreito mantém coluna única; notas têm área útil sem dominar a janela. | — | Nenhum. |
| Recuperação de erros | Nenhuma nova violação identificada no escopo do layout. Mecanismos de conflito/descarte e mensagens existentes não foram modificados nem auditados novamente em profundidade. | — | Nenhum neste ajuste. |
| Ajuda | Passa: instrução sobre limite/situação continua legível; formulário não exige nova explicação para seu layout. | — | Nenhum. |

Nas capturas de 390 px, rótulos e controles cabem sem rolagem horizontal, e as ações continuam acessíveis no rodapé. Em 600 px, e-mail/notas ocupam a linha inteira; em 1440 px, as medidas registram limite de 140 px, telefone de 190 px e e-mail de 312 px. A textarea tem três linhas e preserva a tipografia dos demais campos.

**Parecer final: aprovado nas três larguras inspecionadas e no Electron a 200%, sem achados abertos.** Não constitui aceite de equipamento físico nem do piloto operacional.
