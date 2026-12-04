import sql from 'mssql';
import {abrirDecisIdentificacao} from './identificacaoDecis.js';
import {limitarRequestDecis} from './limiteConsultaDecis.js';
import {cacheConsultaSeparacao} from './cacheConsultaSeparacao.js';
// Descobre pedidos. Nunca recorta os itens usados na impressão ou na operação.
export async function pedidosProdutoSeparacao(empresa:number,produto:string,candidatos:number[],forcar=false):Promise<number[]>{
 if(!produto||!candidatos.length)return [];
 const ids=[...new Set(candidatos)].sort((a,b)=>a-b);if(ids.some(i=>!Number.isSafeInteger(i)||i<=0)||ids.length>50000)throw Error('Refine o período para pesquisar o produto.');
 const busca=produto.trim(),chave=JSON.stringify(['pedidos-produto',empresa,busca,ids]);
 return cacheConsultaSeparacao.ler(empresa,chave,async()=>{
  const a=await abrirDecisIdentificacao(empresa);
  try{
   const valor=Number(busca),codigo=/^\d+$/.test(busca)&&Number.isInteger(valor)&&valor>0&&valor<=2147483647?valor:null;
   const r=await limitarRequestDecis(a.pool.request(),15000).input('empresa',sql.Int,a.empresa).input('numero',sql.Int,codigo).input('produto',sql.NVarChar(160),busca).input('parcial',sql.NVarChar(400),'%'+busca.replace(/[\\%_\[]/g,'\\$&')+'%').input('pedidos',sql.NVarChar(sql.MAX),'<pedidos>'+ids.map(i=>`<p id="${i}"/>`).join('')+'</pedidos>').query(`
    SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;SET LOCK_TIMEOUT 1500;SET DEADLOCK_PRIORITY LOW;SET NOCOUNT ON;
    DECLARE @x XML=CAST(@pedidos AS XML),@exato INT=(SELECT ITEM FROM dbo.CEITEM WHERE EMPRESA=@empresa AND ITEM=@numero);
    SELECT DISTINCT P.PEDIDOSEQUENCIAL AS pedido_sequencial
    FROM @x.nodes('/pedidos/p') X(N) JOIN dbo.VDPVENDAC P ON P.EMPRESA=@empresa AND P.PEDIDOSEQUENCIAL=X.N.value('@id','INT')
    WHERE EXISTS(SELECT 1 FROM dbo.VDPVENDAI I JOIN dbo.CEITEM E ON E.EMPRESA=I.EMPRESA AND E.ITEM=I.ITEM
     WHERE I.EMPRESA=P.EMPRESA AND I.FILIAL=P.FILIAL AND I.COLECAO=P.COLECAO AND I.PESSOA=P.PESSOA AND I.PEDIDO=P.PEDIDO AND I.QTDE_PEDIDA>0
     AND ((@exato IS NOT NULL AND I.ITEM=@exato) OR (@exato IS NULL AND (
      E.DESCRICAO COLLATE Latin1_General_CI_AI LIKE @parcial ESCAPE '\\'
      OR EXISTS(SELECT 1 FROM dbo.CECODIGOBARRAS B WHERE B.EMPRESA=I.EMPRESA AND B.ITEM=I.ITEM AND RTRIM(B.CODIGOBARRAS)=@produto)
      OR EXISTS(SELECT 1 FROM dbo.CEESTRUTURA R WHERE R.EMPRESA=I.EMPRESA AND R.ITEM=I.ITEM AND RTRIM(R.REFERENCIA)=@produto))))) OPTION(RECOMPILE,MAXDOP 1);
   `);return r.recordset.map(r=>Number(r.pedido_sequencial));
  }finally{await a.pool.close();}
 },forcar);
}
