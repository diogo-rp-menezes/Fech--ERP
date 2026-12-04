import type { Config } from "./config.js";
export async function validateEnvironment(
  config: Config,
  pool: {
    query: (sql: string) => Promise<{ rows: Record<string, unknown>[] }>;
  },
) {
  if (config.FECHO_ENVIRONMENT !== "training") {
    const { rows } = await pool.query("SELECT current_database() AS database");
    if (String(rows[0]?.database).startsWith("fecho_training_"))
      throw Error("Banco de treinamento não pode ser aberto como operação.");
    return;
  }
  const { rows } = await pool.query(
    "SELECT current_database() AS database,id,version,ready FROM public.fecho_training_identity",
  );
  if (
    rows.length !== 1 ||
    rows[0].database !== `fecho_training_${config.FECHO_TRAINING_ID}` ||
    rows[0].id !== config.FECHO_TRAINING_ID ||
    rows[0].version !== 1 ||
    rows[0].ready !== true
  )
    throw Error(
      "Identidade do treinamento incompatível ou preparação incompleta.",
    );
}
