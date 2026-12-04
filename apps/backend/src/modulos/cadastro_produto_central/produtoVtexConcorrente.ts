import { DOMParser } from '@xmldom/xmldom';
import { normalizarCampoConcorrente } from './deParaConcorrentes.js';
type Dados = Record<string, unknown>;

export function textoHtmlVtex(html: unknown) {
  const texto = String(html ?? '').replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '').replace(/<br\s*\/?>|<\/p\s*>|<\/div\s*>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/</g, '&lt;');
  return new DOMParser({ onError: () => {} }).parseFromString(`<body>${texto}</body>`, 'text/html').documentElement?.textContent ?? '';
}

export function produtoVtexDaPagina(html: string, url: string) {
  const slug = decodeURIComponent(new URL(url).pathname).replace(/^\/+|\/+$/g, '').replace(/\/p$/i, '');
  for (const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    const json = match[1].trim();
    if (!json.startsWith('{') || !json.includes('Product:')) continue;
    try {
      const estado = JSON.parse(json) as Dados;
      const raiz = Object.values(estado).find((item) => item && typeof item === 'object' && String((item as Dados).linkText ?? (item as Dados).cacheId ?? '').replace(/^\/+|\/+$/g, '') === slug && (item as Dados).productName) as Dados | undefined;
      if (!raiz) continue;
      function resolver(valor: unknown, caminho = new Set<string>(), profundidade = 0): unknown {
        if (profundidade > 12) return null;
        if (Array.isArray(valor)) return valor.map((item) => resolver(item, caminho, profundidade + 1));
        if (!valor || typeof valor !== 'object') return valor;
        const objeto = valor as Dados;
        if (objeto.type === 'json') return objeto.json;
        if (objeto.type === 'id' && typeof objeto.id === 'string') {
          if (caminho.has(objeto.id)) return null;
          return resolver(estado[objeto.id], new Set([...caminho, objeto.id]), profundidade + 1);
        }
        return Object.fromEntries(Object.entries(objeto).map(([chave, item]) => [chave, resolver(item, caminho, profundidade + 1)]));
      }
      return resolver(raiz) as Dados;
    } catch {
      // Somente JSON e lido; scripts da pagina nunca sao executados.
    }
  }
  return null;
}

export function camposDescricaoVtex(descricao: unknown) {
  const dados: Dados = {};
  for (const linha of textoHtmlVtex(descricao).split('\n')) {
    const match = linha.trim().match(/^([^:]{2,120}):\s*(.{1,4000})$/);
    if (!match) continue;
    const codigo = normalizarCampoConcorrente(match[1]);
    if (codigo && !Object.prototype.hasOwnProperty.call(dados, codigo)) dados[codigo] = match[2].trim();
  }
  return dados;
}
