# Rateio de serviço — execução parcial da etapa7

Continuação local de24/10/2026, horário de São Paulo. O rateio recebeu competência da base, revisão antes de aplicar e histórico rastreável. Não é pagamento, transferência ou envio à folha.

A base usa serviço/gorjeta destacado nas vendas concluídas datadas. Inclui venda a prazo/fiado e não é apresentada como dinheiro recebido. Couvert permanece receita de serviço separada. Vendas sem data ou de outro mês são identificadas fora da base; consulta não atribui artificialmente data nem captura preços passados.

O Gerente escolhe a competência e confere as vendas, valores, retenção e beneficiários antes de confirmar. O fechamento captura fonte por venda, parcela utilizada, nomes, perfis, pesos e regra. A destinação registra lançamento local hoje, com competência da base separada, sem reabrir o período contábil original. Fontes precisam de serviço contabilizado válido. A confirmação usa a prévia conferida; mudanças de equipe, regra, origem, data ou cenário revogam a operação.

Os parâmetros deixam de aplicar ao editar. O fluxo é rascunho → conferir impacto → aplicar com motivo. O critério novo só afeta próximas destinações. Detalhes e relatório conservam regra e identidade capturadas nos fechamentos novos, mesmo se o cadastro vigente mudar. A política local admite pesos/retenção informados na faixa validada, sem certificar enquadramento trabalhista ou tributário.

Fechamento legado sem fonte não é abatido de um mês arbitrário e bloqueia nova distribuição até conciliar. O Gerente pode associar parcelas de vendas já incluídas naquele registro, ou declarar que a base pertence a registros anteriores sem vendas identificadas no cenário atual. Ambas as opções exigem motivo. A declaração não inventa data, venda ou lançamento retroativo; seus limites permanecem visíveis.

O estorno próprio conserva original e contrapartida e libera as fontes para nova conferência. Não desfaz pagamento externo. O estorno contábil genérico não pode romper uma venda alocada ou o fechamento vinculado, mas continua delegando normalmente lançamentos sem vínculo ao fluxo contábil existente. Falha de auditoria ou contabilização reverte fechamento, alocações, razão e histórico juntos.

Carga valida fonte e contraparte nos dois sentidos, serviço versus snapshot da venda, distribuição individual versus pesos, regra aplicada, lançamento, estorno e histórico de parâmetros. Recusa alocação acima da base, venda com serviço estornado, fonte ausente, legado associado vazio e metadados contraditórios sem trocar o cenário. Reset/carga revogam prévias.

Foram observados testes vermelhos antes das correções:19 iniciais, três de integridade, um de preservação do campo mensal, dois de origem contábil e um da regressão de Contador. Total atual26 específicos. Direcionados anteriores com finanças49/49; específicos finais26/26. Build/sintaxe OK e suíte final do build estabilizado476/476, zero falhas,55,9s (`suite-tips-reviewed-current.txt`). Diffcheck sem erros, apenas avisos LF/CRLF.

A revisão independente encontrou TIP-01: a guarda de rateio interceptava estorno contábil sem vínculo e impedia a tarefa do Contador. O teste reproduziu e a correção passou; probe independente confirmou original estornado e contrapartida criada. Ver `rateio-revisao-2026-10-25.md`.

A tentativa atual de abrir a revisão renderizada retornou “Local browser use is disabled in Work settings”. Nenhuma captura ou aceite de layout/foco/teclado nativo, temas, zoom ou celular desta frente foi realizado. A revisão renderizada anterior de navegação/complementos continua válida apenas no recorte declarado. O plano integral permanece ativo; não há novo ZIP final, commit agregado ou push.
