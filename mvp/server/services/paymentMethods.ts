import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { Command } from "../../shared/commands.js";
import { ensure, type Actor, type Payment } from "../../shared/domain.js";
import {
  addDaysIsoDate,
  baseMethodOfType,
  calculatePaymentFee,
  CARD_BRAND_SEFAZ_TBAND,
  defaultSefazTpag,
  resolvePaymentRate,
  type CardBrand,
  type IntegrationMode,
  type PaymentMethodRateRow,
  type PaymentMethodRow,
  type PaymentType,
  type SefazTpag,
} from "../../shared/paymentMethods.js";
import type { OperationRepository } from "../repositories/OperationRepository.js";

export type PaymentMethodCommand = Extract<
  Command,
  {
    type:
      | "paymentMethod.create"
      | "paymentMethod.update"
      | "paymentMethod.setRates";
  }
>;

function mapRate(r: Record<string, unknown>): PaymentMethodRateRow {
  return {
    id: String(r.id),
    payment_method_id: String(r.payment_method_id),
    brand: String(r.brand) as CardBrand,
    sefaz_tband: String(r.sefaz_tband),
    min_installments: Number(r.min_installments),
    max_installments: Number(r.max_installments),
    fee_bps: Number(r.fee_bps),
    fixed_fee_cents: Number(r.fixed_fee_cents),
    settlement_days: Number(r.settlement_days),
    active: Boolean(r.active),
  };
}

function mapMethod(
  r: Record<string, unknown>,
  rates: PaymentMethodRateRow[],
): PaymentMethodRow {
  return {
    id: String(r.id),
    name: String(r.name),
    base_method: String(r.base_method) as Payment["method"],
    payment_type: String(r.payment_type) as PaymentType,
    sefaz_tpag: String(r.sefaz_tpag) as SefazTpag,
    acquirer: String(r.acquirer ?? ""),
    acquirer_cnpj: String(r.acquirer_cnpj ?? ""),
    destination_account_id: r.destination_account_id
      ? String(r.destination_account_id)
      : null,
    destination_account_name: r.destination_account_name
      ? String(r.destination_account_name)
      : null,
    integration_mode: String(r.integration_mode) as IntegrationMode,
    requires_reference: Boolean(r.requires_reference),
    allows_installments: Boolean(r.allows_installments),
    max_installments: Number(r.max_installments),
    default_fee_bps: Number(r.default_fee_bps),
    default_fixed_fee_cents: Number(r.default_fixed_fee_cents),
    default_settlement_days: Number(r.default_settlement_days),
    sort_order: Number(r.sort_order),
    active: Boolean(r.active),
    version: Number(r.version),
    rates,
  };
}

export async function listPaymentMethods(
  db: Pool | PoolClient,
  includeInactive = false,
): Promise<PaymentMethodRow[]> {
  const [methodsRes, ratesRes] = await Promise.all([
    db.query(
      `SELECT pm.*, fa.name AS destination_account_name
         FROM payment_methods pm
         LEFT JOIN financial_accounts fa ON fa.id = pm.destination_account_id
        WHERE ($1::boolean = true OR pm.active = true)
        ORDER BY pm.sort_order ASC, pm.name ASC`,
      [includeInactive],
    ),
    db.query(
      `SELECT * FROM payment_method_rates
        WHERE active = true
        ORDER BY brand ASC, min_installments ASC`,
    ),
  ]);

  const ratesByMethod = new Map<string, PaymentMethodRateRow[]>();
  for (const row of ratesRes.rows) {
    const mapped = mapRate(row as Record<string, unknown>);
    const list = ratesByMethod.get(mapped.payment_method_id) ?? [];
    list.push(mapped);
    ratesByMethod.set(mapped.payment_method_id, list);
  }

  return methodsRes.rows.map((r) => {
    const rec = r as Record<string, unknown>;
    return mapMethod(rec, ratesByMethod.get(String(rec.id)) ?? []);
  });
}

/**
 * Enriquece os pagamentos de uma venda com metadados da forma de pagamento cadastrada:
 * - sefazTpag, sefazTband, tpIntegra, acquirer, acquirerCnpj
 * - feeBps, feeCents, netCents, settlementDate, destinationAccountId
 */
