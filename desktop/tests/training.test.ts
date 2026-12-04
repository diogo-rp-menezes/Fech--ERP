import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, join } from "node:path";
import { trainingConfig, verifyTrainingHealth } from "../src/training.js";
const root = resolve(".."),
  id = "a".repeat(32);
const env = {
  FECHO_TRAINING_ID: id,
  FECHO_TRAINING_ROLE: "salao",
  FECHO_TRAINING_PROFILE: join(
    root,
    "mvp",
    ".training",
    "runs",
    id,
    "profiles",
    "salao",
  ),
  FECHO_TRAINING_ORIGIN: "http://127.0.0.1:4311",
};
test("training profiles isolated, complete and unpackaged only", () => {
  assert.equal(trainingConfig({}, false, root), null);
  const config = trainingConfig(env, false, root)!;
  assert.equal(config.title, "TREINAMENTO — dados fictícios · Salão");
  for (const patch of [
    { FECHO_TRAINING_ID: "../x" },
    { FECHO_TRAINING_ROLE: "admin" },
    { FECHO_TRAINING_PROFILE: root },
    { FECHO_TRAINING_ORIGIN: "http://127.0.0.1:4310" },
    { FECHO_TRAINING_ID: "" },
  ])
    assert.throws(() => trainingConfig({ ...env, ...patch }, false, root));
  assert.throws(() => trainingConfig(env, true, root));
  assert.throws(() =>
    trainingConfig({ FECHO_TRAINING_ROLE: "caixa" }, false, root),
  );
  assert.notEqual(
    trainingConfig(
      {
        ...env,
        FECHO_TRAINING_ROLE: "caixa",
        FECHO_TRAINING_PROFILE: join(
          root,
          "mvp",
          ".training",
          "runs",
          id,
          "profiles",
          "caixa",
        ),
      },
      false,
      root,
    )!.profile,
    config.profile,
  );
});
test("training refuses operational or wrong identity health", () => {
  const config = trainingConfig(env, false, root)!;
  verifyTrainingHealth(
    {
      status: "ok",
      mode: "local-authority",
      environment: "training",
      trainingId: id,
    },
    config,
  );
  for (const health of [
    { status: "ok", mode: "local-authority" },
    {
      status: "ok",
      mode: "local-authority",
      environment: "training",
      trainingId: "b".repeat(32),
    },
    {
      status: "error",
      mode: "local-authority",
      environment: "training",
      trainingId: id,
    },
  ])
    assert.throws(() => verifyTrainingHealth(health, config));
});
