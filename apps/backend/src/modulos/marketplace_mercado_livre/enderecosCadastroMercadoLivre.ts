import sql from 'mssql';
import { copiarFaturamentoPF } from '../marketplace_amazon/faturamentoPF.js';
import { consultarJson } from '../marketplace_amazon/consultasAmazon.js';
import { resolverEnderecoAmazon } from '../marketplace_amazon/enderecoAmazon.js';
import { requisicao, parametrosPedido } from '../marketplace_amazon/decisAmazon.js';
import { eventoMercadoLivre } from './repositorioMercadoLivre.js';
import { normalizarNome } from '../marketplace_amazon/regrasAmazon.js';

type Linha = Record<string, any>;
export async function atualizarEnderecosMercadoLivre(pool: sql.ConnectionPool, pedido: Linha, mensagem: string) {
  let falhou = false;
  const cache = new Map<string, Promise<any>>();
  const consultar = (url: string) => {
    if (!cache.has(url)) cache.set(url, consultarJson(url));
    return cache.get(url)!;
  };
  const resolucoes = new Map<string, ReturnType<typeof resolverEnderecoAmazon>>();
  const resolver = (cep: string, rua: string, uf: string, ibge?: number, cidade?: string, bairro?: string) => {
    const chave = JSON.stringify([cep, normalizarNome(rua), uf, ibge, cidade, bairro]);
    if (!resolucoes.has(chave)) resolucoes.set(chave, resolverEnderecoAmazon(cep, rua, consultar, async contexto =>
      (await requisicao(pool, contexto).query(`SELECT TOP(51) CEP AS cep,LOGRADOURO AS logradouro,BAIRRO AS bairro,
        UF AS uf,@cidade AS localidade FROM dbo.CGENDERECO
        WHERE CODIGOMUNICIPIO=@ibge AND UF=@uf AND NULLIF(LTRIM(RTRIM(BAIRRO)),'') IS NOT NULL
          AND LTRIM(RTRIM(LOGRADOURO)) COLLATE Latin1_General_CI_AI = @logradouro COLLATE Latin1_General_CI_AI`)).recordset, { uf, ibge, cidade, bairro }));
    return resolucoes.get(chave)!;
  };
  const aplicar = async (endereco: Linha, entrega: boolean) => {
    const colunaCep = entrega ? 'CEPObra' : 'CEP';
    const colunaRua = entrega ? 'LogradouroObra' : 'LOGRADOURO';
    const colunaBairro = entrega ? 'BairroObra' : 'BAIRRO';
    const tabela = entrega ? 'VDPVENDAC' : 'CGENDERECO';
    const cep = String(endereco[colunaCep] ?? '').replace(/\D/g, '').padStart(8, '0');
    const ufAtual = String(entrega ? endereco.UFObra ?? '' : endereco.UF ?? '').trim();
    const resultado = await resolver(cep, String(endereco[colunaRua] ?? '').trim(), ufAtual,
      entrega ? undefined : endereco.CODIGOMUNICIPIO, entrega ? String(endereco.CidadeObra ?? '').trim() : undefined,
      String(endereco[colunaBairro] ?? '').trim());
    const resposta = resultado.dados;
    if (ufAtual && resposta.uf && normalizarNome(ufAtual) !== normalizarNome(resposta.uf)) throw new Error('UF do CEP diverge do endereço cadastrado');
    const novo: Linha = {};
    for (const [coluna, campo] of [[colunaRua, 'logradouro'], [colunaBairro, 'bairro']]) {
      if (String(endereco[coluna] ?? '').trim()) continue;
      const valor = String(resposta[campo] ?? '').trim();
      if (!valor) {
        await eventoMercadoLivre(mensagem, 'CEP', 'IGNORADO', resultado.motivo ?? 'Não informado pelo CEP. Campo preservado sem alteração.',
          { tabela, coluna, tipo: endereco.TIPO_ENDERECO, origem: resultado.origem });
        continue;
      }
      if (valor.length > (entrega ? 100 : 50) || !/^[\u0020-\u00FF]+$/.test(valor)) throw new Error('Endereço retornado não cabe no campo DECIS');
      novo[coluna] = valor;
    }
    const cepEncontrado = String(resposta.cep ?? '').replace(/\D/g, '');
    const bairroCompativel = !String(endereco[colunaBairro] ?? '').trim()
      || normalizarNome(endereco[colunaBairro]) === normalizarNome(resposta.bairro ?? '');
    const cepVazio = endereco[colunaCep] == null || !String(endereco[colunaCep]).trim() || Number(endereco[colunaCep]) === 0;
    if (cepVazio && resultado.origem !== 'CEP' && /^\d{8}$/.test(cepEncontrado) && cepEncontrado !== '00000000' && bairroCompativel) novo[colunaCep] = Number(cepEncontrado);
    if (!Object.keys(novo).length) return;
    const parametros = entrega ? parametrosPedido(pedido) : { pessoa: pedido.PESSOA, tipo: endereco.TIPO_ENDERECO };
    const filtro = entrega ? Object.keys(parametros).map(c => '[' + c + ']=@' + c).join(' AND ') : 'PESSOA=@pessoa AND TIPO_ENDERECO=@tipo';
    const antes = Object.fromEntries(Object.keys(novo).map(c => [c, endereco[c]]));
    const req = requisicao(pool, { ...parametros, ...novo, cepAnterior: endereco[colunaCep],
      ruaAnterior: String(endereco[colunaRua] ?? ''), bairroAnterior: String(endereco[colunaBairro] ?? '') });
    const alteracao = await req.query(`UPDATE dbo.${tabela} SET ${Object.keys(novo).map(c => '[' + c + ']=@' + c).join(',')}
      ${entrega ? ',USUARIO_ALTERACAO=9996,DATA_ALTERACAO=GETDATE()' : ''}
      WHERE ${filtro} AND ([${colunaCep}]=@cepAnterior OR ([${colunaCep}] IS NULL AND @cepAnterior IS NULL))
        AND COALESCE([${colunaRua}],'')=@ruaAnterior AND COALESCE([${colunaBairro}],'')=@bairroAnterior`);
    if (alteracao.rowsAffected[0] !== 1) throw new Error('Endereço mudou durante a pesquisa; nova tentativa necessária');
    await eventoMercadoLivre(mensagem, 'CEP', 'SUCESSO', 'Endereço preenchido por ' + (resultado.origem === 'PADRAO' ? 'regra autorizada: bairro Centro quando não localizado' : resultado.origem === 'CEP' ? 'CEP' : resultado.origem === 'DECIS' ? 'correspondência de rua, município e UF no DECIS' : 'busca de UF, município e logradouro'),
      { tabela, tipo: endereco.TIPO_ENDERECO, pessoa: pedido.PESSOA, anterior: antes, novo, origem: resultado.origem, observacao: resultado.motivo });
  };
  try { await copiarFaturamentoPF(pool,pedido,(resultado,descricao,dados)=>eventoMercadoLivre(mensagem,'FATURAMENTO',resultado,descricao,dados)); }
  catch(erro){falhou=true;await eventoMercadoLivre(mensagem,'FATURAMENTO','ERRO',erro instanceof Error?erro.message:'Falha ao copiar endereço de faturamento');}
  const enderecos = (await requisicao(pool, { pessoa: pedido.PESSOA }).query(`SELECT * FROM dbo.CGENDERECO WHERE PESSOA=@pessoa AND
    (NULLIF(LTRIM(RTRIM(LOGRADOURO)),'') IS NULL OR NULLIF(LTRIM(RTRIM(BAIRRO)),'') IS NULL OR CEP IS NULL OR CEP=0)
    AND (CEP>0 OR NULLIF(LTRIM(RTRIM(LOGRADOURO)),'') IS NOT NULL OR NULLIF(LTRIM(RTRIM(UF)),'') IS NOT NULL OR NULLIF(LTRIM(RTRIM(BAIRRO)),'') IS NOT NULL)`)).recordset;
  const temEntrega = pedido.CEPObra || String(pedido.LogradouroObra ?? '').trim() || String(pedido.BairroObra ?? '').trim();
  const faltaEntrega = !pedido.CEPObra || !String(pedido.BairroObra ?? '').trim() || !String(pedido.LogradouroObra ?? '').trim();
  for (const endereco of [...enderecos, ...(temEntrega && faltaEntrega ? [pedido] : [])]) {
    try { await aplicar(endereco, endereco === pedido); }
    catch (erro) {
      falhou = true;
      await eventoMercadoLivre(mensagem, 'CEP', 'ERRO', erro instanceof Error ? erro.message : 'Falha na pesquisa do endereço');
    }
  }
  return !falhou;
}
