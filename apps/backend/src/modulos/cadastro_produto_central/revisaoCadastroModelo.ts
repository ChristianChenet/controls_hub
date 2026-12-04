import { createHash } from 'node:crypto';
import { priorizaERP } from './consolidacaoComparacao.js';
type Dados = Record<string, any>;
const chave = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/^(A[SO]KA\d{2}[CK]PB[AB])Z$/,'$1');
const preenchido = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== '';
const ignorados = new Set(['SHOPPUB','ANYMARKET','ML','AMAZON','SHOPEE','B2W','CASAS_B','VALIDACAO_SAMARA','VALIDACAO_SANDRO']);

export function consolidarParaRevisao(matriz: Dados) {
  return (matriz.atributos as Dados[]).filter(a => chave(a.grupo) !== 'PUBLICACAO' && !ignorados.has(chave(a.codigo))).map(a => {
    const manual = matriz.consolidado?.[a.codigo] ?? {};
    const valores = new Map<string,{valor: string; quantidade: number}>();
    for (const fonte of (a.valores_fontes ?? []) as Dados[]) {
      if (!preenchido(fonte.valor)) continue;
      const codigo = chave(fonte.valor), atual = valores.get(codigo);
      valores.set(codigo,{valor: atual?.valor ?? String(fonte.valor),quantidade: (atual?.quantidade ?? 0) + 1});
    }
    const preferida=(a.valores_fontes??[]).find((f:Dados)=>Number(f.fonte_id)===Number(matriz.fonte_prioritaria_id)&&preenchido(f.valor));
    const automatico = preferida?String(preferida.valor):[...valores.values()].sort((x,y)=>y.quantidade-x.quantidade || x.valor.localeCompare(y.valor,'pt-BR'))[0]?.valor ?? '';
    const erp = priorizaERP(String(a.codigo),manual);
    return {codigo: String(a.codigo),nome: String(a.nome ?? a.codigo),grupo: String(a.grupo ?? ''),unidade: a.unidade_medida ?? null,
      valor: erp ? String(a.valor_erp ?? '') : manual.origem === 'MANUAL' ? String(manual.valor ?? '') : automatico,
      origem: erp ? 'ERP' : manual.origem === 'MANUAL' ? 'MANUAL' : 'CONCORRENTES',valor_erp: a.valor_erp ?? null,
      fontes: (a.valores_fontes ?? []).map((f: Dados)=>({fonte_id:f.fonte_id,nome:f.fonte_nome,valor:f.valor ?? null,url:f.anuncio_url ?? null}))};
  });
}

function ordenar(valor: any): any {
  if (Array.isArray(valor)) return valor.map(ordenar);
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.keys(valor).sort().map(k=>[k,ordenar(valor[k])]));
  return valor;
}
export const hashRevisao = (valor: unknown) => createHash('sha256').update(JSON.stringify(ordenar(valor))).digest('hex');

export function validarConfirmacaoRevisao(dados: Dados, preparado: Dados) {
  if (dados.confirmado !== true) throw new Error('Confirme a revisao de todos os valores e materiais.');
  if (dados.hash !== preparado.hash) throw new Error('O cadastro mudou durante a conferencia. Atualize e revise novamente.');
  if (preparado.vazios.length && dados.ciente_vazios !== true) throw new Error('Confirme expressamente a ciencia dos atributos nao preenchidos.');
  const selecionadas: Dados[] = [];
  for (const [tipo,campo] of [['IMAGEM','imagens'],['MANUAL','manuais']]) {
    const urls = dados[campo];
    if (!Array.isArray(urls) || !urls.length || urls.length > 100 || urls.some(url=>typeof url !== 'string') || new Set(urls).size !== urls.length) throw new Error(`Selecione ao menos um ${tipo === 'IMAGEM' ? 'arquivo de imagem' : 'manual'} valido (maximo 100).`);
    for (const url of urls) {
      const midia = preparado.midias.find((m: Dados)=>m.tipo === tipo && m.url === url);
      if (!midia) throw new Error('Material nao pertence a este produto ou foi alterado. Atualize a revisao.');
      selecionadas.push({...midia,principal: tipo === 'IMAGEM' && url === dados.imagem_principal});
    }
  }
  if (!dados.imagens.includes(dados.imagem_principal)) throw new Error('Escolha a imagem principal entre as imagens selecionadas.');
  return selecionadas;
}
