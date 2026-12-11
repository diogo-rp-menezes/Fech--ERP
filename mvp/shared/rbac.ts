export type PermissionKey =
  | "salao.view"
  | "order.manage"
  | "order.cancel"
  | "cozinha.view"
  | "ticket.advance"
  | "production.manage"
  | "caixa.view"
  | "shift.operate"
  | "sale.pay"
  | "sale.reverse"
  | "conference.view"
  | "payables.view"
  | "payables.manage"
  | "credit.manage"
  | "banking.view"
  | "banking.manage"
  | "catalog.manage"
  | "inventory.manage"
  | "entries.manage"
  | "payment_methods.manage"
  | "fiscal.manage"
  | "reports.view"
  | "team.manage";

export type PermissionDefinition = {
  key: PermissionKey;
  module: string;
  label: string;
  description: string;
};

export const PERMISSION_CATALOG: readonly PermissionDefinition[] = [
  // Salão
  {
    key: "salao.view",
    module: "Salão & Atendimento",
    label: "Acessar Salão",
    description: "Visualizar mesas e comandas abertas.",
  },
  {
    key: "order.manage",
    module: "Salão & Atendimento",
    label: "Abrir e lançar pedidos",
    description: "Abrir comandas, identificar clientes e enviar pedidos.",
  },
  {
    key: "order.cancel",
    module: "Salão & Atendimento",
    label: "Cancelar comandas",
    description: "Cancelar comandas abertas no salão.",
  },
  // Cozinha & Produção
  {
    key: "cozinha.view",
    module: "Cozinha & Produção",
    label: "Acessar Fila KDS",
    description: "Visualizar pedidos na tela da cozinha.",
  },
  {
    key: "ticket.advance",
    module: "Cozinha & Produção",
    label: "Avançar preparo (KDS)",
    description: "Mover pedidos entre fila, preparo e pronto.",
  },
  {
    key: "production.manage",
    module: "Cozinha & Produção",
    label: "Gerenciar Produção (OP)",
    description: "Abrir, finalizar, cancelar e estornar Ordens de Produção.",
  },
  // Caixa & Vendas
  {
    key: "caixa.view",
    module: "Caixa & Vendas",
    label: "Acessar Caixa e Vendas",
    description: "Visualizar turno atual e histórico de vendas/NFC-e.",
  },
  {
    key: "shift.operate",
    module: "Caixa & Vendas",
    label: "Operar turno de caixa",
    description: "Abrir caixa, fechar caixa, lançar sangria e suprimento.",
  },
  {
    key: "sale.pay",
    module: "Caixa & Vendas",
    label: "Receber vendas (PDV)",
    description: "Encerrar comandas, aplicar descontos e receber pagamentos.",
  },
  {
    key: "sale.reverse",
    module: "Caixa & Vendas",
    label: "Estornar vendas e NFC-e",
    description: "Realizar estornos, compensações e cancelamento fiscal.",
  },
  {
    key: "conference.view",
    module: "Caixa & Vendas",
    label: "Conferência de Caixas e Resumo",
    description: "Acessar conferência de turnos fechados e resumo do dia.",
  },
  // Financeiro & Tesouraria
  {
    key: "payables.view",
    module: "Financeiro & Tesouraria",
    label: "Visualizar Contas a Pagar",
    description: "Consultar títulos, vencimentos e fornecedores.",
  },
  {
    key: "payables.manage",
    module: "Financeiro & Tesouraria",
    label: "Gerenciar e baixar Contas a Pagar",
    description: "Criar fornecedores/títulos, baixar pagamentos e estornar.",
  },
  {
    key: "credit.manage",
    module: "Financeiro & Tesouraria",
    label: "Fiado & Clientes",
    description: "Cadastrar clientes, ajustar limites e receber fiado.",
  },
  {
    key: "banking.view",
    module: "Financeiro & Tesouraria",
    label: "Visualizar Bancos e Recebíveis",
    description: "Consultar contas bancárias, extratos e recebíveis de cartão.",
  },
  {
    key: "banking.manage",
    module: "Financeiro & Tesouraria",
    label: "Operar Tesouraria e Conciliação",
    description: "Criar contas, transferir, liquidar cartões e conciliar OFX/CSV.",
  },
  // Cadastros & Estoque
  {
    key: "catalog.manage",
    module: "Cadastros & Estoque",
    label: "Produtos, Fichas e Unificação",
    description: "Criar/editar produtos, códigos de barras, fichas e unificar.",
  },
  {
    key: "inventory.manage",
    module: "Cadastros & Estoque",
    label: "Estoque e Inventário",
    description: "Ajustar saldos, registrar perdas e aplicar contagens.",
  },
  {
    key: "entries.manage",
    module: "Cadastros & Estoque",
    label: "Entradas de Mercadorias (NF-e)",
    description: "Importar XML de compra, receber estoque e estornar NF-e.",
  },
  {
    key: "payment_methods.manage",
    module: "Cadastros & Estoque",
    label: "Formas de Pagamento e Taxas",
    description: "Configurar modalidades, bandeiras, MDR e conta destino.",
  },
  {
    key: "fiscal.manage",
    module: "Cadastros & Estoque",
    label: "Cadastro Fiscal e Tabela NCM",
    description: "Revisar/aprovar dados fiscais de produtos e atualizar NCM.",
  },
  // Relatórios & Administração
  {
    key: "reports.view",
    module: "Relatórios & Contabilidade",
    label: "Relatórios Gerenciais e DRE",
    description: "Acessar DRE, Curva ABC, Bloco H/K e Pacote Contador.",
  },
  {
    key: "team.manage",
    module: "Administração & Segurança",
    label: "Equipe, Papéis (RBAC) e Auditoria",
    description: "Gerenciar usuários, senhas/PIN, papéis, terminais e auditoria.",
  },
];

