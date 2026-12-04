# Revisão independente — Fidelidade

Data: 24/10/2026. Revisor separado do implementador, aplicando `design-ux` ao recorte novo de fidelidade. Este documento não é aceite visual nem conclusão da etapa 8.

## Método e bloqueio de UI

Lidos `src/loyalty-operations.js`, respectivo CSS, hooks em `src/pos.js` / `src/guest-app.js`, `src/sales.js`, `src/runtime-guards.js` e testes. A tentativa CUA de abrir aba Chrome própria retornou **“Local browser use is disabled in Work settings”**. Não houve aba aberta/operada, captura de tela, trace visual, medição wide/narrow, inspeção da aba Player ou execução de JavaScript mutante no navegador. Os estados DOM abaixo vieram exclusivamente de jsdom, com o harness existente e fixtures isoladas em memória.

Nenhum arquivo de implementação/teste foi alterado. O único arquivo criado pelo revisor neste recorte foi este relatório. Testes e código não demonstram contraste, reflow, clareza à primeira leitura, foco visível ou usabilidade em dispositivo físico.

## Verificações executadas

Comando: `node --test tests/loyalty-operations.test.cjs tests/review-findings.test.cjs`. Resultado observado: **29/29**, sem falhas. A suíte completa estava em execução pelo implementador; não foi executada/certificada por este revisor.

Os testes existentes exercitam: prévia sem mutação; 20 pontos por R$10 em mercadorias; cancelamento de prévia e preço obsoleto; perfil/autorização/saldo; cliente e comanda corretos; impossibilidade de usar só serviço; desfazer com desconto manual preservado; bloqueio de troca de cliente/desconto com benefício reservado; cancelamento da comanda; pagamento e repetição; serviço/couvert/gorjeta fora da redução; trilha no cadastro; proteção de exclusão do cliente com histórico; reset/carga legada; divergências de carga; pagamento pelo App e falha contábil.

Exemplos verificados nos testes: duas cervejas (R$32) → benefício → R$22 e pontos 40→20; pagar gera 2 pontos líquidos e saldo 22. Cerveja R$16 + couvert R$8 + gorjeta opcional: após resgate a venda congelada atribui R$6 à cerveja, R$8 ao couvert e R$2,40 à gorjeta; o benefício não reduz serviço.

Ensaios adicionais do revisor:

| Evidência de harness | Resultado |
| --- | --- |
| Pagamento PDV e App, falha de auditoria no começo da transação | Recusados; benefício continua reservado, 20 pontos disponíveis, nenhuma venda nova. |
| Pagamento PDV e App, exceção especificamente no log final do acúmulo, após crédito dos pontos | Rollback confirmado por comparação de clientes, comandas, vendas, LOY, gaveta, razão, chaves contábeis, conciliação, notas e auditoria. Reserva permanece, zero awards novos. |
| Carga sem LOY enquanto há benefício reservado em comanda | Recusada com “Comanda com benefício sem origem”; estado anterior preservado. |
| Carga sem LOY após benefício pago | Aceita, apesar de conservar `sale.loyalty`; resgates/acúmulos rastreados desaparecem (LOY-01). |
| Carga com `sale.loyalty.clientId` de outro cliente | Aceita com referência interna contraditória (LOY-01). |
| XML com DOCTYPE/entidade externa, instrução xml-stylesheet, atributo onload, SVG de outro namespace e atributo javascript: | Cinco payloads recusados; estado integral preservado. Nenhum acesso externo ou execução ativa foi solicitado pelo ensaio. |

A exibição de XML no detalhe fiscal usa escape de texto. Os cinco payloads e o teste de script não equivalem a prova exaustiva de segurança de todo XML possível; nenhum bypass ativo foi demonstrado neste recorte.

## Achado concreto

### LOY-01 — carga aceita benefício pago sem origem ou com identidade contraditória — importante / P2

Local: `validateLoaded()` em `src/loyalty-operations.js`. A validação percorre resgates → vendas e comandas abertas → resgates, mas não exige a volta de cada `sale.loyalty` para sua origem nem compara todas as identidades internas do benefício consumido.

Reprodução independente:

1. Fixture: cliente 30 autorizado, 40 pontos; comanda 991 com duas cervejas enviadas (R$32).
2. `resg(30,991)` → confirmar → pagar via PDV. Resultado legítimo: venda 991 com `loyalty.id=LOY-1`, cliente 30, desconto R$10, saldo 22 e trilha usada/acúmulo.
3. Serializar `S` e, numa cópia, apagar apenas `data.LOY`. `demoLoad()` aceita: `S.LOY.redemptions.length=0`, awards vazio, mas `S.SL.find(s=>s.id===991).loyalty` permanece. A tela de pontos pode descrever ausência de resgates rastreados, apesar da venda com benefício local identificado.
4. Em outra cópia íntegra, mudar apenas `sale.loyalty.clientId=31`. A carga aceita `sale.cl=30` e `redemption.clientId=30`, porém `sale.loyalty.clientId=31`.

Efeito comprovado: perda/contradição de proveniência na importação. Não foi observado deslocamento real de pontos ou aplicação runtime do desconto a outro cliente; as guardas normais de resgate e alteração de cliente passaram. A avaliação se refere à carga que deveria conservar uma origem já identificada.

