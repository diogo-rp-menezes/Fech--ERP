export type InventoryClock = {
  wall: number;
  monotonic: number;
  offset: number;
};

export function inventoryClock(
  serverTime: string,
  requestStarted: number,
  wall: number,
  monotonic: number,
): InventoryClock {
  if (wall - requestStarted < 0 || wall - requestStarted > 2000)
    throw Error(
      "A referência do relógio demorou. Reconecte e atualize o relógio do coletor.",
    );
  return { wall, monotonic, offset: Date.parse(serverTime) - wall };
}

export function countedTime(
  clock: InventoryClock | null,
  wall: number,
  monotonic: number,
) {
  if (
    !clock ||
    Math.abs(wall - clock.wall - (monotonic - clock.monotonic)) > 1000
  )
    throw Error(
      "O relógio mudou ou o coletor foi reaberto. Atualize o relógio conectado antes de concluir.",
    );
  return new Date(wall + clock.offset).toISOString();
}