export const ALL_PERMISSION_KEYS: readonly PermissionKey[] =
  PERMISSION_CATALOG.map((p) => p.key);

export const DEFAULT_ROLE_PERMISSIONS: Record<string, PermissionKey[]> = {
  Gerente: [...ALL_PERMISSION_KEYS],
  Caixa: [
    "salao.view",
    "order.manage",
    "cozinha.view",
    "caixa.view",
    "shift.operate",
    "sale.pay",
    "conference.view",
    "payables.view",
    "payables.manage",
    "credit.manage",
    "banking.view",
    "reports.view",
  ],
  Garçom: ["salao.view", "order.manage", "cozinha.view", "ticket.advance"],
  Cozinha: ["cozinha.view", "ticket.advance", "production.manage"],
  Contador: [
    "production.manage",
    "caixa.view",
    "conference.view",
    "payables.view",
    "credit.manage",
    "banking.view",
    "entries.manage",
    "payment_methods.manage",
    "fiscal.manage",
    "reports.view",
  ],
};

export const COMMAND_PERMISSION: Record<string, PermissionKey> = {
  // Salão
  "order.open": "order.manage",
  "order.name": "order.manage",
  "order.customer": "order.manage",
  "order.send": "order.manage",
  "order.cancel": "order.cancel",
  // Cozinha & Produção
  "ticket.advance": "ticket.advance",
  "production.create": "production.manage",
  "production.complete": "production.manage",
  "production.cancel": "production.manage",
  "production.reverse": "production.manage",
  // Caixa & Vendas
  "shift.open": "shift.operate",
  "shift.close": "shift.operate",
  "cash.move": "shift.operate",
  "sale.pay": "sale.pay",
  "sale.reverse": "sale.reverse",
  "sale.compensate": "sale.reverse",
  // Fiado & Clientes
  "customer.create": "credit.manage",
  "customer.update": "credit.manage",
  "credit.receive": "credit.manage",
  // Contas a Pagar
  "supplier.create": "payables.manage",
  "supplier.update": "payables.manage",
  "payable.create": "payables.manage",
  "payable.update": "payables.manage",
  "payable.pay": "payables.manage",
  "payable.reversePayment": "payables.manage",
  "payable.cancel": "payables.manage",
  "payable.importFromPurchase": "payables.manage",
  // Tesouraria, Recebíveis & Conciliação
  "account.create": "banking.manage",
  "account.update": "banking.manage",
  "account.transaction": "banking.manage",
  "account.transfer": "banking.manage",
  "receivable.settleBatch": "banking.manage",
  "reconciliation.matchTransaction": "banking.manage",
  "reconciliation.createTransaction": "banking.manage",
  "reconciliation.settlePayable": "banking.manage",
  "reconciliation.settleReceivables": "banking.manage",
  "reconciliation.ignoreLine": "banking.manage",
  // Cadastros, Estoque, NF-e & Pagamentos
  "catalog.seedDemo": "catalog.manage",
  "catalog.import": "catalog.manage",
  "product.create": "catalog.manage",
  "product.update": "catalog.manage",
  "product.merge": "catalog.manage",
  "recipe.set": "catalog.manage",
  "stock.adjust": "inventory.manage",
  "inventory.start": "inventory.manage",
  "inventory.record": "inventory.manage",
  "inventory.apply": "inventory.manage",
  "inventory.cancel": "inventory.manage",
  "paymentMethod.create": "payment_methods.manage",
  "paymentMethod.update": "payment_methods.manage",
  "paymentMethod.setRates": "payment_methods.manage",
  // Fiscal
  "fiscal.import": "fiscal.manage",
  "fiscal.review": "fiscal.manage",
  "fiscal.cancelExternal": "sale.reverse",
  "fiscal.classificationTrial": "fiscal.manage",
  "fiscal.supplierReviewRecord": "fiscal.manage",
  "fiscal.supplierReviewEnd": "fiscal.manage",
  "fiscal.productDraft": "fiscal.manage",
  "fiscal.productApprove": "fiscal.manage",
  "fiscal.purchaseImport": "entries.manage",
  "fiscal.purchaseReview": "entries.manage",
  "fiscal.purchaseReceive": "inventory.manage",
  "fiscal.purchaseCancel": "inventory.manage",
  // Administração
  "site.configure": "team.manage",
  "user.active": "team.manage",
  "user.update": "team.manage",
  "user.revokeSessions": "team.manage",
  "role.create": "team.manage",
  "role.update": "team.manage",
  "role.delete": "team.manage",
};

export const NAV_ITEM_PERMISSION: Record<string, PermissionKey> = {
  salão: "salao.view",
  cozinha: "cozinha.view",
  produção: "production.manage",
  caixa: "caixa.view",
  vendas: "caixa.view",
  conferência: "conference.view",
  gestão: "conference.view",
  pagar: "payables.view",
  fiado: "credit.manage",
  bancos: "banking.view",
  recebiveis: "banking.view",
  conciliacao: "banking.manage",
  relatórios: "reports.view",
  cadastros: "catalog.manage",
  entradas: "entries.manage",
  pagamentos: "payment_methods.manage",
  equipe: "team.manage",
  laboratório: "fiscal.manage",
};

export interface RbacRoleRow {
  name: string;
  description: string;
  is_system: boolean;
  is_admin: boolean;
  permissions: PermissionKey[];
  users_count?: number;
}

export function hasPermission(
  actor: { role: string; permissions?: string[] } | null | undefined,
  required: PermissionKey,
): boolean {
  if (!actor) return false;
  if (actor.role === "Gerente") return true;
  if (actor.permissions) return actor.permissions.includes(required);
  const fallback = DEFAULT_ROLE_PERMISSIONS[actor.role];
  return fallback ? fallback.includes(required) : false;
}
