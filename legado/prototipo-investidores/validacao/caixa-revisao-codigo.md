# Revisão independente de código — Caixa e Conferência

Revisor separado da implementação, sem alterações nos arquivos. Parecer: aprovar após dois P2; nenhum erro novo de cálculo monetário identificado nos percursos revisados. O revisor confirmou 23 regressões originais e verificou adicionalmente pagamento de fornecedor em espécie e recebimento de comanda herdada no novo turno, ambos conciliados.

| Achado | Reprodução | Correção e prova |
| --- | --- | --- |
| P2: cancelar prévia mantém modal aberto e muda requisição | Conferência,102, prévia, Voltar sem aplicar; mesmo caminho no estorno | Fecha modal antes de restaurar requisição; mantém campos no detalhe. Regressão RED→GREEN e trace05 mostram retorno sem aplicação e campos preservados |
| P2: movimentação do PDV não reabre | Registrar/cancelar movimento; #mt continua no modal oculto e atalho tenta submeter | `mov` sempre abre; submit é ação explícita. Regressão cobre registrar, repetir abertura, cancelar e reabrir |

O revisor não julgou visual/contraste/reflow por JSDOM. Essa parte foi tratada pelo juiz visual e pelas medições em navegador. Também apontou falha preexistente de fiado legado parcial: `status=partial` fazia o título sem data entrar na ordenação `dueDate.localeCompare`. O implementador reproduziu em RED e corrigiu o agrupamento por presença de vencimento, com regressão integrada de dois recebimentos e título novo. Não se atribui essa correção à revisão independente posterior.

Após a revisão, a implementação ganhou ação de apuração própria conforme crítica visual, com motivo, prévia do estado resultante, confirmação, guarda de versão e histórico. Teste dedicado verifica motivo, confirmação, repetição e original preservado. O lote final tem 30 testes específicos. A suíte completa atual está no log `teste-final-caixa.txt`.

Na auditoria final de integração, dois casos adicionais RED→GREEN exigiram comprovação da liquidação contábil, inclusive recebimento eletrônico de fiado. Essas verificações e a alteração no indicador foram feitas pelo implementador após o parecer inicial; não são atribuídas ao revisor independente.
