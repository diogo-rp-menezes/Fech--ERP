import { randomUUID } from "node:crypto";
import { OperationRepository } from "../repositories/OperationRepository.js";
import {
  businessDate,
  ensure,
  totals,
  paymentTotals,
  type Actor,
} from "../../shared/domain.js";
import type { Command } from "../../shared/commands.js";
import { enrichSalePayments, listPaymentMethods } from "../services/paymentMethods.js";
import { recordBankTransaction } from "../services/banking.js";
import {
  createCardReceivablesForSale,
  reverseCardReceivablesForSale,
} from "../services/cardReceivables.js";
export async function handleSales(
  repo: OperationRepository,
  actor: Actor,
  command: Extract<
    Command,
    {
      type:
        | "customer.create"
        | "customer.update"
        | "sale.pay"
        | "sale.reverse"
        | "sale.compensate"
        | "credit.receive";
    }
  >,
): Promise<{ id: string; [key: string]: unknown }> {
  const c = repo.client;
  const id = randomUUID();
  switch (command.type) {
    case "customer.create":
      ensure(
        actor.role === "Gerente" || command.creditLimitCents === 0,
        "Somente gerente pode conceder limite de fiado.",
        403,
      );
      await c.query(
        "INSERT INTO customers(id,name,credit_limit_cents,phone,email,notes) VALUES($1,$2,$3,$4,$5,$6)",
        [
          id,
          command.name,
          command.creditLimitCents,
          command.phone ?? "",
          command.email ?? "",
          command.notes ?? "",
        ],
      );
      return { id };
    case "customer.update": {
      const customer = await repo.one("customers", command.customerId);
      repo.version(customer, command.expectedVersion);
      ensure(
        actor.role === "Gerente" ||
          (customer.credit_limit_cents === command.creditLimitCents &&
            customer.active === command.active),
        "Somente gerente altera limite ou situação do cliente.",
        403,
      );
      ensure(
        command.creditLimitCents >= customer.debt_cents,
        "Limite não pode ficar abaixo da dívida atual.",
      );
      if (!command.active) {
        ensure(
          customer.debt_cents === 0,
          "Cliente com dívida não pode ser inativado.",
        );
        ensure(
          !(
            await c.query(
              "SELECT 1 FROM orders WHERE customer_id=$1 AND status='aberta'",
              [customer.id],
            )
          ).rowCount,
          "Cliente vinculado a comanda aberta não pode ser inativado.",
        );
      }
      await c.query(
        "UPDATE customers SET name=$2,credit_limit_cents=$3,active=$4,phone=$5,email=$6,notes=$7,version=version+1 WHERE id=$1",
        [
          customer.id,
          command.name,
          command.creditLimitCents,
          command.active,
          command.phone ?? "",
          command.email ?? "",
          command.notes ?? "",
        ],
      );
      return { id: customer.id };
    }

    case "sale.pay": {
      const order = await repo.one("orders", command.orderId);
      repo.version(order, command.expectedVersion);
      ensure(
        order.status === "aberta" && order.items.length,
        "Comanda vazia ou encerrada.",
      );
      const shift = await repo.shift(command);
      const customerId = command.customerId ?? order.customer_id;
      if (customerId)
        ensure(
          (await repo.one("customers", customerId)).active,
          "Cliente inativo.",
        );
      const amounts = totals(
        order.items,
        command.discountCents,
        command.service,
      );
      // Se alguma linha vier vinculada a uma autorização TEF (PayGo), hidrata automaticamente
      // bandeira, parcelas, cAut, CNPJ da adquirente e tpIntegra="1".
      const hydratedPayments = [];
      const linkedTefIds: string[] = [];
      for (const p of command.payments) {
        if (!p.tefTransactionId) {
          hydratedPayments.push(p);
          continue;
        }
        const tx = (
          await c.query(
            "SELECT * FROM tef_transactions WHERE id=$1 FOR UPDATE",
            [p.tefTransactionId],
          )
        ).rows[0];
        ensure(tx, "Autorização TEF informada não foi encontrada.", 404);
        ensure(
          tx.status === "authorized_pending_confirm" ||
            tx.status === "confirmed",
          `Transação TEF não está autorizada (status: ${tx.status}).`,
          409,
        );
        ensure(
          !tx.sale_id,
          "Esta autorização TEF já foi vinculada a outra venda.",
          409,
        );
        ensure(
          Number(tx.amount_cents) === p.amountCents,
          "Valor da linha de pagamento diverge do valor autorizado no TEF.",
          409,
        );
        linkedTefIds.push(tx.id);
        hydratedPayments.push({
          ...p,
          ...(tx.card_brand ? { brand: tx.card_brand } : {}),
          installments: Number(tx.installments ?? p.installments ?? 1),
          ...(tx.auth_code ? { authCode: tx.auth_code } : {}),
          ...(tx.acquirer_name ? { acquirer: tx.acquirer_name } : {}),
          ...(tx.acquirer_cnpj ? { acquirerCnpj: tx.acquirer_cnpj } : {}),
          tpIntegra: "1" as const,
          reference:
            p.reference ||
            (tx.nsu_host
              ? `TEF NSU ${tx.nsu_host}`
              : tx.auth_code
                ? `TEF AUT ${tx.auth_code}`
                : "TEF"),
        });
      }
      const enrichedPayments = await enrichSalePayments(
        c,
        String(shift.business_date).slice(0, 10),
        hydratedPayments,
      );
      const payment = paymentTotals(amounts.totalCents, enrichedPayments);
      const credit =
        enrichedPayments.find((p) => p.method === "fiado")?.amountCents ?? 0;
      if (credit) {
        ensure(customerId, "Identifique o cliente para fiado.");
        const customer = await repo.one("customers", customerId);
        ensure(
          customer.debt_cents + credit <= customer.credit_limit_cents,
          "Limite de fiado excedido.",
        );
        await c.query(
          "UPDATE customers SET debt_cents=debt_cents+$2,version=version+1 WHERE id=$1",
          [customer.id, credit],
        );
      }
      await c.query(
        `INSERT INTO sales(id,order_id,shift_id,customer_id,business_date,snapshot,payments,total_cents,cash_cents,change_cents,credit_cents,credit_remaining_cents)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)`,
        [
          id,
          order.id,
          shift.id,
          customerId,
          shift.business_date,
          JSON.stringify({
            items: order.items,
            tableNumber: order.table_number,
            orderNumber: order.order_number,
            guestName: order.guest_name,
            customerId,
            ...amounts,
          }),
          JSON.stringify(enrichedPayments),
          amounts.totalCents,
          payment.cashCents,
          payment.changeCents,
          credit,
        ],
      );
      if (linkedTefIds.length > 0) {
        await c.query(
          `UPDATE tef_transactions
              SET sale_id=$2,
                  order_id=COALESCE(order_id, $3),
                  shift_id=COALESCE(shift_id, $4),
                  updated_at=now()
            WHERE id = ANY($1::uuid[])`,
          [linkedTefIds, id, order.id, shift.id],
        );
      }
      if (payment.cashCents)
        await repo.cash(
          shift.id,
          payment.cashCents,
          "venda",
          "Recebimento líquido de troco",
          id,
        );
      // Crédito automático em conta bancária para PIX D+0 vinculado a uma conta
      for (const p of enrichedPayments) {
        if (
          p.method === "pix" &&
          p.destinationAccountId &&
          p.settlementDate === String(shift.business_date).slice(0, 10)
        ) {
          const creditAmount = p.netCents ?? p.amountCents;
          if (creditAmount > 0) {
            await recordBankTransaction(c, {
              accountId: p.destinationAccountId,
              transactionDate: String(shift.business_date).slice(0, 10),
              amountCents: creditAmount,
              kind: "venda_pix",
              description: `Venda PIX · Comanda #${order.order_number}`,
              reference: p.reference ?? "",
              shiftId: shift.id,
              actorId: actor.id,
            });
          }
        }
      }
      // Gera recebíveis de cartão (1 ou N parcelas) automaticamente
      await createCardReceivablesForSale(
        c,
        id,
        String(shift.business_date).slice(0, 10),
        enrichedPayments,
      );
      await c.query(
        "UPDATE orders SET status='paga',discount_cents=$2,service=$3,customer_id=$4,version=version+1 WHERE id=$1",
        [order.id, command.discountCents, command.service, customerId],
      );
      await repo.touchShift(shift.id);
      return { id, ...amounts, ...payment };
    }

    case "sale.reverse":
    case "sale.compensate": {
      const sale = await repo.one("sales", command.saleId);
      ensure(!sale.reversed_at, "Venda já estornada.", 409);
      const shift = await repo.shift(command);
      const isSameShift = shift.id === sale.shift_id;
      const creditReceivedCents =
        sale.credit_cents - sale.credit_remaining_cents;

      if (command.type === "sale.reverse") {
        ensure(
          isSameShift,
          "Estorno financeiro exige o turno original aberto.",
        );
        ensure(
          creditReceivedCents === 0,
          "Fiado já recebido exige revisão financeira antes do estorno.",
        );
      } else {
        ensure(
          !isSameShift || creditReceivedCents > 0,
          "Use o estorno normal enquanto o turno original estiver aberto e sem fiado recebido.",
        );
      }
      ensure(
        !(
          await c.query(
            "SELECT 1 FROM fiscal_documents WHERE sale_id=$1 AND status<>'cancelado_no_emissor'",
            [sale.id],
          )
        ).rowCount,
        "Documento vinculado: resolva o cancelamento no emissor e a revisão antes do estorno.",
      );
      if (command.type === "sale.compensate" && creditReceivedCents > 0) {
        ensure(
          command.creditRefundMethod,
          "Informe a forma de restituição do fiado já recebido.",
        );
      }
      const cashRefundForCredit =
        command.type === "sale.compensate" &&
        creditReceivedCents > 0 &&
        command.creditRefundMethod === "dinheiro"
          ? creditReceivedCents
          : 0;
      const totalCashOutCents = sale.cash_cents + cashRefundForCredit;
      ensure(
        (await repo.expectedCash(shift.id)) >= totalCashOutCents,
        "Gaveta insuficiente para restituição.",
      );
      const external = sale.payments.some((p: { method: string }) =>
        ["pix", "cartao"].includes(p.method),
      );
      const needsExternalCreditRefund =
        command.type === "sale.compensate" &&
        creditReceivedCents > 0 &&
        command.creditRefundMethod === "externo";
      ensure(
        (!external && !needsExternalCreditRefund) ||
          (command.externalRefundReference?.trim().length ?? 0) >= 5,
        "Registre a referência da restituição confirmada no banco/maquininha.",
      );
      if (command.returnStock) {
        await repo.checkPhysicalReturn(sale.order_id);
        await repo.restoreStock(sale.order_id, command.reason);
      }
      if (sale.credit_remaining_cents > 0)
        await c.query(
          "UPDATE customers SET debt_cents=debt_cents-$2,version=version+1 WHERE id=$1",
          [sale.customer_id, sale.credit_remaining_cents],
        );
      await reverseCardReceivablesForSale(c, sale.id);
      // Estorna crédito bancário automático de PIX D+0 da venda estornada
      for (const p of (sale.payments ?? []) as Array<{
        method?: string;
        amountCents?: number;
        netCents?: number;
        destinationAccountId?: string;
      }>) {
        if (p.method === "pix" && p.destinationAccountId) {
          const revAmt = Number(p.netCents ?? p.amountCents ?? 0);
          if (revAmt > 0) {
            await recordBankTransaction(c, {
              accountId: p.destinationAccountId,
              transactionDate: String(shift.business_date).slice(0, 10),
              amountCents: -revAmt,
              kind: "estorno_pagamento",
              description: `Estorno venda PIX: ${command.reason}`,
              reference: command.externalRefundReference ?? "",
              shiftId: shift.id,
              actorId: actor.id,
              allowInactive: true,
            });
          }
        }
      }
      await c.query(
        "UPDATE sales SET reversed_at=now(),reversal_reason=$2,credit_remaining_cents=0,external_refund_reference=$3 WHERE id=$1",
        [sale.id, command.reason, command.externalRefundReference ?? null],
      );
      if (totalCashOutCents > 0)
        await repo.cash(
          shift.id,
          -totalCashOutCents,
          "estorno",
          command.reason,
          sale.id,
        );
      if (command.type === "sale.compensate") {
        const adjustmentId = randomUUID();
        const kind =
          creditReceivedCents > 0
            ? "estorno_com_fiado_recebido"
            : "estorno_pos_fechamento";
        await c.query(
          `INSERT INTO sale_adjustments
            (id,sale_id,original_shift_id,adjustment_shift_id,business_date,kind,cash_refund_cents,credit_cancelled_cents,credit_refunded_cents,credit_refund_method,external_refund_reference,return_stock,reason,actor_id,command_id)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,NULLIF(current_setting('fecho.command_id',true),'')::uuid)`,
          [
            adjustmentId,
            sale.id,
            sale.shift_id,
            shift.id,
            shift.business_date,
            kind,
            totalCashOutCents,
            sale.credit_remaining_cents,
            creditReceivedCents,
            creditReceivedCents > 0 ? (command.creditRefundMethod ?? null) : null,
            command.externalRefundReference ?? null,
            command.returnStock,
            command.reason,
            actor.id,
          ],
        );
      }
      await c.query(
        "UPDATE tickets SET status='cancelado',version=version+1,updated_at=now() WHERE order_id=$1 AND status NOT IN ('entregue','cancelado')",
        [sale.order_id],
      );
      await repo.touchShift(shift.id);
      return {
        id: sale.id,
        externalRefundRequired: false,
        totalCashOutCents,
        creditCancelledCents: sale.credit_remaining_cents,
        creditRefundedCents: creditReceivedCents,
      };
    }

    case "credit.receive": {
      const customer = await repo.one("customers", command.customerId);
      repo.version(customer, command.expectedVersion);
      ensure(
        command.amountCents <= customer.debt_cents,
        "Recebimento excede a dívida.",
      );
      ensure(
        !(command.toCashDrawer && command.financialAccountId),
        "Escolha apenas um destino: gaveta do caixa ou conta financeira.",
      );

      // Retaguarda: quando há financialAccountId (ou cartão sem turno), não exige caixa aberto
      const useDrawer =
        command.toCashDrawer === true ||
        (!command.financialAccountId &&
          (Boolean(command.shiftId) || command.method === "dinheiro"));

      const shift = useDrawer ? await repo.shift(command) : null;
      const receiveDate =
        command.receivedDate ??
        (shift
          ? String(shift.business_date).slice(0, 10)
          : businessDate(new Date()));

      paymentTotals(command.amountCents, [
        {
          method: command.method,
          amountCents: command.amountCents,
          reference: command.reference,
        },
      ]);

      let bankAccountId: string | null = command.financialAccountId ?? null;
      let bankTransactionId: string | null = null;

      if (command.method === "dinheiro" && !useDrawer) {
        ensure(
          bankAccountId,
          "Selecione a conta/cofre de destino ou a gaveta do caixa aberto.",
        );
        const res = await recordBankTransaction(c, {
          accountId: bankAccountId,
          transactionDate: receiveDate,
          amountCents: command.amountCents,
          kind: "deposito_caixa",
          description: `Recebimento de fiado em dinheiro — ${customer.name}`,
          reference: command.reference ?? "",
          actorId: actor.id,
        });
        bankTransactionId = res.transactionId;
      } else if (command.method === "pix") {
        if (!bankAccountId) {
          const pms = await listPaymentMethods(c, false);
          bankAccountId =
            pms.find((m) => m.payment_type === "pix" && m.destination_account_id)
              ?.destination_account_id ?? null;
        }
        if (bankAccountId) {
          const res = await recordBankTransaction(c, {
            accountId: bankAccountId,
            transactionDate: receiveDate,
            amountCents: command.amountCents,
            kind: "venda_pix",
            description: `Recebimento de fiado via PIX — ${customer.name}`,
            reference: command.reference ?? "",
            shiftId: shift?.id ?? null,
            actorId: actor.id,
          });
          bankTransactionId = res.transactionId;
        }
      }

      let remaining = command.amountCents;
      await c.query(
        `INSERT INTO credit_receipts(
           id, customer_id, shift_id, business_date, amount_cents, method,
           reference, financial_account_id, bank_transaction_id
         ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          id,
          customer.id,
          shift?.id ?? null,
          receiveDate,
          command.amountCents,
          command.method,
          command.reference,
          bankAccountId,
          bankTransactionId,
        ],
      );
      const sales = (
        await c.query(
          "SELECT * FROM sales WHERE customer_id=$1 AND credit_remaining_cents>0 AND reversed_at IS NULL ORDER BY created_at,id FOR UPDATE",
          [customer.id],
        )
      ).rows;
      let firstAllocatedSaleId: string | null = null;
      for (const sale of sales) {
        const part = Math.min(remaining, sale.credit_remaining_cents);
        if (!part) break;
        if (!firstAllocatedSaleId) firstAllocatedSaleId = String(sale.id);
        await c.query(
          "UPDATE sales SET credit_remaining_cents=credit_remaining_cents-$2 WHERE id=$1",
          [sale.id, part],
        );
        remaining -= part;
        await c.query(
          "INSERT INTO credit_allocations(receipt_id,sale_id,amount_cents) VALUES($1,$2,$3)",
          [id, sale.id, part],
        );
      }
      ensure(
        remaining === 0,
        "Dívida sem origem em vendas: revisão necessária.",
      );
      await c.query(
        "UPDATE customers SET debt_cents=debt_cents-$2,version=version+1 WHERE id=$1",
        [customer.id, command.amountCents],
      );
      if (command.method === "dinheiro" && shift) {
        await repo.cash(
          shift.id,
          command.amountCents,
          "recebimento_fiado",
          "Recebimento de fiado",
        );
      } else if (command.method === "cartao" && firstAllocatedSaleId) {
        const pms = await listPaymentMethods(c, false);
        const cardPm = pms.find((m) => m.base_method === "cartao");
        const enriched = await enrichSalePayments(c, receiveDate, [
          {
            method: "cartao",
            amountCents: command.amountCents,
            reference: command.reference,
            ...(cardPm ? { paymentMethodId: cardPm.id } : {}),
            ...(bankAccountId ? { destinationAccountId: bankAccountId } : {}),
          },
        ]);
        if (bankAccountId && enriched[0]) {
          enriched[0].destinationAccountId = bankAccountId;
        }
        await createCardReceivablesForSale(
          c,
          firstAllocatedSaleId,
          receiveDate,
          enriched,
        );
      }
      if (shift) await repo.touchShift(shift.id);
      return { id, bankTransactionId };
    }
  }
}
