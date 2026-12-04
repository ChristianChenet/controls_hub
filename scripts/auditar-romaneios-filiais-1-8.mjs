import {readFile, writeFile} from 'node:fs/promises';
import sql from 'mssql';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){
  const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');
}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');
const {saldosUnidadeSeminovos}=await import('../apps/backend/dist/modulos/logistica/saldoUnidadeSeminovos.js');
let a;
try{
 a=await abrirDecisIdentificacao(1);
 const r=await a.pool.request().input('empresa',sql.Int,a.empresa).query(`
 SELECT FILIAL,ITEM,TIPO_QTDE,QTDE_SALDO FROM dbo.CEMOVQTDEITEM
 WHERE EMPRESA=@empresa AND FILIAL IN(1,8) AND ITEM IN(31006,31007,33939) AND TIPO_QTDE IN(1,9,11) ORDER BY ITEM,FILIAL,TIPO_QTDE;
 SELECT m.ITEM,m.TIPO_QTDE,m.DATA,m.DOCUMENTO,m.HIST_QTDE,h.DESCRICAO,h.ENTRADA_SAIDA,
   COUNT(*) lancamentos,SUM(m.QTDE_MOVIMENTO) quantidade,MIN(m.QTDE_SALDO) menor_saldo,MAX(m.QTDE_SALDO) maior_saldo
 FROM dbo.CEMOVQTDE m LEFT JOIN dbo.CEHISTQTDE h ON h.EMPRESA=m.EMPRESA AND h.HIST_QTDE=m.HIST_QTDE
 WHERE m.EMPRESA=@empresa AND m.FILIAL=8 AND m.ITEM IN(31006,31007,33939)
 AND m.TIPO_QTDE IN(1,9) AND m.DATA>='20251215'
 GROUP BY m.ITEM,m.TIPO_QTDE,m.DATA,m.DOCUMENTO,m.HIST_QTDE,h.DESCRICAO,h.ENTRADA_SAIDA
 ORDER BY m.DATA,m.DOCUMENTO,m.ITEM,m.TIPO_QTDE;
 `);
 for(const [i,ls] of r.recordsets.entries()) console.log('RESULTADO_'+i,JSON.stringify(ls));
 console.log('CONCLUIDO');
}finally{if(a)await a.pool.close();await banco.end();}
