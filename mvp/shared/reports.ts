import { z } from "zod";
import type { Role } from "./domain.js";

export const reportFormats = ["json", "csv", "xlsx", "pdf"] as const;
export type ReportFormat = (typeof reportFormats)[number];

export const reportCategories = [
  "cadastrais",
  "gerenciais",
  "contabeis",
] as const;
export type ReportCategory = (typeof reportCategories)[number];

export const reportIds = [
  "catalog",
  "customers",
  "fiscal-products",
  "recipes",
  "team-terminals",
  "suppliers",
  "sales-period",
  "abc-products",
  "stock-position",
  "fiado-aging",
  "payables-aging",
  "payment-reconciliation",
  "shift-performance",
  "stock-movements",
  "purchases-cost",
  "sales-hourly-operator",
  "dre",
  "fiscal-books",
  "accountant-package",
  "inventory-cutoff",
  "production-orders",
  "audit-trail",
] as const;
export type ReportId = (typeof reportIds)[number];

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use data no formato AAAA-MM-DD.");

export const yearMonthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/, "Use competência no formato AAAA-MM.");

export const formatSchema = z.enum(reportFormats).default("json");

export const catalogQuerySchema = z.object({
  format: formatSchema,
  q: z.string().trim().max(120).optional(),
  kind: z.enum(["all", "revenda", "preparado", "insumo", "servico"]).default("all"),
  active: z.enum(["all", "true", "false"]).default("all"),
});

export const customersQuerySchema = z.object({
  format: formatSchema,
  q: z.string().trim().max(120).optional(),
  active: z.enum(["all", "true", "false"]).default("all"),
  onlyWithDebt: z.enum(["true", "false"]).default("false"),
});

export const fiscalProductsQuerySchema = z.object({
  format: formatSchema,
  q: z.string().trim().max(120).optional(),
  status: z.enum(["all", "approved", "draft", "pending"]).default("all"),
});

export const periodQuerySchema = z
  .object({
    format: formatSchema,
    from: isoDateSchema,
    to: isoDateSchema,
  })
  .refine((v) => v.from <= v.to, {
    message: "A data inicial não pode ser posterior à data final.",
    path: ["from"],
  });

export const stockPositionQuerySchema = z.object({
  format: formatSchema,
  q: z.string().trim().max(120).optional(),
  status: z.enum(["all", "ruptura", "baixo", "ok"]).default("all"),
  onlyControlled: z.enum(["true", "false"]).default("true"),
});

export const fiadoAgingQuerySchema = z.object({
  format: formatSchema,
  referenceDate: isoDateSchema.optional(),
});

export const fiscalBooksQuerySchema = z
  .object({
    format: formatSchema,
    from: isoDateSchema,
    to: isoDateSchema,
    kind: z.enum(["all", "saidas", "entradas"]).default("all"),
  })
  .refine((v) => v.from <= v.to, {
    message: "A data inicial não pode ser posterior à data final.",
    path: ["from"],
  });

export const accountantPackageQuerySchema = z.object({
  month: yearMonthSchema,
  format: z.enum(["json", "zip"]).default("json"),
});

export const simpleSearchQuerySchema = z.object({
  format: formatSchema,
  q: z.string().trim().max(120).optional(),
});

export const stockMovementsQuerySchema = z
  .object({
    format: formatSchema,
    from: isoDateSchema,
    to: isoDateSchema,
    kind: z.string().trim().max(40).default("all"),
    q: z.string().trim().max(120).optional(),
  })
  .refine((v) => v.from <= v.to, {
    message: "A data inicial não pode ser posterior à data final.",
    path: ["from"],
  });

export const inventoryCutoffQuerySchema = z.object({
  format: formatSchema,
  cutoffDate: isoDateSchema,
  onlyPositive: z.enum(["true", "false"]).default("true"),
});

