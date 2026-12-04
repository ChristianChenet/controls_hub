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
 const r=await a.pool.request().input('empresa',sql.Int,a.empresa).query(`SELECT compatibility_level FROM sys.databases WHERE name=DB_NAME();
SELECT name,max_length,TYPE_NAME(user_type_id) AS tipo FROM sys.columns WHERE object_id=OBJECT_ID('dbo.VDNOTAC') AND name IN('UsuarioConferencia','DataHoraConferencia','CODIGOACESSO','SERIE','FLAG_CANCELADO');
SELECT TOP(5) f.MATRICULA FROM dbo.SGUSUARIO f WHERE f.MATRICULA IN(419,524);
SELECT TOP(6) CODIGOBARRAS,FlagTipo FROM dbo.CECODIGOBARRAS WHERE EMPRESA=@empresa AND ITEM=40994 AND FlagTipo IN(2,3) ORDER BY FlagTipo,DataHoraInclusao DESC;
SELECT TOP(10) c.ORCAMENTO, c.SITUACAO,c.STATUS_ESTOQUE,c.PESSOA,CONVERT(varchar(250),o.OBSERVACAO) obs FROM dbo.VDORCAMENTOC c LEFT JOIN dbo.VDORCAMENTOOBS o ON o.EMPRESA=c.EMPRESA AND o.FILIAL=c.FILIAL AND o.ORCAMENTO=c.ORCAMENTO WHERE c.EMPRESA=@empresa AND c.FILIAL=11 AND c.INSTRUCAO=52 AND c.ORCAMENTO IN(1338033,1337998,1336986,1336647);`);
 for(const [i,set] of r.recordsets.entries())console.log('DECIS_'+i,JSON.stringify(set));
 console.log('CONCLUIDO');
}finally{if(a)await a.pool.close();await banco.end();}










