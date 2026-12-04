import type { Role } from "./domain.js";
import type { Ticket } from "./views.js";
export const stages = ["fila", "preparo", "pronto"] as const;
export const stageTitles = {
  fila: "Na fila",
  preparo: "Em preparo",
  pronto: "Pronto para servir",
};
export const ticketActions = {
  fila: "Iniciar preparo",
  preparo: "Marcar pronto",
  pronto: "Confirmar entrega",
};
export const nextStage = {
  fila: "preparo",
  preparo: "pronto",
  pronto: "entregue",
} as const;
export type TicketSelection = { stage: Ticket["status"]; id: string | null };
export function canAdvanceTicket(role: Role, stage: Ticket["status"]) {
  return (
    role === "Gerente" ||
    (role === "Cozinha" && stage !== "pronto") ||
    (role === "Garçom" && stage === "pronto")
  );
}
export function navigateTickets(
  tickets: Ticket[],
  selection: TicketSelection,
  key: string,
): TicketSelection {
  const current = tickets.find((t) => t.id === selection.id);
  const stage = current?.status ?? selection.stage;
  const column = tickets.filter((t) => t.status === stage);
  const index = column.findIndex((t) => t.id === selection.id);
  if (key === "ArrowLeft" || key === "ArrowRight") {
    const target =
      stages[
        Math.max(
          0,
          Math.min(2, stages.indexOf(stage) + (key === "ArrowLeft" ? -1 : 1)),
        )
      ];
    if (target === stage) return { stage, id: current?.id ?? null };
    const candidates = tickets.filter((t) => t.status === target);
    return {
      stage: target,
      id:
        candidates[Math.min(Math.max(index, 0), candidates.length - 1)]?.id ??
        null,
    };
  }
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) return selection;
  const targetIndex =
    key === "Home"
      ? 0
      : key === "End"
        ? column.length - 1
        : index < 0
          ? 0
          : Math.max(
              0,
              Math.min(
                column.length - 1,
                index + (key === "ArrowDown" ? 1 : -1),
              ),
            );
  return { stage, id: column[targetIndex]?.id ?? null };
}
