# Fechô ERP — Checkpoint de Desenvolvimento & Roteiro de Validação Operacional

**Data do checkpoint:** 11/12/2026  
**Status do build:** `npm --prefix mvp run build` passando sem erros (`tsc --noEmit`, `vite build`, `tsc -p tsconfig.server.json`)  
**Última migração SQL:** `mvp/server/migrations/031-tef-transactions.sql`  
**Objetivo desta pausa:** Executar uma bateria completa de testes simulando uma operação real de ponta a ponta antes de avançar para a próxima etapa (ajustes do piloto + homologação física PayGo com PDC/PinPad).

---

## 1. Estado Atual do Sistema (Módulos Implementados)

### Frente de Loja (Salão, KDS e Caixa)
- **Salão (`Atendimento da casa`)**:
  - Salão em tela cheia com abertura de comanda em modal amplo (`OrderPanel`).
  - Atalhos de teclado operacionais:
    - `F3` (no Salão): foca o campo **Mesa nº** (limpo automaticamente após abrir a comanda).
    - `F4` (no Salão): busca rápida de comandas (`OrderBrowser`).
    - `F2` / `F3` (na Comanda): busca de produto / lançamento rápido por código ou código de barras.
    - `F9` (na Comanda): abre **Receber e encerrar comanda** (`PaymentDialog`).
    - `Ctrl+K`: paleta de navegação rápida entre módulos.
- **Cozinha (`Fila KDS` e `Produção (OP)`)**:
  - Fila de tickets por estação e avanço de etapas.
  - Ordens de Produção (OP) com ficha técnica (somente insumos), quantidade prevista vs. entregue, registro de perdas na finalização e baixa/entrada automática de estoque.
- **Caixa (`Caixa Atual`, `Vendas & NFC-e`, `Conferência de Caixas`, `Resumo do Dia`)**:
  - Abertura/fechamento de turno, suprimento e sangria integrados ao **Cofre da Loja** (tesouraria).
  - Emissão e consulta de NFC-e (com `<tPag>`, `<tpIntegra>`, `<CNPJ>`, `<tBand>`, `<cAut>`) e modal DANFE.
  - Alerta de pendências TEF pós-queda (`TefPendingBanner`) no topo do Caixa para resolução `NCN`/`CNF`.

### Cadastros, Estoque e Fiscal
- **Produtos & Estoque (`CatalogManagement`, `InventoryWorkspace`)**:
  - Cadastro com alteração de tipo operacional, **múltiplos códigos de barras** por produto (`024-product-barcodes.sql`), filtro de inativos (`Mostrar inativos`) e **unificação de produtos duplicados** (`product.merge`).
  - Conversão de unidade de entrada (`CX`) para unidade de saída (`UN`) no recebimento de NF-e.
  - **Tabela NCM estilo Siscomex/Classif** (`NcmBrowserModal`) navegável por seções e capítulos.
  - **Entradas NF-e**: importação XML, filtros rápidos, conferência, recebimento físico e cancelamento/estorno de NF-e.
- **Formas de Pagamento & TEF PayGo (`PaymentMethodsWorkspace`, `TefAdminPanel`)**:
  - Cadastro de formas (`Dinheiro`, `PIX`, `Débito`, `Crédito`, `Vouchers`, `Fiado`), taxas MDR por bandeira/parcelas, D+N, conta bancária de destino e códigos SEFAZ.
  - **TEF PayGo (`031-tef-transactions.sql`)**:
    - Driver real **PayGo Windows (`paygoFileDriver.ts`)** por troca de arquivos (`IntPos.001` / `IntPos.sts`) com escrita atômica e comandos `ATV`, `CRT`, `CNF`, `NCN`, `CNC`, `ADM`.
    - **Simulador TEF embutido (`mockTefDriver.ts`)** para validação offline (valores terminando em `,99` simulam recusa `51`).
    - Checkout integrado em `PaymentDialog.tsx`: preenchimento automático de bandeira/parcelas/NSU/`cAut`/`tpIntegra=1`, trava de integridade em linhas TEF já aprovadas (impedindo alterar valor via `Completar`), múltiplos cartões com desfazimento automático (`NCN`) em caso de desistência, comprovante térmico em 2 vias (`TefReceiptModal`) e exportação de logs para o Jira da PayGo.

### Financeiro (4 Fases Completas)
- **Contas & Bancos (`BankingWorkspace`, `025`)**: Cofre da Loja, contas bancárias (ex.: C6 Bank), card ao vivo da Gaveta do Caixa, transferências entre contas, lançamentos manuais, razão imutável com filtros, paginação e exportação CSV.
- **Contas a Pagar (`PayablesWorkspace`)**: geração automática via NF-e de compra ou lançamento manual, parcelas removíveis, baixa saindo do Cofre ou Banco e estorno.
- **Fiado & Clientes (`CustomerManagement`, `029`)**: recebimento de fiado em modo **retaguarda** (sem exigir caixa aberto), com seleção automática de destino (Cofre para dinheiro, Banco para PIX/cartão).
- **Recebíveis de Cartão (`CardReceivablesWorkspace`, `027`)**: geração automática na venda com cálculo de MDR e D+N, liquidação em lote na conta bancária e reflexo das taxas MDR no DRE.
- **Conciliação Bancária (`BankReconciliationWorkspace`, `028`)**: importação OFX/CSV (com preset C6 Bank), pareamento automático/manual com o razão e selo de conciliado.

