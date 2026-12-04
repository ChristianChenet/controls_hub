export async function consultarJson(
  url: string,
  headers: Record<string, string> = {},
  esperar: (ms: number) => Promise<void> = ms => new Promise(resolve => setTimeout(resolve, ms))
) {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const resposta = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
    if (resposta.status === 429 && tentativa < 2) {
      const retryAfter = resposta.headers.get('retry-after');
      const segundos = retryAfter !== null ? Number(retryAfter) : NaN;
      const espera = Number.isFinite(segundos) ? Math.max(1000, segundos * 1000)
        : retryAfter && Number.isFinite(Date.parse(retryAfter)) ? Math.max(1000, Date.parse(retryAfter) - Date.now()) : 60000;
      await resposta.body?.cancel();
      await esperar(espera);
      continue;
    }
    if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
    return resposta.json() as Promise<Record<string, any>>;
  }
  throw new Error('Limite de tentativas da API atingido');
}
