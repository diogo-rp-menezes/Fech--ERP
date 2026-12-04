# Dono e Radar — revisão independente das origens

Referência: `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/task4-owner-evidence-brief.md`. Leitura de `owner-evidence.js`, hooks em `owner-dashboard.js/css`, `reports.js` e HTML construído. Nenhuma implementação ou teste foi alterado pelo revisor. Escopo isolado; não é aceite final da Task4 ou do plano.

## Evidência executada e limites

Execução independente inicial: `node --test tests/owner-evidence.test.cjs tests/owner-dashboard.test.cjs` concluiu **28/28**, exit 0, aproximadamente 9,3 s (14 origens e 14 painel na versão então atual). Testes posteriores acrescentados pelo implementador não estão incluídos nessa contagem.

Recheck final restrito executado no HTML atual pelo Node bundled `24.22.1`, com asserts via stdin e instância isolada do harness. Os casos nativos de conciliação, status atual, quatro variantes de cobertura documental e cliente Delivery passaram, exit 0, zero erros JS. Os resultados 62/62 dirigidos e da suíte ampla conduzida pelo principal não são atribuídos ao revisor. Não se declarou a ampla final verde nesta revisão.

### Limite renderizado desta retomada

A revalidação CUA encontrou Chrome no inventário; **não houve negativa Work disabled nesta retomada**. A criação de aba própria terminou por tempo limite; o inventário posterior mostrou a aba criada `1720140594` em `about:blank`. Recuperar essa aba também terminou por tempo limite. Após leitura da orientação de troubleshooting e uso da alternativa documentada `browser.tabs.get`, a navegação retornou **“Debugger unattached”**. Fechar a própria aba retornou a mesma falha. Nenhuma aba do usuário foi operada.

Não houve página ERP observada, screenshot, trace por controles reais ou override de viewport. Não há aceite visual em 1365×900/390×844. O preview 8766 inicialmente recusou conexão; foi lançado servidor de leitura pelo revisor, mas o principal informou recusa posterior. Não se presume esse servidor vivo nem se relançou após a falha de controle da aba.

## Achados reproduzidos e recheck

| ID | Reprodução anterior à correção | Severidade / efeito | Resultado final restrito |
|---|---|---|---|
| OWN-CON01 | O extrato nativo usa `CO.n`, `m`, `saleId`, `receiptId`. O adaptador das origens usava `id`, `fp`, `c`. No cenário padrão, os registros PAG-X9Y8/PAG-Z0W1 viravam “Evento undefined” e “Meio não informado”, embora referência/meio existissem. | Major: origem prometida pelo Radar não permite reconhecer o registro a conferir. O status armazenado também podia ocultar divergência atual da origem. | **Corrigido.** Referências nativas e PIX aparecem; recebimento RC-REF é identificado. Evento com `st:'ok'` e venda inexistente é exibido como órfão, nível 3, e bloqueia conciliação no fechamento. |
| OWN-DOC02 | Venda de mercadoria R$16 com documento Cancelada ou Autorizada de R$1: `FiscalClosure` bloqueava cobertura, mas o Radar não gerava fonte documental porque existia algum documento vinculado. | Major: bloqueio real do fechamento sem origem correspondente na fila do Radar. | **Corrigido nos quatro casos:** Cancelada, valor R$1, duas Autorizadas de R$16 e valor `16.000000000000004`. Grupo `goods-coverage` identifica venda/documento e total R$16; fechamento também bloqueado. Consulta conserva S. |
| OWN-DEL-MIN | Pedido nativo 7001 tinha cliente em `c:'Marina T.'`; origem Delivery procurava somente `nome/cliente` e dizia “Cliente não informado”. ID do pedido permanecia correto. | Minor de informação: pessoa conhecida apresentada como desconhecida. | **Corrigido.** Recheck mostrou Marina T. no detalhe derivado. |

A variante de ponto flutuante de DOC02 foi descoberta e corrigida pelo principal; o revisor repetiu o caso após o aviso de build. O objetivo é paridade exata com a guarda existente do fechamento, não estabelecer limiar monetário legal.