export async function enrichSalePayments(
  c: PoolClient,
  businessDateStr: string,
  rawPayments: Payment[],
): Promise<Payment[]> {
  const ids = [
    ...new Set(
      rawPayments
        .map((p) => p.paymentMethodId)
        .filter((x): x is string => Boolean(x)),
    ),
  ];
  if (ids.length === 0) return rawPayments;

  const all = await listPaymentMethods(c, true);
  const byId = new Map(all.map((m) => [m.id, m]));

  return rawPayments.map((p) => {
    if (!p.paymentMethodId) return p;
    const pm = byId.get(p.paymentMethodId);
    ensure(pm, "Forma de pagamento não encontrada.", 404);
    ensure(pm.active, `Forma de pagamento "${pm.name}" está inativa.`);
    ensure(
      pm.base_method === p.method,
      `Forma de pagamento "${pm.name}" incompatível com o tipo base informado.`,
    );
    const installments = pm.allows_installments
      ? Math.min(pm.max_installments, Math.max(1, p.installments ?? 1))
      : 1;
    const brand = p.brand as CardBrand | undefined;
    const rate = resolvePaymentRate(pm, brand, installments);
    const { feeCents, netCents } = calculatePaymentFee(
      p.amountCents,
      rate.feeBps,
      rate.fixedFeeCents,
    );
    const settlementDate = addDaysIsoDate(
      businessDateStr,
      rate.settlementDays,
    );
    const sefazTband = brand ? CARD_BRAND_SEFAZ_TBAND[brand] : undefined;
    const tpIntegra: "1" | "2" | undefined =
      p.tpIntegra ??
      (pm.integration_mode === "tef"
        ? "1"
        : pm.integration_mode === "pos" && pm.base_method === "cartao"
          ? "2"
          : undefined);

    return {
      ...p,
      paymentMethodId: pm.id,
      paymentMethodName: pm.name,
      paymentType: pm.payment_type,
      sefazTpag: pm.sefaz_tpag,
      ...(brand ? { brand, sefazTband } : {}),
      installments,
      feeBps: rate.feeBps,
      feeCents,
      netCents,
      settlementDate,
      ...(pm.destination_account_id
        ? { destinationAccountId: pm.destination_account_id }
        : {}),
      ...(p.acquirer || pm.acquirer
        ? { acquirer: p.acquirer || pm.acquirer }
        : {}),
      ...(p.acquirerCnpj || pm.acquirer_cnpj
        ? { acquirerCnpj: p.acquirerCnpj || pm.acquirer_cnpj }
        : {}),
      ...(tpIntegra ? { tpIntegra } : {}),
    };
  });
}

