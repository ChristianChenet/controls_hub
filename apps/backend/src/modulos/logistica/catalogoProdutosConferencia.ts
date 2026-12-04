import {z} from 'zod';
import sql from 'mssql';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
export async function catalogoProdutosConferencia(empresa:number,query:unknown){
 const d=z.object({codigos:z.string().regex(/^\d+(,\d+)*$/).max(2400)}).parse(query),ids=[...new Set(d.codigos.split(',').map(Number))];
 if(ids.length>200||ids.some(i=>!Number.isSafeInteger(i)||i<1||i>2147483647))throw new Error('Consulte até 200 produtos por vez.');
 const a=await abrirDecisIdentificacao(empresa);try{return(await a.pool.request().input('empresa',sql.Int,a.empresa).input('ids',sql.VarChar(2400),ids.join(',')).query(`SET LOCK_TIMEOUT 1500;SET NOCOUNT ON;
 DECLARE @x XML=CAST('<i>'+REPLACE(@ids,',','</i><i>')+'</i>' AS XML);
 SELECT I.ITEM AS codigo,RTRIM(I.DESCRICAO) AS descricao,RTRIM(E.REFERENCIA) AS modelo,
 STUFF((SELECT DISTINCT ', '+RTRIM(B.CODIGOBARRAS) FROM dbo.CECODIGOBARRAS B WHERE B.EMPRESA=I.EMPRESA AND B.ITEM=I.ITEM AND B.FlagTipo=2 FOR XML PATH(''),TYPE).value('.','VARCHAR(MAX)'),1,2,'') AS ean
 FROM dbo.CEITEM I OUTER APPLY(SELECT TOP 1 REFERENCIA FROM dbo.CEESTRUTURA E WHERE E.EMPRESA=I.EMPRESA AND E.ITEM=I.ITEM ORDER BY REFERENCIA) E
 WHERE I.EMPRESA=@empresa AND I.ITEM IN(SELECT X.N.value('.','INT') FROM @x.nodes('/i') X(N)) ORDER BY I.ITEM;`)).recordset;}finally{await a.pool.close();}
}
