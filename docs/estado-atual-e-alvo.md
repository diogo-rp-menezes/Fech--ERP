# Fechô ERP — estado atual e alvo

Referência de trabalho em 21/10/2026. A documentação técnica original está preservada em `docs/referencias/Fecho_ERP_documentacao_tecnica_para_desenvolvimento_original.md`. O usuário definiu como objetivo atual um protótipo demonstrável para investidores; produção e homologação serão posteriores à captação.

| Área | Estado verificável no protótipo | Alvo posterior / pendência |
| --- | --- | --- |
| Empresa (A1/A2) | Cadastro do Gerente; DV de CNPJ numérico e alfanumérico; dados em relatórios e ZIP | Consulta cadastral e validação oficial de IE/IBGE |
| Dinheiro (A6) | Money centraliza centavos, arredondamento e rateio; preço unitário canônico em centavos | Estado legado em reais por compatibilidade; migração integral do domínio conforme ADR-08 na produção. Rateio já entrega o resto ao maior item |
| Receita e DAS (A3/A4/A10) | Gorjeta fora da receita; descontos distribuídos; provisão usa segregação no momento da contabilização | Apuração oficial e ajuste mensal após revisão do contador; lançamentos já contabilizados não são reescritos por simulações |
| Histórico de venda | Preço/custo capturados no cenário; alterações posteriores não mudam vendas anteriores | Evidência de piloto com documentos reais; snapshots legados capturados na migração do cenário |
| Serviço de 10% | Passivo; rateio de valores detalhados, conservando centavos, sem repetição e com reclassificação LC-23 em memória | Folha completa e pagamento dos encargos; classificação a confirmar com contador |
| Fornecedor em dinheiro (A13) | Baixa da gaveta e crédito em Caixa; novo clique não paga outra vez | Conciliação bancária real |
| Contabilidade | Plano, diário, saldos anteriores, balancete, estorno e eventos pendentes; retry de CMV/imposto independente | Fechamento oficial, revisão do plano e cobertura completa dos modelos LC da especificação de produção |
| Pacote do contador (B6) | ZIP genérico com 13 arquivos no mês corrente; 9 na competência anterior | Integração homologada com software contábil, SPED, apuração histórica |
| Roteiro (D5) | 13 passos com duração estimada de 9 minutos, incluindo troca de turno e ZIP | Ensaio integral de três rodadas ainda pendente |
| Conciliação (B5) | Vínculo por venda/meio/valor, justificativa, tarifa real, LC-09, idempotência e trilha; legado corrigível | Integração PagBank real e importação de extratos de produção |
| Cardápio (B7) | Matriz histórica de popularidade/margem e simulador isolado de preço, volume, taxas e contribuição; aplicação explícita pelo Gerente preserva vendas anteriores | Elasticidade e despesas fixas por produto não modeladas |
| Caixa 30 dias (B8) | Calendário diário por recebíveis conciliados, contas a pagar datadas e títulos de fiado; liquidações, duplicidades e dados sem data ficam fora com motivo | Saldo bancário integrado e calendário financeiro real |
| CMV (B9) | Alerta acima de 5%, com perdas e contagens vinculadas como evidência; hipóteses aparecem como investigação, não como fatos | Inventários em duas fronteiras para análise histórica por intervalo |
| Fiado (B10) | Títulos para novos fiados, vencimento demonstrativo de 14 dias, baixa parcial por antiguidade, aging e risco; saldo inicial continua explicitamente sem vencimento | Política real de crédito, cobrança e histórico migrado |
| Relatórios (A15) | 18 relatórios com consulta por natureza, CSV e impressão; período/turno efetivos quando há dado, competência e posição atual explicitamente distintos | Dados legados sem data/turno continuam identificados como desconhecidos; retenção e histórico completos são de produção |
| XML de compra (B1/A14) | Importação local, estoque, custo e conta a pagar | Validar emitente/chave e sugestão fiscal do produto em revisão |
| NFC-e N1 | XML ilustrativo local apenas para mercadorias; desconto e pagamentos segregados, preços congelados, bloqueios de CNPJ/UF/fiscal/pagamento e serviço puro separado | Assinatura, SEFAZ, N2/N3 e validade fiscal são roadmap |
| Interface (D7/D8) | Temas e atalhos existentes; testes locais das novas regras | Verificação final em tablet/PDV, teclado, estados vazios e roteiro completo |
| Material investidor (E) | Roteiro e limites documentados | Cenários comerciais, comparação com fontes e uso dos recursos a preparar como hipóteses |
| Produção | Não implementada nesta fase | Backend, banco, multiusuário, autorização, integrações reais, retenção e observabilidade |

## Fontes e decisões

- CNPJ alfanumérico: [manual oficial de DV da Receita Federal](https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/documentos-tecnicos/cnpj/manual-dv-cnpj.pdf) e [primeiro CNPJ alfanumérico emitido](https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/julho/receita-federal-gera-o-primeiro-cnpj-em-formato-alfanumerico).
- A referência técnica possui descrições históricas de versões antigas. Esta matriz informa o estado atual sem alterar silenciosamente o original.
- Parecer contábil, piloto real, certificado, CSC e credenciamento não foram fornecidos e não serão simulados como entregues.

- Alinhamentos após recebimento da referência: LC-23 cria Salários/Encargos a partir da gorjeta; LC-24 separa comissão em 3.3.09; datas operacionais seguem abertura do turno em America/Sao_Paulo. O recebível de marketplace usa subconta 1.1.01.04 na demonstração.
