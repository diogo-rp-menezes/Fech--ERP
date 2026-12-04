# Revisão independente da matriz de aceite

25/10/2026. Revisão documental e estática de `plano-de-ataque-ux-2026-10-23.md` contra `matriz-aceite-ux-2026-10-25.md`, com leitura das fontes, testes e relatórios indicados abaixo. O revisor não implementou o produto, não executou testes, build ou auditorias, não operou o navegador e não produziu capturas. A suíte completa do autor estava em andamento durante esta leitura; nenhum resultado futuro lhe é atribuído.

**Resultado:** os 45 itens das dez etapas e seus dez aceites têm correspondência na matriz. Não encontrei requisito inteiro omitido nem declaração de conclusão visual disfarçada como teste DOM. Isso aprova a cobertura documental da matriz, não o produto inteiro. Existem pendências funcionais concretas nos controles inline de despesas fixas, além dos gates visuais e de apresentação já declarados.

## Conferência de cobertura

| Etapa | Itens conferidos | Correspondência na matriz | Limite mantido |
|---|---:|---|---|
| 1. Base | 3 + aceite | 1.1–1.3 e 1.A: UX-01 a UX-05, estados sem amostra, semântica, reset/carga e regressões | A aprovação é dos casos ensaiados; a varredura de rotas não cobre todo input possível. |
| 2. KDS/TV | 6 + aceite | 2.1–2.6 e 2.A: identidade/hierarquia, relógios, fila, repetição, integração por lote e privacidade pública | Evidência renderizada é histórica e parcial; equipamento, teclado/toque e regressão visual final continuam exigidos. |
| 3. Caixa/Conferência | 5 + aceite | 3.1–3.5 e 3.A: turno/origem, recebido/gaveta, contagem, revisão e passagem preservando comandas | O aceite anterior desta etapa não encerra as demais nem certifica alterações financeiras posteriores. |
| 4. Dono/análises | 4 + aceite | 4.1–4.4 e 4.A: recortes/origens, realizado/projetado/sintético, alerta/retorno e fechamento auditável | Leitura breve do apresentador e reconciliação visual integral permanecem abertas. |
| 5. Estoque/compra/produção | 4 + aceite | 5.1–5.4 e 5.A: produto/insumo/conversão, XML, ficha/produção/perda/contagem e CMV | A compreensão da cadeia no item e o ensaio renderizado completo não são inferidos dos testes. |
| 6. Fiscal/contador | 5 + aceite | 6.1–6.5 e 6.A: capacidades, evidência/decisão/cenário, documento local, competência/limites e recorte de relatório/arquivo | Validação profissional e integrações ficam fora desta fase; interface e download observado no navegador continuam abertos. |
| 7. Financeiro | 4 + aceite | 7.1–7.4 e 7.A: conciliação, previsão, fiado e parâmetros/efeitos; invariantes de repetição, offline e passivo | Estados dos formulários e recuperação ainda exigem auditoria funcional, além da visual. Ver achados abaixo. |
| 8. Cadastros/complementos | 4 prioridades + aceite | 8.1–8.4 e 8.A: cadastros, cardápio/horários, reservas/Delivery, equipe/música e padrões comuns | Minors e alcance completo de salvar/cancelar/busca/vazio/validação/destrutivo/perfis permanecem declarados. |
| 9. Padrões compartilhados | 5 + aceite | 9.1–9.5 e 9.A: 43 destinos, controles/foco, vocabulário, celular/retorno e legado `ctb` | Os 14 formulários iniciais e 140 campos são um recorte; não equivalem a todos os controles/estados. |
| 10. Ensaio/entrega | 5 + aceite | 10.1–10.5 e 10.A: três histórias, estados, build/regressões/revisão, tamanhos/temas/zoom, roteiro/capturas/ZIP | 510 segundos são estimativa; ensaio físico, capturas atuais, pacote e revisão final continuam abertos. |
| **Total** | **45 + 10 aceites** | **55 linhas correspondentes** | **Cobertura documental não é conclusão das 55 linhas.** |

