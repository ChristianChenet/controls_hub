import { normalizarNome } from './regrasAmazon.js';

import { createRequire } from 'node:module';
const { convert } = createRequire(import.meta.url)('html-to-text') as {convert:(html:string,options:Record<string,unknown>)=>string};
const textoEndereco=(valor:string)=>convert(valor,{wordwrap:false}).trim().replace(/,?\s*n[º°]\s*$/i,'').trim();
const municipio=(valor:string,uf:string)=>normalizarNome(valor).replace(new RegExp('[ /,-]+'+uf+'$'),'').replace(/[^A-Z0-9]/g,'');
type Dados = Record<string, any>;
export function normalizarLogradouro(valor: string) {
  return normalizarNome(textoEndereco(valor)).replace(/[.,]/g, '').replace(/^R\s+/, 'RUA ').replace(/^AV\s+/, 'AVENIDA ').replace(/\s+/g, ' ');
}

export async function resolverEnderecoAmazon(
  cep: string, logradouro: string,
  consultar: (url: string) => Promise<any>,
  consultarBase?: (contexto: Dados) => Promise<Dados[]>,
  contexto: { uf?: string; ibge?: number; cidade?: string; bairro?: string } = {}
): Promise<{dados: Dados; origem: string; motivo?: string}> {
  const valido = /^\d{8}$/.test(cep) && cep !== '00000000';
  let original: Dados = {erro:true};
  if(valido)try { original=await consultar('https://viacep.com.br/ws/'+cep+'/json/'); }
  catch(erro){if(!(erro instanceof Error)||erro.message!=='HTTP 400')throw erro;}
  if (original.erro) {
    if (!/^[A-Z]{2}$/.test(contexto.uf ?? '')) throw new Error(valido ? 'CEP não encontrado' : 'CEP inválido');
    let cidade = String(contexto.cidade ?? '').trim();
    if (!cidade && /^\d{7}$/.test(String(contexto.ibge ?? ''))) {
      const municipio = await consultar('https://servicodados.ibge.gov.br/api/v1/localidades/municipios/' + contexto.ibge);
      if (municipio.id !== contexto.ibge || typeof municipio.nome !== 'string') throw new Error('Município IBGE não confirmado');
      cidade = municipio.nome;
    }
    if (cidade.length < 3) throw new Error('Município insuficiente para procurar o CEP pelo endereço');
    original = { cep, bairro: '', logradouro: '', localidade: cidade, uf: contexto.uf, ibge: contexto.ibge ? String(contexto.ibge) : '' };
  }
  if (contexto.cidade && municipio(contexto.cidade,original.uf ?? contexto.uf ?? '') !== municipio(original.localidade ?? '',original.uf ?? contexto.uf ?? '')) throw new Error('Município do CEP diverge do endereço cadastrado');
  if (String(original.bairro ?? '').trim()) return { dados: original, origem: 'CEP' };
  const rua = textoEndereco(String(logradouro || original.logradouro || ''));
  const cidade = String(original.localidade ?? '').trim();
  const uf = String(original.uf ?? '').trim().toUpperCase();
  if (rua.length < 3 || cidade.length < 3 || !/^[A-Z]{2}$/.test(uf)) {
    return { dados: { ...original, bairro: 'Centro' }, origem: 'PADRAO', motivo: 'Bairro vazio e sem dados suficientes para localizar. Centro aplicado por regra autorizada.' };
  }
  const url = 'https://viacep.com.br/ws/' + [uf, cidade, rua].map(encodeURIComponent).join('/') + '/json/';
  let resposta: any;
  try {resposta=await consultar(url);}
  catch(erro){if(!(erro instanceof Error)||erro.message!=='HTTP 400')throw erro;resposta=[];}
  if (!Array.isArray(resposta)) throw new Error('Resposta inválida da pesquisa de CEP por endereço');
  const filtrar = (linhas: Dados[]) => linhas.filter(linha =>
    normalizarLogradouro(String(linha.logradouro ?? '')) === normalizarLogradouro(rua)
    && normalizarNome(String(linha.localidade ?? '')) === normalizarNome(cidade)
    && String(linha.uf ?? '').trim().toUpperCase() === uf && String(linha.bairro ?? '').trim()
    && (!String(contexto.bairro ?? '').trim() || normalizarNome(linha.bairro) === normalizarNome(contexto.bairro!)));
  let candidatos = filtrar(resposta);
  let origem = 'ENDERECO';
  if (resposta.length >= 50) return { dados: original, origem, motivo: 'Pesquisa atingiu o limite de resultados; endereço não é inequívoco.' };
  if (!candidatos.length && consultarBase && /^\d{7}$/.test(String(original.ibge ?? ''))) {
    const base = await consultarBase({ uf, cidade, ibge: Number(original.ibge), logradouro: rua });
    if (base.length >= 51) return { dados: original, origem: 'DECIS', motivo: 'Muitos endereços na base; revisão necessária.' };
    candidatos = filtrar(base);
    origem = 'DECIS';
  }
  const bairros = new Set(candidatos.map(linha => normalizarNome(linha.bairro)));
  if (bairros.size === 0) return { dados: { ...original, bairro: 'Centro' }, origem: 'PADRAO', motivo: 'Bairro não encontrado pelo CEP, endereço ou base DECIS. Centro aplicado por regra autorizada.' };
  if (bairros.size !== 1) return { dados: original, origem, motivo: bairros.size
    ? 'Mais de um bairro para a mesma rua; não foi escolhido um resultado arbitrário.'
    : 'Bairro não encontrado pelo CEP nem pela busca do endereço.' };
  const bairroAtual = candidatos[0].bairro.trim();
  const ceps = new Set(candidatos.map(linha => String(linha.cep ?? '').replace(/\D/g, '').padStart(8, '0'))
    .filter(valor => /^\d{8}$/.test(valor) && valor !== '00000000'));
  // Um bairro comum a vários trechos pode ser preenchido; o CEP só muda se for único.
  return { dados: { ...original, bairro: bairroAtual, logradouro: rua,
    cep: ceps.size === 1 ? [...ceps][0] : cep }, origem,
    motivo: ceps.size > 1 ? 'Bairro confirmado; CEP preservado porque a rua possui mais de um CEP.' : undefined };
}

