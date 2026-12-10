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
  "sales-period",
  "abc-products",
  "stock-position",
  "fiado-aging",
  "dre",
  "fiscal-books",
  "accountant-package",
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
