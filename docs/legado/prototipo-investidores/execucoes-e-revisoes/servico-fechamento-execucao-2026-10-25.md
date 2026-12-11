# Serviço separado e fechamento gerencial

Implementação verificada em 24/10/2026 às 23:42 -03. Recorte das etapas 4 e 6; o objetivo integral continua ativo.

O monitor separa serviço em item, mercadoria e gorjeta. Serviço puro ou misto exige encaminhamento pelo Gerente, com responsável, motivo e declaração de apuração fora do protótipo. A consulta conserva as fontes; a prévia pode ser cancelada e perde validade se a base mudar. Confirmar não altera documentos, vendas, dinheiro ou apuração tributária.

Depois do encaminhamento, o dia pode ser encerrado gerencialmente com ressalva. Mercadoria sem exatamente um documento autorizado localmente, ou com documento rejeitado, em contingência ou cancelado, continua bloqueando. O fechamento conserva decisão, responsável, motivo, parcela e limite sobre NFS-e. Revogar com motivo reabre a pendência sem reescrever o fechamento anterior. Base alterada exige nova conferência; legado não recebe decisão automática.

A carga valida identidade, origem, datas reais, valores, status, substituições e referências às decisões capturadas nos fechamentos. Reset não herda decisões. Uma falha ao construir a captura ou auditar não apaga fechamentos anteriores nem deixa decisão parcial. Não é validação exaustiva de todo payload histórico.

O pacote do contador inclui `servicos_encaminhamento_cenario.csv`, no índice e LEIA-ME, com recorte de todo o cenário e apuração externa explícitos. A prévia é revogada se decisões ou fechamentos mudarem. O serializer neutraliza prefixos de fórmula também após espaços, tabulação e CR/LF. A revisão independente reproduziu SERV-CSV01 e confirmou a correção nesses três casos, sem executar conteúdo em Excel.

## Evidências

- 17 testes próprios em `tests/service-closure.test.cjs`, com RED→GREEN para decisões, fechamento puro/misto, documentos de mercadorias, prévia, revogação, carga/reset, pacote, rollback de fechamento anterior, data impossível e prefixos de fórmula.
- 25/25 direcionados de serviço, pacote do contador e B6; log `.superpowers/sdd/plano-de-ataque-ux-2026-10-23/service-verified-targeted.txt`.
- Build estabilizado e suíte completa **511/511**, zero falhas, 53,3 s; log `suite-service-closure-current.txt` na mesma pasta. Sintaxe dos três módulos e diffcheck passaram; este último emite apenas avisos LF/CRLF.
- B6 espera 14 membros, incluindo o novo CSV. O helper recebe a quantidade da lista exata; permanecem as verificações de membros, CRC e conteúdo do ZIP. Não se retirou cobertura para tornar o teste verde.
- Os cinco testes originais de Delivery conservaram SHA256 `DBDAD919016FC2599F14FCEC16D57D152E14F01D39A3A8B27E90623C4D36509D`.
- A revisão independente executou os 14 casos existentes naquele momento e verificou novamente SERV-CSV01 com probes próprios. Não atribuir os 511 testes ao revisor. Ver `servico-fechamento-revisao-2026-10-25.md`.

## Decisões e pendências

Ruling: encaminhamento permite fechamento gerencial com ressalva, mantendo obrigação externa visível; não autoriza NFS-e ou certifica encerramento fiscal. O custo é a necessidade de fluxo fiscal apropriado fora do protótipo. Preservou-se `OwnerDashboard.closeDay`, acrescentando guardas e captura; a nova decisão de serviço tem prévia própria.

CUA informou navegador local desativado no Work. Não houve contorno nem aceite visual novo. Faltam percursos reais em largura larga/estreita: erro, cancelar, confirmar, fechar, consultar original, revogar, exportar e voltar, com foco, rolagem e legibilidade conferidos.

Próxima ação concreta da etapa 6: conferir compra → classificação → decisão → cenário → prévia do pacote → exportação/retorno e suas fontes. Etapas 4–5, correções financeiras operacionais vinculadas da 7, auditoria ampla de padrões/rotas da 9 e três histórias/capturas/roteiro/pacote da 10 continuam abertas. Nenhum novo ZIP final, commit agregado ou push nesta unidade.
