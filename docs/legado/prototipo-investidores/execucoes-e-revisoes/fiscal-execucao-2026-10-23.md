# Fiscal e bases gerenciais — implementação parcial

23/10/2026, 15:49 -03:00. Plano integral de dez frentes permanece ativo. Esta rodada não fecha as etapas 4–6 nem substitui o ensaio final.

## Contratos implementados

- `Sales.reference()` seleciona registros datados até a data de referência. Mês = saldo informado + sintético do mês + vendas detalhadas do mês, sem gorjeta. Referência RBT12 = saldo informado + registros na janela declarada de um ano até a data de referência. Isso é uma premissa demonstrativa, não apuração legal por vigência. Sem data completa, antigo fora da janela e futuro são excluídos, sem criar data no legado.
- Tributos, Saúde e Hoje do simulador usam a mesma proporção de mercadorias do mix de referência, aplicada à receita-base mensal. Serviço vendido e gorjeta não são tributados neste cálculo de mercadorias; a tributação do serviço continua fora do escopo demonstrado. Potencial por categoria e valor a validar continuam distintos; nenhum cenário aplica classificação automaticamente.
- Executivo e relatório mensal usam a mesma receita-base e janela de mix. Base insuficiente não produz ponto de equilíbrio inválido. DRE agregada de Gestão permanece uma leitura diferente, explicitamente declarada, sem dedução de DAS.
- Relatório de estimativa, `apoio_das.csv`, `segregacao_das.csv` e `origens_faturamento.csv` usam mercadorias e origens compatíveis. A consulta de eventos pendentes do pacote usa cópias de vendas: exportar não congela preço/data do legado nem contabiliza/fecha período.
- Monitor mostra estados locais: Autorizada (simulada), Contingência local (sem transmissão), Rejeitada na validação local e Serviço separado (sem NFS-e). Detalhe mostra somente XML já armazenado e representação local; consultar não muda status nem gera XML.
- Emissão repetida da mesma venda reutiliza o documento; numeração parte do maior número existente. Revalidar é uma ação explícita, local e auditada.
- Decisão de sugestão de compra exige Gerente/Contador, preserva CFOP/CSOSN de saída, guarda antes/depois, e desfaz cadastro/decisão se auditoria falhar.

## Evidência

Onze regressões em `tests/fiscal-context.test.cjs`: mês e exclusões sem mutação; reconciliação de quatro saídas; potencial literal R$1,36 para mercadorias R$100; zero; Executivo sem mix; origens visíveis no DOM; detalhe sem mutação; CSV sem atribuir data; numeração/idempotência; rollback; perfil. Testes exercitam o HTML construído, sem chamadas externas. RED e GREEN registrados no ledger local do plano. Suíte completa: 257 aprovados, zero falhas, antes da revisão textual final de escopo; a versão final é novamente construída e testada no encerramento da rodada.

Revalidação final, 15:51 -03:00: build OK e suíte `suite-handoff-final.txt` com 257/257, zero falhas, incluindo o texto final de Reports. `git diff --check` sem erros, apenas avisos LF/CRLF em arquivos já modificados.

## Pendências de aceite e auditoria

Continuidade de 16:08 -03:00: histórico de decisões aplicado/rejeitado e detalhe antes/depois estão consultáveis no monitor. Identidade da evidência e perfil/data são guardados na decisão. O novo `accountant-package.js` oferece prévia por arquivo, geração datada e download do snapshot conferido, sem recomputar silenciosamente. Mudança do cenário, fechamento da prévia, reset/carga ou download já consumido revogam a ação. LEIA-ME e índice agora declaram mês parcial, janela, mercadorias/serviços, datas e instantâneo de todo cenário. Documento rejeitado conserva valor conhecido. Sete regressões novas em `accountant-package.test.cjs`; ZIP real continua testado com CRC e os 13 arquivos existentes.

1. Revisão renderizada independente de Fiscal, Saúde, Tributos, simulador, perda e ficha. A tentativa principal recebeu “Local browser use is disabled in Work settings”; a revisão independente anterior foi interrompida por limite de uso. Nenhuma captura nova ou selo visual foi produzido.
2. Jornada compra → classificação → decisão → cenário → prévia → exportação com retorno ao contexto, incluindo ensaio renderizado e recuperação. Histórico consultável já implementado, sem aceite visual genérico.
3. Auditoria renderizada da prévia inteira do pacote e escopo das notas (instantâneo de todo cenário, não competência). LEIA-ME/índice/conteúdo e snapshot do download têm regressões automatizadas; download pela interface real do navegador ainda não foi verificado nesta rodada.
4. Política de fechamento gerencial diante de serviço separado, validação de cadastros completos, parâmetros inválidos, offline/revalidação e caminhos alternativos fiscais.
5. Revisão de custo/CMV e tributação congelados no histórico vs cadastro vigente; premissas por período não equivalem a vigência fiscal real.
6. Etapas 7–10 completas continuam abertas: finanças, cadastros/complementos, navegação e ensaio/pacote. ZIP antigo não foi atualizado.

## Rulings

- Usar janela datada de um ano e declarar saldo informado como premissa, sem apresentar isso como apuração oficial de RBT12. Motivo: não há série legal completa por vigência. Custo se insuficiente: contador deverá substituir premissas por apuração homologada; nenhum cálculo aqui é orientação tributária.
- Fora dos lotes produzidos com origem demonstrada, perda usa custo de referência da ficha; lotes rastreados usam custo congelado. Custo: legado sem origem continua referência gerencial, não custeio histórico reconstituído.
