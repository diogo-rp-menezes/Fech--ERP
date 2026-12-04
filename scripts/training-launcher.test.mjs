import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { mkdtemp, readdir, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { trainingDatabaseUrl, backendEnvironment, startLocal } from "./fecho-launcher.mjs";
test("training database identity cannot select operational or mismatched database", () => {
  const id = "a".repeat(32),
    url = "postgres://fecho:secret@127.0.0.1:15432/fecho_training_" + id;
  assert.equal(trainingDatabaseUrl(url, id), url);
  for (const wrong of [
    url.replace(id, "b".repeat(32)),
    url.replace("fecho_training_" + id, "fecho"),
    url.replace("127.0.0.1", "remote"),
  ])
    assert.throws(() => trainingDatabaseUrl(wrong, id));
  assert.throws(() => trainingDatabaseUrl(url, "../bad"));
});
test("normal launcher strips inherited training identity and custom TLS", () => {
  const env = backendEnvironment(
    {
      FECHO_ENVIRONMENT: "training",
      FECHO_TRAINING_ID: "a".repeat(32),
      TLS_CERT_FILE: "x",
      TLS_KEY_FILE: "y",
    },
    "db",
    4310,
  );
  assert.equal(env.FECHO_ENVIRONMENT, "operation");
  assert.equal(env.FECHO_TRAINING_ID, undefined);
  assert.equal(env.TLS_CERT_FILE, undefined);
  const training = backendEnvironment({}, "db", 4311, "a".repeat(32));
  assert.equal(training.FECHO_ENVIRONMENT, "training");
  assert.equal(training.FECHO_TRAINING_ID, "a".repeat(32));
});
test("porta de terceiro bloqueia a preparação antes de iniciar serviços", async () => {
  const listener = createServer(socket => socket.end());
  await new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });
  const directory = await mkdtemp(join(tmpdir(), "fecho-training-port-"));
  try {
    await assert.rejects(() => startLocal({
      port: listener.address().port,
      stateDirectory: directory,
      pnpmPath: "não deve executar",
      prepareOnly: true,
    }), /porta .* já está em uso/i);
    assert.equal(listener.listening, true);
    assert.deepEqual(await readdir(directory), []);
  } finally {
    await new Promise(resolve => listener.close(resolve));
    await rmdir(directory);
  }
});
