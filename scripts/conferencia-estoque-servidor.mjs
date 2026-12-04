import {readFile} from 'node:fs/promises';
for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
try{
 await banco.query(await readFile(new URL('../database/migrations/082_logistica_conferencia_estoque.sql',import.meta.url),'utf8'));
 await banco.query(`INSERT INTO logistica_jobs_wms(empresa_id,rotina,conexao_id,empresa_decis,usuario_id,ativo,intervalo_minutos)
 SELECT empresa_id,'CONFERENCIA',conexao_id,empresa_decis,usuario_id,TRUE,2 FROM logistica_jobs_wms WHERE rotina='SALDOS' AND ativo
 ON CONFLICT(empresa_id,rotina) DO UPDATE SET ativo=TRUE,intervalo_minutos=2`);
 await banco.query("UPDATE logistica_jobs_wms SET intervalo_minutos=2 WHERE rotina='SALDOS' AND ativo");
 const {executarConferenciaEstoque}=await import('../apps/backend/dist/modulos/logistica/conferenciaEstoque.js');
 const empresas=(await banco.query("SELECT empresa_id FROM logistica_jobs_wms WHERE rotina='CONFERENCIA' AND ativo")).rows;
 if(!process.argv.includes('--somente-config'))for(const e of empresas){const inicio=Date.now();const r=await executarConferenciaEstoque(Number(e.empresa_id));console.log(JSON.stringify({empresa:e.empresa_id,duracao_ms:Date.now()-inicio,...r}));if(r.status==='ERRO')process.exitCode=1;}
 else console.log('Conferencia e saldos configurados para 2 minutos; sem nova carga nesta execucao.');
}finally{await banco.end();}
