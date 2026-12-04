const EPC = /^[0-9A-F]{24}$/i;
const ENDERECO = 'ws://127.0.0.1:9098';

export function lerEpcsItag(texto: string): string[] | undefined {
  const valor = texto.trim();
  if (!valor || /^(?:sem tags|nenhum epc|nenhuma tag(?: lida)?|nenhum epc lido)$/i.test(valor)) return [];
  let dados: unknown = valor;
  try {
    // EPCs decimais podem exceder a precisão de números JavaScript.
    if (/^[\[{"']/.test(valor)) dados = JSON.parse(valor);
  } catch {
    return undefined;
  }
  if (dados && typeof dados === 'object' && !Array.isArray(dados)) {
    const campos = dados as Record<string, unknown>;
    dados = campos.tags ?? campos.epcs ?? (campos.epc ? [campos] : undefined);
  }
  const lista = typeof dados === 'string' ? dados.replace(/<br\s*\/?>/gi, '\n').split(/[\s,;|]+/).filter(Boolean) : dados;
  if (!Array.isArray(lista)) return undefined;
  const epcs = lista.map(tag => tag && typeof tag === 'object' ? tag.epc ?? tag.EPC : tag);
  if (epcs.some(epc => typeof epc !== 'string' || !EPC.test(epc.trim()))) return undefined;
  return [...new Set(epcs.map(epc => epc.trim().toUpperCase()))];
}

export function lerEstadoItag(texto: string): 'parado' | 'iniciado' | undefined {
  let estado = texto.trim();
  if (estado.startsWith('{')) {
    try {
      const valor = JSON.parse(estado);
      estado = String(valor.status ?? valor.estado ?? '');
    } catch { return undefined; }
  }
  estado = estado.replace(/^"|"$/g, '').trim().toLowerCase();
  if (/^(?:status\s*:\s*)?(?:leitura\s+)?parad[oa]$/.test(estado)) return 'parado';
  if (/^(?:status\s*:\s*)?(?:leitura\s+)?iniciad[oa]$/.test(estado)) return 'iniciado';
}

export class MonitorItag {
  private readonly socket = new WebSocket(ENDERECO);

  conectar() {
    const socket = this.socket;
    return new Promise<void>((resolve, reject) => {
      const finalizar = (erro?: Error) => {
        clearTimeout(prazo);
        socket.removeEventListener('open', abriu);
        socket.removeEventListener('close', falhou);
        socket.removeEventListener('error', falhou);
        if (erro) reject(erro);
        else resolve();
      };
      const abriu = () => finalizar();
      const falhou = () => finalizar(new Error('Abra o iTAG Monitor no computador e permita a conexão de rede local do navegador.'));
      const prazo = setTimeout(falhou, 5000);
      socket.addEventListener('open', abriu);
      socket.addEventListener('close', falhou);
      socket.addEventListener('error', falhou);
    });
  }

  enviar(comando: 'iniciar' | 'parar' | 'limparLeitura' | 'retornaStatus' | 'retornaTag') {
    if (this.socket.readyState !== WebSocket.OPEN) throw new Error('Conexão com o iTAG Monitor interrompida.');
    this.socket.send(comando);
  }

  private consultar<T>(comando: 'retornaStatus' | 'retornaTag', interpretar: (texto: string) => T | undefined): Promise<T> {
    const socket = this.socket;
    return new Promise((resolve, reject) => {
      const limpar = () => {
        clearTimeout(prazo);
        socket.removeEventListener('message', receber);
        socket.removeEventListener('close', desconectou);
        socket.removeEventListener('error', desconectou);
      };
      const falhar = (erro: unknown) => { limpar(); reject(erro); };
      const desconectou = () => falhar(new Error('Conexão com o iTAG Monitor interrompida.'));
      const receber = (evento: MessageEvent) => {
        if (typeof evento.data !== 'string') return;
        const valor = interpretar(evento.data);
        if (valor !== undefined) { limpar(); resolve(valor); }
      };
      const prazo = setTimeout(() => falhar(new Error(`O iTAG Monitor não retornou uma resposta reconhecida para ${comando}.`)), 4500);
      socket.addEventListener('message', receber);
      socket.addEventListener('close', desconectou);
      socket.addEventListener('error', desconectou);
      try { this.enviar(comando); } catch (erro) { falhar(erro); }
    });
  }

  status() { return this.consultar('retornaStatus', lerEstadoItag); }
  etiquetas() { return this.consultar('retornaTag', lerEpcsItag); }
  fechar() { this.socket.close(); }
}
