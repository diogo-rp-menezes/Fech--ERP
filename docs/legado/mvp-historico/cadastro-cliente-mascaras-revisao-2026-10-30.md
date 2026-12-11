# Revisão independente — máscaras de telefone e limite do cliente

Data: 30/10/2026. Tarefa principal: cadastrar/editar telefone nacional opcional, conferir limite em reais no padrão pt-BR, corrigir entradas inválidas, salvar e localizar pelo telefone formatado. Revisão por agente separado da implementação, conforme `design-ux`. Não foram alterados código/testes nem executados build, navegador, Electron ou banco pelo revisor.

## Evidências inspecionadas

- Seis capturas novas `mvp/.validation/customer-fields-{create,edit}-{1440,600,390}.png`: estado inicial de criação e edição nas três larguras.
- `customer-masks-invalid-{1440,390}.png`: valor monetário `100,001` e telefone incompleto `(61)` preservados, com mensagens junto aos campos.
- `customers-selection-desktop.png`: resultado após salvar, com telefone `(11) 98888-7777`, limite `R$ 1.234,56` e notas multilinha.
- `desktop/.validation/customer-fields-zoom-200.png` e `.json`, reavaliados na execução final do Electron aprovada em **15:51:45Z**: ampliação nativa com telefone selecionado, limite `1.234,56`, rolagem do conteúdo e rodapé acessível.
- `mvp/.validation/customer-ui-result.json`, atualizado e aprovado em **15:51:21Z**, e código final de `CustomerInputs.tsx`/`shared/customer-input.ts` para corroborar validação, cursor e formatação.
- `customer-masks-corrected-{1440,390}.png`: estado após corrigir os erros, com telefone fixo `(61) 3222-1234`, limite `100,00`, erros removidos e ações acessíveis.

O resultado automatizado registra colagem real, fixo/celular, edição intermediária, preservação de excesso, exclusão de pontuação com proteção de descarte, telefone canônico salvo, busca formatada, limite inteiro em reais, colagem agrupada e bloqueio de precisão inválida. O revisor não repetiu essas interações; a inspeção visual cobre estados e traço capturados, não cada evento de tecla.

Na rodada final, o autor identificou que restauração de cursor por `requestAnimationFrame` podia sobrescrever uma seleção posterior em Ctrl+A/colagem rápidos. Foi inspecionado o componente corrigido: restauração por `queueMicrotask`, antes do próximo evento de usuário, preservando a checagem de revisão/foco. O resultado mais recente corresponde ao ensaio após essa correção. A jornada agora também cadastra “Cliente telefone fixo”, salva e confere no PostgreSQL `phone: 6132221234` e `credit_limit_cents: 10000`; a edição continua conferindo `123456` centavos. A inspeção das novas capturas mostra a correção dos erros sem perda de texto ou ações. Não houve execução de testes pelo revisor.

A checagem pendente do Electron foi encerrada: `desktop/.validation/electron-result.json` de **15:51:45.822Z** informa `passed: true` e `customerFormZoom200: true`. As medidas finais registram viewport CSS 713×377, diálogo x=8..705,2/y=8..368,8 e rodapé terminando em y=356. A nova captura confirma telefone e moeda legíveis, com ações inteiras no viewport. A consolidação `docs/cadastro-cliente-mascaras-verificacao-2026-10-30.json` de **15:52:34Z** reúne as execuções finais; os oito hashes SHA-256 de fontes foram conferidos pelo revisor e correspondem aos arquivos atuais. Isso qualifica a evidência da versão corrigida, sem reutilizar a execução anterior como aceite do novo comportamento.

| Heurística | Avaliação localizada | Severidade | Correção |
|---|---|---|---|
| Visibilidade do estado | Passa: telefone e limite carregam formatados; foco é nítido; erros aparecem junto ao respectivo campo após interação, sem apagar o valor digitado. | — | Nenhuma. |
| Correspondência com mundo real | Passa: telefone usa DDD/agrupamento reconhecível e limite combina rótulo “R$” com vírgula decimal e ponto de milhar. O inteiro representa reais, não centavos implícitos. | — | Nenhuma. |
| Controle e liberdade | Passa: valor inválido/excedente permanece corrigível; limite não é reformatado ao focar ou digitar, somente ao sair quando válido. Cancelar edição e X permanecem acessíveis. | — | Nenhuma. |
| Consistência e padrões | Passa: criação, edição, lista e detalhe usam o mesmo formato de telefone; limite corresponde ao formato monetário exibido no detalhe. Organização e ordem dos campos foram preservadas. | — | Nenhuma. |
| Prevenção de erros | Passa: validação bloqueia telefone incompleto e limite com precisão inválida; não há truncamento silencioso de dígitos. Campos usam semântica de telefone/entrada decimal; validação nativa é alimentada pelo componente. | — | Nenhuma. |
| Reconhecimento em vez de memorização | Passa: rótulos permanecem visíveis; exemplo no telefone e mensagens com exemplos monetários mostram o formato esperado, sem exigir lembrar regras. | — | Nenhuma. |
| Flexibilidade e eficiência | Passa no material: colagem, substituição e correção pelo cursor são contempladas pelo ensaio; busca aceita pontuação e dígitos. Não se exige inserir manualmente a pontuação da máscara. | — | Nenhuma. |
| Minimalismo | Passa: nenhum novo passo ou painel foi acrescentado; mensagens são locais e condicionais. Em 390 px, erros quebram linha sem sobrepor campos ou ações. | — | Nenhuma. |
| Reconhecimento e recuperação de erros | Passa: mensagem do limite exemplifica `100,00`/`1.234,56` e duas casas; telefone informa DDD e 10/11 dígitos. Conteúdo inválido permanece visível para correção, com associação acessível ao campo (`aria-describedby`/`aria-invalid`). | — | Nenhuma. |
| Ajuda e documentação | Passa: ajuda aparece no ponto da correção; formatos visíveis na edição/detalhe confirmam a interpretação do dado sem manual adicional. | — | Nenhuma. |

## Parecer

**Parecer final: aprovado no escopo revisto no navegador e na evidência final do Electron a 200%, zero bloqueadores, majors ou minors abertos.** Nas três larguras, campos/rótulos permanecem legíveis e ações disponíveis. A busca por telefone formatado tem confirmação no resultado automatizado; a captura de resultado fornecida mostra consulta por nome e não demonstra isoladamente essa digitação.

Limites: revisão de usabilidade dos estados renderizados e evidências fornecidas, com inspeção de código pontual. Não houve execução independente com leitor de tela, teclado virtual de celular ou equipamento físico. O roundtrip de criação e a execução final do Electron estão cobertos pelos resultados consultados, não por execução própria do revisor. O aceite operacional do piloto continua fora deste escopo.
