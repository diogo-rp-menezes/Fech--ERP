import { escapeLiteral, escapeIdentifier } from "pg";
import { ensure } from "../../shared/domain.js";
import { Database } from "./Database.js";
export async function provisionRuntimeRole(
  db: Database,
  password: string,
  roleName = "fecho_app",
) {
  ensure(
    password.length >= 20,
    "Senha de execução deve ter pelo menos 20 caracteres.",
  );
  ensure(
    /^fecho_app(?:_[a-f0-9]{32})?$/.test(roleName),
    "Nome de papel inválido.",
  );
  const role = escapeIdentifier(roleName);
  await db.transaction(async (c) => {
    ensure(
      !(await c.query("SELECT 1 FROM pg_roles WHERE rolname=$1", [roleName]))
        .rowCount,
      "Papel já existe. Rotação exige procedimento administrativo explícito.",
    );
    await c.query(
      "CREATE ROLE " + role + " LOGIN PASSWORD " + escapeLiteral(password),
    );
    await c.query(
      "GRANT CONNECT ON DATABASE " +
        (await c.query("SELECT quote_ident(current_database()) AS name"))
          .rows[0].name +
        " TO " +
        role,
    );
    await c.query("GRANT USAGE ON SCHEMA public TO " + role);
    await c.query("GRANT SELECT ON ALL TABLES IN SCHEMA public TO " + role);
    await c.query(
      "GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO " + role,
    );
    await c.query(
      "GRANT INSERT ON users,terminals,sessions,login_attempts,products,recipe_components,customers,shifts,orders,tickets,sales,cash_movements,stock_movements,credit_receipts,credit_allocations,fiscal_documents,audit,commands,events TO " +
        role,
    );
    const fiscalTrials = await c.query(
      `SELECT to_regclass('public.fiscal_classification_trials') AS trials,
              to_regclass('public.fiscal_supplier_item_reviews') AS reviews,
              to_regclass('public.fiscal_product_profiles') AS profiles`,
    );
    if (fiscalTrials.rows[0].trials)
      await c.query("GRANT INSERT ON fiscal_classification_trials TO " + role);
    if (fiscalTrials.rows[0].reviews) {
      await c.query("GRANT INSERT ON fiscal_supplier_item_reviews TO " + role);
      await c.query(
        "GRANT UPDATE (ended_at) ON fiscal_supplier_item_reviews TO " + role,
      );
    }
    if (fiscalTrials.rows[0].profiles) {
      await c.query(
        "GRANT INSERT ON fiscal_product_profiles,fiscal_purchases,fiscal_purchase_lines,fiscal_purchase_line_reviews,fiscal_ncm_snapshots TO " +
          role,
      );
      const hasCancelCol = await c.query(
        `SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='fiscal_purchases' AND column_name='cancelled_at'`,
      );
      if (hasCancelCol.rowCount) {
        await c.query(
          "GRANT UPDATE (cancelled_at, cancel_reason, cancelled_by) ON fiscal_purchases TO " +
            role,
        );
      }
    }
    if (
      (await c.query("SELECT to_regclass('public.integration_jobs') AS name"))
        .rows[0].name
    )
      await c.query("GRANT INSERT,UPDATE ON integration_jobs TO " + role);
    if (
      (
        await c.query(
          "SELECT to_regclass('public.fiscal_purchase_receipts') AS name",
        )
      ).rows[0].name
    )
      await c.query("GRANT INSERT ON fiscal_purchase_receipts TO " + role);
    if (
      (await c.query("SELECT to_regclass('public.sale_adjustments') AS name"))
        .rows[0].name
    )
      await c.query("GRANT INSERT ON sale_adjustments TO " + role);
    if (
      (
        await c.query(
          "SELECT to_regclass('public.fiscal_issuer_config') AS name",
        )
      ).rows[0].name
    )
      await c.query(
        "GRANT INSERT,UPDATE ON fiscal_issuer_config,fiscal_nfce_emissions TO " +
          role,
      );
    if (
      (
        await c.query(
          "SELECT to_regclass('public.fiscal_nfce_inutilizations') AS name",
        )
      ).rows[0].name
    )
      await c.query(
        "GRANT INSERT,UPDATE ON fiscal_nfce_inutilizations TO " + role,
      );
    if (
      (await c.query("SELECT to_regclass('public.shift_conferences') AS name"))
        .rows[0].name
    )
      await c.query("GRANT INSERT ON shift_conferences TO " + role);
    if (
      (await c.query("SELECT to_regclass('public.inventory_counts') AS name"))
        .rows[0].name
    )
      await c.query("GRANT INSERT,UPDATE ON inventory_counts TO " + role);
    if (
      (await c.query("SELECT to_regclass('public.payables') AS name")).rows[0]
        .name
    )
      await c.query(
        "GRANT INSERT,UPDATE ON suppliers,payables,payable_payments TO " + role,
      );
    if (
      (await c.query("SELECT to_regclass('public.production_orders') AS name"))
        .rows[0].name
    ) {
      await c.query(
        "GRANT INSERT ON production_orders,production_consumptions TO " + role,
      );
      await c.query("GRANT UPDATE ON production_orders TO " + role);
      await c.query(
        "GRANT UPDATE (reversal_stock_movement_id) ON production_consumptions TO " +
          role,
      );
    }
    if (
      (await c.query("SELECT to_regclass('public.product_barcodes') AS name"))
        .rows[0].name
    ) {
      await c.query(
        "GRANT SELECT,INSERT,UPDATE,DELETE ON product_barcodes TO " + role,
      );
    }
    if (
      (
        await c.query(
          "SELECT to_regclass('public.financial_accounts') AS name",
        )
      ).rows[0].name
    ) {
      await c.query(
        "GRANT SELECT,INSERT,UPDATE ON financial_accounts,bank_transactions TO " +
          role,
      );
    }
    if (
      (
        await c.query(
          "SELECT to_regclass('public.payment_methods') AS name",
        )
      ).rows[0].name
    ) {
      await c.query(
        "GRANT SELECT,INSERT,UPDATE,DELETE ON payment_methods,payment_method_rates TO " +
          role,
      );
    }
    if (
      (
        await c.query(
          "SELECT to_regclass('public.card_receivables') AS name",
        )
      ).rows[0].name
    ) {
      await c.query(
        "GRANT SELECT,INSERT,UPDATE ON card_receivables TO " + role,
      );
    }
    if (
      (
        await c.query(
          "SELECT to_regclass('public.bank_statements') AS name",
        )
      ).rows[0].name
    ) {
      await c.query(
        "GRANT SELECT,INSERT,UPDATE ON bank_statements,bank_statement_lines TO " +
          role,
      );
    }
    if (
      (await c.query("SELECT to_regclass('public.rbac_roles') AS name"))
        .rows[0].name
    ) {
      await c.query(
        "GRANT SELECT,INSERT,UPDATE,DELETE ON rbac_roles TO " + role,
      );
    }
    if (
      (await c.query("SELECT to_regclass('public.tef_configs') AS name"))
        .rows[0].name
    ) {
      await c.query(
        "GRANT SELECT,INSERT,UPDATE ON tef_configs,tef_transactions TO " + role,
      );
    }
    await c.query(
      "GRANT UPDATE ON site,users,terminals,login_attempts,products,customers,shifts,orders,tickets,sales,fiscal_documents TO " +
        role,
    );
    await c.query(
      "GRANT DELETE ON sessions,login_attempts,recipe_components TO " + role,
    );
  });
}
