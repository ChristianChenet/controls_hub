import sql from 'mssql';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';

export type TipoPedidoExpedicao='AMBOS'|'TRANSFERENCIAS'|'CLIENTES';

const cnpj=(campo:string)=>`NULLIF(REPLACE(REPLACE(REPLACE(REPLACE(RTRIM(${campo}),'.',''),'/',''),'-',''),' ',''),'')`;
const transferencia=`(
 EXISTS(SELECT 1 FROM dbo.CGJURIDICA J JOIN dbo.CGFILIAL F
  ON F.EMPRESA=P.EMPRESA AND F.FILIAL<>P.FILIAL AND ${cnpj('F.CNPJ')}=${cnpj('J.CNPJ')}
  WHERE J.PESSOA=P.PESSOA)
 OR EXISTS(SELECT 1 FROM dbo.VDNOTAC N
  WHERE N.EMPRESA=P.EMPRESA AND N.PEDIDO=P.PEDIDOSEQUENCIAL AND N.ENTRADA_SAIDA='S'
  AND ISNULL(N.FLAG_CANCELADO,'N')<>'S'
  AND N.MOVIMENTACAO_FISCAL IN(5151,5152,5153,5155,5156,5408,5409,6151,6152,6153,6155,6156,6408,6409))
)`;

export function aplicarTipoPedidoExpedicao(consulta:string,tipo:TipoPedidoExpedicao='AMBOS'){
 if(tipo==='AMBOS')return consulta;
 const origem=/\bWHERE\s+P\.EMPRESA\s*=\s*@empresa_contexto\b/i;
 if(!origem.test(consulta))throw new Error('O filtro de tipo do pedido exige o alias P para o pedido do Decis.');
 return consulta.replace(origem,trecho=>`${trecho} AND ${tipo==='CLIENTES'?'NOT ':''}${transferencia} `);
}

const cache=new Map<number,{expira:number;pedido:Promise<number[]>}>();

export function pedidosTransferenciaExpedicao(empresa:number){
 const anterior=cache.get(empresa);
 if(anterior&&anterior.expira>Date.now())return anterior.pedido;
 const pedido=(async()=>{
  const a=await abrirDecisIdentificacao(empresa);
  try{
   const r=await Object.assign(a.pool.request(),{overrides:{requestTimeout:10000}})
    .input('empresa_contexto',sql.Int,a.empresa).query(`
     SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED; SET LOCK_TIMEOUT 1500; SET DEADLOCK_PRIORITY LOW;
     SELECT P.PEDIDOSEQUENCIAL AS id FROM dbo.VDPVENDAC P
     WHERE P.EMPRESA=@empresa_contexto AND P.DATA_EMISSAO>=CONVERT(DATE,'20250101',112)
      AND P.STATUS NOT LIKE 'C%' AND ${transferencia}
     OPTION(RECOMPILE,MAXDOP 1);`);
   return r.recordset.map(v=>Number(v.id));
  }finally{await a.pool.close();}
 })().catch(erro=>{if(cache.get(empresa)?.pedido===pedido)cache.delete(empresa);throw erro;});
 cache.set(empresa,{expira:Date.now()+5*60000,pedido});
 if(cache.size>50)cache.delete(cache.keys().next().value!);
 return pedido;
}