### Equipe, Acessos, RBAC & Auditoria
- **Equipe & Acessos (`TeamAccessWorkspace`, `030-rbac-and-access.sql`)**:
  - 3 abas em largura total: **Usuários & Terminais**, **Papéis & Permissões (RBAC)** e **Rastreabilidade & Auditoria**.
  - Gestão completa de usuários (criar, editar, ativar/desativar com proteção do último `Gerente`, redefinir senha/PIN com Argon2id sem vazar segredos em logs, encerrar sessões ativas, desbloquear contas) e terminais de PIN (listar, cadastrar, revogar).
  - **RBAC real** com 5 papéis nativos + papéis personalizados (criar, clonar, editar 23 permissões em 7 módulos, excluir), aplicado em tempo real no backend (`OperationService`) e na navegação do frontend.
  - Auditoria filtrável por período, operador, módulo e busca livre, com detalhe expansível, paginação e **Exportar CSV**.

---

## 2. Roteiro Sugerido para a Bateria de Testes (Operação Real)

Marque cada item durante a simulação e anote qualquer atrito visual, erro ou melhoria desejada:

1. **Preparação & Cadastros**
   - [ ] Reiniciar o app/servidor e confirmar carga limpa (migrações até `031` aplicadas).
   - [ ] Configurar conta bancária (ex.: C6 Bank) em **Financeiro → Contas & Bancos**.
   - [ ] Revisar formas de pagamento em **Cadastros → Formas de Pagamento** (vincular conta destino, taxas por bandeira e ativar **Simulador TEF** na aba `TEF PayGo` para testar o fluxo TEF).
   - [ ] Importar uma NF-e de compra (com entrada em `CX` convertendo para `UN`) e gerar a respectiva Conta a Pagar.
   - [ ] Testar cadastro/edição de produto com múltiplos códigos de barras e busca de NCM.
   - [ ] Criar e finalizar uma Ordem de Produção (OP) com registro de perda parcial.

2. **Operação de Turno (Salão + Cozinha + PDV)**
   - [ ] Abrir turno no **Caixa** com fundo inicial.
   - [ ] No **Salão**, abrir comandas usando `F3` (confirmar limpeza automática do campo mesa) e localizar usando `F4`.
   - [ ] Lançar itens usando `F2` e código de barras (`F3`), enviar à cozinha e avançar etapas no **KDS**.
   - [ ] Pressionar **`F9`** para receber e testar:
     - [ ] Pagamento em **Dinheiro** (com troco).
     - [ ] Pagamento em **PIX** (conferir crédito D+0 no extrato bancário).
     - [ ] Pagamento **Cartão TEF** (conferir preenchimento automático, comprovante 2 vias e recebível MDR).
     - [ ] Pagamento **misto / múltiplos cartões** (ex.: parte no TEF + restante em dinheiro ou 2º cartão; testar tentativa `,99` negada e desfazimento `NCN`).
     - [ ] Pagamento em **Fiado** para cliente cadastrado.
   - [ ] Fazer uma **sangria** e um **suprimento** no Caixa e conferir o reflexo imediato no **Cofre da Loja**.
   - [ ] Fechar o turno do Caixa e conferir o recolhimento no **Cofre da Loja** e na **Conferência de Caixas**.

3. **Retaguarda Financeira, Relatórios e Acessos**
   - [ ] Receber um **Fiado** na retaguarda (com caixa fechado) em dinheiro (Cofre) e PIX (Banco).
   - [ ] Liquidar um **Recebível de Cartão** na conta bancária e baixar uma **Conta a Pagar**.
   - [ ] Conferir **Relatórios** (DRE com taxas MDR, resumo diário, exportações).
   - [ ] Testar **Conciliação Bancária** importando um extrato CSV/OFX.
   - [ ] Em **Cadastros → Equipe & Acessos**, criar um papel personalizado (RBAC), atribuir a um usuário, logar com ele para validar restrições de abas/ações e conferir a **Rastreabilidade & Auditoria** + exportação CSV.

---

## 3. Próximos Passos (Retomada após os Testes)

1. **Ajustes e refinamentos do piloto:** corrigir todos os pontos levantados na bateria de testes acima (UX, regras de negócio, atalhos ou relatórios).
2. **Homologação oficial TEF PayGo Windows:**
   - Abrir chamado em `paygodev.readme.io` solicitando **PayGo Windows (Troca de Arquivos)** + **PDC de homologação** (C6PAY DEMO, REDE, PIX C6 Bank).
   - Instalar PayGo Windows + driver oficial do PinPad + exceções de antivírus (`C:\ProgramData\PayGo`, `C:\Program Files (x86)\PayGo`).
   - Alterar no Fechô ERP o provedor TEF de `Simulador` para `PayGo Windows (Troca de Arquivos · IntPos.001)`, executar o roteiro oficial e enviar os logs exportados pelo Fechô ERP + logs do PayGo no Jira.
3. **Preparação para produção no estabelecimento piloto:** validação final de backup/restauração, certificado A1 NFC-e em produção e checklist de virada.
