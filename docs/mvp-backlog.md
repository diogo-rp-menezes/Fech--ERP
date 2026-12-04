# MVP operacional — entregas e aceites

Atualização: 29/10/2026. Esta matriz descreve `mvp/`; os documentos de UX anteriores continuam históricos da demonstração.

| Marco | Implementado no repositório | Aceite ainda necessário |
|---|---|---|
| 0 — Baseline | Aplicação separada, manifesto de fontes e ferramenta de snapshot em referência Git própria; CI do legado e operacional | Definir equipe/responsável técnico e recrutar estabelecimento |
| 1 — Fundação | PostgreSQL, migração com checksum, Argon2id, sessões, permissões, HTTPS obrigatório em produção, papel SQL limitado, eventos e ferramentas de backup | Instalar certificados confiáveis, rede/nobreak, agendar backups, validar disco separado e recuperação física |
| 2 — Jornada | Produtos → comanda → envio → KDS → recebimento → fechamento; snapshots, versões e idempotência; ensaio com duas sessões e WAN bloqueada | Ensaiar em terminais físicos; desligar somente WAN, medir latência e reiniciar equipamento |
| 3 — Gestão mínima | Estoque direto/ficha simples, custo médio de entrada, perdas, fiado, recebimentos, estorno restrito, relatório diário, CSV e trilha | Conferência por operador e responsável financeiro com dados do estabelecimento |
| 4 — Virada | Importador de produtos/saldos com prévia e atomicidade; XML externo com vínculo/revisão; procedimentos de implantação, saída e treinamento | Dados reais fornecidos, inventário físico, compatibilidade com emissor e treinamento no local |
| 5 — Piloto | Roteiro e ficha diária abaixo | Dez dias operacionais; não executados nem substituídos por testes |

Continuação de 28/10: foram acrescentados arquivamento WAL atômico, base com manifesto PostgreSQL, recuperação isolada por nome/horário, recusa de alvo não alcançado, promoção explícita e overlay de volume para virada assistida. Também foram corrigidas a conversão do saldo de gaveta e a conexão encerrada durante uma migração. Consulte `mvp-recuperacao-pitr.md`; a restauração física em outro equipamento continua pendente.

Fase de29/10: contexto explícito de turno em comandos monetários, conferência diária por forma/origem e CSV de recebimentos implementados. Após reinício do PC e ajuste da porta dev para15432 preservando volume, build,42 testes operacionais, jornadas reais, recuperação lógica/PITR, Electron e iniciador foram aprovados. Ver [entrega e limites](mvp-conferencia-financeira-2026-10-29.md). Correções após fechamento continuam no backlog.

## Ordem restante de campo

1. Nomear responsável por implantação/suporte e selecionar uma loja. Registrar contato autorizado, rotina de atendimento, volume de pico, emissor, maquininha, impressoras, navegadores e pontos de rede.
2. Preparar servidor dedicado Linux com Docker Engine, relógio sincronizado, nobreak, endereço estável, DNS local e certificado confiável. Instalar por procedimento documentado e testar reinício sem internet.
3. Conferir carga inicial com o gerente, inclusive o que permanecerá no sistema antigo. A versão atual não migra dívida histórica, contabilidade, produção em lotes ou vendas antigas.
4. Executar modo sombra por pelo menos dois turnos completos. Comparar itens, estoque, recebimentos, gaveta e documentos externos; resolver todas as diferenças antes de assumir o caixa.
5. Operar por turnos acompanhados, mantendo o procedimento de emissão externa. Registrar dez dias de evidência e problemas antes de decidir ampliar escopo.

## Critério de aprovação do piloto

- Nenhuma venda confirmada perdida ou duplicada; toda operação incerta consultada pela identidade original.
- Fechamentos conferidos; diferenças justificadas e documentos/restituições externos rastreáveis.
- Operação local preservada ao cortar WAN; indisponibilidade de LAN/servidor é apresentada sem falsa confirmação.
- KDS em até dois segundos no ambiente da loja; medir quantidade de terminais e carga usada.
- Backup recuperado em outro equipamento. Registrar ponto de recuperação, duração e limites observados; meta RPO ≤15 minutos e RTO ≤4 horas.
- Operadores executam tarefas por toque/teclado; nenhum bloqueador crítico aberto ao concluir dez dias.

## Ficha diária de acompanhamento

| Data/turno | Operadores/terminais | Vendas/total | Divergências de caixa/estoque | Documentos externos pendentes | Tempo de atendimento/fechamento | Queda WAN/LAN | Último backup/restauração | Falhas/chamados e responsável |
|---|---|---|---|---|---|---|---|---|
| A preencher no estabelecimento | | | | | | | | |

Tempo de atendimento deve usar a mesma definição e amostra antes/depois. Meça encerramento do caixa entre início da contagem e confirmação. Registre falha de conexão e falha do meio de pagamento separadamente. Não há receita, retenção, economia tributária ou desempenho físico demonstrados por esta entrega.
