# Revisão independente — nome livre na comanda

Data: 30/10/2026. Escopo: abrir com nome opcional, identificar/editar/limpar posteriormente e encontrar pelo F4, distinguindo a identificação livre do cadastro usado para fiado. Auditor separado da implementação, conforme `design-ux`, sem executar build, testes ou banco e sem editar a aplicação.

## Evidências

Inspecionadas capturas `mvp/.validation/order-guest-default-{1440,390}.png`, `order-guest-named-{1440,390}.png`, `order-guest-edit-{1440,390}.png`, `order-guest-conflict.png` e `order-guest-linked-search.png`; código de `OrderIdentity.tsx`, `shared/order-search.ts` e componente compartilhado `TaskWindow`; resultado aprovado `order-guest-result.json` de **08:45:20Z**. As capturas mostram primeira tela, nome salvo, janela em edição, conflito e busca por cadastro coexistindo com nome livre. O revisor não repetiu as interações automatizadas.

Rodada final: reavaliadas as capturas regeneradas de edição em 1440/390 px e conflito, o título alterado em `OrderIdentity.tsx` e o resultado aprovado de **08:52:58Z**. O único minor foi corrigido: o diálogo identifica “Nome na comanda · Mesa 1 · Comanda #1”. Em 390 px o título quebra em duas linhas, sem recortar texto, campo, fechar ou ações. A conferência do alvo agora permanece visível durante a edição e o conflito.

| Heurística | Achado localizado | Severidade | Ajuste |
|---|---|---|---|
| Visibilidade do estado | Passa: nome aparece no cartão e na seção Nome na comanda; edição preserva texto digitado durante conflito e identifica nome atual do servidor. | — | Nenhum. |
| Correspondência com mundo real | Passa: “Nome na comanda (opcional)” e exemplo João do balcão descrevem identificação de atendimento; “Cliente cadastrado (para fiado)” diferencia a finalidade financeira. | — | Nenhum. |
| Controle e liberdade | Passa no escopo: Cancelar/X, confirmação compartilhada de descarte, instrução para remover deixando vazio e rebase explícito mantendo texto. | — | Nenhum. |
| Consistência | Passa: janela compartilha estrutura/foco/guardas com as demais tarefas; F4 mantém nomes e número/mesa no padrão existente. | — | Nenhum. |
| Prevenção de erros | Passa: salvar fica bloqueado em conflito; nome livre não altera vínculo e essa regra é informada na janela quando há cadastro vinculado. Ensaio registra ausência de herança em nova comanda. | — | Nenhum. |
| Reconhecimento e orientação | Passa após correção: título identifica mesa e número da comanda em 1440/390 px, inclusive durante conflito. | — | Minor anterior resolvido nas novas capturas. |
| Eficiência | Passa: campo opcional na abertura evita cadastro adicional; editar exige uma ação direta; busca aceita nome livre e cadastrado. | — | Nenhum. |
| Minimalismo | Passa: janela compacta tem apenas campo, contexto e ações; em 390 px campo e ações cabem sem desperdício de altura. | — | Nenhum. |
| Recuperação de erros | Passa: conflito informa alteração por outro terminal, conserva texto e exige revisão antes de habilitar salvar; não há rebase silencioso. | — | Nenhum. |
| Ajuda | Passa: explicações curtas no contexto distinguem nome livre/cadastro e ensinam a remover; resultado de busca mostra “Cadastro: Maria cadastrada” separado de “Retirada João”. | — | Nenhum. |

Foco inicial no campo, título acessível e retorno ao acionador são fornecidos pelo `TaskWindow`; captura da edição mostra foco no campo. O ensaio registra cancelamento protegido, rascunho preservado, permissão do garçom sem acesso financeiro e persistência do nome. Não foi realizada auditoria ampla do servidor/autorização nesta revisão visual.

**Parecer final: aprovado no escopo revisto, sem majors, bloqueadores ou minors abertos.** Não constitui aceite de equipamentos físicos ou do piloto operacional.
