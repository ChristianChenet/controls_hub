import {readFile,writeFile} from 'node:fs/promises';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
process.env.BANCO_URL??=process.env.DATABASE_URL;
const {banco}=await import('../apps/backend/dist/banco/conexao.js');const {default:sql}=await import('../node_modules/mssql/index.js');
let pool;
try{const c=(await banco.query("SELECT c.*,j.empresa_decis,j.empresa_id AS hub_empresa FROM logistica_jobs_wms j JOIN pim_conexoes_sqlserver c ON c.empresa_id=j.empresa_id AND c.id=j.conexao_id AND c.ativo WHERE j.rotina='CONFERENCIA' ORDER BY j.empresa_id")).rows[0];if(!c)throw Error('Sem conexão de estoque.');
pool=await new sql.ConnectionPool({server:c.host,port:Number(c.porta||1433),database:c.banco,user:c.usuario,password:c.senha,options:{encrypt:Boolean(c.opcoes?.encrypt??false),trustServerCertificate:c.opcoes?.trustServerCertificate!==false},requestTimeout:30000}).connect();
const r=await pool.request().input('empresa',sql.Int,c.empresa_decis).query(`
 SELECT col.name,t.name AS tipo,col.max_length,col.precision,col.scale,col.is_nullable,col.is_identity,col.is_computed,dc.definition AS valor_padrao FROM sys.columns col JOIN sys.types t ON t.user_type_id=col.user_type_id LEFT JOIN sys.default_constraints dc ON dc.object_id=col.default_object_id WHERE col.object_id=OBJECT_ID('dbo.CEMovimentacaoCelula') ORDER BY col.column_id;
 SELECT i.name,i.is_unique,i.is_primary_key,c.name AS coluna,ic.key_ordinal FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id WHERE i.object_id=OBJECT_ID('dbo.CEMovimentacaoCelula') ORDER BY i.index_id,ic.key_ordinal;
 SELECT f.name,pc.name AS coluna,OBJECT_NAME(f.referenced_object_id) AS tabela,rc.name AS coluna_referencia FROM sys.foreign_keys f JOIN sys.foreign_key_columns fc ON fc.constraint_object_id=f.object_id JOIN sys.columns pc ON pc.object_id=fc.parent_object_id AND pc.column_id=fc.parent_column_id JOIN sys.columns rc ON rc.object_id=fc.referenced_object_id AND rc.column_id=fc.referenced_column_id WHERE f.parent_object_id=OBJECT_ID('dbo.CEMovimentacaoCelula');
 SELECT tr.name,OBJECT_DEFINITION(tr.object_id) AS definicao FROM sys.triggers tr WHERE tr.parent_id=OBJECT_ID('dbo.CEMovimentacaoCelula');
 SELECT TOP(10) * FROM dbo.CEMovimentacaoCelula WHERE EPC='079992900000000000027121' ORDER BY Sequencia DESC;
 SELECT c.name FROM sys.columns c WHERE c.object_id=OBJECT_ID('dbo.CEArmazem');
 SELECT TOP(1) i.ITEM,i.DESCRICAO,e.REFERENCIA FROM dbo.CEITEM i LEFT JOIN dbo.CEESTRUTURA e ON e.EMPRESA=i.EMPRESA AND e.ITEM=i.ITEM WHERE i.EMPRESA=@empresa AND i.ITEM=38393;
 SELECT HAS_PERMS_BY_NAME('dbo.CEMovimentacaoCelula','OBJECT','UPDATE') AS pode_inserir, SUM(p.rows) AS linhas FROM sys.partitions p WHERE p.object_id=OBJECT_ID('dbo.CEMovimentacaoCelula') AND p.index_id IN (0,1); SELECT TOP(5) Sequencia,Item,NumeroSerie,EPC,FlagSituacao FROM dbo.CEMovimentacaoCelula WHERE Item=38393 AND NumeroSerie='032WPXCYC22167' ORDER BY Sequencia DESC;
 `);await writeFile(new URL('../logs/identificacao-mov-estrutura.json',import.meta.url),JSON.stringify({empresa_hub:c.hub_empresa,empresa_decis:c.empresa_decis,sets:r.recordsets},null,2));console.log('ESTRUTURA_OK');
}catch(e){console.error(e.message);process.exitCode=1;}finally{if(pool)await pool.close();await banco.end();}
