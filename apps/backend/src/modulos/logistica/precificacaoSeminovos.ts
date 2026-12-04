import sql from 'mssql';
export type PrecosProduto={filial:string;preco_venda:number|null;custo_cffuso:number|null};
export async function precosSeminovos(pool:sql.ConnectionPool,empresa:number,item:string):Promise<PrecosProduto[]>{
 const r=await pool.request().input('empresa',sql.Int,empresa).input('item',sql.Int,Number(item)).query(`SELECT DISTINCT CONVERT(VARCHAR(30),e.FILIAL) AS filial,CAST(dbo.BuscaPreco(@empresa,e.FILIAL,@item,101,GETDATE()) AS DECIMAL(18,6)) AS preco_venda,CAST(dbo.BuscaPreco(@empresa,e.FILIAL,@item,200,GETDATE()) AS DECIMAL(18,6)) AS custo_cffuso FROM dbo.CEESTOQUE e WHERE e.EMPRESA=@empresa AND e.ITEM=@item`);
 return r.recordset.map(r=>({filial:r.filial,preco_venda:Number(r.preco_venda)>0?Number(r.preco_venda):null,custo_cffuso:Number(r.custo_cffuso)>0?Number(r.custo_cffuso):null}));
}
export function avaliarSeminovo(precos:PrecosProduto|undefined,caracteristicas:any[]){
 const resultados=caracteristicas.map(c=>{const custo=c.preco_base==='CUSTO',base=custo?precos?.custo_cffuso:precos?.preco_venda,percentual=Number(custo?c.acrescimo_custo_percentual:c.desconto_percentual);return {id:Number(c.id),descricao:c.descricao,preco_base:custo?'CUSTO':'PRECO_VENDA',base:base??null,percentual,valor:base==null?null:Math.round(base*(1+(custo?percentual:-percentual)/100)*100)/100};});
 const completo=!!resultados.length&&resultados.every(r=>r.valor!==null);const valor=completo?Math.min(...resultados.map(r=>r.valor!)):null;
 return {filial:precos?.filial??null,preco_venda:precos?.preco_venda??null,custo_cffuso:precos?.custo_cffuso??null,tipo_preco_venda:101,tipo_custo:200,regra:'MENOR_VALOR',resultados,valor,completo};
}
