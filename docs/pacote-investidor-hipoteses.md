# Fechô ERP — minuta de hipóteses para conversa com investidores

**Status: material de trabalho, não é previsão financeira nem validação de mercado.** Atualizado em 21/10/2026. Protótipo e dados são demonstrativos. Não há piloto, entrevista documentada, receita, carta de intenção ou parecer contábil fornecidos até esta data. Valores propostos abaixo servem para orientar perguntas e precisam de validação com clientes, custos reais e contador.

## Tese do produto

O Fechô demonstra um fluxo integrado para bares e restaurantes independentes: operação de salão e caixa conectada a estoque, compras, conciliação, contabilidade gerencial e apoio à segregação do DAS. A hipótese de diferencial é reduzir a distância entre a movimentação operacional e a leitura financeira/fiscal, com evidência e pendências explícitas. O protótipo não prova que o mercado pagará por esse conjunto nem substitui um PDV fiscal homologado.

## E2 · Receita e preço — hipóteses para teste

Modelo inicial a testar: assinatura mensal por estabelecimento/filial, com níveis por complexidade operacional. Evitar cobrança por venda ou por nota no primeiro teste, porque a proposta de valor do protótipo é gestão integrada e previsibilidade de custo. Implantação assistida pode ser cobrada separadamente após medir esforço real.

| Plano hipotético | Faixa mensal para teste | Recorte a validar |
| --- | ---: | --- |
| Essencial | R$ 149–199 por loja | Uma unidade, operação básica e retaguarda gerencial |
| Gestão | R$ 249–349 por loja | Conciliação, análises e pacote do contador |
| Grupo | Sob consulta por filial | Mais de uma unidade e consolidação, somente após desenvolver suporte multi-filial |

