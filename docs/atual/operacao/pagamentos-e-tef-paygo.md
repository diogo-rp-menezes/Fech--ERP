# Formas de Pagamento, Recebíveis e TEF PayGo Windows

Documentação técnica e operacional do módulo de pagamentos, recebíveis de cartão e integração **TEF PayGo Windows** (implementados nas migrações `026`, `027` e `031`).

---

## 1. Formas de Pagamento e Recebíveis (`026`, `027`)

- **Cadastro (`PaymentMethodsWorkspace.tsx` / `paymentMethods.ts`):** suporta `Dinheiro`, `PIX`, `Débito`, `Crédito`, `Vouchers` e `Fiado`, com vínculo à conta bancária de destino (`financial_accounts`), taxas MDR por bandeira/parcelas, prazo `D+N` e códigos SEFAZ (`tPag`, `tpIntegra`, `tBand`).
- **Recebíveis de Cartão (`CardReceivablesWorkspace.tsx` / `cardReceivables.ts`):** vendas em cartão/PIX geram recebíveis com cálculo de taxa MDR e data prevista (`D+N`), permitindo liquidação em lote na conta bancária e reflexo das taxas no DRE.

---

## 2. Arquitetura TEF PayGo (`031-tef-transactions.sql`)

O módulo TEF fica em `mvp/server/tef/`, `mvp/server/services/tefService.ts` e `mvp/server/routes/TefRoutes.ts`:

### Provedores Suportados (`tef_configs.provider`)
1. **`disabled`**: TEF desativado (checkout manual tradicional).
2. **`paygo_file`** (`mvp/server/tef/paygoFileDriver.ts`): comunicação real com o **PayGo Windows** por troca de arquivos (`IntPos.001` em `req_dir`, padrão `C:\PAYGO\Req`, e leitura de `IntPos.sts` / `IntPos.001` em `resp_dir`, padrão `C:\PAYGO\Resp`) com escrita atômica e polling de resposta.
3. **`mock`** (`mvp/server/tef/mockTefDriver.ts`): simulador determinístico embutido para validação offline e testes automatizados. **Regra de recusa simulada:** valores terminando em `,99` (ex.: `R$ 10,99`) retornam negação (`51`).

### Operações e Ciclo de Vida (`tef_transactions`)
- **Comandos suportados:** `ATV` (teste de atividade/status), `CRT` (autorização de venda), `CNF` (confirmação), `NCN` (desfazimento), `CNC` (cancelamento) e `ADM` (funções administrativas).
- **Estados persistidos:** `initiated`, `authorized_pending_confirm`, `confirmed`, `undone_ncn`, `cancelled_cnc`, `denied`, `error`.
- **Segurança transacional:**
  - Transações aprovadas ficam em `authorized_pending_confirm` até a gravação da venda, sendo confirmadas em lote (`POST /v1/tef/confirm` -> `CNF`).
  - Em caso de desistência ou múltiplos cartões com falha parcial, é possível desfazer (`POST /v1/tef/undo` -> `NCN`).
  - Pendências pós-queda são exibidas no topo do Caixa pelo componente `TefPendingBanner.tsx` para resolução explícita (`CNF` ou `NCN`).
  - O checkout (`PaymentDialog.tsx`) bloqueia alteração de valor de linhas TEF já aprovadas e preenche automaticamente bandeira, parcelas, NSU, `cAut` e `tpIntegra=1` na NFC-e.
  - Os comprovantes em 2 vias (`receipt_merchant` e `receipt_customer`) são exibidos no `TefReceiptModal.tsx`.

### Endpoints API (`/v1/tef/*`)
- `GET /v1/tef/config` e `POST /v1/tef/config` — consulta e atualização da configuração TEF.
- `POST /v1/tef/health` — teste de comunicação (`ATV`).
- `GET /v1/tef/pending` — lista transações em `authorized_pending_confirm`.
- `GET /v1/tef/transactions` — histórico com filtros (`limit`, `status`).
- `POST /v1/tef/authorize` — inicia autorização (`CRT`).
- `POST /v1/tef/confirm` — confirma lote (`CNF`).
- `POST /v1/tef/undo` — desfaz transação (`NCN`).
- `POST /v1/tef/cancel` — cancela transação (`CNC`).
- `POST /v1/tef/admin` — rotina administrativa (`ADM`).
- `GET /v1/tef/export-logs` — exporta arquivo `.txt` com evidências para homologação PayGo.