No recheck final, os casos foram construídos somente na instância em memória do harness. Nenhuma fixture foi injetada em navegador. Não restam achados importantes abertos no alcance efetivamente rechecado.

## Critérios de lógica/DOM observados

| Critério | Evidência / limite |
|---|---|
| Origens diárias | Duas vendas da data somaram receita R$48, fiado R$32 e meios recebidos R$16; uma venda sem data e outra de data diferente ficaram nas exclusões. Consultar fontes/modal conservou o cenário. Taxas são declaradas estimativas contratuais vigentes. |
| Sintético separado | Relatório emitido pelo painel usou `basis:'detailed'` e R$48; VPG padrão combinado conservou R$148, incluindo R$100 sintéticos. Seletor e reaplicação de filtro conservaram a base detalhada; CSV/notices indicaram essa base. Não se retirou sintético silenciosamente de toda a suíte de relatórios. |
| Capturas e histórico | Editar preço/custo vigente não alterou receita/CMV previamente capturados. Origem histórica passou a declarar quantidade e datas reais, sem presumir que qualquer lista tem 60 dias. |
| Fila atual | Fontes são independentes da data diária; excluídos da conciliação não entram. Serviço não gerou alerta físico de estoque no caso ensaiado. Zero dívida/limite zero não gerou alerta de fiado. Não houve alerta ECAD/legal incondicional. |
| CMV / origem desconhecida | Código usa `CMV.row(...).alert`, ligado ao mesmo limiar do módulo. Sem teórico/observado comparáveis, gera grupo de base desconhecida e não inventa perda. Leitura estática, sem certificação visual de todas as linhas de inventário. |
| Estado obsoleto | Remover as fontes após abrir detalhe recusou abrir destino; reset e mudança de perfil revogaram a ação. Grupo é resolvido por identidade estável para a superfície atual. |
| Retorno | Teste DOM abriu destino a partir de Ver origens e retornou ao Radar com rota, scroll 314 e ID do botão emissor. Não é prova de foco/rolagem nativos do navegador. |

## Nielsen 10 e complementos — sem nota visual

Conforme regra 0 de `design-ux`, teste DOM e código não substituem julgamento do artefato renderizado. Os próximos controles reais a observar são:

| Heurística | Verificação renderizada pendente |
|---|---|
| 1. Estado visível | Data diária/base, fila atual, histórico separado, fontes e alerta obsoleto claramente distinguíveis. |
| 2. Mundo real | Receita/fiado/meios recebidos/taxas estimadas e origem documental sem sugerir dinheiro liquidado ou transmissão fiscal real. |
| 3. Controle e liberdade | Fechar consulta, abrir destino e retornar sem perder contexto. |
| 4. Consistência | Mesmo grupo/ID/valor entre Radar, detalhe, destino e bloqueio de fechamento. |
| 5. Prevenção | Detalhe obsoleto, troca de perfil/reset e documentos inválidos não permitem ação indevida; confirmar comportamento por controles. |
| 6. Reconhecimento | Origem reconhecível com referência/meio e sem “undefined”; fontes encontráveis sem memorizar códigos. |
| 7. Eficiência | Data/filtros/basis e Tab; retorno conserva foco/scroll nativos. |
| 8. Minimalismo | Tabela de oito colunas, alertas e histórico cabem/rolam de forma compreensível nas duas larguras. |
| 9. Recuperação | Mensagem de fonte alterada e caminho de reabrir o detalhe na fila. |
| 10. Ajuda | Limites do sintético, estimativa de taxas e cenário local aparecem junto à decisão. |
| Retorno / idempotência | Trace padrão→origens→cancelar→relatório→reaplicar basis→retornar; Radar→origem→destino→retornar. Sem mutações de negócio novas para certificar concorrência. |

Aceite visual, homologação externa e conclusão do plano permanecem abertos. A revisão encerra somente o recorte de lógica/DOM e os rechecks concretos descritos.
