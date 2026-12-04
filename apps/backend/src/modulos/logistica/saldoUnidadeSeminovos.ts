import sql from 'mssql';
import {ConflitoIdentificacao} from './identificacaoDecis.js';
export type SaldoUnidade={filial:string;tipo:number;quantidade:number};
export type PlanoUnidade={acao:'TRANSFERENCIA'|'INCLUSAO'|'RECLASSIFICACAO'|'TROCA_CARACTERISTICA'|'RETORNO_ESTOQUE';origens:string[];movimentos:{filial:number;tipo:number;delta:number;historico:number}[]};
export async function saldosUnidadeSeminovos(pool:sql.ConnectionPool|sql.Transaction,empresa:number,item:string,epc:string,serie:string|null):Promise<SaldoUnidade[]>{
 const requisicao=pool instanceof sql.Transaction?new sql.Request(pool):new sql.Request(pool);
 const r=await requisicao.input('empresa',sql.Int,empresa).input('item',sql.Int,Number(item)).input('epc',sql.VarChar(100),epc).input('serie',sql.VarChar(100),serie).query(`
 ;WITH linhas AS(
 SELECT c.EMPRESA,c.FILIAL,c.ORCAMENTO,ISNULL(c.FilialEstoque,c.FILIAL) AS filial_estoque,i.ITEM,
 CAST(CASE WHEN LTRIM(RTRIM(i.NO_SERIE)) IN(@serie,@epc) THEN ABS(i.QUANTIDADE) ELSE ns.quantidade END AS DECIMAL(28,6)) quantidade
 FROM dbo.VDORCAMENTOI i JOIN dbo.VDORCAMENTOC c ON c.EMPRESA=i.EMPRESA AND c.FILIAL=i.FILIAL AND c.ORCAMENTO=i.ORCAMENTO
 OUTER APPLY(SELECT SUM(ABS(n.Quantidade)) quantidade FROM dbo.VDOrcamentoINumeroSerie n WHERE n.Empresa=i.EMPRESA AND n.Filial=i.FILIAL AND n.Orcamento=i.ORCAMENTO AND n.Item=i.ITEM AND n.Sequencia=i.SEQUENCIA AND LTRIM(RTRIM(n.NumeroSerie)) IN(@serie,@epc)) ns
 -- A instrução 10800 registra contagens. Seu lançamento agregado não identifica entradas ou saídas por série.
 WHERE i.EMPRESA=@empresa AND i.ITEM=@item AND (c.SITUACAO IS NULL OR c.SITUACAO<>'C') AND ISNULL(c.INSTRUCAO,0)<>10800 AND (LTRIM(RTRIM(i.NO_SERIE)) IN(@serie,@epc) OR ns.quantidade>0)
 ),cortes AS(
 SELECT FILIAL,TIPO_QTDE,DATA,SEQUENCIA,ROW_NUMBER() OVER(PARTITION BY FILIAL,TIPO_QTDE ORDER BY DATA DESC,SEQUENCIA DESC) ordem
 FROM dbo.CEMOVQTDE
 WHERE EMPRESA=@empresa AND ITEM=@item AND TIPO_QTDE IN(1,9) AND HIST_QTDE=6 AND DOCUMENTO='0'
   AND QTDE_SALDO=0 AND QTDE_MOVIMENTO>0 AND DATA<=GETDATE()
 ),docs AS(SELECT EMPRESA,FILIAL,ORCAMENTO,filial_estoque,ITEM,SUM(quantidade) quantidade FROM linhas GROUP BY EMPRESA,FILIAL,ORCAMENTO,filial_estoque,ITEM),
 saldos AS(
 SELECT d.filial_estoque filial,m.TIPO_QTDE tipo,SIGN(ROUND(SUM(CASE h.ENTRADA_SAIDA WHEN 'E' THEN m.QTDE_MOVIMENTO WHEN 'S' THEN -m.QTDE_MOVIMENTO ELSE 0 END),6))*d.quantidade quantidade
 FROM docs d JOIN dbo.CEMOVQTDE m ON m.EMPRESA=d.EMPRESA AND m.FILIAL=d.filial_estoque AND m.ITEM=d.ITEM AND m.DOCUMENTO=CONVERT(VARCHAR(10),d.ORCAMENTO) AND m.DATA<=GETDATE()
 JOIN dbo.CEHISTQTDE h ON h.EMPRESA=m.EMPRESA AND h.HIST_QTDE=m.HIST_QTDE
 LEFT JOIN cortes z ON z.FILIAL=m.FILIAL AND z.TIPO_QTDE=m.TIPO_QTDE AND z.ordem=1
 WHERE z.DATA IS NULL OR m.DATA>z.DATA OR (m.DATA=z.DATA AND m.SEQUENCIA>z.SEQUENCIA)
 GROUP BY d.ORCAMENTO,d.filial_estoque,m.TIPO_QTDE,d.quantidade
 ) SELECT CONVERT(VARCHAR(30),filial) filial,tipo,CAST(SUM(quantidade) AS DECIMAL(28,6)) quantidade FROM saldos GROUP BY filial,tipo HAVING ABS(SUM(quantidade))>0.000001 ORDER BY filial,tipo;
 SELECT Resultado,FilialDestino,LocalDestino FROM dbo.CSH_WmsTriagens WHERE Empresa=@empresa AND Item=@item AND EPC=@epc AND Resultado IS NOT NULL;`);
 const sets=r.recordsets as sql.IRecordSet<any>[],saldos=new Map<string,SaldoUnidade>();
 const somar=(filial:unknown,tipo:unknown,quantidade:unknown)=>{const f=String(filial),t=Number(tipo),q=Number(quantidade);if(!Number.isFinite(q)||!Number.isInteger(t))throw new ConflitoIdentificacao('Histórico de saldo da unidade inválido.');const chave=f+':'+t;const anterior=saldos.get(chave)?.quantidade??0;saldos.set(chave,{filial:f,tipo:t,quantidade:anterior+q});};
 for(const r of sets[0]??[])somar(r.filial,r.tipo,r.quantidade);
 for(const h of sets[1]??[]){const resultado=JSON.parse(h.Resultado);if(resultado.vinculo_documental)continue;for(const m of resultado.movimentos??[])somar(m.filial,m.tipo,m.delta);if(resultado.acao==='VINCULAR_EXISTENTE')somar(h.FilialDestino,h.LocalDestino,1);}
 return [...saldos.values()].filter(s=>Math.abs(s.quantidade)>0.000001);

}
export function planejarUnidadeSeminovos(saldos:SaldoUnidade[],destino:string,quantidadeSeminovos=1):PlanoUnidade{
 const positivos=saldos.filter(s=>[1,9,11].includes(s.tipo)&&s.quantidade>0.000001);if(positivos.some(s=>Math.abs(s.quantidade-quantidadeSeminovos)>0.000001&&(s.tipo===11||Math.abs(s.quantidade-1)>0.000001)))throw new ConflitoIdentificacao('O saldo desta unidade está fracionado ou duplicado no Decis. Concilie a série/EPC antes de apontar.');
 const semi=positivos.filter(s=>s.tipo===11),outros=positivos.filter(s=>s.tipo!==11);
 if(new Set(outros.map(s=>s.quantidade)).size>1||semi.length>1||(semi.length&&outros.length)||new Set(outros.map(s=>s.filial)).size>1)throw new ConflitoIdentificacao('A unidade possui saldos conflitantes entre filiais ou estoques no Decis. Nenhuma movimentação foi realizada.');
 if(semi.length){const origem=semi[0].filial;return {acao:origem===destino?'RECLASSIFICACAO':'TRANSFERENCIA',origens:[origem],movimentos:origem===destino?[]:[{filial:Number(origem),tipo:11,delta:-quantidadeSeminovos,historico:261},{filial:Number(destino),tipo:11,delta:quantidadeSeminovos,historico:257}]};}
 const movimentos=outros.map(s=>({filial:Number(s.filial),tipo:s.tipo,delta:-s.quantidade,historico:s.tipo===9?277:s.tipo===1?281:261}));movimentos.push({filial:Number(destino),tipo:11,delta:quantidadeSeminovos,historico:257});return {acao:outros.length?'TRANSFERENCIA':'INCLUSAO',origens:[...new Set(outros.map(s=>s.filial))],movimentos};
}

