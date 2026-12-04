import {readFile} from 'node:fs/promises';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');const sql=(await import('mssql')).default;
let pool;try{const cfg=(await banco.query('SELECT * FROM pim_conexoes_sqlserver WHERE empresa_id=1 AND id=1')).rows[0];pool=await new sql.ConnectionPool({server:cfg.host,port:Number(cfg.porta||1433),database:cfg.banco,user:cfg.usuario,password:String(cfg.senha),options:{encrypt:false,trustServerCertificate:true},requestTimeout:60000}).connect();
 const {consultaConferencia}=await import('../apps/backend/dist/modulos/logistica/consultaConferencia.js');
 const q=consultaConferencia.replace('@Filial=NULL, @Item=NULL','@Filial=5, @Item=20853');
 if(q===consultaConferencia)throw new Error('Filtro diagnostico nao aplicado.');
 if(process.argv.includes('--atividade')){const r=await pool.request().query("SELECT r.session_id,r.status,r.wait_type,r.blocking_session_id,r.cpu_time,r.total_elapsed_time,LEFT(t.text,100) AS comando FROM sys.dm_exec_requests r CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) t WHERE r.session_id<>@@SPID AND r.database_id=DB_ID()");console.log(JSON.stringify(r.recordset,null,2));}
 else{const r=await pool.request().input('empresa_contexto',sql.Int,1).query(q);console.log(JSON.stringify(r.recordset.filter(r=>String(r['Numero de Serie']).includes('MB391900910')).map(r=>({...r,caracteres:[...String(r['Numero de Serie'])].map(c=>c.charCodeAt(0))})),null,2));}
}finally{if(pool)await pool.close();await banco.end();}