export const auditTrailQuerySchema = z
  .object({
    format: formatSchema,
    from: isoDateSchema,
    to: isoDateSchema,
    action: z.string().trim().max(60).optional(),
    q: z.string().trim().max(120).optional(),
  })
  .refine((v) => v.from <= v.to, {
    message: "A data inicial não pode ser posterior à data final.",
    path: ["from"],
  });

export type ReportMeta = {
  id: ReportId;
  category: ReportCategory;
  title: string;
  subtitle: string;
  allowedRoles: readonly Role[];
  supportsZip?: boolean;
};

export const REPORT_CATALOG: readonly ReportMeta[] = [
  {
    id: "catalog",
    category: "cadastrais",
    title: "Catálogo de Produtos, Preços e Margens",
    subtitle: "Lista completa de produtos com preço, custo, margem bruta estimada e rota.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "customers",
    category: "cadastrais",
    title: "Clientes e Limites de Fiado",
    subtitle: "Cadastro de clientes, limite de crédito, saldo devedor e utilização.",
    allowedRoles: ["Gerente", "Caixa", "Contador"],
  },
  {
    id: "fiscal-products",
    category: "cadastrais",
    title: "Enquadramento Fiscal de Produtos",
    subtitle: "NCM, perfil fiscal vigente, aprovação e pendências tributárias por produto.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "recipes",
    category: "cadastrais",
    title: "Fichas Técnicas e Explosão de Insumos",
    subtitle: "Composição de preparados, custo real dos ingredientes e margem estimada.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "team-terminals",
    category: "cadastrais",
    title: "Usuários, Perfis e Terminais",
    subtitle: "Equipe cadastrada por perfil de acesso e terminais autorizados na loja.",
    allowedRoles: ["Gerente"],
  },
  {
    id: "suppliers",
    category: "cadastrais",
    title: "Fornecedores (Emitentes de NF-e)",
    subtitle: "Relação de fornecedores das notas de entrada, volume comprado e última entrada.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "sales-period",
    category: "gerenciais",
    title: "Vendas por Período",
    subtitle: "Faturamento bruto, descontos, estornos, serviço 10%, ticket médio e evolução diária.",
    allowedRoles: ["Gerente", "Caixa", "Contador"],
  },
  {
    id: "abc-products",
    category: "gerenciais",
    title: "Curva ABC e Ranking de Produtos",
    subtitle: "Participação por faturamento (A/B/C), quantidade vendida, CMV e margem de contribuição.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "stock-position",
    category: "gerenciais",
    title: "Posição de Estoque e Ruptura",
    subtitle: "Saldo atual, estoque mínimo, itens em ruptura e valor total em estoque a custo.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "fiado-aging",
    category: "gerenciais",
    title: "Fiado — Contas a Receber e Inadimplência",
    subtitle: "Aging de títulos em aberto (0–15, 16–30, 31–60 e 60+ dias) por cliente.",
    allowedRoles: ["Gerente", "Caixa", "Contador"],
  },
  {
    id: "payment-reconciliation",
    category: "gerenciais",
    title: "Meios de Pagamento e Conciliação",
    subtitle: "Consolidado multi-período de Dinheiro, Cartão, Pix, Fiado, recebimentos e ajustes.",
    allowedRoles: ["Gerente", "Caixa", "Contador"],
  },
  {
    id: "shift-performance",
    category: "gerenciais",
    title: "Desempenho de Turnos e Quebras de Caixa",
    subtitle: "Fechamentos cegos, sobras/faltas por operador, sangrias e status de conferência.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "stock-movements",
    category: "gerenciais",
    title: "Movimentação de Estoque, Perdas e Ajustes",
    subtitle: "Entradas, baixas de venda, ajustes manuais e quebras valorizadas no período.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "purchases-cost",
    category: "gerenciais",
    title: "Compras e Evolução de Custo de Insumos",
    subtitle: "Notas de entrada no período e variação de custo unitário dos itens comprados.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "sales-hourly-operator",
    category: "gerenciais",
    title: "Vendas por Faixa Horária e Operador",
    subtitle: "Picos de movimento por hora do dia e faturamento/ticket por operador de caixa.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "payables-aging",
    category: "gerenciais",
    title: "Contas a Pagar por Vencimento",
    subtitle: "Títulos em aberto, vencidos, próximos 7 dias e distribuição por categoria de despesa.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "dre",
    category: "contabeis",
    title: "DRE Simplificado (Receita, CMV e Margem Bruta)",
    subtitle: "Demonstrativo operacional de receita bruta, deduções, CMV e margem bruta do período.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "fiscal-books",
    category: "contabeis",
    title: "Livros Fiscais — Saídas (NFC-e) e Entradas (NF-e)",
    subtitle: "Relação consolidada de documentos fiscais emitidos, cancelados, inutilizados e compras.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "accountant-package",
    category: "contabeis",
    title: "Pacote Mensal do Contador (.zip)",
    subtitle: "XMLs de NFC-e e NF-e de entrada, planilhas de fechamento e manifesto SHA-256.",
    allowedRoles: ["Gerente", "Contador"],
    supportsZip: true,
  },
  {
    id: "inventory-cutoff",
    category: "contabeis",
    title: "Inventário Valorizado na Data de Corte (Bloco H)",
    subtitle: "Posição histórica reconstruída na data de corte valorizada a custo para fechamento.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "production-orders",
    category: "contabeis",
    title: "Produção e Consumo de Insumos (Bloco K / Contábil)",
    subtitle: "Ordens de produção (K230), insumos consumidos (K235) e partidas contábeis de reclassificação de estoque.",
    allowedRoles: ["Gerente", "Contador"],
  },
  {
    id: "audit-trail",
    category: "contabeis",
    title: "Trilha de Auditoria Exportável",
    subtitle: "Log imutável de ações críticas por período e usuário para rastreabilidade contábil.",
    allowedRoles: ["Gerente", "Contador"],
  },
];

