import { cp, mkdir } from "node:fs/promises";
await mkdir("build/server/migrations", { recursive: true });
await cp("server/migrations", "build/server/migrations", { recursive: true });
await mkdir("build/server/fiscal/ca", { recursive: true });
await cp("server/fiscal/ca", "build/server/fiscal/ca", { recursive: true });
await cp("dist", "build/dist", { recursive: true });