Referência pública observada: Consumer anuncia R$ 59,90, R$ 179,90 e R$ 269,90 por mês por plano; Saipos informa preço inicial de R$ 240,79/mês. Escopos e condições não são equivalentes, e páginas comerciais podem mudar. Esses valores são âncoras para entrevistas, não recomendação de preço nem prova de disposição a pagar. [Consumer — planos e preços](https://loja.consumer.com.br/), [Saipos — planos e preços](https://saipos.com/planos-e-precos).

Perguntas de validação: qual sistema atual e custo total (licença, instalação, hardware, suporte e integrações); qual problema faria trocar ou integrar; quem aprova; qual preço mensal exige aprovação; e quais dados o contador precisa receber. Medir intenção com compromisso observável, não apenas elogio ao protótipo.

## E3 · Concorrência e posicionamento

| Alternativa observada | Evidência pública | Implicação para o Fechô |
| --- | --- | --- |
| Consumer | Oferta por níveis, com PDV, emissão fiscal, comanda mobile e cardápio digital conforme o plano | Concorrente direto de operação e salão; não vender o Fechô como primeiro a reunir esses recursos |
| Saipos | Gestão de pedidos, estoque, financeiro, relatórios e integrações; preço de entrada anunciado | Concorrente de gestão integrada; comparar fluxo completo e custo total em demo comercial antes de afirmar lacuna |
| Omie + Omie.PDV Restaurante | ERP e PDV apresentados como produtos integrados; mesas/comandas pertencem ao PDV especializado | Alternativa modular para quem prefere ERP geral mais solução de food service |
| Linx Degust | Base oficial de ajuda cobre caixa, transmissão fiscal, delivery/iFood e rotinas operacionais | Solução estabelecida; avaliar implantação, suporte e compatibilidade do parque existente em entrevistas |

Fontes oficiais dos fornecedores: [Consumer](https://loja.consumer.com.br/), [Saipos](https://saipos.com/planos-e-precos), [Omie para restaurantes](https://www.omie.com.br/segmentos/restaurantes-e-lanchonetes), [Central de ajuda Linx Degust](https://share.linx.com.br/spaces/flyingpdf/pdfpageexport.action?pageId=11591283). A comparação é superficial, baseada em páginas públicas consultadas em 21/10/2026; recursos e preços devem ser reconfirmados antes de qualquer apresentação externa.

Posicionamento para validar: começar com bares/restaurantes independentes que valorizem conciliação e retaguarda; oferecer integração/migração gradual quando o PDV atual já atende salão e emissão. Isso reduz a barreira de troca, mas depende de APIs/exports que ainda não foram implementados. Não afirmar superioridade, economia fiscal garantida ou compatibilidade com concorrentes sem teste.

## E4 · Uso dos recursos por fase

As estimativas de duração são uma hipótese de planejamento para uma equipe pequena e podem se sobrepor. O documento técnico original não informa orçamento nem tamanho de equipe. O valor em reais fica em aberto até definir equipe, regime de contratação, provedores e cotações; preencher com a fórmula abaixo, sem usar salário ou proposta inventada.

| Fase de produção | Entrega principal | Prazo inicial para planejamento | Composição a cotar | Custo a preencher |
| --- | --- | ---: | --- | ---: |
| 0. Fundação | Banco, CI, autenticação, permissões, auditoria, offline/outbox | 3–5 semanas | Liderança técnica, backend, frontend, QA/segurança | horas por perfil × taxa cotada + infraestrutura |
| 1. Núcleo de venda | Cadastro, fiscal parametrizado, comanda, estoque, pagamento e fiado | 5–8 semanas | Backend, frontend/PDV, QA, produto | horas por perfil × taxa cotada + ambiente |
| 2. Produção | KDS, painel e atualização em tempo real | 3–5 semanas | Frontend, backend, QA | horas por perfil × taxa cotada + dispositivos |
| 3. Caixa e fiscal | Turnos, NFC-e com provedor, contingência, PagBank e conciliação | 6–10 semanas, mais prazo externo | Backend fiscal, integração, QA, contador consultor | horas cotadas + homologações + taxas dos provedores |
| 4. Retaguarda | Compras, inventário, CMV, produção e contabilidade | 5–8 semanas | Backend, frontend, QA, contador consultor | horas por perfil × taxa cotada |
| 5. Gestão | DAS, DRE, relatórios, preço e gorjeta | 4–7 semanas | Backend, dados, frontend, QA, contador consultor | horas por perfil × taxa cotada |
| 6. Canais | QR, delivery, reservas e fila | 4–7 semanas | Frontend/mobile, backend, integração, QA | horas por perfil × taxa cotada + parceiros |

Modelo de orçamento por fase: **(horas de engenharia por perfil × valor/hora cotado) + QA/segurança + consultoria contábil/jurídica + infraestrutura e observabilidade + licenças/provedores + contingência aprovada**. Antes de captar, substituir prazos por cronograma de equipe nomeada e obter pelo menos cotações de infraestrutura e provedor fiscal. Homologação e parecer externo são marcos, não custos/datas sob controle do time.

## E6 · Riscos e mitigação

| Risco | Mitigação/critério de avanço |
| --- | --- |
| Regra tributária ou classificação incorreta | Contador revisa NCM/ST/monofásico, couvert e gorjeta antes de piloto; versionar regra por vigência |
| Homologação fiscal e dependência de terceiros | Prova de conceito em homologação após certificado, CSC e credenciamento; interface desacoplada do provedor |
| Interrupção de internet | Dinheiro/fiado offline com fila idempotente; testar recuperação e reconciliação antes de produção |
| Migração de produtos, saldo e fiado | Carga de ensaio, inventário inicial e conciliação antes da virada |
| Segurança e privacidade | Autenticação/MFA, permissões, auditoria, retenção e revisão LGPD antes de dados reais |
| Adoção e custo de troca | Entrevistas com operação e contador; piloto por turno e plano de saída/integração |
| Escopo maior do que capital disponível | Fatiar por critérios de saída; liberar fase seguinte após prova operacional e custo medido |

## E7 · Métricas iniciais — apenas hipóteses

Não há baseline, cohortes ou clientes ativos. Usar as faixas apenas para desenhar experimento:

| Métrica | Hipótese inicial | Como validar |
| --- | ---: | --- |
| Receita mensal por loja | R$ 149–349 | Entrevistas de preço, piloto pago e conversão por plano |
| Churn mensal de lojas | 3–5% | Coortes mensais após pelo menos 6–12 meses de operação; separar churn voluntário e involuntário |
| CAC por loja | R$ 600–1.500 | Despesa comercial e de implantação dividida por novos clientes pagantes atribuídos |
| Retenção aos 90 dias | ≥85% | Lojas ainda pagantes e usando semanalmente; definir evento de uso antes do piloto |
| Recuperação do CAC | ≤12 meses | CAC ÷ margem bruta mensal observada por conta |

Não apresentar essas metas como benchmark do setor. Não calcular LTV/CAC antes de ter churn, margem de contribuição e coortes observados. O protótipo não coleta telemetria e não há dados reais.

## E1 e E5 · evidências ainda necessárias

- E1: registrar entrevistas, problemas relatados, sistema atual, faixa de preço, próximos passos e cartas de intenção autorizadas; piloto requer consentimento e números reais anonimizados.
- E5: obter parecer escrito do contador responsável sobre couvert/ISS, ICMS-ST, monofásico, gorjeta e limites do DAS.
- N3: certificado A1, credenciamento e CSC de homologação continuam pendentes. Nenhum envio à SEFAZ foi feito.

## Fala segura para a demonstração

“O que temos hoje é um protótipo navegável com dados fictícios que demonstra o fluxo integrado. A hipótese comercial é cobrar por loja conforme o nível de gestão. Estamos validando preço, canal e integração com clientes e contadores; emissão fiscal real, persistência multiusuário e integrações de produção são etapas posteriores.”