Os problemas iniciais também têm destino: UX-01 a UX-05 em 1; UX-06 em 3; UX-07 em 6; UX-08/09 em 2; UX-10 em 4/9; UX-11 em 5. A tabela das 43 entradas, o legado `ctb` e a fronteira posterior à captação estão preservados. A matriz não exige backend, pagamento real, transmissão fiscal ou novo módulo de restituição financeira para substituir a falta de ensaio.

## Relações que foram conferidas nas fontes

Três formulações antes comprimidas estão agora explícitas na matriz, com fontes pertinentes:

- **2.1 — quantidade, observação e hierarquia:** `tests/kds.test.cjs:7` verifica mesa/comanda/lote/praça/observação; `src/kds.js:32` compõe o título com a quantidade finita e o nome do item; `docs/kds-ux-2026-10-23.md` descreve identificação do envio e a evidência renderizada histórica. Apesar do título mencionar quantidade, os asserts daquele teste não conferem diretamente seu texto; a fonte mostra sua implementação, sem substituir uma futura regressão explícita. O título do teste também não prova hierarquia visual atual.
- **5.A — conferência do impacto no inventário:** `tests/stock-operations.test.cjs:21` exige prévia antes de alterar saldo e confirma motivo/valor; os casos seguintes cobrem quantidade inválida, prévia obsoleta, cancelar e rollback. Não foi reduzido a mera validação numérica.
- **6.A — relatório e arquivo com o mesmo recorte:** `tests/fiscal-context.test.cjs` compara a base de mercadorias de Tributos/Saúde/Hoje/relatório e o pacote rateado; `tests/b6-package.test.cjs` verifica mês, apoio ao DAS, membros e bytes/CRC; `tests/accountant-package.test.cjs` verifica o conteúdo da prévia conferida e a ausência de mutação. A captura de Blob no DOM não demonstra o gerenciador de downloads do navegador.

Li o resultado salvo de 924 tentativas e zero divergências em `auditoria-perfis-atual.json`/`auditoria-perfis-retry.txt`. Li também os 14 resultados da auditoria de formulários: 140 campos no total, listas de nomes ausentes/IDs duplicados vazias e foco dentro de cada modal. Ambos os JSONs têm SHA-256 `2b52bd70944c124a2beda65beaf9ca8f6416d2bf3bb57e08605658aceb5f9c93`, igual ao HTML conferido com `certutil`. Isso confirma o vínculo daqueles registros com o HTML lido, sem repetir a execução nem ampliar seu alcance.

## Achados e próximas provas

Esta tabela usa as heurísticas da skill `design-ux` para localizar dívida de interação nas fontes. Sem artefato renderizado, não é uma pontuação visual das dez heurísticas.

