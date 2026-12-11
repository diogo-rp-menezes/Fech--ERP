import { z } from "zod";
import { classificationInput } from "./fiscalClassification.js";
import { fiscalProductData } from "./fiscalCatalog.js";
import { cnpjPattern } from "./fiscalIdentity.js";
import { payableCategorySchema, payableMethodSchema } from "./payables.js";
import {
  financialAccountTypeSchema,
  manualTransactionKindSchema,
} from "./banking.js";
import {
  cardBrandSchema,
  integrationModeSchema,
  paymentTypeSchema,
  sefazTpagSchema,
} from "./paymentMethods.js";
const id = z.uuid();
const cents = z.number().int().min(0).max(1_000_000_000);
const quantity = z.number().int().positive().max(1_000_000_000);
const version = z.number().int().positive();
// A ausência permite somente replay histórico já confirmado. O repositório
// exige ambos os campos antes de qualquer nova mutação monetária.
const reviewedShift = {
  shiftId: id.optional(),
  expectedShiftVersion: version.optional(),
};
const reason = z.string().trim().min(5).max(500);
const note = z.string().trim().max(300).default("");
const guestName = z
  .string()
  .trim()
  .max(120)
  .refine(
    (value) => !/[\u0000-\u001f\u007f]/.test(value),
    "Informe um nome sem caracteres de controle.",
  );
