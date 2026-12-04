import { test } from "node:test";
import assert from "node:assert/strict";
import { readConfig } from "../server/config.js";
import { validateEnvironment } from "../server/trainingEnvironment.js";
const id = "a".repeat(32);
const env = {
  DATABASE_URL: `postgres://fecho:pass@127.0.0.1:15432/fecho_training_${id}`,
  FECHO_ENVIRONMENT: "training",
  FECHO_TRAINING_ID: id,
  PORT: "4311",
  APP_ORIGIN: "http://127.0.0.1:4311",
};
test("training configuration refuses operational database and external binding", () => {
  assert.throws(() =>
    readConfig({ ...env, DATABASE_URL: "postgres://localhost/fecho" }),
  );
  assert.throws(() => readConfig({ ...env, HOST: "0.0.0.0" }));
  assert.throws(() => readConfig({ ...env, FECHO_TRAINING_ID: "wrong" }));
  assert.throws(() => readConfig({ ...env, FECHO_ENVIRONMENT: "operation" }));
  assert.throws(() =>
    readConfig({
      DATABASE_URL: env.DATABASE_URL.replace(
        "/fecho_training_",
        "/%66echo_training_",
      ),
    }),
  );
  assert.throws(() =>
    readConfig({ ...env, DATABASE_URL: env.DATABASE_URL + "?database=fecho" }),
  );
  assert.equal(readConfig(env).FECHO_ENVIRONMENT, "training");
});
test("training requires matching ready database identity before startup", async () => {
  const config = readConfig(env);
  for (const rows of [
    [],
    [{ id, version: 1, ready: false }],
    [{ id: "b".repeat(32), version: 1, ready: true }],
  ])
    await assert.rejects(() =>
      validateEnvironment(config, { query: async () => ({ rows }) }),
    );
  await validateEnvironment(config, {
    query: async () => ({
      rows: [{ database: `fecho_training_${id}`, id, version: 1, ready: true }],
    }),
  });
  await assert.rejects(() =>
    validateEnvironment(
      readConfig({ DATABASE_URL: "postgres://localhost/fecho" }),
      {
        query: async () => ({ rows: [{ database: `fecho_training_${id}` }] }),
      },
    ),
  );
});