export type ReportSiteInfo = {
  name: string;
  issuer_cnpj: string | null;
};

export type CatalogReportRow = {
  id: string;
  code: string;
  name: string;
  kind: string;
  unit: string;
  route: string;
  priceCents: number;
  costCents: number;
  marginCents: number;
  marginPct: number;
  stockControl: boolean;
  quantityMilli: number;
  minimumQuantityMilli: number;
  active: boolean;
};

export type CatalogReportResponse = {
  reportId: "catalog";
  generatedAt: string;
  site: ReportSiteInfo;
  summary: {
    totalProducts: number;
    activeProducts: number;
    inactiveProducts: number;
    zeroCostCount: number;
    averageMarginPct: number;
  };
  rows: CatalogReportRow[];
};

export type CustomersReportRow = {
  id: string;
  name: string;
  phone: string;
  email: string;
  active: boolean;
  creditLimitCents: number;
  debtCents: number;
  availableCreditCents: number;
  utilizationPct: number;
  notes: string;
};

export type CustomersReportResponse = {
  reportId: "customers";
  generatedAt: string;
  site: ReportSiteInfo;
  summary: {
    totalCustomers: number;
    activeCustomers: number;
    customersWithDebt: number;
    totalLimitCents: number;
    totalDebtCents: number;
    overLimitCount: number;
  };
  rows: CustomersReportRow[];
};

export type FiscalProductsReportRow = {
  productId: string;
  code: string;
  name: string;
  kind: string;
  active: boolean;
  profileStatus: "approved" | "draft" | "pending";
  revision: number | null;
  effectiveFrom: string | null;
  ncm: string;
  cest: string;
  gtin: string;
  origin: string;
  taxUnit: string;
  reviewReference: string;
};

export type FiscalProductsReportResponse = {
  reportId: "fiscal-products";
  generatedAt: string;
  site: ReportSiteInfo;
  summary: {
    totalProducts: number;
    approvedCount: number;
    draftCount: number;
    pendingCount: number;
  };
  rows: FiscalProductsReportRow[];
};

