export function serverOrigin(input: unknown, allowDevelopmentHttp = false): string {
  if (typeof input !== 'string' || input.length > 2048) throw Error('Informe o endereço HTTPS do servidor da loja.');
  let url: URL;
  try { url = new URL(input.trim()); } catch { throw Error('Endereço inválido. Use o endereço fornecido pelo responsável pela loja.'); }
  const loopback = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(allowDevelopmentHttp && url.protocol === 'http:' && loopback)) throw Error('A conexão da loja precisa usar HTTPS com certificado confiável.');
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') throw Error('Informe somente a origem do servidor, sem senha, caminho ou parâmetros.');
  return url.origin;
}
export function allowedServerRequest(input: string, origin: string | null): boolean {
  if (!origin) return false;
  try {
    const url = new URL(input);
    if (url.username || url.password) return false;
    if (url.protocol === 'wss:') url.protocol = 'https:';
    else if (url.protocol === 'ws:') url.protocol = 'http:';
    if (!['http:','https:'].includes(url.protocol)) return false;
    return url.origin === origin;
  } catch { return false; }
}
export function safeDownloadName(input: string): string | null {
  const name = input.split(/[\\/]/).at(-1)?.replace(/[<>:"|?*\x00-\x1f]/g, '_') ?? '';
  if (!name || name.length > 180 || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) return null;
  return /\.(csv|xml|json|zip|pdf)$/i.test(name) ? name : null;
}
