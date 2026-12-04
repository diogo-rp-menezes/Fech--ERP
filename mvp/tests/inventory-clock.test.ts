import { test } from "node:test";
import assert from "node:assert/strict";
import { inventoryClock, countedTime } from "../shared/inventory-clock.js";

test("relógio recuado após dois minutos não antecipa a referência física", () => {
  const sample = inventoryClock("2026-11-11T10:00:00Z", 10000, 10100, 50);
  assert.throws(() => countedTime(sample, 70100, 120050), /relógio mudou/);
  assert.throws(() => countedTime(sample, 250100, 120050), /relógio mudou/);
  assert.throws(
    () => countedTime(null, 130100, 120050),
    /coletor foi reaberto/,
  );
  assert.equal(countedTime(sample, 130100, 120050), "2026-11-11T10:02:00.000Z");
  assert.throws(
    () => inventoryClock("2026-11-11T10:00:00Z", 10000, 14000, 50),
    /demorou/,
  );
});