export type SalesPeriodDayRow = {
  date: string;
  salesCount: number;
  reversedCount: number;
  grossCents: number;
  discountCents: number;
  serviceCents: number;
  netGoodsCents: number;
  totalCents: number;
  reversedCents: number;
  avgTicketCents: number;
  cashCents: number;
  cardCents: number;
  pixCents: number;
  creditCents: number;
};

export type SalesPeriodReportResponse = {
  reportId: "sales-period";
  generatedAt: string;
  site: ReportSiteInfo;
  from: string;
  to: string;
  summary: {
    salesCount: number;
    reversedCount: number;
    grossCents: number;
    discountCents: number;
    serviceCents: number;
    netGoodsCents: number;
    totalCents: number;
    reversedCents: number;
    adjustmentsCashCents: number;
    avgTicketCents: number;
    cashCents: number;
    cardCents: number;
    pixCents: number;
    creditCents: number;
  };
  days: SalesPeriodDayRow[];
};

export type AbcProductRow = {
  rank: number;
  productId: string;
  code: string;
  name: string;
  quantityMilli: number;
  revenueCents: number;
  cmvCents: number;
  marginCents: number;
  marginPct: number;
  sharePct: number;
  cumulativeSharePct: number;
  abcClass: "A" | "B" | "C";
};

export type AbcProductsReportResponse = {
  reportId: "abc-products";
  generatedAt: string;
  site: ReportSiteInfo;
  from: string;
  to: string;
  summary: {
    distinctProducts: number;
    totalRevenueCents: number;
    totalCmvCents: number;
    totalMarginCents: number;
    marginPct: number;
    classACount: number;
    classBCount: number;
    classCCount: number;
  };
  rows: AbcProductRow[];
};

export type StockPositionRow = {
  productId: string;
  code: string;
  name: string;
  kind: string;
  unit: string;
  stockControl: boolean;
  quantityMilli: number;
  minimumQuantityMilli: number;
  costCents: number;
  stockValueCents: number;
  status: "ruptura" | "baixo" | "ok" | "sem_controle";
  openInventory: boolean;
  active: boolean;
};

export type StockPositionReportResponse = {
  reportId: "stock-position";
  generatedAt: string;
  site: ReportSiteInfo;
  summary: {
    totalItems: number;
    rupturaCount: number;
    baixoCount: number;
    okCount: number;
    openInventoryCount: number;
    totalStockValueCents: number;
  };
  rows: StockPositionRow[];
};

export type FiadoAgingRow = {
  customerId: string;
  customerName: string;
  phone: string;
  creditLimitCents: number;
  totalDebtCents: number;
  bucket0to15Cents: number;
  bucket16to30Cents: number;
  bucket31to60Cents: number;
  bucket60PlusCents: number;
  oldestSaleDate: string | null;
  maxDaysOpen: number;
  openSalesCount: number;
};

export type FiadoAgingReportResponse = {
  reportId: "fiado-aging";
  generatedAt: string;
  site: ReportSiteInfo;
  referenceDate: string;
  summary: {
    customersWithDebt: number;
    totalDebtCents: number;
    bucket0to15Cents: number;
    bucket16to30Cents: number;
    bucket31to60Cents: number;
    bucket60PlusCents: number;
  };
  rows: FiadoAgingRow[];
};

export type DreLine = {
  code: string;
  label: string;
  amountCents: number;
  pctOfGross: number;
  kind: "revenue" | "deduction" | "subtotal" | "cost" | "result" | "memo";
};

export type DreReportResponse = {
  reportId: "dre";
  generatedAt: string;
  site: ReportSiteInfo;
  from: string;
  to: string;
  summary: {
    grossGoodsCents: number;
    discountsCents: number;
    reversalsCents: number;
    adjustmentsCents: number;
    netRevenueCents: number;
    cmvCents: number;
    grossProfitCents: number;
    grossMarginPct: number;
    cardFeesCents?: number;
    resultAfterCardFeesCents?: number;
    serviceCents: number;
    purchasesTotalCents: number;
  };
  lines: DreLine[];
};

