import {readFile} from 'node:fs/promises';
for(const l of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=l.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}process.env.BANCO_URL??=process.env.DATABASE_URL;

const {banco}=await import('../apps/backend/dist/banco/conexao.js');const {abrirDecisIdentificacao}=await import('../apps/backend/dist/modulos/logistica/identificacaoDecis.js');let a;try{a=await abrirDecisIdentificacao(1);

const consultas={
CONSULTA_ESTOQUE:"SELECT session_id,status,wait_type,total_elapsed_time,blocking_session_id,LEFT(SUBSTRING(t.text,r.statement_start_offset/2+1,500),500) etapa FROM sys.dm_exec_requests r CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) t WHERE r.database_id=DB_ID() AND session_id<>@@SPID AND (t.text LIKE '%#DOC%' OR t.text LIKE '%#SER%')"
};
for(const [k,q] of Object.entries(consultas))console.log(k,JSON.stringify((await a.pool.request().query(q)).recordset));
console.log('ATIVIDADE_PG',JSON.stringify((await banco.query("SELECT state,wait_event_type,wait_event,EXTRACT(EPOCH FROM (NOW()-query_start)) segundos,LEFT(query,180) etapa FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() AND state<>'idle'")).rows));console.log('PORTAL',JSON.stringify((await banco.query("SELECT filial,codigo,numero_serie,epc,quantidade,quantidade_fisico,quantidade_seminovos,ativo FROM logistica_conferencia_decis WHERE empresa_id=1 AND codigo='20855' AND numero_serie='S2726B22211383' AND ativo")).rows));console.log('JOB',JSON.stringify((await banco.query("SELECT ultimo_status,ultimo_erro,ultimo_fim,ultimo_resumo FROM logistica_jobs_wms WHERE empresa_id=1 AND rotina='CONFERENCIA'")).rows));}catch(e){console.error(JSON.stringify({message:e.message,code:e.code}));}finally{if(a)await a.pool.close();await banco.end();}
