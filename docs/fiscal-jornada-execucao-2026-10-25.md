# Da evidência de compra ao pacote do contador

24/10/2026, 23:57 -03. Etapa 6 parcialmente implementada; plano integral ativo.

A fila de Saúde/Fiscal abre uma conferência antes de aplicar ou rejeitar NCM/CEST. Ela mostra produto, chave/item, origem rastreada quando existente, cadastro antes/depois e CFOP/CSOSN de saída preservados. Exige motivo e declaração dos limites. Erro conserva rascunho e foca o campo; cancelar não aplica. Mudanças de base/perfil/cenário invalidam a prévia. Confirmação repetida não duplica a decisão; auditoria indisponível desfaz cadastro e metadados.

Compras novas conservam os códigos fiscais originais por linha no recibo de estoque. Aplicar exige código válido, correspondência com essa origem e destino físico do produto conferido. Compra destinada a insumo/outro produto não autoriza copiar classificação para produto homônimo. Sem recibo, a origem legada é declarada e não reconstruída. A decisão preserva versão, motivo, perfil, antes/depois e captura revisada; não altera compra, conta a pagar, venda histórica, documento ou razão.

As próximas tarefas levam a compra, monitor, cenário e pacote conforme o perfil. Retomar a revisão restaura tela, foco e rolagem do emissor no harness. Contador mantém os destinos do ROLE vigente: compra permitida, monitor fiscal restrito. Uma hipótese inicial do teste/brief sobre compra foi corrigida após inspecionar a permissão real; nenhuma ACL foi alterada para satisfazer o teste.

O pacote inclui `decisoes_compras_cenario.csv`: evidências pendentes e decisões de todo cenário, origem, motivo, antes/depois e limites. Índice, LEIA-ME e prévia incluem o arquivo. Fórmulas são neutralizadas como nos demais textos do pacote. Os 15 membros do ZIP continuam sujeitos a conteúdo/CRC/lista exata em B6. O teste de nItem externo percorre a nova conferência e mantém as asserções de não execução e aplicação final.

## Verificação

22 regressões novas em `tests/fiscal-journey.test.cjs`. Quinze RED iniciais por controles/API ausentes, depois ciclos específicos de reset/carga, evidência adulterada, foco após confirmar, ordem das propriedades JSON e data impossível. O reset não limpava NFI/FiscalSuggestions por não integrarem o estado inicial; agora são inicializados antes de demoRebase. Carga legada sem esses campos recebe listas vazias e não herda a sessão.

FJ-LOAD01 independente mostrou decisão aplicada com NCM/CEST curtos após carga. Agora novos registros exigem formato e correspondência com a classificação original capturada. Revisor confirmou quatro payloads recusados com estado integral preservado, além de reset→reimportação e carga legada. A revisão executou 19/19 naquele momento; os três testes finais pertencem ao implementador. Ver `fiscal-jornada-revisao-2026-10-25.md`.

Build/sintaxe OK; **91/91** direcionados, incluindo estoque, NF-e, fiscal, pacote/B6; suíte completa estabilizada **533/533**, zero falhas, 59,4s (`suite-fiscal-journey-current.txt` no workspace do plano). O handle do runner já não existia ao consultar; inspeção do log terminal e ausência de processo de testes confirmaram término, sem reiniciar. Diffcheck sem erros, só avisos LF/CRLF. SHA256 dos cinco testes originais de Delivery preservado.

## Rulings e limites

APIs programáticas NFEFiscal.apply/dismiss continuam como operações de baixo nível existentes; a superfície interativa usa a conferência. Isso preserva integrações e testes do núcleo, sem alegar autenticação de produção. Associação fiscal manual insumo→produto elaborado continua tarefa própria; não copiar automaticamente NCM de ingrediente.

Datas novas devem representar um instante ISO real; igualdade de capturas usa conteúdo, não ordem das propriedades JSON. Alterar cadastro depois não reescreve a decisão histórica. Cenários locais não são evidência assinada ou inviolável.

CUA foi revalidado pelo revisor e permaneceu desativado no Work. Sem contorno, capturas novas ou aceite visual. Permanecem jornada renderizada largo/estreito, navegação/foco nativos, download real e demais estados fiscais. Etapas 4–9 continuam parciais e 10 aberta; nenhum ZIP final/commit agregado/push novo. Próximo recorte: origem dos alertas e números do Dono/Radar, sem abandonar os demais critérios do plano.