| Heurística | Achado localizado | Gravidade / evidência | Correção ou próxima prova |
|---|---|---|---|
| Reconhecimento e consistência | `Fecho_ERP_v10_16.html:848` gera os inputs `fxSet` de valores mensais sem `id`, `label`, `aria-label` ou `aria-labelledby`; `finance-ui.js:27` preserva esse markup. A auditoria de 14 casos não inclui essa tela inline. | Major de identificação, confirmado na fonte. Nenhuma medição de leitor de tela ou navegador foi feita. | Dar nome contextual com despesa/unidade aos valores e aos controles de remoção; verificar nomes/IDs no DOM, inclusive nomes especiais e reindexação. Não anunciar que todos os campos do produto foram auditados. |
| Controle e continuidade | `finance-ui.js:22–23` chama `render()` após editar taxa/valor fixo. `navigation.js:19–21` restaura o foco do menu; não restaura esses inputs do conteúdo. Os inputs inline de taxa também não têm IDs estáveis. | Hipótese forte de perda de foco; não reproduzida nesta revisão. | Antes de atribuir correção, reproduzir mudança com foco no próprio campo e `change` após `blur` para o próximo. Verificar que os valores válidos são salvos uma vez e que os inválidos preservam as fontes. Foco DOM não certifica Tab nativo. |
| Controle/liberdade e prevenção de erro | `Fecho_ERP_v10_16.html:845/848` liga Remover diretamente a `fxDel`, que exclui a despesa diferente de Folha; `finance-ui.js:25` só acrescenta guarda/transação. Não há prévia, confirmação ou desfazer próprio nesse caminho. | Lacuna estática de recuperação em ação destrutiva, dentro de 8.A/9.2. Não se afirmou perda de dados fora do cenário local. | Auditar/corrigir o caminho de remoção e seu cancelamento/recuperação no lote apropriado, preservando a proteção de Folha. Não é requisito de criar um novo módulo financeiro. |
| Rastreabilidade do aceite | A linha 7.4 diz funcional “por recorte”, mas sua pendência cita apenas auditoria visual; os achados acima mostram que restam também estados e recuperação funcionais. 8.A/9.2/10.2 já os mantêm abertos globalmente. | Ajuste documental de precisão; não omissão de uma etapa inteira. | Acrescentar os estados dos formulários à pendência de 7.4, conservando os limites específicos do próximo recorte. |

Os testes existentes de `finance-operations.test.cjs` verificam chamadas de `txSet`/`fxSet`, rejeição de valor vazio/não finito/fora da faixa, perfil e preservação da tarifa real. Não verificam o percurso completo de controles inline, nome acessível, foco após redesenho, cancelamento da edição ou recuperação da remoção. Não se deve usar essa cobertura de núcleo como prova desses outros comportamentos.

Prioridade segura: reproduzir e corrigir nomes/foco inline no recorte já preparado pelo autor; depois auditar inválido → corrigir → salvar, retorno, cancelar e ações destrutivas dos formulários ainda sem prova, sem reimplementar fluxos já aceitos. O conjunto completo continua dependendo da inspeção visual autorizada, revisão independente no artefato renderizado, ensaio cronometrado, capturas atuais e pacote final.

## Limites desta revisão

A skill `design-ux` exige “Never self-grade” e pede estado inicial largo/estreito, interação real e juiz separado. Este relatório é apenas a conferência independente de cobertura e fontes que pode ser feita sem esses elementos; não substitui o procedimento renderizado. A parada por política de URL foi respeitada, sem uso de outro canal. Nenhuma nota de contraste, geometria, toque, zoom, teclado nativo ou leitura por equipamento é inventada aqui.

Os resultados históricos de 577 e 583 testes não foram convertidos em aprovação da versão posterior de campos da ficha. A suíte atual pertence ao autor e terá resultado próprio depois do término. A revisão independente anterior dos sete casos de ficha foi lida em seu relatório, sem atribuir ao presente revisor uma execução que não realizou.

Conclusão: matriz com cobertura completa dos itens/aceites explicitados, com o ajuste de precisão de 7.4 recomendado e pendências de formulários concretamente localizadas. O objetivo integral permanece aberto; não há aprovação visual ou de entrega final neste documento.

## Atualização posterior — recorte financeiro

Os achados de controles inline e remoção acima pertencem à leitura anterior ao módulo `src/finance-fields.js`, vinculada ao hash `2b52…f9c93`. O recorte foi implementado depois, incluindo a prévia de remoção. A revisão independente encontrou ainda FINFIELD-FOCUS01 na passagem do input ao botão de próxima ação; após correção, repetiu oito cenários com 8/8 e zero erros JSDOM. Ver `financeiro-campos-revisao-2026-10-25.md` para o alcance, antes/depois e hash do HTML rechecado. Isso fecha os achados desse recorte nas provas DOM descritas; não encerra a auditoria de todos os formulários, os gates renderizados ou o plano completo.
