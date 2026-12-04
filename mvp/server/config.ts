import { z } from "zod";
const schema = z.object({
  DATABASE_URL: z.string().min(1),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4310),
  APP_ORIGIN: z.url().default("http://127.0.0.1:4310"),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  TLS_CERT_FILE: z.string().optional(),
  TLS_KEY_FILE: z.string().optional(),
  FECHO_ENVIRONMENT: z.enum(["operation", "training"]).default("operation"),
  FECHO_TRAINING_ID: z
    .string()
    .regex(/^[a-f0-9]{32}$/)
    .optional(),
});
export type Config = z.infer<typeof schema>;
export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const config = schema.parse(env);
  const url = new URL(config.DATABASE_URL);
  const database = decodeURIComponent(url.pathname.slice(1));
  if (config.FECHO_ENVIRONMENT === "training") {
    if (
      !config.FECHO_TRAINING_ID ||
      database !== `fecho_training_${config.FECHO_TRAINING_ID}` ||
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      url.hostname !== "127.0.0.1" ||
      !url.port ||
      url.search ||
      url.hash ||
      config.HOST !== "127.0.0.1" ||
      config.APP_ORIGIN !== `http://127.0.0.1:${config.PORT}` ||
      config.NODE_ENV === "production"
    )
      throw Error(
        "Treinamento exige banco identificado e servidor local exclusivo.",
      );
  } else if (
    database.startsWith("fecho_training_") ||
    config.FECHO_TRAINING_ID
  ) {
    throw Error("Banco de treinamento não pode ser aberto como operação.");
  }
  if (
    config.NODE_ENV === "production" &&
    (!config.TLS_CERT_FILE ||
      !config.TLS_KEY_FILE ||
      !config.APP_ORIGIN.startsWith("https://"))
  )
    throw Error("Produção exige HTTPS e certificado/chave locais.");
  return config;
}
