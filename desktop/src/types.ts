export type SetupState = { origin: string | null; version: string; notice: string; developmentHttpAllowed: boolean };
export type ConnectResult = { ok: true } | { ok: false; error: string };
export type SetupBridge = { state: () => Promise<SetupState>; connect: (origin: string) => Promise<ConnectResult>; quit: () => Promise<void> };
declare global { interface Window { fechoSetup: SetupBridge } }
