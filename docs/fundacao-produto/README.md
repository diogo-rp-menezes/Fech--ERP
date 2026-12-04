# Fechô ERP — referência de produto e engenharia

**Versão 0.1 · 10/11/2026 · proposta para revisão.** A documentação organiza as funcionalidades idealizadas para o Fechô, sua cobertura pelo MVP e as decisões que precisam ser tomadas antes de cada implantação. Os requisitos de destino são propostas verificáveis. Os ADRs aceitos e as decisões explicitamente confirmadas conservam sua autoridade.

| Artefato | Para que serve |
|---|---|
| [01 — Escopo e linha de base](01-escopo.md) | Objetivos, atores, decisões aceitas, fontes e leitura das evidências |
| [02 — Matriz de cobertura](02-matriz.md) · [CSV para planilha](matriz-rastreabilidade.csv) | Cada rota do protótipo, capacidades transversais, situação no MVP, lacunas e caso de uso associado |
| [03 — Especificação funcional](03-requisitos-e-casos.md) | Fluxos principais, exceções, pré e pós-condições, regras e critérios verificáveis |
| [04 — Modelo de domínio e engenharia](04-engenharia.md) | Entidades e atributos, contratos, concorrência, dependências, arquitetura e requisitos não funcionais |
| [05 — Conformidade e entrega](05-conformidade-e-entrega.md) | Requisitos normativos aplicáveis, decisões em aberto, verificação e sequência de implantação |
| [06 — Diagramas](06-diagramas.md) | UML, arquitetura, implantação e modelo de dados, com fontes editáveis em `uml/` |
| [07 — Plano de execução local](plano-execucao-local.md) | Prioridades, dependências e aceites que podem avançar com dados fictícios |

Comece pela matriz. Cada linha aponta para um caso de uso e um critério de aceite no capítulo 03. Use o identificador da capacidade em tarefas, PRs, testes e evidências. Para atualizar a cobertura, registre a versão analisada, o comportamento encontrado e o resultado verificável. Uma linha futura continua visível até ser entregue, adiada com decisão registrada ou descartada com justificativa.

O [dossiê HTML](Fecho-ERP-dossie.html) reúne os capítulos e diagramas em uma cópia navegável. Os capítulos Markdown e as fontes UML são a versão editável. A matriz exportada acompanha a mesma revisão.

Para regenerar HTML e CSV após editar os capítulos, execute `python gerar-artefatos.py` neste diretório, com Pandoc disponível. Se editar as fontes UML, informe também `--plantuml-jar <caminho-do-jar>` para atualizar os SVGs com Java e PlantUML.