Ajuste indicado: validar cada venda com metadata de fidelidade contra exatamente um resgate usado, conferindo id, cliente, comanda/venda, pontos, valor e desconto base; aceitar carga legada sem LOY somente quando ela não contém metadata nova de fidelidade. Preservar a trilha do acúmulo correspondente ou recusar a inconsistência explicitamente. Achado comunicado ao implementador; correção ainda não rechecado ao registrar esta seção.

## Observação sem promoção a bug confirmado

Uma cópia de carga com reserva de benefício e itens trocados integralmente por serviços foi aceita, embora `Loyalty.validate()` recuse pagar por mercadorias insuficientes. Há recuperação por desfazer o benefício e os pontos não foram consumidos numa venda indevida. Recomenda-se conferir a elegibilidade de mercadorias também na carga; esse ensaio isolado não foi classificado como baixa financeira incorreta.

## Rechecagem restrita — LOY-01 e mercadoria da reserva

No build corrigido informado pelo implementador, o revisor repetiu somente os casos de carga e executou `node --test tests/loyalty-operations.test.cjs tests/review-findings.test.cjs`: **35/35 observados** (24 Fidelidade + 11 review-findings), sem falhas. O teste do desconto manual R$1,12 também passou: total/snapshot líquido R$20,88 após benefício. Não houve nova exploração XML nem tentativa de contornar o navegador desabilitado.

Quatro probes independentes com o harness atual:

| Cópia alterada antes da carga | Resultado observado |
| --- | --- |
| Benefício pago; apagar apenas `data.LOY` | `demoLoad` retorna false: “Venda com benefício sem trilha correspondente.” |
| Benefício pago; mudar apenas `sale.loyalty.clientId` para 31 | Recusada: “Benefício consumido não corresponde à venda.” |
| Benefício pago; apagar apenas `data.LOY.awards` | Recusada: “Venda com acúmulo sem trilha correspondente.” |
| Benefício reservado; substituir todos os itens por serviços | Recusada: “Benefício reservado sem mercadoria suficiente.” |

Em **todos os quatro casos**, `JSON.stringify(S)` antes e depois da recusa permaneceu exatamente igual; nenhum erro jsdom foi observado. LOY-01 está corrigido nesses casos do harness. A observação anterior sobre reserva importada sem mercadoria também foi resolvida. Essas constatações substituem o estado aberto da primeira rodada e não constituem validação renderizada nem auditoria de todo formato possível de carga.

Não foram alterados implementação ou testes. A suíte completa do projeto permanece fora da evidência executada por este revisor.

## Nielsen localizado — limites de evidência

| Heurística | Evidência / pendência | Resultado e ajuste |
| --- | --- | --- |
| 1. Estado visível | Conteúdo distingue saldo disponível, pontos reservados, usado/devolvido e legado. LOY-01 corrigido nos probes de carga. | Sem violação nos casos revistos; legibilidade e feedback visuais pendentes. |
| 2. Mundo real | Regra local 20 pontos→R$10 em mercadorias; não é dinheiro nem quitação de dívida. Couvert e gorjeta preservados no cálculo. | Sem violação nos exemplos funcionais. Clareza renderizada pendente. |
| 3. Controle/liberdade | Cancelar prévia não altera pontos; desfazer/cancelar comanda devolve pontos com histórico. | Passa nos casos de harness; descoberta das saídas e retorno por UI não certificados. |
| 4. Consistência | PDV/App usam a mesma finalização e snapshot; cliente interno contraditório agora é recusado na carga. | LOY-01 corrigido no probe; layout entre módulos pendente. |
| 5. Prevenção | Cliente/autorização/pontos/mercadoria conferidos; troca de cliente/desconto bloqueada sob reserva. Carga sem origem ou sem mercadoria recusada na rechecagem. | Passa nos casos de runtime e carga exercitados; prevenção por UI pendente. |
| 6. Reconhecimento | Metadata do cliente/comanda e efeito antes/depois constam da prévia. | Não pontuado visualmente: faltam capturas da hierarquia e da leitura inicial. |
| 7. Eficiência | Cadastro e comanda oferecem acesso a pontos e benefício. | Não pontuado: sequência de teclado, foco, quantidade de passos e estreito pendentes. |
| 8. Minimalismo | CSS prevê quebra de texto e alvos de 44px. | Não pontuado: CSS não comprova reflow, contraste ou ausência de overflow. |
| 9. Recuperação | Erros tratados e rollback demonstrado inclusive após acúmulo. | Passa nos casos de harness; foco/associação/visibilidade do erro não auditados. |
| 10. Ajuda | Explica regra, legado, restrição a mercadorias, reserva/uso/devolução e ausência de vale externo. | Conteúdo presente; suficiência/excesso sem julgamento visual. |
| Retorno/posição | Fechar prévia revoga request e usa infraestrutura de modal. | Não certificado por captura ou trace real; retorno cliente→pontos→PDV pendente. |
| Idempotência | Repetir confirmação/pagamento não duplica nos testes; pagamento falho restaura reserva e pontos. | Passa nos casos exercitados; duplo clique visual/concorrência geral não certificados. |

## Trabalho aberto

LOY-01 e a reserva sem mercadoria foram corrigidos nos casos de harness documentados. Quando o navegador estiver autorizado, renderizar estado inicial wide/narrow e executar por controles: cliente → pontos → conferir benefício → cancelar/aplicar → PDV total → desfazer; pagamento/cancelar comanda/App, clareza saldo legado versus trilha e retorno. Registrar capturas reais. Nenhuma auditoria visual foi realizada nesta rodada.

As pendências anteriores e o restante do plano permanecem abertos. Não marcar etapa 8 concluída por este relatório.
