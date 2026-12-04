import { test } from "node:test";
import assert from "node:assert/strict";
import { recoveryTarget, resource } from "../scripts/pitr.js";
test("recuperação exige alvo nomeado seguro ou instante com fuso explícito", () => {
  assert.deepEqual(recoveryTarget({ name: "fecho_antes_da_virada" }), [
    "name",
    "fecho_antes_da_virada",
  ]);
  assert.deepEqual(recoveryTarget({ time: "2026-10-28T03:00:00-03:00" }), [
    "time",
    "2026-10-28T03:00:00-03:00",
  ]);
  assert.deepEqual(recoveryTarget({ time: "2026-10-28T07:30:46.907450Z" }), [
    "time",
    "2026-10-28T07:30:46.907450+00:00",
  ]);
  for (const name of ["ponto' ;SELECT 1;--", "../produção", "a".repeat(64), ""])
    assert.throws(() => recoveryTarget({ name }));
  for (const time of [
    "2026-10-28T03:00:00",
    "2026-13-99T03:00:00Z",
    "2026-02-31T03:00:00Z",
    "2026-10-28';SELECT 1",
    "",
  ])
    assert.throws(() => recoveryTarget({ time }));
});
test("nomes de recursos não podem introduzir opções Docker nem caminhos", () => {
  assert.equal(resource("fecho-arquivo-01"), "fecho-arquivo-01");
  for (const value of [
    "--privileged",
    "/var/lib/docker",
    "a,b",
    "../arquivo",
    "a\n--host=outro",
    "",
  ])
    assert.throws(() => resource(value));
});
