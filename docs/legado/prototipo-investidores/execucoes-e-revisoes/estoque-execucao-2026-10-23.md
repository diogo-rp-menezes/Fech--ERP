# Estoque e reauditoria gerencial — registro de execução

Data: 23/10/2026. Plano: `docs/plano-de-ataque-ux-2026-10-23.md`. Objetivo integral permanece ativo, incluindo etapas 6–10. Branch de trabalho: `codex/prototipo-investidores`; alterações anteriores preservadas e sem commit agregado.

## Evidência de implementação

| Contrato | Evidência atual | Limite / pendência |
| --- | --- | --- |
| Recorte do Dono | `OwnerDashboard.current(date)` seleciona data operacional; receitas, recebido e crédito separados; consulta não cria data no legado | Executivo/Histórico usam referência sintética e agregado detalhado; harmonização mensal permanece aberta |
| Fechamento gerencial | Só Gerente, operação encerrada, evidências conferidas; idempotência, rollback e reset/carga cobertos em testes | Conferência positiva completa no navegador fica no ensaio da etapa 10 |
| Alerta → detalhe → retorno | Ingresso no topo com botão de retorno; restaura origem/rolagem/data; reauditoria visual independente | Destinos de alertas agrupados ainda são filas de módulo, não seleção de documento individual |
| Indicadores | `Reports.query('sla', intervalo)` fornece amostra e prazo; desconhecidos fora do cálculo | Métricas da fila são posição atual, declarada separadamente |
| Inventário | Revisa anterior/contado/diferença/custo antes de confirmar; motivo; inválidos, obsolescência e falha de auditoria não alteram estoque | Inventário atual abrange produto disponível após reservas; insumos permanecem no módulo Produção |
| Produção | OP Planejada + prévia válida; insumos consumidos uma vez; entrada vinculada por OP; venda usa lotes prontos primeiro; saldo insuficiente bloqueia envio | Saldos produzidos legados sem prova de consumo anterior não são transformados em lotes rastreados; ficha intermediária fracionária sem produto precisa de política explícita |
| Compra | Destino produto/insumo e fator; prévia mostra saldo/custo; importação atômica; chave e títulos vinculados; retorno mostra efeitos; reset/carga revogam prévia | Conversão é informada e conferida localmente; não há catálogo de conversões homologado |
| CMV | Entrada de OP/compra integra consumo físico; IDs de insumo não se confundem com produto; evidências e ações por produto | Perdas e ficha ainda precisam de auditoria completa de estados alternativos |
| Preservação histórica | Compra → venda paga com produto de revenda, saldo 24→72→71 e snapshot imutável após alterar cadastro | Não substitui três histórias completas do ensaio final |

## Verificação desta rodada

`npm run build` concluído; `npm test` passou com **228 testes, zero falhas**. `git diff --check` sem erros (avisos de conversão LF/CRLF em arquivos previamente alterados). Casos RED e GREEN detalhados no ledger local `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/` e testes permanentes em `tests/owner-dashboard.test.cjs` / `tests/stock-operations.test.cjs`. Testes existentes de CMV e XML foram adaptados aos fluxos novos de confirmação, preservando suas verificações de segurança e evidência.

Revisão independente de código reproduziu defeitos antes das correções. Revisão renderizada em Chrome, 1365×900 e 390×844, temas claro/escuro, está detalhada em `docs/estoque-revisao-visual-2026-10-23.md`. O revisor corrigiu sua conclusão após recapturar os pontos alterados. Não houve certificação genérica de toda a interface ou dispositivo físico. Capturas foram disponibilizadas inline pela ferramenta; não há arquivos de captura locais novos.

## Decisões registradas

- Ruling: continuar no checkout existente para preservar módulos e entregáveis ainda não versionados. Custo: exige isolamento lógico e revisão cuidadosa de sobreposições.
- Ruling: usar os critérios de aceite do roteiro como contrato de execução, pois ele não possui briefs/comandos Expected. Custo: auditoria requisito por requisito no encerramento.
- Ruling: consumir primeiro lotes de OP com origem demonstrada; o restante usa a ficha sob demanda. Saldos legados não ganham prova de consumo anterior. Custo: a migração de produção precisa de reconciliação física e origem na etapa real.

## Pontos menores adiados

- Aparência do botão de fechamento desabilitado ainda verde.
- Mensagem de quantidade inválida pode continuar visível após corrigir/cancelar uma revisão válida.
- Texto de origem em cartão de estoque no celular conserva `nowrap` herdado e pode ficar abreviado.

Nenhum pacote final novo foi gerado. O artefato desta execução é o HTML atual, reconstruído a partir dos módulos locais. Próximo trabalho: fechar ficha/perdas e bases gerenciais, seguir fiscal/contador, finanças, cadastros/navegação, depois ensaio e pacote com evidência atual.

## Continuidade — perdas e ficha, 15:49 -03:00

Perda agora segue formulário → revisão → confirmação. A revisão mostra quantidade, unidade, saldo anterior/posterior, custo, motivo e OPs afetadas; permite corrigir ou cancelar. Só Gerente confirma; prévia obsoleta e clique repetido não baixam novamente. Falha na auditoria reverte estoque, lote, perda e Kardex. Lote escolhido direciona a baixa; opção automática declara FIFO. Quantidades usam até seis casas, sem arredondamento monetário do saldo. Lote produzido conserva custo mesmo se insumo for inativado ou tiver preço alterado.

Devolução do cliente é evidência sem segunda baixa física, com cancelamento da venda tratado separadamente. Quebra de rendimento é criada na conclusão da OP, vinculada à ordem e sem baixar novamente o rendimento real. Intermediário em KG/L admite fração; saída por UN/PORÇÃO exige inteiro. Não foi implementada conversão automática de intermediário em componente de outra ficha.

Ficha com histórico não pode ser religada a outro produto; serviço não aceita ficha de consumo; unidade incompatível e ingrediente repetido bloqueiam gravação/produção. Envio agrupa produto repetido antes de alocar lote. Carga de cenário legado inicializa lotes/compras vazios e recusa origens inconsistentes antes de alterar o cenário.

Testes permanentes de estoque: 38. Casos RED→GREEN em `stock-loss-*`, `stock-ficha-*`, `stock-frozen-*` e `stock-allocation-*` no ledger local. Revisão independente de código identificou precisão, custo congelado e identidade de lote; os três têm reprodução e regressão verde. A revisão visual nova não terminou: o revisor atingiu limite de uso e o navegador local retornou desabilitado no Work na tentativa principal. O relatório visual anterior não certifica estes formulários novos. Nenhum ZIP final novo.