export async function handlePaymentMethods(
  repo: OperationRepository,
  _actor: Actor,
  command: PaymentMethodCommand,
) {
  const c = repo.client;
  switch (command.type) {
    case "paymentMethod.create": {
      const dup = await c.query(
        "SELECT 1 FROM payment_methods WHERE lower(trim(name)) = lower(trim($1))",
        [command.name],
      );
      ensure(
        !dup.rowCount,
        "Já existe uma forma de pagamento cadastrada com este nome.",
        409,
      );
      if (command.destinationAccountId) {
        const acc = (
          await c.query(
            "SELECT id, active FROM financial_accounts WHERE id=$1",
            [command.destinationAccountId],
          )
        ).rows[0];
        ensure(acc, "Conta bancária de destino não encontrada.", 404);
        ensure(acc.active, "Conta bancária de destino está inativa.");
      }

      const id = randomUUID();
      const baseMethod = baseMethodOfType(command.paymentType);
      const sefazTpag =
        command.sefazTpag ?? defaultSefazTpag(command.paymentType);
      const allowsInstallments = Boolean(command.allowsInstallments);
      const maxInstallments = allowsInstallments
        ? Math.max(1, command.maxInstallments ?? 6)
        : 1;

      await c.query(
        `INSERT INTO payment_methods (
           id, name, base_method, payment_type, sefaz_tpag, acquirer, acquirer_cnpj,
           destination_account_id, integration_mode, requires_reference,
           allows_installments, max_installments, default_fee_bps,
           default_fixed_fee_cents, default_settlement_days, sort_order
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          id,
          command.name,
          baseMethod,
          command.paymentType,
          sefazTpag,
          command.acquirer ?? "",
          command.acquirerCnpj ?? "",
          command.destinationAccountId ?? null,
          command.integrationMode ??
            (baseMethod === "cartao" || baseMethod === "pix" ? "pos" : "nenhum"),
          command.requiresReference ??
            (baseMethod === "cartao" || baseMethod === "pix"),
          allowsInstallments,
          maxInstallments,
          command.defaultFeeBps ?? 0,
          command.defaultFixedFeeCents ?? 0,
          command.defaultSettlementDays ?? 0,
          command.sortOrder ?? 100,
        ],
      );
      return { id };
    }

    case "paymentMethod.update": {
      const pm = (
        await c.query("SELECT * FROM payment_methods WHERE id=$1 FOR UPDATE", [
          command.paymentMethodId,
        ])
      ).rows[0];
      ensure(pm, "Forma de pagamento não encontrada.", 404);
      repo.version(pm, command.expectedVersion);

      const dup = await c.query(
        "SELECT 1 FROM payment_methods WHERE lower(trim(name)) = lower(trim($1)) AND id<>$2",
        [command.name, command.paymentMethodId],
      );
      ensure(
        !dup.rowCount,
        "Já existe outra forma de pagamento com este nome.",
        409,
      );
      if (command.destinationAccountId) {
        const acc = (
          await c.query(
            "SELECT id, active FROM financial_accounts WHERE id=$1",
            [command.destinationAccountId],
          )
        ).rows[0];
        ensure(acc, "Conta bancária de destino não encontrada.", 404);
      }

      const baseMethod = baseMethodOfType(command.paymentType);
      const maxInstallments = command.allowsInstallments
        ? Math.max(1, command.maxInstallments)
        : 1;

      await c.query(
        `UPDATE payment_methods
            SET name=$2, base_method=$3, payment_type=$4, sefaz_tpag=$5,
                acquirer=$6, acquirer_cnpj=$7, destination_account_id=$8,
                integration_mode=$9, requires_reference=$10,
                allows_installments=$11, max_installments=$12,
                default_fee_bps=$13, default_fixed_fee_cents=$14,
                default_settlement_days=$15, sort_order=$16, active=$17,
                version=version+1
          WHERE id=$1`,
        [
          command.paymentMethodId,
          command.name,
          baseMethod,
          command.paymentType,
          command.sefazTpag,
          command.acquirer ?? "",
          command.acquirerCnpj ?? "",
          command.destinationAccountId ?? null,
          command.integrationMode,
          command.requiresReference,
          command.allowsInstallments,
          maxInstallments,
          command.defaultFeeBps,
          command.defaultFixedFeeCents,
          command.defaultSettlementDays,
          command.sortOrder,
          command.active,
        ],
      );
      return { id: command.paymentMethodId };
    }

    case "paymentMethod.setRates": {
      const pm = (
        await c.query("SELECT * FROM payment_methods WHERE id=$1 FOR UPDATE", [
          command.paymentMethodId,
        ])
      ).rows[0];
      ensure(pm, "Forma de pagamento não encontrada.", 404);
      repo.version(pm, command.expectedVersion);

      // Valida sobreposição de faixas de parcelas na mesma bandeira
      for (let i = 0; i < command.rates.length; i++) {
        const a = command.rates[i];
        ensure(
          a.maxInstallments >= a.minInstallments,
          "Parcela máxima deve ser maior ou igual à parcela mínima.",
        );
        for (let j = i + 1; j < command.rates.length; j++) {
          const b = command.rates[j];
          if (
            a.brand === b.brand &&
            a.minInstallments <= b.maxInstallments &&
            b.minInstallments <= a.maxInstallments
          ) {
            ensure(
              false,
              `Faixas de parcelas sobrepostas para a bandeira ${a.brand}.`,
            );
          }
        }
      }

      await c.query(
        "DELETE FROM payment_method_rates WHERE payment_method_id=$1",
        [command.paymentMethodId],
      );
      for (const r of command.rates) {
        await c.query(
          `INSERT INTO payment_method_rates (
             id, payment_method_id, brand, sefaz_tband,
             min_installments, max_installments, fee_bps, fixed_fee_cents, settlement_days
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            randomUUID(),
            command.paymentMethodId,
            r.brand,
            CARD_BRAND_SEFAZ_TBAND[r.brand],
            r.minInstallments,
            r.maxInstallments,
            r.feeBps,
            r.fixedFeeCents ?? 0,
            r.settlementDays,
          ],
        );
      }
      await c.query(
        "UPDATE payment_methods SET version=version+1 WHERE id=$1",
        [command.paymentMethodId],
      );
      return { id: command.paymentMethodId, count: command.rates.length };
    }
  }
}
