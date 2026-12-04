import { z } from "zod";
import { readConfig } from "../server/config.js";
import { Database } from "../server/repositories/Database.js";
import { AuthService } from "../server/services/authService.js";
import { provisionRuntimeRole } from "../server/repositories/runtimeRole.js";
const config = readConfig();
const db = new Database(config.DATABASE_URL);
try {
  await db.migrate();
  if (process.argv[2] === "user") {
    const env = z
      .object({
        FECHO_USER: z.string(),
        FECHO_NAME: z.string(),
        FECHO_PASSWORD: z.string(),
        FECHO_PIN: z.string(),
        FECHO_ROLE: z.string().default("Gerente"),
      })
      .parse(process.env);
    const user = await new AuthService(db).createUser({
      username: env.FECHO_USER,
      name: env.FECHO_NAME,
      password: env.FECHO_PASSWORD,
      pin: env.FECHO_PIN,
      role: env.FECHO_ROLE,
    });
    process.stdout.write(
      "Usuário criado: " + user.username + " (" + user.role + ")\n",
    );
  } else if (process.argv[2] === "runtime-role") {
    await provisionRuntimeRole(db, process.env.FECHO_RUNTIME_PASSWORD ?? "");
    process.stdout.write(
      "Papel de execução fecho_app criado com permissões limitadas.\n",
    );
  } else if (process.argv[2] !== "migrate")
    throw Error("Use migrate, user ou runtime-role.");
} finally {
  await db.close();
}
