import { banco } from '../../banco/conexao.js';
import { abrirDecisAmazon } from '../marketplace_amazon/decisAmazon.js';
import { executarMercadoLivre } from './executarMercadoLivre.js';

export async function executarLoteMercadoLivre(empresa: number, simulacao: boolean) {
  if (empresa !== 1) throw new Error('Empresa não autorizada');
  const controle = await banco.connect();
  let travou = false;
  let pool: Awaited<ReturnType<typeof abrirDecisAmazon>> | undefined;
  try {
    travou = (await controle.query('SELECT pg_try_advisory_lock(9997,$1) AS ok',[empresa])).rows[0].ok;
    if (!travou) return {ocupado:true,processados:0,resultados:[]};
    pool = await abrirDecisAmazon(empresa);
    const candidatos = (await pool.request().query(`SELECT DISTINCT C.PEDIDO
      FROM dbo.VDPVENDAC C
      INNER JOIN dbo.CGPESSOA V ON V.PESSOA=C.VENDEDOR
      WHERE C.EMPRESA=1 AND C.VENDEDOR=55500 AND UPPER(LTRIM(RTRIM(V.NOME)))='MERCADO LIVRE'
        AND C.STATUS IN('D','P')
        AND EXISTS(SELECT 1 FROM dbo.GDDocumento GD
          INNER JOIN dbo.GDDocumentoAtributoValor DAV ON DAV.Documento=GD.Documento
          INNER JOIN dbo.GDDocumentoAtributo DA ON DA.Atributo=DAV.Atributo
          WHERE GD.Pessoa=C.PESSOA AND GD.ReferenciaDocumento='PV'+RIGHT('00000000'+CONVERT(VARCHAR(20),C.PEDIDOSEQUENCIAL),8)
            AND DAV.Atributo=9 AND DAV.ValorNumerico>0 AND ISNULL(DA.FlagSituacao,1)=1)
      ORDER BY C.PEDIDO`)).recordset.map(r=>Number(r.PEDIDO));
    await pool.close(); pool=undefined;
    const registros = (await controle.query(`SELECT pedido_decis,status,atualizado_em FROM marketplace_meli_pedidos WHERE empresa_id=$1`,[empresa])).rows;
    const mapa = new Map(registros.map(r=>[Number(r.pedido_decis),r]));
    // Pendência cadastral continua elegível mesmo após o financeiro confirmado.
    const pendentes = new Set<number>([...candidatos,...registros.filter(r=>['PENDENTE','ERRO','SIMULACAO'].includes(r.status)).map(r=>Number(r.pedido_decis))]);
    const fila = [...pendentes].filter(p=>{
      const r=mapa.get(p);
      return !r || (!['SUCESSO','FATURADO'].includes(r.status) && (r.status!=='ERRO' || Date.now()-new Date(r.atualizado_em).getTime()>=10*60*1000));
    }).sort((a,b)=>Number(!!mapa.get(a))-Number(!!mapa.get(b)) || new Date(mapa.get(a)?.atualizado_em??0).getTime()-new Date(mapa.get(b)?.atualizado_em??0).getTime() || a-b);
    const resultados: unknown[]=[];
    const inicio=Date.now();
    let ocupado=false;
    for (const pedido of fila.slice(0,20)) {
      if (Date.now()-inicio>180000) break;
      try {
        const r=await executarMercadoLivre(empresa,simulacao,pedido);
        if ('ocupado' in r && r.ocupado) {ocupado=true;break;}
        resultados.push({pedido,...r});
      } catch (erro) {
        // O executor individual já registra a falha no portal. Os demais seguem.
        resultados.push({pedido,status:'ERRO',motivo:erro instanceof Error?erro.message:'Erro na integração'});
      }
    }
    return {simulacao,ocupado,processados:resultados.length,restantes:Math.max(0,fila.length-resultados.length),resultados};
  } finally {
    await pool?.close();
    if (travou) await controle.query('SELECT pg_advisory_unlock(9997,$1)',[empresa]);
    controle.release();
  }
}
