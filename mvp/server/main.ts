import { readConfig } from "./config.js";
import { Database } from "./repositories/Database.js";
import { createApp } from "./app.js";
import { validateEnvironment } from "./trainingEnvironment.js";
const config = readConfig();
const db = new Database(config.DATABASE_URL);
await validateEnvironment(config, db.pool);
await db.migrate();
const app = await createApp(config, db);
const shutdown = async () => {
  await app.close();
  await db.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
await app.listen({ host: config.HOST, port: config.PORT });
if (process.send) process.send({ type: "fecho.ready" });