export type FiscalExitRow = {
  saleId: string;
  businessDate: string;
  createdAt: string;
  source: "nfce" | "externo" | "sem_documento";
  series: number | null;
  number: number | null;
  accessKey: string;
  status: string;
  protocol: string;
  cstat: string;
  totalCents: number;
  reversed: boolean;
  contingency: boolean;
};

export type FiscalEntryRow = {
  purchaseId: string;
  issuedDate: string;
  importedAt: string;
  supplierName: string;
  issuerCnpj: string;
  accessKey: string;
  protocol: string;
  linesCount: number;
  reviewedLinesCount: number;
  totalCents: number;
};

export type FiscalInutilizationRow = {
  id: string;
  environment: string;
  series: number;
  startNumber: number;
  endNumber: number;
  protocol: string;
  cstat: string;
  reason: string;
  createdAt: string;
};

export type FiscalBooksReportResponse = {
  reportId: "fiscal-books";
  generatedAt: string;
  site: ReportSiteInfo;
  from: string;
  to: string;
  summary: {
    exitsAuthorizedCount: number;
    exitsCancelledCount: number;
    exitsContingencyCount: number;
    exitsWithoutDocCount: number;
    exitsAuthorizedTotalCents: number;
    inutilizationsCount: number;
    entriesCount: number;
    entriesTotalCents: number;
  };
  exits: FiscalExitRow[];
  entries: FiscalEntryRow[];
  inutilizations: FiscalInutilizationRow[];
};

export type AccountantPackagePreviewResponse = {
  reportId: "accountant-package";
  generatedAt: string;
  site: ReportSiteInfo;
  month: string;
  from: string;
  to: string;
  summary: {
    salesCount: number;
    netRevenueCents: number;
    serviceCents: number;
    nfceXmlCount: number;
    nfceCancelledXmlCount: number;
    inutilizationXmlCount: number;
    externalDocXmlCount: number;
    purchaseXmlCount: number;
    salesWithoutFiscalCount: number;
    closedShiftsCount: number;
    auditEventsCount: number;
  };
  warnings: string[];
};

// === Fase 2 — Tipos dos 10 Relatórios Complementares ===

export type RecipeReportRow = {
  productId: string;
  productCode: string;
  productName: string;
  productPriceCents: number;
  componentCode: string;
  componentName: string;
  componentUnit: string;
  componentActive: boolean;
  quantityMilli: number;
  componentCostCents: number;
  lineCostCents: number;
  recipeTotalCostCents: number;
  marginPct: number;
};

export type RecipesReportResponse = {
  reportId: "recipes";
  generatedAt: string;
  site: ReportSiteInfo;
  summary: {
    preparedProductsCount: number;
    recipeLinesCount: number;
    zeroCostComponentsCount: number;
    inactiveComponentsCount: number;
  };
  rows: RecipeReportRow[];
};

export type TeamUserRow = {
  id: string;
  username: string;
  name: string;
  role: string;
  active: boolean;
};

export type TerminalRow = {
  id: string;
  name: string;
  active: boolean;
};

export type TeamTerminalsReportResponse = {
  reportId: "team-terminals";
  generatedAt: string;
  site: ReportSiteInfo;
  summary: {
    totalUsers: number;
    activeUsers: number;
    totalTerminals: number;
    activeTerminals: number;
  };
  users: TeamUserRow[];
  terminals: TerminalRow[];
};

export type SupplierReportRow = {
  issuerCnpj: string;
  supplierName: string;
  notesCount: number;
  linesCount: number;
  totalPurchasedCents: number;
  firstIssuedDate: string;
  lastIssuedDate: string;
};

export type SuppliersReportResponse = {
  reportId: "suppliers";
  generatedAt: string;
  site: ReportSiteInfo;
  summary: {
    totalSuppliers: number;
    totalNotes: number;
    totalPurchasedCents: number;
  };
  rows: SupplierReportRow[];
};

