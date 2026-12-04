import { isAbsolute, join, resolve } from "node:path";
export type TrainingConfig = {
  id: string;
  role: string;
  profile: string;
  origin: string;
  title: string;
};
export function trainingConfig(
  env: NodeJS.ProcessEnv,
  packaged: boolean,
  repository: string,
): TrainingConfig | null {
  const keys = [
    "FECHO_TRAINING_ID",
    "FECHO_TRAINING_ROLE",
    "FECHO_TRAINING_PROFILE",
    "FECHO_TRAINING_ORIGIN",
  ];
  if (!keys.some((key) => env[key] !== undefined)) return null;
  const id = env.FECHO_TRAINING_ID ?? "",
    role = env.FECHO_TRAINING_ROLE ?? "",
    profile = env.FECHO_TRAINING_PROFILE ?? "",
    origin = env.FECHO_TRAINING_ORIGIN ?? "";
  const labels: Record<string, string> = {
    salao: "Salão",
    cozinha: "Cozinha",
    caixa: "Caixa",
  };
  if (
    packaged ||
    !/^[a-f0-9]{32}$/.test(id) ||
    !Object.hasOwn(labels, role) ||
    origin !== "http://127.0.0.1:4311" ||
    !isAbsolute(profile) ||
    resolve(profile) !==
      resolve(
        join(repository, "mvp", ".training", "runs", id, "profiles", role),
      )
  )
    throw Error(
      "Configuração de treinamento inválida. Use o atalho de treinamento.",
    );
  return {
    id,
    role,
    profile: resolve(profile),
    origin,
    title: "TREINAMENTO — dados fictícios · " + labels[role],
  };
}
export function verifyTrainingHealth(data: unknown, training: TrainingConfig) {
  const health = data as {
    status?: string;
    mode?: string;
    environment?: string;
    trainingId?: string;
  } | null;
  if (
    !health ||
    health.status !== "ok" ||
    health.mode !== "local-authority" ||
    health.environment !== "training" ||
    health.trainingId !== training.id
  )
    throw Error(
      "O endereço não identifica este treinamento. Nenhuma conexão operacional foi aberta.",
    );
}
