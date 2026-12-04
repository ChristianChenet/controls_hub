import {readFile} from 'node:fs/promises';
try{for(const linha of (await readFile(new URL('../.env',import.meta.url),'utf8')).split(/\r?\n/)){const m=linha.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].trim().replace(/^['"]|['"]$/g,'');}}catch{}
const {banco}=await import('../apps/backend/dist/banco/conexao.js');
try{
  await banco.query(await readFile(new URL('../database/migrations/079_logistica_jobs_sincronizacao.sql',import.meta.url),'utf8'));
  const conexao=(await banco.query('SELECT id FROM pim_conexoes_sqlserver WHERE id=1 AND empresa_id=1 AND ativo')).rows[0];
  const usuario=(await banco.query('SELECT id FROM usuarios WHERE id=1 AND ativo AND NOT excluido')).rows[0];
  if(!conexao||!usuario)throw new Error('Conexao ou usuario de integracao nao localizado. Nenhum agendamento foi ativado.');
  await banco.query(`INSERT INTO logistica_jobs_wms(empresa_id,rotina,conexao_id,empresa_decis,usuario_id,ativo,intervalo_minutos)
    VALUES(1,'SALDOS',$1,1,$2,TRUE,5),(1,'CADASTROS',$1,1,$2,TRUE,60),(1,'CONCILIACAO',$1,1,$2,TRUE,1440)
    ON CONFLICT(empresa_id,rotina) DO UPDATE SET conexao_id=EXCLUDED.conexao_id,empresa_decis=EXCLUDED.empresa_decis,usuario_id=EXCLUDED.usuario_id,ativo=TRUE,intervalo_minutos=EXCLUDED.intervalo_minutos`,[conexao.id,usuario.id]);
  console.log('Agendamentos configurados no banco; tarefas Windows ainda precisam ser registradas/ativadas.');
}finally{await banco.end();}
