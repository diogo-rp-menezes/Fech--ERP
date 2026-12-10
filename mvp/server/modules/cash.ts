import { randomUUID } from "node:crypto";
import { OperationRepository } from "../repositories/OperationRepository.js";
import { ensure, businessDate, type Actor } from "../../shared/domain.js";
import type { Command } from "../../shared/commands.js";
import {
  findActiveVaultAccountId,
  recordBankTransaction,
} from "../services/banking.js";
export async function handleCash(
  repo: OperationRepository,
  actor: Actor,
  command: Extract<
    Command,
    { type: "shift.open" | "cash.move" | "shift.close" }
  >,
): Promise<{ id: string; [key: string]: unknown }> {
  const c = repo.client;
  const id = randomUUID();
  switch (command.type) {
    case "shift.open": {
      ensure(
        !(await c.query("SELECT 1 FROM shifts WHERE closed_at IS NULL"))
          .rowCount,
        "Já existe caixa aberto.",
        409,
      );
      const previous = (
        await c.query(
          "SELECT * FROM shifts WHERE closed_at IS NOT NULL ORDER BY closed_at DESC,id DESC LIMIT 1 FOR UPDATE",
        )
      ).rows[0];
      ensure(
        (previous?.id ?? undefined) === command.previousShiftId,
        "A passagem anterior mudou. Atualize e confira o fundo antes de abrir.",
        409,
      );
      const expected = previous?.retained_cents ?? null;
      const difference =
        expected === null ? null : command.openingCents - expected;
      if (previous && difference !== 0)
        ensure(
          (command.openingReason ?? "").trim().length >= 5,
          expected === null
            ? "Justifique o fundo inicial: o fechamento anterior não registrou fundo retido."
            : "Justifique a diferença no fundo recebido.",
        );
      await c.query(
        "INSERT INTO shifts(id,operator_id,business_date,opening_cents,previous_shift_id,expected_opening_cents,opening_difference_cents,opening_reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
        [
          id,
          actor.id,
          businessDate(new Date()),
          command.openingCents,
          previous?.id ?? null,
          expected,
          difference,
          command.openingReason ?? "",
        ],
      );
      return { id };
    }

    case "cash.move": {
      const shift = await repo.shift(command);
      const value = command.amountCents * (command.kind === "sangria" ? -1 : 1);
      ensure(
        (await repo.expectedCash(shift.id)) + value >= 0,
        "Gaveta insuficiente.",
      );
      await repo.cash(shift.id, value, command.kind, command.reason);
      // Sangria entra no Cofre da Loja; Suprimento sai do Cofre da Loja
      const vaultId = await findActiveVaultAccountId(c);
      if (vaultId) {
        const vaultDelta =
          command.kind === "sangria"
            ? command.amountCents
            : -command.amountCents;
        const vaultDesc =
          command.kind === "sangria"
            ? `Sangria do caixa: ${command.reason}`
            : `Suprimento para o caixa: ${command.reason}`;
        await recordBankTransaction(c, {
          accountId: vaultId,
          transactionDate: String(shift.business_date).slice(0, 10),
          amountCents: vaultDelta,
          kind: "deposito_caixa",
          description: vaultDesc,
          shiftId: shift.id,
          actorId: actor.id,
        });
      }
      await repo.touchShift(shift.id);
      return { id: shift.id };
    }

    case "shift.close": {
      const shift = await repo.one("shifts", command.shiftId);
      repo.version(shift, command.expectedVersion);
      ensure(!shift.closed_at, "Caixa já fechado.");
      const expected = await repo.expectedCash(shift.id);
      const difference = command.countedCents - expected;
      const retained = command.retainedCents ?? 0;
      ensure(
        retained <= command.countedCents,
        "O fundo retido não pode exceder o dinheiro contado.",
      );
      ensure(
        !difference || command.reason.trim().length >= 5,
        "Justifique a diferença de caixa.",
      );
      const remittedCents = command.countedCents - retained;
      await c.query(
        "UPDATE shifts SET closed_at=now(),counted_cents=$2,expected_cents=$3,difference_cents=$4,reason=$5,handover=$6,retained_cents=$7,remitted_cents=$8,version=version+1 WHERE id=$1",
        [
          shift.id,
          command.countedCents,
          expected,
          difference,
          command.reason,
          command.handover,
          retained,
          remittedCents,
        ],
      );
      // Valor recolhido no fechamento entra automaticamente no Cofre da Loja
      if (remittedCents > 0) {
        const vaultId = await findActiveVaultAccountId(c);
        if (vaultId) {
          const shiftDate = String(shift.business_date).slice(0, 10);
          const [yyyy, mm, dd] = shiftDate.split("-");
          const shiftDateBr =
            yyyy && mm && dd ? `${dd}/${mm}/${yyyy}` : shiftDate;
          await recordBankTransaction(c, {
            accountId: vaultId,
            transactionDate: shiftDate,
            amountCents: remittedCents,
            kind: "deposito_caixa",
            description: `Recolhimento no fechamento de caixa (${shiftDateBr})`,
            shiftId: shift.id,
            actorId: actor.id,
          });
        }
      }
      return {
        id: shift.id,
        expectedCents: expected,
        differenceCents: difference,
        retainedCents: retained,
        remittedCents,
      };
    }
  }
}