export type PaymentReconciliationDayRow = {
  date: string;
  salesCashCents: number;
  salesCardCents: number;
  salesPixCents: number;
  salesCreditCents: number;
  receiptsCashCents: number;
  receiptsCardCents: number;
  receiptsPixCents: number;
  adjustmentsCashCents: number;
  totalCashInCents: number;
  totalCardCents: number;
  totalPixCents: number;
  totalReceivedCents: number;
};

export type PaymentReconciliationReportResponse = {
  reportId: "payment-reconciliation";
  generatedAt: string;
  site: ReportSiteInfo;
  from: string;
  to: string;
  summary: {
    totalCashInCents: number;
    totalCardCents: number;
    totalPixCents: number;
    totalNewCreditCents: number;
    totalCreditReceiptsCents: number;
    totalAdjustmentsCashCents: number;
    totalReceivedCents: number;
  };
  days: PaymentReconciliationDayRow[];
};

export type ShiftPerformanceRow = {
  shiftId: string;
  businessDate: string;
  operatorName: string;
  openedAt: string;
  closedAt: string;
  openingCents: number;
  expectedCents: number;
  countedCents: number;
  differenceCents: number;
  supplyCents: number;
  withdrawalCents: number;
  retainedCents: number;
  remittedCents: number;
  conferenceStatus: string;
  reason: string;
};

export type ShiftPerformanceReportResponse = {
  reportId: "shift-performance";
  generatedAt: string;
  site: ReportSiteInfo;
  from: string;
  to: string;
  summary: {
    closedShiftsCount: number;
    exactShiftsCount: number;
    shortageShiftsCount: number;
    surplusShiftsCount: number;
    netDifferenceCents: number;
    totalRemittedCents: number;
    conferredShiftsCount: number;
  };
  rows: ShiftPerformanceRow[];
};

export type StockMovementRow = {
  id: string;
  ledgerNumber: number;
  recordedAt: string;
  productCode: string;
  productName: string;
  unit: string;
  kind: string;
  quantityMilli: number;
  costCents: number;
  valueCents: number;
  actorName: string;
  reason: string;
};

export type StockMovementKindSummary = {
  kind: string;
  count: number;
  totalQuantityMilli: number;
  totalValueCents: number;
};

export type StockMovementsReportResponse = {
  reportId: "stock-movements";
  generatedAt: string;
  site: ReportSiteInfo;
  from: string;
  to: string;
  summary: {
    totalMovements: number;
    inValueCents: number;
    outValueCents: number;
    adjustmentsCount: number;
  };
  byKind: StockMovementKindSummary[];
  rows: StockMovementRow[];
};

export type PurchaseCostEvolutionRow = {
  itemKey: string;
  description: string;
  ncm: string;
  unit: string;
  occurrences: number;
  totalQuantityMilli: number;
  totalSpentCents: number;
  firstUnitCents: number;
  lastUnitCents: number;
  minUnitCents: number;
  maxUnitCents: number;
  variationPct: number;
  lastIssuedDate: string;
  lastSupplier: string;
};

export type PurchasesCostReportResponse = {
  reportId: "purchases-cost";
  generatedAt: string;
  site: ReportSiteInfo;
  from: string;
  to: string;
  summary: {
    notesCount: number;
    distinctItemsCount: number;
    totalSpentCents: number;
    itemsWithIncreaseCount: number;
  };
  rows: PurchaseCostEvolutionRow[];
};

export type HourlySalesRow = {
  hour: number;
  hourLabel: string;
  salesCount: number;
  totalCents: number;
  avgTicketCents: number;
};

export type OperatorSalesRow = {
  operatorId: string;
  operatorName: string;
  salesCount: number;
  reversedCount: number;
  totalCents: number;
  serviceCents: number;
  avgTicketCents: number;
};

