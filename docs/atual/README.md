# Documentação Atual — Fechô ERP

Documentação técnica, operacional e de produto referente à aplicação vigente em `mvp/`, `desktop/` e `installer/`.

## Arquitetura e Dados (`arquitetura/`)
- [Arquitetura do Sistema](arquitetura/arquitetura-sistema.md) — Visão geral das camadas (`mvp/server`, `mvp/web`, `desktop`, `installer`)
- [Modelo de Dados e Migrações](arquitetura/modelo-dados-e-migracoes.md) — Esquema PostgreSQL e histórico das migrações `001` a `031`
- [ADR 021 — Operação local](arquitetura/adr/021-operacao-local.md)
- [ADR 022 — Cliente Electron](arquitetura/adr/022-cliente-electron.md)

## Operação, Pagamentos, Fiscal e Implantação (`operacao/`)
- [Pagamentos, Recebíveis e TEF PayGo Windows](operacao/pagamentos-e-tef-paygo.md) — Formas de pagamento, MDR/D+N, driver `IntPos.001` e simulador TEF
- [Equipe, Acessos, RBAC e Auditoria](operacao/rbac-e-auditoria.md) — Papéis nativos/customizados, 23 permissões e trilha de auditoria
- [Instalador Unificado Windows (`FechoERP-Setup.exe`)](operacao/instalador-windows.md) — Perfis de instalação, PostgreSQL, HTTPS/CA e serviço Windows
- [Guia do Iniciador Windows (`Iniciar Fecho.cmd`)](operacao/iniciar-fecho-windows.md)
- [Implantação, Backups e Recuperação](operacao/mvp-implantacao.md)
- [Recuperação PITR com WAL](operacao/mvp-recuperacao-pitr.md)
- [Treinamento Local](operacao/treinamento-local.md)
- [Inventário com Loja Aberta](operacao/inventario-com-loja-aberta.md)
- [Fiscal Operacional (Aba Fiscal e NF-e)](operacao/fiscal-operacao.md)
- [Modelagem Fiscal e SPED](operacao/modelagem-fiscal-sped.md)
- [Laboratório de Classificação Fiscal](operacao/classificacao-fiscal-laboratorio.md)

## Produto, Design e Planejamento (`produto/`)
- [Fundação de Produto e Engenharia](produto/fundacao-produto/README.md) — Escopo, matriz de cobertura, requisitos, engenharia, conformidade e diagramas UML
- [Padrão de Tipografia e Densidade (Hub Bento + Modais)](produto/padrao-tipografia-bento.md)
- [Backlog e Aceites do Piloto](produto/mvp-backlog.md)
- [Requisitos e Evidências do MVP](produto/mvp-requisitos-e-evidencias.md)
- [Baseline de Fontes (`mvp-baseline.json`)](produto/mvp-baseline.json)

## Dados de Referência e Amostras (`dados-referencia/`)
- `Tabela_NCM_Vigente_20261204.json` — Tabela oficial NCM vigente para carga no catálogo fiscal
- `nfe-compra-simulacao-sudoeste.xml` e `nfe-entrada-*.xml` — XMLs de amostra para testes de entrada NF-e
