# Financeiro operacional — implementação parcial

23/10/2026, continuidade de 15:52 a 16:08 -03:00. Etapa 7 do plano integral. Não equivale a aceite visual ou conclusão das dez frentes.

Atualização posterior: o rateio foi substituído por competência mensal, parâmetros em rascunho/prévia, fontes e regra capturadas, conciliação de legado e estorno próprio. A carga financeira recebeu validação de títulos/saldos/comprovantes/razão/extrato/liquidação e premissas. Veja `rateio-execucao-2026-10-25.md`, `financeiro-carga-execucao-2026-10-25.md` e respectivas revisões. Build final e494/494 testes passaram. Os resultados abaixo são históricos; não provam por si os novos fluxos, a migração financeira completa ou o aceite visual.

## Implementado e testado

- Fiado: revisão da alocação e saldo anterior/posterior antes da confirmação; correção preserva campos; cancelamento/prévia obsoleta não recebe. Uma chave por operação impede repetição de baixa, gaveta e razão. API permite uma nova operação legítima com outra chave, inclusive mesmo valor. Reutilizar chave com payload diferente é recusado.
- Recebimento é uma transação local de títulos, cliente, gaveta, movimento, razão, auditoria e evento eletrônico. Período fechado, conta inativa, offline eletrônico e perfil sem permissão bloqueiam; falha de auditoria/ingestão desfaz todas essas partes.
- Comprovantes podem ser consultados por cliente/título, com data, meio, observação e origem. Legado permanece sem vencimento inventado. Carga sem o campo novo não herda comprovantes de outro cenário.
- PIX/cartão de fiado geram evento de extrato simulado com origem no recebimento, não uma venda. Conciliação reconhece essa contraparte própria; liquidação usa o lançamento de recebimento e não cria receita. Tarifa conferida permite prever o líquido; liquidado sai da previsão e não liquida duas vezes.
- Conciliação tem filtros Todos/Pendências/Prontos/Liquidados/Excluídos e coluna líquido, além de bruto, tarifa e origem. Filtro permanece ao voltar da trilha; reset/carga limpa o filtro. Resolução, tarifa e liquidação revertem também original/trilha/razão se a auditoria falhar.
- Previsão não presume nova data para fiado vencido; declara exclusão. Data inválida não derruba o calendário. Saldo observado e compromissos continuam separados de receita futura.
- Taxas estimadas e despesas fixas rejeitam campos vazios, não finitos ou negativos; taxa fora de 0–20 não é silenciosamente cortada. Alteração exige Gerente e auditoria. Contexto explica efeito na projeção e preservação da tarifa real liquidada.
- Rateio de serviço exige Gerente e período aberto; rollback abrange razão, histórico e eventos. Não é pagamento nem transmissão à folha. Pagamento de fornecedor valida período/contas/gaveta, contabiliza a contrapartida antes do efeito físico e não repete título pago. Fluxo continua exclusivamente demonstrativo.

## Evidência

Onze regressões de recebimento em `tests/fiado-operations.test.cjs`, dez de financeiro em `tests/finance-operations.test.cjs`. Integração de PIX de dívida → origem própria → tarifa → previsão → liquidação → ausência na previsão, com receita e gaveta invariantes. Casos RED→GREEN: `fiado-operations-*`, `fiado-electronic-*`, `finance-operations-*`, `finance-policy-*` no workspace do plano. Resultado da suíte completa será registrado no ledger ao término da rodada.

Reprodução da falha no pacote corrigida separadamente: o DOM normaliza CRLF ao mostrar `<pre>`. O teste compara conteúdo normalizado com o payload real enviado ao ZIP; o teste de ZIP continua verificando os bytes e CRC. Não se mudou o conteúdo de produção para satisfazer uma diferença de representação do DOM.

## Pendências

1. Revisão independente renderizada desktop/celular/zoom/teclado de todos os novos percursos. Tentativa atual de CUA retorna navegador local desabilitado no Work. Não há novas capturas nem aceite visual.
2. Rateio: revisão de parâmetros inline, ação de confirmação com prévia e históricos alternativos por período. Guardas do fechamento não validam, por si, toda a edição de parâmetros.
3. Auditoria de carga/importação malformada, chaves e comprovantes, somas de títulos vs cliente, duplicidades legadas e períodos antigos. Não presumir que toda migração já está validada.
4. Estados vazios/busca e edição de clientes/fidelidade serão recuperados na etapa 8; o painel de dívida não substitui o cadastro completo.
5. Revisão visual da tabela de conciliação estreita, motivo/erro/foco, perda de contexto entre módulos, relação de taxas/fixas com DRE e ensaio completo. Alterações DOM não provam layout.
6. Política de fechamento gerencial com serviço separado e pendências fiscais continua na frente 6. Etapas 8–10 permanecem inteiras.

## Decisões

Ruling: recebimento eletrônico de dívida tem contraparte própria no razão e no extrato simulado, não uma venda sintética — evita duplicar receita para satisfazer o conciliador — custo: importadores futuros precisam preservar receiptId e sua referência ao comprovante.

Ruling: APIs podem receber chave explícita; a interface gera uma por operação confirmada. Nova chave representa nova entrada, mesmo se o valor se repetir — pagamentos parciais iguais são legítimos — custo: integrações futuras devem guardar/reutilizar a chave no retry em vez de gerar uma nova.
