import { DOMParser } from '@xmldom/xmldom';
import { normalizarCampoConcorrente } from './deParaConcorrentes.js';

export type CampoComponenteConcorrente = {
  codigo: string;
  origem: string;
  unidade: 'UI' | 'UE';
  indice: number;
  valor: string;
};

export function extrairComponentesCentralAr(html: string) {
  const conteudo = html.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  const secoes = Array.from(conteudo.matchAll(/<(strong|h[1-6])\b[^>]*>([\s\S]*?)<\/\1\s*>/gi))
    .map((match) => {
      const titulo = normalizarCampoConcorrente(match[2].replace(/<[^>]*>/g, ' '));
      const identificacao = titulo.match(/^(EVAPORADORA|CONDENSADORA|UNIDADE_INTERNA(?:_UI)?|UNIDADE_EXTERNA(?:_UE)?)(?:_(\d+))?$/);
      return identificacao ? { inicio: match.index! + match[0].length, unidade: /EVAPORADORA|INTERNA/.test(identificacao[1]) ? 'UI' as const : 'UE' as const, indice: Number(identificacao[2] ?? 1), posicao: match.index! } : null;
    }).filter((item) => item !== null);
  const campos: CampoComponenteConcorrente[] = [];
  const dados: Record<string, unknown> = {};
  for (let i = 0; i < secoes.length; i += 1) {
    const secao = secoes[i];
    const trecho = conteudo.slice(secao.inicio, secoes[i + 1]?.posicao ?? conteudo.length);
    const tabela = trecho.match(/<table\b[^>]*>[\s\S]*?<\/table\s*>/i)?.[0];
    if (!tabela) continue;
    const documento = new DOMParser({ onError: (nivel, mensagem) => { if (nivel === 'fatalError') throw new Error(mensagem); } }).parseFromString(tabela, 'text/html');
    const linhas = documento.getElementsByTagName('tr');
    for (let j = 0; j < linhas.length; j += 1) {
      const celulas = Array.from(linhas[j].childNodes).filter((node) => node.nodeType === 1 && /^(td|th)$/i.test(node.nodeName));
      if (celulas.length !== 2) continue;
      const origem = String(celulas[0].textContent ?? '').replace(/\s+/g, ' ').trim();
      const valor = String(celulas[1].textContent ?? '').replace(/\s+/g, ' ').trim();
      const chave = normalizarCampoConcorrente(origem);
      if (!chave || !valor) continue;
      const codigo = `${chave}_${secao.unidade}${secao.indice > 1 ? `_${secao.indice}` : ''}`;
      if (Object.prototype.hasOwnProperty.call(dados, codigo)) continue;
      dados[codigo] = valor;
      campos.push({ codigo, origem: chave, unidade: secao.unidade, indice: secao.indice, valor });
    }
  }
  return { dados, campos };
}

export function campoFisicoSemContexto(codigo: string) {
  return /^(ALTURA|LARGURA|PROFUNDIDADE|COMPRIMENTO|PESO(?:_BRUTO|_LIQUIDO)?|CODIGO_EAN|EAN|NCM|COR)(?:_EMBALAD[OA]|_EMBALAGEM)?$/.test(codigo);
}

export function destinoFisicoComponente(campo: CampoComponenteConcorrente) {
  if (campo.indice !== 1) return '';
  const unidade = campo.unidade;
  const dimensao = campo.origem.match(/^(ALTURA|LARGURA|PROFUNDIDADE|COMPRIMENTO)(?:_(EMBALADO|EMBALADA|EMBALAGEM))?$/);
  if (dimensao) return `${dimensao[1] === 'COMPRIMENTO' ? 'PROFUNDIDADE' : dimensao[1]}_${dimensao[2] ? 'CE' : 'SE'}_${unidade}`;
  if (campo.origem === 'PESO_BRUTO') return `PESO_CE_${unidade}`;
  if (campo.origem === 'PESO_LIQUIDO') return `PESO_SE_${unidade}`;
  if (campo.origem === 'CODIGO_EAN' || campo.origem === 'EAN') return `EAN_${unidade}`;
  if (campo.origem === 'NCM') return `NCM_${unidade}`;
  if (campo.origem === 'COR') return `COR_${unidade}`;
  return '';
}