const customerFields = {
  name: z.string().trim().min(1).max(120),
  creditLimitCents: cents,
  phone: z
    .string()
    .trim()
    .max(30)
    .refine(
      (v) => !v || /^\d{10,11}$/.test(v),
      "Informe telefone com DDD, somente números.",
    )
    .optional(),
  email: z
    .string()
    .trim()
    .max(200)
    .refine(
      (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      "E-mail inválido.",
    )
    .optional(),
  notes: z.string().trim().max(1000).optional(),
};
const barcodeEntry = z
  .object({
    barcode: z
      .string()
      .trim()
      .regex(
        /^[A-Za-z0-9._-]{3,64}$/,
        "Código de barras deve ter entre 3 e 64 caracteres (letras, números, ponto, traço ou sublinhado).",
      ),
    label: z.string().trim().max(60).optional(),
  })
  .strict();
const productFields = {
  name: z.string().trim().min(1).max(120),
  priceCents: cents,
  costCents: cents,
  unit: z.enum(["UN", "KG", "L"]),
  stockControl: z.boolean(),
  kind: z.enum(["revenda", "preparado", "insumo", "servico"]).optional(),
  route: z.enum(["cozinha", "balcao", "nenhum"]).optional(),
  minimumMilli: z.number().int().min(0).max(1_000_000_000).optional(),
  barcodes: z.array(barcodeEntry).max(50).optional(),
};
export const commandSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("inventory.start"),
    countId: id,
    productId: id,
    expectedVersion: version,
  }),
  z.object({
    type: z.literal("inventory.record"),
    countId: id,
    expectedVersion: version,
    quantityMilli: z.number().int().min(0).max(1_000_000_000),
    countedAt: z.iso.datetime({ offset: true }),
  }),
  z.object({
    type: z.literal("inventory.apply"),
    countId: id,
    expectedVersion: version,
    reason,
  }),
  z.object({
    type: z.literal("inventory.cancel"),
    countId: id,
    expectedVersion: version,
    reason,
  }),
  z.object({ type: z.literal("catalog.seedDemo"), confirm: z.literal(true) }),
  z.object({
    type: z.literal("catalog.import"),
    reason,
    items: z
      .array(
        z
          .object({
            externalId: z.string().trim().min(1).max(80),
            ...productFields,
            quantityMilli: z.number().int().min(0).max(1_000_000_000),
          })
          .strict(),
      )
      .min(1)
      .max(500),
  }),
  z.object({
    type: z.literal("site.configure"),
    name: z.string().trim().min(1).max(120),
    issuerCnpj: z.string().regex(cnpjPattern),
  }),
  z.object({ type: z.literal("product.create"), ...productFields }),
  z.object({
    type: z.literal("product.update"),
    productId: id,
    expectedVersion: version,
    ...productFields,
    active: z.boolean(),
  }),
  z.object({
    type: z.literal("product.merge"),
    sourceProductId: id,
    sourceExpectedVersion: version,
    targetProductId: id,
    targetExpectedVersion: version,
    reason,
  }),
  z.object({
    type: z.literal("recipe.set"),
    productId: id,
    expectedVersion: version,
    components: z
      .array(z.object({ productId: id, quantityMilli: quantity }).strict())
      .max(30),
  }),
  z.object({
    type: z.literal("stock.adjust"),
    productId: id,
    expectedVersion: version,
    kind: z.enum(["entrada", "contagem", "perda"]),
    quantityMilli: z.number().int().min(0).max(1_000_000_000),
    unitCostCents: cents.optional(),
    reason,
  }),
  z.object({
    type: z.literal("customer.create"),
    ...customerFields,
  }),
  z.object({
    type: z.literal("customer.update"),
    customerId: id,
    expectedVersion: version,
    ...customerFields,
    active: z.boolean(),
  }),
  z.object({
    type: z.literal("order.customer"),
    orderId: id,
    expectedVersion: version,
    customerId: id.nullable(),
  }),
  z.object({
    type: z.literal("order.name"),
    orderId: id,
    expectedVersion: version,
    guestName,
  }),
  z.object({
    type: z.literal("credit.receive"),
    ...reviewedShift,
    customerId: id,
    expectedVersion: version,
    amountCents: cents.refine((n) => n > 0),
    method: z.enum(["dinheiro", "cartao", "pix"]),
    reference: note,
    financialAccountId: id.optional(),
    toCashDrawer: z.boolean().optional(),
    receivedDate: z.iso.date().optional(),
  }),
  z.object({
    type: z.literal("order.open"),
    tableNumber: z.number().int().min(1).max(999),
    guestName: guestName.optional(),
  }),
  z.object({
    type: z.literal("order.send"),
    orderId: id,
    expectedVersion: version,
    items: z
      .array(
        z.object({ productId: id, quantityMilli: quantity, note }).strict(),
      )
      .min(1)
      .max(50),
  }),
  z.object({
    type: z.literal("order.cancel"),
    orderId: id,
    expectedVersion: version,
    reason,
    returnStock: z.boolean(),
  }),
  z.object({
    type: z.literal("ticket.advance"),
    ticketId: id,
    expectedVersion: version,
    status: z.enum(["preparo", "pronto", "entregue"]),
  }),
  z.object({
    type: z.literal("shift.open"),
    openingCents: cents,
    previousShiftId: id.optional(),
    openingReason: note.optional(),
  }),
  z.object({
    type: z.literal("cash.move"),
    ...reviewedShift,
    kind: z.enum(["sangria", "suprimento"]),
    amountCents: cents.refine((n) => n > 0),
    reason,
  }),
  z.object({
    type: z.literal("shift.close"),
    shiftId: id,
    expectedVersion: version,
    countedCents: cents,
    retainedCents: cents.optional(),
    reason: note,
    handover: note,
  }),
  z.object({
    type: z.literal("sale.pay"),
    ...reviewedShift,
    orderId: id,
    expectedVersion: version,
    discountCents: cents,
    service: z.boolean(),
    customerId: id.optional(),
    payments: z
      .array(
        z
          .object({
            method: z.enum(["dinheiro", "cartao", "pix", "fiado"]),
            amountCents: cents.refine((n) => n > 0),
            reference: note,
            paymentMethodId: id.optional(),
            brand: cardBrandSchema.optional(),
            installments: z.number().int().min(1).max(24).optional(),
            authCode: z.string().trim().max(40).optional(),
            tpIntegra: z.enum(["1", "2"]).optional(),
            tefTransactionId: id.optional(),
          })
          .strict(),
      )
      .min(1)
      .max(10),
  }),
  z.object({
    type: z.literal("sale.reverse"),
    ...reviewedShift,
    saleId: id,
    reason,
    returnStock: z.boolean(),
    externalRefundReference: note.optional(),
  }),
  z.object({
    type: z.literal("sale.compensate"),
    ...reviewedShift,
    saleId: id,
    reason,
    returnStock: z.boolean(),
    creditRefundMethod: z.enum(["dinheiro", "externo"]).optional(),
    externalRefundReference: note.optional(),
  }),
  z.object({
    type: z.literal("fiscal.import"),
    saleId: id,
    xml: z.string().min(1).max(1_000_000),
    basis: z.enum(["conta", "sem_servico"]).optional(),
  }),
  z.object({ type: z.literal("fiscal.review"), documentId: id, reason }),
  z.object({
    type: z.literal("fiscal.classificationTrial"),
    input: classificationInput,
    fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
  }),
  z.object({
    type: z.literal("fiscal.supplierReviewRecord"),
    trialId: id,
    validUntil: z.iso.date(),
    reviewReference: reason,
  }),
  z.object({
    type: z.literal("fiscal.supplierReviewEnd"),
    reviewId: id,
    reason,
  }),
  z.object({
    type: z.literal("fiscal.productDraft"),
    productId: id,
    expectedProduct: z.strictObject({
      name: z.string().min(1).max(120),
      unit: z.enum(["UN", "KG", "L"]),
      kind: z.enum(["revenda", "preparado", "insumo"]),
    }),
    expectedRevision: z.number().int().nonnegative(),
    effectiveFrom: z.iso.date(),
    data: fiscalProductData,
  }),
  z.object({
    type: z.literal("fiscal.productApprove"),
    productId: id,
    expectedRevision: version,
    reviewReference: reason,
  }),
  z.object({
    type: z.literal("fiscal.purchaseImport"),
    xml: z.string().min(1).max(500_000),
  }),
  z.object({
    type: z.literal("fiscal.purchaseReview"),
    purchaseId: id,
    line: z.number().int().min(1).max(990),
    productId: id.nullable(),
    expectedProfileId: id.nullable(),
    expectedReviewRevision: z.number().int().nonnegative(),
    reason,
  }),
  z.object({
    type: z.literal("fiscal.purchaseReceive"),
    purchaseId: id,
    line: z.number().int().min(1).max(990),
    expectedReviewRevision: version,
    expectedReceivedCommercial: z.string().regex(/^\d{1,11}(?:\.\d{1,4})?$/),
    commercialQuantity: z.string().regex(/^\d{1,11}(?:\.\d{1,4})?$/),
    conversionFactor: z.string().regex(/^\d{1,8}(?:\.\d{1,6})?$/),
    unitCostCents: cents.optional(),
    reason,
  }),
  z.object({
    type: z.literal("fiscal.purchaseCancel"),
    purchaseId: id,
    reason,
  }),
  z.object({
    type: z.literal("fiscal.cancelExternal"),
    documentId: id,
    reason,
    reference: reason,
  }),
  z.object({ type: z.literal("user.active"), userId: id, active: z.boolean() }),
  z.object({
    type: z.literal("supplier.create"),
    name: z.string().trim().min(1).max(120),
    tradeName: z.string().trim().max(120).optional(),
    cnpj: z
      .string()
      .trim()
      .refine((v) => !v || cnpjPattern.test(v), "Informe um CNPJ com 14 dígitos.")
      .optional(),
    phone: z.string().trim().max(30).optional(),
    email: z
      .string()
      .trim()
      .max(200)
      .refine(
        (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
        "E-mail inválido.",
      )
      .optional(),
    defaultTermDays: z.number().int().min(0).max(365).optional(),
    notes: z.string().trim().max(1000).optional(),
  }),
  z.object({
    type: z.literal("supplier.update"),
    supplierId: id,
    expectedVersion: version,
    name: z.string().trim().min(1).max(120),
    tradeName: z.string().trim().max(120).optional(),
    cnpj: z
      .string()
      .trim()
      .refine((v) => !v || cnpjPattern.test(v), "Informe um CNPJ com 14 dígitos.")
      .optional(),
    phone: z.string().trim().max(30).optional(),
    email: z
      .string()
      .trim()
      .max(200)
      .refine(
        (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
        "E-mail inválido.",
      )
      .optional(),
    defaultTermDays: z.number().int().min(0).max(365).optional(),
    notes: z.string().trim().max(1000).optional(),
    active: z.boolean(),
  }),
  z.object({
    type: z.literal("payable.create"),
    supplierId: id.nullable().optional(),
    supplierName: z.string().trim().min(1).max(120),
    supplierCnpj: z
      .string()
      .trim()
      .refine((v) => !v || cnpjPattern.test(v), "Informe um CNPJ com 14 dígitos.")
      .optional(),
    documentNumber: z.string().trim().max(60).optional(),
    description: z.string().trim().min(1).max(200),
    category: payableCategorySchema,
    issueDate: z.iso.date(),
    dueDate: z.iso.date(),
    amountCents: z.number().int().positive().max(1_000_000_000),
    installments: z.number().int().min(1).max(36).optional(),
    intervalDays: z.number().int().min(1).max(365).optional(),
    notes: z.string().trim().max(1000).optional(),
  }),
  z.object({
    type: z.literal("payable.update"),
    payableId: id,
    expectedVersion: version,
    supplierId: id.nullable().optional(),
    supplierName: z.string().trim().min(1).max(120),
    supplierCnpj: z
      .string()
      .trim()
      .refine((v) => !v || cnpjPattern.test(v), "Informe um CNPJ com 14 dígitos.")
      .optional(),
    documentNumber: z.string().trim().max(60).optional(),
    description: z.string().trim().min(1).max(200),
    category: payableCategorySchema,
    issueDate: z.iso.date(),
    dueDate: z.iso.date(),
    amountCents: z.number().int().positive().max(1_000_000_000),
    notes: z.string().trim().max(1000).optional(),
  }),
  z.object({
    type: z.literal("payable.pay"),
    payableId: id,
    expectedVersion: version,
    amountCents: z.number().int().positive().max(1_000_000_000),
    method: payableMethodSchema,
    paidDate: z.iso.date(),
    reference: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(500).optional(),
    fromCashDrawer: z.boolean().optional(),
    financialAccountId: id.optional(),
    ...reviewedShift,
  }),
  z.object({
    type: z.literal("payable.reversePayment"),
    payableId: id,
    paymentId: id,
    expectedVersion: version,
    reason,
    returnToCashDrawer: z.boolean().optional(),
    ...reviewedShift,
  }),
  z.object({
    type: z.literal("payable.cancel"),
    payableId: id,
    expectedVersion: version,
    reason,
  }),
  z.object({
    type: z.literal("payable.importFromPurchase"),
    purchaseId: id,
    category: payableCategorySchema,
    notes: z.string().trim().max(1000).optional(),
    installments: z
      .array(
        z
          .object({
            dueDate: z.iso.date(),
            amountCents: z.number().int().positive().max(1_000_000_000),
            documentNumber: z.string().trim().max(60).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(36),
  }),
  z.object({
    type: z.literal("production.create"),
    productId: id,
    productionDate: z.iso.date(),
    plannedQuantityMilli: quantity,
    batchCode: z.string().trim().max(60).optional(),
    expiresAt: z.iso.date().nullable().optional(),
    notes: z.string().trim().max(500).optional(),
  }),
  z.object({
    type: z.literal("production.complete"),
    productionOrderId: id,
    deliveredQuantityMilli: quantity,
    lossReason: z.string().trim().max(500).optional(),
    expiresAt: z.iso.date().nullable().optional(),
    notes: z.string().trim().max(500).optional(),
    consumptions: z
      .array(
        z
          .object({
            componentId: id,
            actualQuantityMilli: quantity,
          })
          .strict(),
      )
      .max(50)
      .optional(),
  }),
  z.object({
    type: z.literal("production.cancel"),
    productionOrderId: id,
    reason,
  }),
  z.object({
    type: z.literal("production.reverse"),
    productionOrderId: id,
    reason,
  }),
  z.object({
    type: z.literal("account.create"),
    name: z.string().trim().min(2).max(100),
    typeAccount: financialAccountTypeSchema,
    bankCode: z.string().trim().max(10).optional(),
    agency: z.string().trim().max(20).optional(),
    accountNumber: z.string().trim().max(30).optional(),
    pixKey: z.string().trim().max(120).optional(),
    openingBalanceCents: z.number().int().min(-1_000_000_000).max(1_000_000_000),
    openingBalanceDate: z.iso.date(),
    isDefault: z.boolean().optional(),
    notes: z.string().trim().max(500).optional(),
  }),
  z.object({
    type: z.literal("account.update"),
    accountId: id,
    expectedVersion: version,
    name: z.string().trim().min(2).max(100),
    typeAccount: financialAccountTypeSchema,
    bankCode: z.string().trim().max(10).optional(),
    agency: z.string().trim().max(20).optional(),
    accountNumber: z.string().trim().max(30).optional(),
    pixKey: z.string().trim().max(120).optional(),
    isDefault: z.boolean().optional(),
    active: z.boolean(),
    notes: z.string().trim().max(500).optional(),
  }),
  z.object({
    type: z.literal("account.transaction"),
    accountId: id,
    transactionDate: z.iso.date(),
    direction: z.enum(["entrada", "saida"]),
    amountCents: z.number().int().positive().max(1_000_000_000),
    kind: manualTransactionKindSchema,
    description: z.string().trim().min(2).max(240),
    reference: z.string().trim().max(120).optional(),
  }),
  z.object({
    type: z.literal("account.transfer"),
    fromAccountId: id,
    toAccountId: id,
    transactionDate: z.iso.date(),
    amountCents: z.number().int().positive().max(1_000_000_000),
    description: z.string().trim().min(2).max(240),
    reference: z.string().trim().max(120).optional(),
  }),
  z.object({
    type: z.literal("paymentMethod.create"),
    name: z.string().trim().min(2).max(80),
    paymentType: paymentTypeSchema,
    sefazTpag: sefazTpagSchema.optional(),
    acquirer: z.string().trim().max(60).optional(),
    acquirerCnpj: z
      .string()
      .trim()
      .refine((v) => !v || cnpjPattern.test(v), "Informe um CNPJ com 14 dígitos.")
      .optional(),
    destinationAccountId: id.nullable().optional(),
    integrationMode: integrationModeSchema.optional(),
    requiresReference: z.boolean().optional(),
    allowsInstallments: z.boolean().optional(),
    maxInstallments: z.number().int().min(1).max(24).optional(),
    defaultFeeBps: z.number().int().min(0).max(5000).optional(),
    defaultFixedFeeCents: z.number().int().min(0).max(100_000).optional(),
    defaultSettlementDays: z.number().int().min(0).max(365).optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
  }),
  z.object({
    type: z.literal("paymentMethod.update"),
    paymentMethodId: id,
    expectedVersion: version,
    name: z.string().trim().min(2).max(80),
    paymentType: paymentTypeSchema,
    sefazTpag: sefazTpagSchema,
    acquirer: z.string().trim().max(60).optional(),
    acquirerCnpj: z
      .string()
      .trim()
      .refine((v) => !v || cnpjPattern.test(v), "Informe um CNPJ com 14 dígitos.")
      .optional(),
    destinationAccountId: id.nullable().optional(),
    integrationMode: integrationModeSchema,
    requiresReference: z.boolean(),
    allowsInstallments: z.boolean(),
    maxInstallments: z.number().int().min(1).max(24),
    defaultFeeBps: z.number().int().min(0).max(5000),
    defaultFixedFeeCents: z.number().int().min(0).max(100_000),
    defaultSettlementDays: z.number().int().min(0).max(365),
    sortOrder: z.number().int().min(0).max(9999),
    active: z.boolean(),
  }),
  z.object({
    type: z.literal("paymentMethod.setRates"),
    paymentMethodId: id,
    expectedVersion: version,
    rates: z
      .array(
        z
          .object({
            brand: cardBrandSchema,
            minInstallments: z.number().int().min(1).max(24),
            maxInstallments: z.number().int().min(1).max(24),
            feeBps: z.number().int().min(0).max(5000),
            fixedFeeCents: z.number().int().min(0).max(100_000).optional(),
            settlementDays: z.number().int().min(0).max(365),
          })
          .strict(),
      )
      .max(60),
  }),
  z.object({
    type: z.literal("receivable.settleBatch"),
    receivableIds: z.array(id).min(1).max(200),
    accountId: id,
    settledDate: z.iso.date(),
    anticipationFeeCents: cents.optional(),
    reference: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(240).optional(),
  }),
  z.object({
    type: z.literal("reconciliation.matchTransaction"),
    statementLineId: id,
    transactionId: id,
  }),
  z.object({
    type: z.literal("reconciliation.createTransaction"),
    statementLineId: id,
    kind: manualTransactionKindSchema,
    description: z.string().trim().min(2).max(240),
    reference: z.string().trim().max(120).optional(),
  }),
  z.object({
    type: z.literal("reconciliation.settlePayable"),
    statementLineId: id,
    payableId: id,
    expectedVersion: version,
    method: payableMethodSchema,
  }),
  z.object({
    type: z.literal("reconciliation.settleReceivables"),
    statementLineId: id,
    receivableIds: z.array(id).min(1).max(200),
    anticipationFeeCents: cents.optional(),
  }),
  z.object({
    type: z.literal("reconciliation.ignoreLine"),
    statementLineId: id,
    reason,
  }),
  z.object({
    type: z.literal("user.update"),
    userId: id,
    name: z.string().trim().min(1).max(120),
    role: z.string().trim().min(2).max(40),
    active: z.boolean(),
  }),
  z.object({
    type: z.literal("user.revokeSessions"),
    userId: id,
  }),
  z.object({
    type: z.literal("role.create"),
    name: z.string().trim().min(2).max(40),
    description: z.string().trim().max(200).optional(),
    permissions: z.array(z.string().trim().min(2).max(60)).max(60),
  }),
  z.object({
    type: z.literal("role.update"),
    name: z.string().trim().min(2).max(40),
    description: z.string().trim().max(200).optional(),
    permissions: z.array(z.string().trim().min(2).max(60)).max(60),
  }),
  z.object({
    type: z.literal("role.delete"),
    name: z.string().trim().min(2).max(40),
  }),
]);
export const envelopeSchema = z
  .object({ commandId: id, command: commandSchema })
  .strict();
export type Command = z.infer<typeof commandSchema>;
export type Envelope = z.infer<typeof envelopeSchema>;
