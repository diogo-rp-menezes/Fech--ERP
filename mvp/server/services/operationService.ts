import { handleCatalog } from "../modules/catalog.js";
import { handleOrders } from "../modules/orders.js";
import { handleCash } from "../modules/cash.js";
import { handleSales } from "../modules/sales.js";
import { handleFiscal } from "../modules/fiscal.js";
import { handleAccess } from "../modules/access.js";
import { Database } from "../repositories/Database.js";
import { OperationRepository } from "../repositories/OperationRepository.js";
import { ensure, type Actor, type Role } from "../../shared/domain.js";
import type { Command, Envelope } from "../../shared/commands.js";
import { digest } from "./authService.js";
import { saveClassificationTrial } from "./fiscalClassification.js";
import { handleSupplierReview } from "./supplierFiscalReview.js";
import { saveFiscalProduct } from "./fiscalProductProfiles.js";
import { handleFiscalPurchase } from "./fiscalPurchases.js";
import type { Config } from "../config.js";
import { handleInventory } from "./inventory.js";
import { handlePayables } from "./payables.js";
import { handleProduction } from "./production.js";
import { handleBanking } from "./banking.js";
import { handlePaymentMethods } from "./paymentMethods.js";
import { handleCardReceivables } from "./cardReceivables.js";
import { handleBankReconciliation } from "./bankReconciliation.js";
const trainingCommands = [
  "catalog.seedDemo",
  "fiscal.classificationTrial",
  "fiscal.supplierReviewRecord",
  "fiscal.supplierReviewEnd",
];
const fiscalCommands: Record<string, Role[]> = {
  "fiscal.productDraft": ["Gerente", "Contador"],
  "fiscal.productApprove": ["Gerente", "Contador"],
  "fiscal.purchaseImport": ["Gerente", "Contador"],
  "fiscal.purchaseReview": ["Gerente", "Contador"],
  "fiscal.purchaseReceive": ["Gerente"],
  "fiscal.purchaseCancel": ["Gerente"],
};
const permissions: Record<string, Role[]> = {
  ...fiscalCommands,
  "order.open": ["Gerente", "Caixa", "Garçom"],
  "order.name": ["Gerente", "Caixa", "Garçom"],
  "order.send": ["Gerente", "Caixa", "Garçom"],
  "ticket.advance": ["Gerente", "Cozinha", "Garçom"],
  "shift.open": ["Gerente", "Caixa"],
  "shift.close": ["Gerente", "Caixa"],
  "cash.move": ["Gerente", "Caixa"],
  "sale.pay": ["Gerente", "Caixa"],
  "credit.receive": ["Gerente", "Caixa"],
  "customer.create": ["Gerente", "Caixa"],
  "customer.update": ["Gerente", "Caixa"],
  "order.customer": ["Gerente", "Caixa"],
  "payable.pay": ["Gerente", "Caixa"],
  "production.create": ["Gerente", "Cozinha"],
  "production.complete": ["Gerente", "Cozinha"],
  "production.cancel": ["Gerente", "Cozinha"],
};
export class OperationService {
  constructor(
    private db: Database,
    private environment: Config["FECHO_ENVIRONMENT"] = "operation",
  ) {}
  async execute(actor: Actor, envelope: Envelope) {
    const command = envelope.command;
    ensure(
      !trainingCommands.includes(command.type) ||
        this.environment === "training",
      "Esta função está disponível no treinamento.",
      404,
    );
    ensure(
      !Object.hasOwn(fiscalCommands, command.type) ||
        this.environment === "operation",
      "Esta função está disponível na operação da loja.",
      404,
    );
    ensure(
      (permissions[command.type] ?? ["Gerente"]).includes(actor.role),
      "Perfil sem permissão para esta ação.",
      403,
    );
    const fingerprint = digest(JSON.stringify(command));
    return this.db.transaction(async (c) => {
      // Revalida a identidade sob o mesmo bloqueio das operações e desativações.
      const current = (
        await c.query("SELECT active,role FROM users WHERE id=$1", [actor.id])
      ).rows[0];
      ensure(
        current?.active && current.role === actor.role,
        "Acesso alterado. Entre novamente.",
        401,
      );
      const previous = (
        await c.query("SELECT * FROM commands WHERE id=$1", [
          envelope.commandId,
        ])
      ).rows[0];
      if (previous) {
        ensure(
          previous.actor_id === actor.id &&
            previous.fingerprint === fingerprint,
          "Identificador já usado para outra operação.",
          409,
        );
        return previous.result;
      }
      await c.query(
        "SELECT set_config('fecho.command_id',$1,true),set_config('fecho.actor_id',$2,true)",
        [envelope.commandId, actor.id],
      );
      const result = await this.apply(
        new OperationRepository(c),
        actor,
        command,
      );
      await c.query(
        "INSERT INTO commands(id,actor_id,fingerprint,result) VALUES($1,$2,$3,$4)",
        [envelope.commandId, actor.id, fingerprint, JSON.stringify(result)],
      );
      // Dados de credenciais/XML não são copiados para auditoria nem para eventos.
      const detail =
        command.type === "fiscal.import"
          ? {
              type: command.type,
              saleId: command.saleId,
              basis: command.basis ?? "conta",
            }
          : command.type === "fiscal.classificationTrial"
            ? {
                type: command.type,
                productId: command.input.productId,
                fingerprint: command.fingerprint,
              }
            : command.type === "fiscal.purchaseImport"
              ? { type: command.type, key: result.key }
              : command;
      await c.query(
        "INSERT INTO audit(actor_id,command_id,action,entity_id,detail) VALUES($1,$2,$3,$4,$5)",
        [
          actor.id,
          envelope.commandId,
          command.type,
          result.id ?? null,
          JSON.stringify(detail),
        ],
      );
      await c.query("INSERT INTO events(command_id) VALUES($1)", [
        envelope.commandId,
      ]);
      return result;
    });
  }
  private async apply(
    repo: OperationRepository,
    actor: Actor,
    command: Command,
  ): Promise<{ id: string; [key: string]: unknown }> {
    switch (command.type) {
      case "inventory.start":
      case "inventory.record":
      case "inventory.apply":
      case "inventory.cancel":
        return handleInventory(repo, actor, command);
      case "catalog.import":
      case "catalog.seedDemo":
      case "product.create":
      case "product.update":
      case "product.merge":
      case "recipe.set":
      case "stock.adjust":
        return handleCatalog(repo, actor, command);
      case "order.open":
      case "order.name":
      case "order.customer":
      case "order.send":
      case "order.cancel":
      case "ticket.advance":
        return handleOrders(repo, actor, command);
      case "shift.open":
      case "cash.move":
      case "shift.close":
        return handleCash(repo, actor, command);
      case "customer.create":
      case "customer.update":
      case "sale.pay":
      case "sale.reverse":
      case "sale.compensate":
      case "credit.receive":
        return handleSales(repo, actor, command);
      case "fiscal.import":
      case "fiscal.review":
      case "fiscal.cancelExternal":
        return handleFiscal(repo, actor, command);
      case "fiscal.classificationTrial":
        return saveClassificationTrial(
          repo.client,
          actor,
          command.input,
          command.fingerprint,
        );
      case "fiscal.supplierReviewRecord":
      case "fiscal.supplierReviewEnd":
        return handleSupplierReview(repo.client, actor, command);
      case "fiscal.productDraft":
      case "fiscal.productApprove":
        return saveFiscalProduct(repo.client, actor, command);
      case "fiscal.purchaseImport":
      case "fiscal.purchaseReview":
      case "fiscal.purchaseReceive":
      case "fiscal.purchaseCancel":
        return handleFiscalPurchase(repo.client, actor, command, repo);
      case "site.configure":
      case "user.active":
        return handleAccess(repo, actor, command);
      case "supplier.create":
      case "supplier.update":
      case "payable.create":
      case "payable.update":
      case "payable.pay":
      case "payable.reversePayment":
      case "payable.cancel":
      case "payable.importFromPurchase":
        return handlePayables(repo, actor, command);
      case "production.create":
      case "production.complete":
      case "production.cancel":
      case "production.reverse":
        return handleProduction(repo, actor, command);
      case "account.create":
      case "account.update":
      case "account.transaction":
      case "account.transfer":
        return handleBanking(repo, actor, command);
      case "paymentMethod.create":
      case "paymentMethod.update":
      case "paymentMethod.setRates":
        return handlePaymentMethods(repo, actor, command);
      case "receivable.settleBatch":
        return handleCardReceivables(repo, actor, command);
      case "reconciliation.matchTransaction":
      case "reconciliation.createTransaction":
      case "reconciliation.settlePayable":
      case "reconciliation.settleReceivables":
      case "reconciliation.ignoreLine":
        return handleBankReconciliation(repo, actor, command);
    }
  }
}