export type SalesHourlyOperatorReportResponse = {
  reportId: "sales-hourly-operator";
  generatedAt: string;
  site: ReportSiteInfo;
  from: string;
  to: string;
  summary: {
    totalSalesCount: number;
    totalCents: number;
    peakHourLabel: string;
    peakHourCents: number;
    activeOperatorsCount: number;
  };
  hours: HourlySalesRow[];
  operators: OperatorSalesRow[];
};

export type InventoryCutoffRow = {
  productId: string;
  code: string;
  name: string;
  kind: string;
  unit: string;
  ncm: string;
  quantityMilliAtCutoff: number;
  costCents: number;
  totalValueCents: number;
};

export type InventoryCutoffReportResponse = {
  reportId: "inventory-cutoff";
  generatedAt: string;
  site: ReportSiteInfo;
  cutoffDate: string;
  summary: {
    itemsCount: number;
    totalQuantityItems: number;
    totalInventoryValueCents: number;
  };
  rows: InventoryCutoffRow[];
};

export type AuditTrailRow = {
  id: number;
  createdAt: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityId: string;
  detailSummary: string;
};

export type AuditTrailReportResponse = {
  reportId: "audit-trail";
  generatedAt: string;
  site: ReportSiteInfo;
  from: string;
  to: string;
  summary: {
    totalEvents: number;
    distinctActors: number;
    distinctActions: number;
  };
  rows: AuditTrailRow[];
};

export type PayablesAgingRow = {
  id: string;
  supplierName: string;
  documentNumber: string;
  description: string;
  category: string;
  categoryLabel: string;
  dueDate: string;
  daysUntilDue: number;
  bucket: string;
  status: string;
  amountCents: number;
  paidCents: number;
  remainingCents: number;
};

export type PayablesAgingReportResponse = {
  reportId: "payables-aging";
  generatedAt: string;
  site: ReportSiteInfo;
  referenceDate: string;
  summary: {
    openCount: number;
    totalRemainingCents: number;
    overdueCents: number;
    due7DaysCents: number;
    due8To30DaysCents: number;
    dueOver30DaysCents: number;
  };
  byCategory: Array<{
    category: string;
    label: string;
    count: number;
    remainingCents: number;
  }>;
  rows: PayablesAgingRow[];
};

export type ProductionOrderReportRow = {
  id: string;
  opNumber: string;
  productionDate: string;
  batchCode: string;
  expiresAt: string;
  productName: string;
  productUnit: string;
  productNcm: string;
  plannedQuantityMilli: number;
  quantityMilli: number;
  lossQuantityMilli: number;
  yieldPct: number;
  unitCostCents: number;
  goodCostCents: number;
  lossCostCents: number;
  totalCostCents: number;
  lossReason: string;
  actorName: string;
  status: string;
};

export type ProductionConsumptionReportRow = {
  opNumber: string;
  productionDate: string;
  productName: string;
  componentName: string;
  componentUnit: string;
  componentNcm: string;
  plannedQuantityMilli: number;
  actualQuantityMilli: number;
  unitCostCents: number;
  totalCostCents: number;
};

export type ProductionAccountingRow = {
  opNumber: string;
  productionDate: string;
  debitAccount: string;
  creditAccount: string;
  amountCents: number;
  history: string;
};

export type ProductionOrdersReportResponse = {
  reportId: "production-orders";
  generatedAt: string;
  site: ReportSiteInfo;
  from: string;
  to: string;
  summary: {
    activeOrdersCount: number;
    reversedOrdersCount: number;
    totalPlannedUnitsMilli: number;
    totalProducedUnitsMilli: number;
    totalLossUnitsMilli: number;
    totalCostCents: number;
    totalGoodCostCents: number;
    totalLossCostCents: number;
    distinctProductsCount: number;
  };
  orders: ProductionOrderReportRow[];
  consumptions: ProductionConsumptionReportRow[];
  accounting: ProductionAccountingRow[];
};
