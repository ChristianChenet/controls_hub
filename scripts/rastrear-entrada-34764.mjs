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
 const req=()=>a.pool.request().input('empresa',sql.Int,a.empresa);
 const docs=(await req().query("SELECT * FROM dbo.VDORCAMENTOC WHERE EMPRESA=@empresa AND FILIAL=11 AND ORCAMENTO IN(1022511,1012594,998445);")).recordset;
 const filtro=/^(ORCAMENTO|EMPRESA|FILIAL|PESSOA|INSTRUCAO|SERIE|PEDIDO)|nota|^nf|document|docto/i;
 console.log('REFERENCIAS',JSON.stringify(docs.map(r=>Object.fromEntries(Object.entries(r).filter(([k,v])=>v!=null&&filtro.test(k))))));
 const candidatos=(await req().query("SELECT t.name tabela FROM sys.tables t JOIN sys.columns c ON c.object_id=t.object_id WHERE c.name IN('ORCAMENTO','NOTA_FISCAL') GROUP BY t.name HAVING COUNT(DISTINCT UPPER(c.name))=2 ORDER BY t.name;")).recordset;
 console.log('TABELAS',JSON.stringify(candidatos));
 console.log('CONCLUIDO');
}finally{if(a)await a.pool.close();await banco.end();}