export function origemUnidadeSeminovos(saldos:SaldoUnidade[],quantidade?:number){
 const semi=saldos.filter(s=>s.tipo===11&&s.quantidade>0.000001);
 if(semi.length!==1||saldos.some(s=>[1,9].includes(s.tipo)&&s.quantidade>0.000001)||
    (quantidade!==undefined&&Math.abs(semi[0].quantidade-quantidade)>0.000001))
  throw new ConflitoIdentificacao('A unidade precisa ter saldo confirmado em uma única filial de Semi Novos, sem saldo simultâneo no Físico ou Disponível.');
 return semi[0].filial;
}

export function planejarRetornoSeminovos(saldos:SaldoUnidade[],destino:string,quantidade:number,historicoEntrada:number):PlanoUnidade{
 const filial=origemUnidadeSeminovos(saldos,quantidade);
 if(filial!==destino)throw new ConflitoIdentificacao('A filial de origem da unidade mudou. Leia o EPC novamente.');
 return {acao:'RETORNO_ESTOQUE',origens:[filial],movimentos:[
  {filial:Number(filial),tipo:11,delta:-quantidade,historico:261},
  ...[9,1].map(tipo=>({filial:Number(filial),tipo,delta:quantidade,historico:historicoEntrada})),
 ]};
}
